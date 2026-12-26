from fastapi import FastAPI, HTTPException
from sqlalchemy import bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from backend.database import engine
from backend.analytics import router as analytics_router, OOP_UNIT_IDS
from backend.behavior import router as behavior_router
from backend.advanced import router as advanced_router

app = FastAPI(
    title="AI 智慧程式設計學習分析系統",
    version="1.4.0",
)

app.include_router(analytics_router)
app.include_router(behavior_router)
app.include_router(advanced_router)


def query_one(sql, params=None, *, expand_ids=False):
    stmt = text(sql)
    if expand_ids:
        stmt = stmt.bindparams(bindparam("ids", expanding=True))
    with engine.connect() as conn:
        return dict(conn.execute(stmt, params or {}).mappings().one())


def check_course(unit_id):
    if unit_id not in OOP_UNIT_IDS:
        raise HTTPException(404, "找不到指定的 OOP 課程")


def action_count(ids, student_id=None):
    # 清理版優先使用新增的 unit_id；舊版以章節、題目關聯為備援。
    has_unit = query_one("""
        SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'oop_learning'
              AND table_name = 'user_actions'
              AND column_name = 'unit_id'
        ) AS present
    """)["present"]
    where_student = " AND a.user_id = :student_id" if student_id is not None else ""
    if has_unit:
        sql = """
            SELECT COUNT(*) AS n
            FROM oop_learning.user_actions a
            WHERE a.unit_id IN :ids
        """ + where_student
    else:
        sql = """
            SELECT COUNT(DISTINCT a.id) AS n
            FROM oop_learning.user_actions a
            LEFT JOIN oop_learning.chapter ch ON ch.id = a.chapter_id
            LEFT JOIN oop_learning.problem p ON p.id = a.problem_id
            WHERE COALESCE(ch.unit_id, p.unit_id) IN :ids
        """ + where_student
    params = {"ids": ids}
    if student_id is not None:
        params["student_id"] = student_id
    return query_one(sql, params, expand_ids=True)["n"]


@app.get("/")
def root():
    return {"system": "AI 智慧程式設計學習分析系統", "status": "running"}


@app.get("/api/health")
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"backend": "connected", "database": "connected"}
    except SQLAlchemyError:
        raise HTTPException(503, "資料庫連線失敗")


@app.get("/api/overview")
def overview():
    # 保留原本全資料庫統計 API。
    return query_one("""
        SELECT
            (SELECT COUNT(*) FROM oop_learning.unit) AS total_courses,
            (SELECT COUNT(DISTINCT st_id) FROM oop_learning.course) AS total_students,
            (SELECT COUNT(*) FROM oop_learning.course) AS total_enrollments,
            (SELECT COUNT(*) FROM oop_learning.problem) AS total_problems,
            (SELECT COUNT(*) FROM oop_learning.result) AS total_submissions,
            (SELECT COUNT(*) FROM oop_learning.user_actions) AS total_actions
    """)


@app.get("/api/courses")
def courses(oop_only: bool = False):
    sql = """
        SELECT u.id AS unit_id, u.name AS course_name,
               COUNT(DISTINCT c.st_id) AS student_count
        FROM oop_learning.unit u
        LEFT JOIN oop_learning.course c ON u.id = c.unit_id
    """
    params = {}
    if oop_only:
        sql += " WHERE u.id IN :ids"
        params["ids"] = OOP_UNIT_IDS
    sql += " GROUP BY u.id, u.name ORDER BY u.id"
    stmt = text(sql)
    if oop_only:
        stmt = stmt.bindparams(bindparam("ids", expanding=True))
    with engine.connect() as conn:
        return [dict(r) for r in conn.execute(stmt, params).mappings()]


@app.get("/api/dashboard")
def dashboard(unit_id: int | None = None):
    if unit_id is not None:
        check_course(unit_id)
    ids = OOP_UNIT_IDS if unit_id is None else [unit_id]
    result = query_one("""
        SELECT
          (SELECT COUNT(*) FROM oop_learning.unit WHERE id IN :ids) AS total_courses,
          (SELECT COUNT(DISTINCT st_id) FROM oop_learning.course WHERE unit_id IN :ids) AS total_students,
          (SELECT COUNT(*) FROM oop_learning.course WHERE unit_id IN :ids) AS total_enrollments,
          (SELECT COUNT(*) FROM oop_learning.problem WHERE unit_id IN :ids) AS total_problems,
          (SELECT COUNT(*) FROM oop_learning.result r
           JOIN oop_learning.problem p ON p.id = r.pid
           WHERE p.unit_id IN :ids) AS total_submissions
    """, {"ids": ids}, expand_ids=True)
    result["total_actions"] = action_count(ids)
    return result


@app.get("/api/courses/{unit_id}/students")
def students(unit_id: int):
    check_course(unit_id)
    with engine.connect() as conn:
        rows = conn.execute(text("""
            SELECT DISTINCT st_id AS student_id
            FROM oop_learning.course
            WHERE unit_id = :unit_id AND st_id IS NOT NULL
            ORDER BY st_id
        """), {"unit_id": unit_id}).mappings()
        return [dict(row) for row in rows]


@app.get("/api/courses/{unit_id}/students/{student_id}/overview")
def student_overview(unit_id: int, student_id: int):
    from backend.analytics import participation
    from backend.behavior import behavior
    part=participation(unit_id,student_id)["students"][0]
    return {"submissions":behavior("errors",unit_id,student_id)["summary"]["submissions"],
            "attempted_problems":part["attempted"],"total_problems":part["required"],
            "actions":behavior("habits",unit_id,student_id)["summary"]["action_records"]}
