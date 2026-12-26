"""HTTP integration tests with dependency overrides and no live database."""
import unittest
from unittest.mock import Mock, patch

from sqlalchemy.exc import SQLAlchemyError

from backend.core.errors import Unavailable
from backend.dependencies import get_analytics, get_courses
from backend.main import app
from backend.repositories.cache import CacheRepository
from backend.repositories.reference import ready
from backend.schemas.analytics import Advanced, Participation, Difficulty
from backend.schemas.behavior import Errors, Habits, Deadlines, Feedback, Progress
from backend.services.analytics import AnalyticsService
from backend.services.courses import CourseService
from backend.tests.test_p0 import RequestCase


class RouterTests(RequestCase):
    def setUp(self):
        self.repo = Mock()
        self.cache = Mock()
        self.reference = Mock()
        self.service = AnalyticsService(self.cache, self.reference)
        self.enterContext(patch.dict(app.dependency_overrides, {
            get_courses: lambda: CourseService(self.repo),
            get_analytics: lambda: self.service,
        }))

    async def get(self, path):
        return await self.request("/api/" + path)

    async def test_courses_filter_and_output(self):
        self.repo.courses.return_value = [{"unit_id": 64, "course_name": "OOP",
                                          "student_count": 55, "internal": "omit"}]
        result = await self.get("courses?oop_only=true")
        self.repo.courses.assert_called_once_with(True)
        self.assertEqual(result["json"], [{"unit_id": 64, "course_name": "OOP", "student_count": 55}])

    async def test_database_error_is_sanitized(self):
        self.repo.ping.side_effect = SQLAlchemyError("private connection details")
        result = await self.get("health")
        self.assertEqual(result["status"], 503)
        self.assertNotIn("private", str(result["json"]))

    async def test_scope_and_pagination(self):
        for path, status in (
            ("analytics/participation?student_id=1", 422),
            ("behavior/habits?student_id=1", 422),
            ("advanced/overview?student_id=1", 422),
            ("dashboard?unit_id=-1", 404),
            ("courses/0/students", 404),
            ("behavior/unknown", 404),
            ("analytics/results/64/8/summary", 404),
            ("analytics/results/64/1/summary?limit=1001", 422),
            ("analytics/results/64/1/summary?offset=-1", 422),
        ):
            with self.subTest(path=path):
                self.assertEqual((await self.get(path))["status"], status)
        self.cache.read.assert_not_called()
        self.reference.read.assert_not_called()
        self.repo.students.assert_not_called()

    async def test_missing_student_and_cache(self):
        self.cache.read.return_value = {"participation": {"students": {}}}
        self.assertEqual((await self.get("courses/64/students/1/overview"))["status"], 404)
        self.cache.read.side_effect = Unavailable("快取無法讀取")
        self.assertEqual((await self.get("behavior/cache-status"))["status"], 503)

    async def test_result_page(self):
        self.reference.read.return_value = [{"x":1},{"x":2},{"x":3}]
        result = await self.get("analytics/results/64/2/problems?offset=1&limit=1")
        self.assertEqual(result["json"], {"total":3, "offset":1, "rows":[{"x":2}]})

    async def test_student_overview_uses_cache_only(self):
        self.cache.read.side_effect = {
            "analytics": {"participation":{"students":{"64:1":{"students":[{"attempted":2,"required":5}]}}}},
            "behavior": {"scopes":{"student:64:1":{"errors":{"summary":{"submissions":7}},
                                                "habits":{"summary":{"action_records":9}}}}},
        }.__getitem__
        result = await self.get("courses/64/students/1/overview")
        self.assertEqual(result["json"], {"submissions":7, "attempted_problems":2,
                                         "total_problems":5, "actions":9})
        self.assertFalse(self.repo.mock_calls)


class Contracts(unittest.TestCase):
    def test_openapi(self):
        paths = app.openapi()["paths"]
        self.assertEqual(len(paths), 14)
        for path, methods in paths.items():
            with self.subTest(path=path):
                self.assertNotIn("security", methods["get"])
                schema = methods["get"]["responses"]["200"]["content"]["application/json"]["schema"]
                self.assertTrue(schema)

    def test_incompatible_snapshot(self):
        fake = Mock()
        fake.stat.return_value.st_mtime_ns = 1
        fake.stat.return_value.st_size = 11
        from io import StringIO
        fake.open.return_value = StringIO('{"version":0}')
        with self.assertRaises(Unavailable):
            CacheRepository({"behavior": fake}).read("behavior")

    @unittest.skipUnless(ready(), "需要 P1 的本機快取")
    def test_all_scopes_keep_original_fields(self):
        cache = CacheRepository()

        def check(model, row):
            result = model.model_validate(row).model_dump(exclude_unset=True)
            self.assertTrue(result == row, f"{model.__name__} 修改了原始資料")

        for name, model in (("participation", Participation), ("difficulty", Difficulty)):
            data = cache.read("analytics")[name]
            check(model, data["all"])
            for row in data["courses"].values():
                check(model, row)
            for row in data.get("students", {}).values():
                check(model, row)
        for scope in cache.read("behavior")["scopes"].values():
            for model in (Errors, Habits, Deadlines, Feedback, Progress):
                check(model, scope[model.__name__.lower()])
        for row in cache.read("advanced")["scopes"].values():
            check(Advanced, row)
