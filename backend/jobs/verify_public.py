"""Check the static Pages dataset with only the standard library."""
import json
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[2] / "frontend" / "public" / "data"
PRIVATE_KEYS = {"user_id", "event_id", "result_id", "submission_id",
                "email", "ip", "student_name", "user_name", "password", "access_token",
                "synthetic"}


def verify(root=PUBLIC):
    def check(row):
        if PRIVATE_KEYS.intersection(row):
            raise ValueError("公開資料含有敏感欄位或模擬資料")
        return row

    def read(name):
        return json.loads((root / name).read_text(encoding="utf8"), object_hook=check)

    index = read("all.json")
    units = {c["unit_id"] for c in index["courses"]}
    files = {"all.json"} | {f"{group}/{u}.json" for group in ("course", "profiles") for u in units}
    if {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()} != files:
        raise ValueError("公開目錄有未預期檔案或缺少課程資料")
    total = 0
    for unit in units:
        course = read(f"course/{unit}.json")
        profiles = read(f"profiles/{unit}.json")
        roster = course["participation"]["students"]
        if len(profiles) != len(roster) or set(profiles) != {str(r["student_id"]) for r in roster}:
            raise ValueError("課程與個人名單不一致")
        for row in roster:
            profile = profiles[str(row["student_id"])]
            if profile["participation"]["students"] != [row]:
                raise ValueError("個人資料與課程名單不符")
            if profile["overview"]["submissions"] != row["submissions"]:
                raise ValueError("個人提交數與課程資料不符")
        count = sum(r["submissions"] for r in roster)
        if count != course["dashboard"]["total_submissions"] or count != course["behavior"]["errors"]["summary"]["submissions"]:
            raise ValueError("課程提交數不一致")
        total += count
    if total != index["dashboard"]["total_submissions"] or total != index["behavior"]["errors"]["summary"]["submissions"]:
        raise ValueError("全站提交總數不一致")


if __name__ == "__main__":
    verify()
