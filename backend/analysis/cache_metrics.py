"""純 Python 快取計算器；同一份輸出可供本機 FastAPI 或日後安全的靜態展示版使用。"""
from collections import defaultdict
from datetime import datetime, timezone

from backend.core.config import OOP_UNIT_IDS, CACHE_VERSION

KNOWN_FAILURES = {
    "Some_Case_Not_Pass", "Compiler_Error",
    "Some_case_have_runtime_exception_error",
    "Some_case_have_java_runtime_exception_error",
    "Timeout(可能為無限回圈，或是程式IO卡住)",
}


def functional_pass(status):
    parts = (status or "").split("|Functional:")
    return status == "All_Pass" or (len(parts) > 1 and parts[1] == "All_Pass")


def outcome(status):
    if status == "All_Pass":
        return "passed"
    return "failed" if status in KNOWN_FAILURES else "unknown"


def pct(n, d):
    return round(100 * n / d, 2) if d else None


def participation_result(students, chapters):
    applicable = [r for r in students if r["required"] > 0]
    participating = sum(r["attempted"] > 0 for r in applicable)
    complete = sum(r["passed"] >= r["required"] for r in applicable)
    return {
        "summary": {
            "enrollments": len(students),
            **{key: sum(r[key] for r in students) for key in
               ("attempted", "passed", "functional_passed", "submissions")},
            "applicable_enrollments": len(applicable),
            "participating": participating,
            "not_submitted": len(applicable) - participating,
            "complete": complete,
            "incomplete": len(applicable) - complete,
            "participation_rate": pct(participating, len(applicable)),
            "completion_rate": pct(sum(r["passed"] for r in applicable),
                                   sum(r["required"] for r in applicable)),
        },
        "students": sorted(students, key=lambda r: (
            r["completion_rate"] if r["completion_rate"] is not None else 101,
            r["unit_id"], r["student_id"],
        )),
        "chapters": chapters,
    }


COUNTS = (
    "attempted_students", "assessed", "passed",
    "first_assessed", "first_passed", "submissions", "functional_passed", "first_functional_passed",
)


def difficulty_metrics(row):
    for name in ("", "first_", "functional_", "first_functional_"):
        row[name + "pass_rate"] = pct(row[name + "passed"], row["attempted_students"])
    row["avg_submissions"] = (
        round(row["submissions"] / row["attempted_students"], 2)
        if row["attempted_students"] else None
    )
    return row


def difficulty_result(problems, chapters):
    total = {key: sum(p[key] for p in problems) for key in COUNTS}
    return {
        "summary": {
            "problem_count": len(problems),
            "assessed_pairs": total["assessed"],
            **{k: v for k, v in difficulty_metrics(total).items() if k.endswith("_rate")},
            "avg_submissions": round(total["submissions"]/total["attempted_students"], 2)
            if total["attempted_students"] else None,
        },
        "problems": sorted(problems, key=lambda r: (
            r["pass_rate"] is None, r["assessed"] < 5,
            r["pass_rate"] if r["pass_rate"] is not None else 101,
            -(r["avg_submissions"] or 0),
        )),
        "chapters": chapters,
    }


def build_snapshot(enrollment_rows, required_rows, submission_rows, chapter_rows=()):
    """將資料列彙整為完整課程、全 OOP 及個別學生的分析快取。"""
    enrollments = {}
    for row in enrollment_rows:
        if row["student_id"] is not None:
            enrollments[(int(row["unit_id"]), int(row["student_id"]))] = row.get("course_name")
    unit_names = {u: name for (u, _), name in enrollments.items()}
    enrolled_ids = defaultdict(set)
    for u, sid in enrollments:
        enrolled_ids[u].add(sid)

    unit_problems = defaultdict(set)
    pid_unit = {}
    problem_names = {}
    chapter_problems = defaultdict(set)
    chapter_names = {}
    for chapter_row in chapter_rows:
        key = chapter_row["unit_id"], chapter_row["chapter_id"]
        chapter_problems[key] = set()
        chapter_names[key] = chapter_row["chapter_name"]
    for row in required_rows:
        unit, chapter, pid = int(row["unit_id"]), int(row["chapter_id"]), int(row["pid"])
        if pid in pid_unit and pid_unit[pid] != unit:
            raise ValueError("同一題目對應多個課程，請先確認題目關聯")
        pid_unit[pid] = unit
        problem_names[pid] = row.get("problem_name")
        unit_problems[unit].add(pid)
        chapter_problems[unit, chapter].add(pid)
        chapter_names[unit, chapter] = row.get("chapter_name")

    # value = [提交列數, 是否通過, 是否有明確判定, 首筆排序鍵, 首筆狀態, 功能通過, 首筆功能通過]
    pairs = {}
    for r in submission_rows:
        pid = int(r["pid"])
        unit = pid_unit.get(pid)
        sid = r["st_id"]
        if unit is None or sid is None or (unit, int(sid)) not in enrollments:
            continue
        sid = int(sid)
        status = outcome(r["status"])
        time = r.get("upload_time")
        order = (time is None, time, int(r["id"]))
        functional = functional_pass(r["status"])
        stats = pairs.setdefault((unit, sid, pid), [0, False, False, None, None, False, False])
        stats[5] |= functional
        stats[0] += 1
        stats[1] = stats[1] or status == "passed"
        stats[2] = stats[2] or status != "unknown"
        if stats[3] is None or order < stats[3]:
            stats[3] = order
            stats[4] = status
            stats[6] = functional

    per_student = defaultdict(dict)
    per_problem = defaultdict(lambda: dict.fromkeys(COUNTS, 0))
    for (unit, sid, pid), stats in pairs.items():
        n, passed, assessed, _, first, functional, first_functional = stats
        per_student[unit, sid][pid] = stats
        agg = per_problem[unit, pid]
        agg["attempted_students"] += 1
        agg["assessed"] += int(assessed)
        agg["passed"] += int(passed)
        agg["functional_passed"] += functional
        agg["first_functional_passed"] += first_functional
        agg["first_assessed"] += int(first in ("passed", "failed"))
        agg["first_passed"] += int(first == "passed")
        agg["submissions"] += n

    students_by_unit = defaultdict(list)
    individual_results = {}
    teacher_chapters = defaultdict(dict)
    for (unit, sid), name in sorted(enrollments.items()):
        required = unit_problems[unit]
        st_pairs = per_student[unit, sid]
        st_passed = sum(x[1] for x in st_pairs.values())
        row = {
            "unit_id": unit, "course_name": name, "student_id": sid,
            "required": len(required), "attempted": len(st_pairs),
            "submissions": sum(x[0] for x in st_pairs.values()),
            "functional_passed": sum(x[5] for x in st_pairs.values()),
            "passed": st_passed, "uncompleted": len(required)-st_passed,
            "completion_rate": pct(st_passed, len(required)),
        }
        students_by_unit[unit].append(row)
        chapter_rows = []
        for (u, chapter), pids in sorted(chapter_problems.items()):
            if u != unit:
                continue
            attempted = sum(pid in st_pairs for pid in pids)
            passed = sum(bool(st_pairs[pid][1]) for pid in pids if pid in st_pairs)
            base = {
                "unit_id": unit, "chapter_id": chapter,
                "chapter_name": chapter_names[unit, chapter],
                "required_problems": len(pids), "expected": len(pids),
                "attempted": attempted, "passed": passed,
                "functional_passed": sum(st_pairs[pid][5] for pid in pids if pid in st_pairs),
                "completion_rate": pct(passed, len(pids)),
                "attempt_rate": pct(attempted, len(pids)),
            }
            chapter_rows.append(base)
            combined = teacher_chapters[unit].setdefault(chapter, {
                "unit_id": unit, "chapter_id": chapter,
                "chapter_name": chapter_names[unit, chapter],
                "required_problems": len(pids),
                "expected": 0, "attempted": 0, "passed": 0, "functional_passed": 0,
            })
            for key in ("expected", "attempted", "passed", "functional_passed"):
                combined[key] += base[key]
        individual_results[str(unit) + ":" + str(sid)] = participation_result([row], chapter_rows)

    participation_courses = {}
    difficulty_courses = {}
    all_students, all_part_chapters, all_problems, all_diff_chapters = [], [], [], []
    for unit in OOP_UNIT_IDS:
        students = students_by_unit[unit]
        chapters = list(teacher_chapters[unit].values())
        for chapter in chapters:
            chapter["completion_rate"] = pct(chapter["passed"], chapter["expected"])
            chapter["attempt_rate"] = pct(chapter["attempted"], chapter["expected"])
        participation_courses[str(unit)] = participation_result(students, chapters)
        all_students.extend(students)
        all_part_chapters.extend(chapters)

        problem_rows = []
        for pid in sorted(unit_problems[unit]):
            row = {
                "unit_id": unit, "course_name": unit_names.get(unit),
                "pid": pid, "problem_name": problem_names.get(pid),
                **per_problem[unit, pid],
            }
            problem_rows.append(difficulty_metrics(row))
        diff_chapters = []
        for (u, chapter), pids in sorted(chapter_problems.items()):
            if u != unit:
                continue
            row = {
                "unit_id": unit, "chapter_id": chapter,
                "chapter_name": chapter_names[unit, chapter],
                "problem_count": len(pids),
                **{key: sum(per_problem[unit, pid][key] for pid in pids) for key in COUNTS},
            }
            diff_chapters.append(difficulty_metrics(row))
        difficulty_courses[str(unit)] = difficulty_result(problem_rows, diff_chapters)
        all_problems.extend(problem_rows)
        all_diff_chapters.extend(diff_chapters)
    return {
        "version": CACHE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "participation": {"all": participation_result(all_students, all_part_chapters),
                          "courses": participation_courses, "students": individual_results},
        "difficulty": {"all": difficulty_result(all_problems, all_diff_chapters),
                       "courses": difficulty_courses},
    }
