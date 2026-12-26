"""在本機離線產生分析快取：python -m backend.analytics_cache"""
import json
import os
from sqlalchemy import bindparam, text
from backend.database import engine
from backend.analytics import CACHE_PATH
from backend.cache_metrics import OOP_UNIT_IDS, build_snapshot


def query(conn, sql, ids):
    stmt = text(sql).bindparams(bindparam("ids", expanding=True))
    return [dict(r) for r in conn.execute(stmt, {"ids": ids}).mappings()]


def read_base():
    with engine.connect() as conn:
        # CSV 匯入時，欄位名稱可能保留大寫 P 或轉為小寫。
        field = conn.execute(text("""
            SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'oop_learning'
              AND table_name = 'chapter_problems'
              AND LOWER(column_name) = 'affectprogress'
        """)).scalar()
        if field not in ("affectProgress", "affectprogress"):
            raise ValueError("chapter_problems 缺少 affectProgress 欄位")
        enrollments = query(conn, """
            SELECT DISTINCT c.unit_id, c.st_id AS student_id, u.name AS course_name
            FROM oop_learning.course c JOIN oop_learning.unit u ON u.id = c.unit_id
            WHERE c.unit_id IN :ids AND c.st_id IS NOT NULL
        """, OOP_UNIT_IDS)
        required_sql = """
            SELECT DISTINCT ch.unit_id, ch.id AS chapter_id, ch.name AS chapter_name,
                   p.id AS pid, p.title AS problem_name
            FROM oop_learning.chapter_problems cp
            JOIN oop_learning.chapter ch ON ch.id = cp.chap_id
            JOIN oop_learning.problem p ON p.id = cp.reference_id AND p.unit_id = ch.unit_id
            WHERE ch.unit_id IN :ids
              AND CAST(ch.valid AS text) IN ('1','true','t')
              AND CAST(cp.valid AS text) IN ('1','true','t')
              AND CAST(cp.hide AS text) IN ('0','false','f')
              AND CAST(cp.allow_upload AS text) IN ('1','true','t')
              AND CAST(cp.AFFECT_FIELD AS text) IN ('1','true','t')
              AND CAST(p.valid AS text) IN ('1','true','t')
              AND CAST(p.hide AS text) IN ('0','false','f')
        """.replace("AFFECT_FIELD", '"' + field + '"')
        required = query(conn, required_sql, OOP_UNIT_IDS)
    return enrollments, required


def submission_rows(pids, batch_size=250):
    pids = sorted(set(pids))
    stmt = text("""
        SELECT id, pid, st_id, upload_count, upload_time, status
        FROM oop_learning.result WHERE pid IN :pids
    """).bindparams(bindparam("pids", expanding=True))
    total = (len(pids) + batch_size - 1) // batch_size
    for start in range(0, len(pids), batch_size):
        batch = pids[start:start + batch_size]
        number = start // batch_size + 1
        print(f"讀取提交紀錄：批次 {number}/{total} ({len(batch)} 題)...", flush=True)
        with engine.connect() as conn:
            conn.execute(text("SET LOCAL statement_timeout = '120s'"))
            result = conn.execution_options(stream_results=True).execute(stmt, {"pids": batch})
            received = 0
            for row in result.mappings():
                received += 1
                yield dict(row)
        print(f"批次 {number}/{total} 完成，共 {received:,} 筆紀錄", flush=True)


def main():
    print("正在讀取修課、章節及題目資料...", flush=True)
    enrollments, required = read_base()
    if not enrollments or not required:
        raise RuntimeError("修課紀錄或納入題目為空，請確認資料表與篩選規則")
    pids = {int(r["pid"]) for r in required}
    print(f"修課關聯：{len(enrollments):,} 筆；納入題目：{len(pids):,} 題", flush=True)
    data = build_snapshot(enrollments, required, submission_rows(pids))
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    temp = CACHE_PATH.with_suffix(".tmp")
    with temp.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    os.replace(temp, CACHE_PATH)
    print("分析快取建立成功！")
    print("課程參與摘要：", data["participation"]["all"]["summary"])
    print("題目難度摘要：", data["difficulty"]["all"]["summary"])
    print("快取儲存在使用者家目錄，不需提交 GitHub：", CACHE_PATH)


if __name__ == "__main__":
    main()
