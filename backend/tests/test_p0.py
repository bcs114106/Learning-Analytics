"""Run from the project root with python -m unittest backend.tests.test_p0."""
import json
import unittest

from backend.analysis.cache_metrics import build_snapshot, functional_pass, outcome
from backend.jobs.verify_public import PUBLIC, verify


class AnalysisTests(unittest.TestCase):
    def test_assignment_and_status(self):
        combined = "Architecture:All_Pass|Functional:All_Pass"
        self.assertTrue(functional_pass(combined))
        self.assertEqual(outcome(combined), "unknown")
        self.assertEqual(outcome("all_pass"), "unknown")
        enrollment = [dict(unit_id=64, student_id=1)]
        required = [dict(unit_id=64, chapter_id=1, pid=i, original_problem_id=7)
                    for i in (11, 12)]
        rows = [dict(id=i, st_id=1, pid=pid, upload_time=t, status=status)
                for i, (pid, t, status) in enumerate([
                    (7, 1, "All_Pass"), (11, 2, "All_Pass"),
                    (11, 1, "Waiting"), (12, 1, combined)])]
        data = build_snapshot(enrollment, required, rows)
        part = data["participation"]["all"]["summary"]
        self.assertEqual((part["submissions"], part["attempted"], part["passed"],
                          part["functional_passed"]), (3, 2, 1, 2))
        self.assertEqual(data["difficulty"]["all"]["summary"]["first_pass_rate"], 0)

    def test_public_snapshot(self):
        verify()
        data = json.loads((PUBLIC / "course/64.json").read_text(encoding="utf8"))
        s = data["participation"]["summary"]
        self.assertEqual(data["dashboard"]["total_problems"], 166)
        self.assertEqual([s[k] for k in ("enrollments", "participating", "submissions",
                                         "attempted", "passed", "functional_passed")],
                         [55, 46, 10087, 4637, 4143, 4247])


class RequestCase(unittest.IsolatedAsyncioTestCase):
    async def request(self, path):
        from backend.main import app
        path, _, query = path.partition("?")
        headers = []
        events = []

        async def send(event):
            events.append(event)

        async def receive():
            return {"type": "http.request", "body": b""}

        await app({"type":"http", "method":"GET", "path":path, "headers":headers,
                   "query_string":query.encode(), "scheme":"http", "http_version":"1.1"},
                  receive, send)
        return {**events[0], "json": json.loads(b"".join(e.get("body", b"") for e in events))}


class AccessTests(RequestCase):
    async def test_access(self):
        self.assertEqual((await self.request("/"))["status"], 200)
