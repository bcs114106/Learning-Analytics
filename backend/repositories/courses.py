from sqlalchemy import Engine, bindparam, text

from backend.core.config import OOP_UNIT_IDS


class CourseRepository:
    def __init__(self, engine: Engine):
        self.engine = engine

    def ping(self):
        with self.engine.connect() as conn:
            conn.execute(text("SELECT 1"))

    def overview(self):
        statement = text("""
            SELECT
                (SELECT COUNT(*) FROM oop_learning.unit) AS total_courses,
                (SELECT COUNT(DISTINCT st_id) FROM oop_learning.course) AS total_students,
                (SELECT COUNT(*) FROM oop_learning.course) AS total_enrollments,
                (SELECT COUNT(*) FROM oop_learning.problem) AS total_problems,
                (SELECT COUNT(*) FROM oop_learning.result) AS total_submissions,
                (SELECT COUNT(*) FROM oop_learning.user_actions) AS total_actions
        """)
        with self.engine.connect() as conn:
            return dict(conn.execute(statement).mappings().one())

    def courses(self, oop_only: bool):
        sql = """
            SELECT u.id AS unit_id, u.name AS course_name,
                   COUNT(DISTINCT c.st_id) AS student_count
            FROM oop_learning.unit u
            LEFT JOIN oop_learning.course c ON u.id = c.unit_id
        """
        if oop_only:
            sql += " WHERE u.id IN :ids"
        stmt = text(sql + " GROUP BY u.id, u.name ORDER BY u.id")
        if oop_only:
            stmt = stmt.bindparams(bindparam("ids", expanding=True))
        with self.engine.connect() as conn:
            rows = conn.execute(stmt, {"ids": OOP_UNIT_IDS} if oop_only else {})
            return [dict(row) for row in rows.mappings()]

    def students(self, unit_id: int):
        stmt = text("""
            SELECT DISTINCT st_id AS student_id
            FROM oop_learning.course
            WHERE unit_id = :unit_id AND st_id IS NOT NULL
            ORDER BY st_id
        """)
        with self.engine.connect() as conn:
            rows = conn.execute(stmt, {"unit_id": unit_id})
            return [dict(row) for row in rows.mappings()]
