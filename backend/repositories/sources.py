"""Read-only input queries used when building the three snapshots."""
from sqlalchemy import bindparam, text

from backend.core.config import OOP_UNIT_IDS
from backend.core.database import get_engine
from backend.repositories.reference import table


def query(conn, sql, ids):
    stmt = text(sql).bindparams(bindparam("ids", expanding=True))
    return [dict(r) for r in conn.execute(stmt, {"ids": ids}).mappings()]


def read_base():
    with get_engine().connect() as conn:
        enrollments = query(conn, """
            SELECT DISTINCT c.unit_id, c.st_id AS student_id, u.name AS course_name
            FROM oop_learning.course c JOIN oop_learning.unit u ON u.id = c.unit_id
            WHERE c.unit_id IN :ids AND c.st_id IS NOT NULL
        """, OOP_UNIT_IDS)
        # pid is the assignment key throughout the caches. Original IDs only resolve content.
        required_sql = """
            SELECT ch.unit_id, ch.id AS chapter_id, ch.name AS chapter_name,
                   cp.id AS pid, cp.reference_id AS original_problem_id,
                   p.title AS problem_name, cp.start_time, cp.end_time
            FROM oop_learning.chapter_problems cp
            JOIN oop_learning.chapter ch ON ch.id = cp.chap_id
            LEFT JOIN oop_learning.problem p ON p.id = cp.reference_id
            WHERE ch.unit_id IN :ids AND ch.valid = 1 AND cp.valid = 1
              AND ch.id <> 740
        """
        required = query(conn, required_sql, OOP_UNIT_IDS)
    return enrollments, required


def submission_rows(pids):
    """Use the exact same enrolled submissions and timestamps as module 03."""
    for unit in OOP_UNIT_IDS:
        for r in table(unit, 3, "timeline"):
            if r["assignment_id"] in pids:
                yield dict(id=r["submission_id"], pid=r["assignment_id"], st_id=r["st_id"],
                           upload_time=r["upload_time"], status=r["status"])


def read_actions():
    from collections import Counter, defaultdict
    data = defaultdict(Counter)
    stmt = text("""
        SELECT unit_id, user_id, action_type, duration_ms
        FROM oop_learning.user_actions WHERE unit_id IN :ids
    """).bindparams(bindparam("ids", expanding=True))
    with get_engine().connect() as conn:
        for u, sid, kind, duration in conn.execute(stmt, {"ids": OOP_UNIT_IDS}):
            row = data[u,sid]
            row["events"] += 1
            row["views"] += kind == "viewGradingLog"
            if kind == "endCodeEditing" and duration and 0 < float(duration) <= 86400000:
                row["edits"] += 1
                row["ms"] += float(duration)
    return data


def problem_contents(original_ids):
    with get_engine().connect() as conn:
        columns = set(conn.execute(text("""
            SELECT column_name FROM information_schema.columns
            WHERE table_schema='oop_learning' AND table_name='problem'
        """)).scalars())
        field = next((c for c in ("content", "description", "question") if c in columns), None)
        if not field:
            return
        stmt = text(f'SELECT id, "{field}" AS body FROM oop_learning.problem WHERE id IN :ids')
        stmt = stmt.bindparams(bindparam("ids", expanding=True))
        for start in range(0, len(original_ids), 250):
            yield from conn.execute(stmt, {"ids": original_ids[start:start+250]})
