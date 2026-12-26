from backend.core.config import MODULES, OOP_UNIT_IDS
from backend.core.errors import InvalidScope, NotFound, Unavailable
from backend.repositories.cache import CacheRepository
from backend.repositories.reference import ReferenceRepository
from backend.services.courses import validate_course

FEATURES = frozenset({"errors", "habits", "deadlines", "feedback", "progress"})


def scope_key(unit_id, student_id):
    validate_course(unit_id)
    if student_id is not None:
        if unit_id is None:
            raise InvalidScope("個人分析須指定課程")
        return f"student:{unit_id}:{student_id}"
    return "all" if unit_id is None else f"course:{unit_id}"


class AnalyticsService:
    def __init__(self, cache: CacheRepository, reference: ReferenceRepository):
        self.cache = cache
        self.reference = reference

    def participation(self, unit_id=None, student_id=None):
        key = scope_key(unit_id, student_id)
        data = self.cache.read("analytics")["participation"]
        if student_id is not None:
            result = data["students"].get(key.removeprefix("student:"))
            if result is None:
                raise NotFound("找不到該課程的修課紀錄")
            return result
        return data["all"] if unit_id is None else data["courses"][str(unit_id)]

    def difficulty(self, unit_id=None):
        validate_course(unit_id)
        data = self.cache.read("analytics")["difficulty"]
        return data["all"] if unit_id is None else data["courses"][str(unit_id)]

    def _scope(self, name, unit_id, student_id):
        key = scope_key(unit_id, student_id)
        scope = self.cache.read(name)["scopes"].get(key)
        if scope is None:
            raise NotFound("找不到分析資料")
        return scope

    def behavior(self, feature, unit_id=None, student_id=None):
        if feature not in FEATURES:
            raise NotFound("找不到分析功能")
        return self._scope("behavior", unit_id, student_id)[feature]

    def advanced(self, unit_id=None, student_id=None):
        return self._scope("advanced", unit_id, student_id)

    def cache_status(self, name):
        data = self.cache.read(name)
        status = {"ready": True, "generated_at": data["generated_at"]}
        if name == "behavior":
            return {**status, "features": sorted(FEATURES)}
        return {**status, "enrollments": data["participation"]["all"]["summary"]["enrollments"],
                "problem_count": data["difficulty"]["all"]["summary"]["problem_count"]}

    def analysis_result(self, unit_id, number, dataset, offset=0, limit=100):
        validate_course(unit_id)
        if not 1 <= number <= len(MODULES) or not dataset.isidentifier():
            raise NotFound("查無分析表")
        if offset < 0 or not 1 <= limit <= 1000:
            raise InvalidScope("offset 不得小於 0，limit 須介於 1 到 1000")
        rows = self.reference.read(unit_id, number, dataset)
        if dataset == "metadata":
            return {"metadata": rows, "tables": self.reference.datasets(unit_id, number)}
        return {"total": len(rows), "offset": offset, "rows": rows[offset:offset+limit]}

    def dashboard(self, unit_id=None):
        part = self.participation(unit_id)
        return {
            "total_courses": len(OOP_UNIT_IDS) if unit_id is None else 1,
            "total_students": len({row["student_id"] for row in part["students"]}),
            "total_enrollments": part["summary"]["enrollments"],
            "total_problems": self.difficulty(unit_id)["summary"]["problem_count"],
            "total_submissions": part["summary"]["submissions"],
            "total_actions": self.behavior("habits", unit_id)["summary"]["action_records"],
        }

    def student_overview(self, unit_id, student_id):
        rows = self.participation(unit_id, student_id)["students"]
        if not rows:
            raise Unavailable("個人分析快取不完整")
        scope = self._scope("behavior", unit_id, student_id)
        return {"submissions": scope["errors"]["summary"]["submissions"],
                "attempted_problems": rows[0]["attempted"], "total_problems": rows[0]["required"],
                "actions": scope["habits"]["summary"]["action_records"]}
