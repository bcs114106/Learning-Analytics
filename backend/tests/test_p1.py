"""Regression checks against all canonical course tables after cache generation."""
import unittest
from collections import defaultdict
from backend.core.config import OOP_UNIT_IDS
from backend.dependencies import get_analytics
from backend.repositories.reference import table, ready
from backend.jobs.verify_public import PUBLIC, verify
from backend.jobs.export import scope
import json


@unittest.skipUnless(ready(), "請先執行 python -m backend.prepare_project --refresh 建立私有快取")
class ReferenceTests(unittest.TestCase):
    def setUp(self):
        self.service = get_analytics()

    def test_details(self):
        from backend.core.errors import NotFound
        details = self.service.analysis_result(64,3,"metadata")
        self.assertIn("timeline",details["tables"])
        page = self.service.analysis_result(64,3,"timeline",offset=1,limit=2)
        self.assertEqual(page["total"],10087)
        self.assertEqual(len(page["rows"]),2)
        for dataset in ("../students","missing"):
            with self.assertRaises(NotFound):
                self.service.analysis_result(64,3,dataset)

    def test_courses(self):
        verify()
        for u in OOP_UNIT_IDS:
            with self.subTest(course=u):
                part = self.service.participation(u)
                diff = self.service.difficulty(u)
                scope = self.service.cache.read("behavior")["scopes"][f"course:{u}"]
                p,d,e,h,l,f,g = [table(u,i,"summary")[0] for i in range(1,8)]
                for key, raw in [("submissions","submission_count"),("participating","participating_students"),
                                 ("passed","confirmed_passed_pairs"),("functional_passed","functional_passed_pairs"),
                                 ("attempted","attempted_pairs"),("participation_rate","participation_rate_pct")]:
                    self.assertEqual(part["summary"][key], p[raw], key)
                self.assertEqual(len(part["chapters"]),p["chapter_count"])
                self.assertEqual(len(diff["chapters"]),d["chapter_count"])
                self.assertEqual(diff["summary"]["first_pass_rate"],d["first_confirmed_pass_rate_pct"])
                self.assertEqual([r["pid"] for r in diff["problems"] if r["comparison_eligible"]],
                                 [r["assignment_id"] for r in table(u,2,"ranking")])
                errors = scope["errors"]
                self.assertEqual(errors["summary"]["repair_pairs"],e["first_failure_later_confirmed_pass_pairs"])
                self.assertEqual(errors["summary"]["first_failed_pairs"],e["first_failed_pairs"])
                self.assertEqual(errors["summary"]["same_error_runs"],sum(r["repeated_run_count"] for r in table(u,3,"repeated_errors")))
                self.assertEqual(sum(r["count"] for r in errors["transitions"]), e["transition_count"])
                self.assertEqual(sum(map(sum,scope["habits"]["heatmap"])), h["timed_submission_count"])
                self.assertEqual(scope["habits"]["summary"]["action_records"],f["course_action_event_count"])
                self.assertEqual([b["count"] for b in scope["deadlines"]["buckets"]],
                                 [b["submission_count"] for b in table(u,5,"submission_distribution")])
                for key, raw in [("timely_pass","confirmed_pass_in_window_pairs"),("on_time","first_within_reference_window_pairs"),
                                 ("before_start","first_before_start_pairs"),("late","first_after_deadline_pairs")]:
                    self.assertEqual(scope["deadlines"]["summary"][key],l[raw],key)
                for key, raw in [("view_events","primary_feedback_candidate_event_count"),
                                 ("linked_events","verified_primary_feedback_event_count"),
                                 ("eligible_pairs","eligible_failure_retry_interval_count")]:
                    self.assertEqual(scope["feedback"]["summary"][key],f[raw],key)
                self.assertEqual([r["pairs"] for r in scope["feedback"]["groups"]],
                                 [f["viewed_failure_retry_interval_count"],f["not_observed_failure_retry_interval_count"]])
                weeks = scope["progress"]["weeks"]
                self.assertEqual(len(weeks),g["week_count"])
                for row, result, trend in zip(weeks,table(u,7,"weekly_results"),table(u,7,"weekly_progress"),strict=True):
                    self.assertEqual(row["error_rate"],result["known_failure_submission_rate_pct"])
                    self.assertEqual(row["review_rate"],result["overall_review_submission_rate_pct"])
                    self.assertEqual(row["cumulative_passed"],trend["cumulative_confirmed_pass_pairs"])
                    self.assertEqual(row["new_functional_passed"],trend["new_functional_pass_pairs"])

    def test_public_profiles(self):
        for unit in OOP_UNIT_IDS:
            profiles = json.loads((PUBLIC / f"profiles/{unit}.json").read_text(encoding="utf8"))
            for row in self.service.participation(unit)["students"]:
                sid = row["student_id"]
                with self.subTest(course=unit, student=sid):
                    self.assertEqual(profiles[str(sid)], scope(self.service, unit, sid))

    def test_students(self):
        for u in OOP_UNIT_IDS:
            weekly = defaultdict(list)
            for row in table(u,7,"student_weekly"):
                weekly[row["st_id"]].append(row)
            habits = {r["st_id"]:r for r in table(u,4,"students")}
            usage = {r["st_id"]:r for r in table(u,6,"students")}
            deadlines = {r["st_id"]:r for r in table(u,5,"students")}
            for row in table(u,1,"students"):
                sid = row["st_id"]
                with self.subTest(course=u,student=sid):
                    scope = self.service.cache.read("behavior")["scopes"][f"student:{u}:{sid}"]
                    base = self.service.participation(u,sid)["students"][0]
                    self.assertEqual(base["passed"],row["confirmed_passed_assignments"])
                    self.assertEqual(base["attempted"],row["attempted_assignments"])
                    self.assertEqual(scope["errors"]["summary"]["submissions"],row["submission_count"])
                    self.assertEqual(scope["habits"]["summary"]["average_active_days"],habits[sid]["active_days"])
                    self.assertEqual(scope["deadlines"]["summary"]["timely_pass"],deadlines[sid]["confirmed_pass_in_window_pairs"])
                    self.assertEqual(scope["feedback"]["summary"]["eligible_pairs"],usage[sid]["eligible_failure_retry_intervals"])
                    self.assertEqual(self.service.advanced(u,sid)["features"][0]["active_days"],habits[sid]["active_days"])
                    self.assertEqual([(r["week"], r["submissions"], r["cumulative_passed"]) for r in scope["progress"]["weeks"]],
                                     [(r["week_start"][:10], r["submission_count"], r["cumulative_confirmed_pass_pairs"]) for r in weekly[sid]])
