"""Export course results and profiles using original student IDs."""
import json
import os
from pathlib import Path

from backend.core.config import OOP_UNIT_IDS, ROOT
from backend.dependencies import get_analytics, get_courses
from backend.jobs.verify_public import verify

DEST = ROOT / "frontend" / "public" / "data"


def scope(service, unit, sid=None):
    part = service.participation(unit, sid)
    features = ("errors", "habits", "deadlines", "feedback", "progress")
    behavior = {name: service.behavior(name, unit, sid) for name in features}
    result = {
        "participation": {k: part[k] for k in ("summary", "chapters", "students")},
        "behavior": behavior,
        "advanced": service.advanced(unit, sid),
    }
    if sid is not None:
        result["overview"] = service.student_overview(unit, sid)
    else:
        result["dashboard"] = service.dashboard(unit)
        diff = service.difficulty(unit)
        result["difficulty"] = {k: diff[k] for k in ("summary", "chapters", "problems")}
    if part["summary"]["submissions"] != behavior["errors"]["summary"]["submissions"]:
        raise ValueError("快取範圍不一致，請使用 --refresh")
    return result


def write(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf8")
    os.replace(temp, path)


def export():
    service = get_analytics()
    enrollments = 0
    courses = get_courses().courses(oop_only=True)
    generated_at = service.cache_status("analytics")["generated_at"]
    for unit in [None, *OOP_UNIT_IDS]:
        result = scope(service, unit)
        result.update(courses=courses, generated_at=generated_at)
        write(DEST / ("all.json" if unit is None else f"course/{unit}.json"), result)
        if unit is not None:
            profiles = {
                str(row["student_id"]): scope(service, unit, row["student_id"])
                for row in result["participation"]["students"]
            }
            write(DEST / f"profiles/{unit}.json", profiles)
            enrollments += len(profiles)
    verify(DEST)
    print(f"已匯出 {len(courses)} 門課程、{enrollments} 筆修課紀錄")
