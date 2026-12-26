from backend.core.config import OOP_UNIT_IDS
from backend.core.errors import NotFound
from backend.repositories.courses import CourseRepository


def validate_course(unit_id):
    if unit_id is not None and unit_id not in OOP_UNIT_IDS:
        raise NotFound("找不到指定的 OOP 課程")


class CourseService:
    def __init__(self, repository: CourseRepository):
        self.repository = repository

    def health(self):
        self.repository.ping()
        return {"backend": "connected", "database": "connected"}

    def overview(self):
        return self.repository.overview()

    def courses(self, oop_only=False):
        return self.repository.courses(oop_only)

    def students(self, unit_id):
        validate_course(unit_id)
        return self.repository.students(unit_id)
