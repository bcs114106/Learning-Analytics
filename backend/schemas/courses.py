from pydantic import BaseModel


class Root(BaseModel):
    system: str
    status: str


class Health(BaseModel):
    backend: str
    database: str


class Totals(BaseModel):
    total_courses: int
    total_students: int
    total_enrollments: int
    total_problems: int
    total_submissions: int
    total_actions: int


class Course(BaseModel):
    unit_id: int
    course_name: str | None
    student_count: int


class Student(BaseModel):
    student_id: int


class StudentOverview(BaseModel):
    submissions: int
    attempted_problems: int
    total_problems: int
    actions: int
