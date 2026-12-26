from backend.analysis.cache_metrics import build_snapshot
from backend.core.config import OOP_UNIT_IDS
from backend.repositories.cache import CacheRepository
from backend.repositories.reference import table
from backend.repositories.sources import read_base, submission_rows


def enrich(data):
    for unit in OOP_UNIT_IDS:
        part = data["participation"]["courses"][str(unit)]
        diff = data["difficulty"]["courses"][str(unit)]
        part["summary"].update(table(unit, 1, "summary")[0])
        diff["summary"].update(table(unit, 2, "summary")[0])
        part["problems"] = table(unit, 1, "problems")
        for scope, number in ((part,1),(diff,2)):
            chapters = {r["chapter_id"]:r for r in table(unit,number,"chapters")}
            for row in scope["chapters"]:
                row.update(chapters[row["chapter_id"]])
        diff["metadata"] = table(unit, 2, "metadata")
        diff["ranking"] = table(unit, 2, "ranking")
        diff["quadrants"] = table(unit, 2, "quadrants")
        problems = {r["assignment_id"]:r for r in table(unit,2,"problems")}
        for row in diff["problems"]:
            row.update(problems[row["pid"]])
    # Course and combined lists share their row objects until serialization.
    for scope in [data["difficulty"]["all"], *data["difficulty"]["courses"].values()]:
        scope["problems"].sort(key=lambda r: (
            not r["comparison_eligible"], r["first_pass_rate"] if r["first_pass_rate"] is not None else 101,
            -(r["median_repeat_submissions"] or 0), r["pid"]))


def main():
    print("正在讀取修課、章節及題目資料...", flush=True)
    enrollments, required = read_base()
    if not enrollments or not required:
        raise RuntimeError("修課紀錄或納入題目為空，請確認資料表與篩選規則")
    pids = {int(r["pid"]) for r in required}
    print(f"修課關聯：{len(enrollments):,} 筆；納入題目：{len(pids):,} 題", flush=True)
    chapters = (dict(unit_id=u, chapter_id=c["chapter_id"], chapter_name=c["chapter_name"])
                for u in OOP_UNIT_IDS for c in table(u,1,"chapters"))
    data = build_snapshot(enrollments, required, submission_rows(pids), chapters)
    enrich(data)
    CacheRepository().write("analytics", data)
    print("分析快取建立成功")


if __name__ == "__main__":
    main()
