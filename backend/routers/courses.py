from typing import Annotated

from fastapi import APIRouter, Depends

from backend.dependencies import get_analytics, get_courses
from backend.schemas.courses import Course, Health, Root, Student, StudentOverview, Totals
from backend.services.analytics import AnalyticsService
from backend.services.courses import CourseService

router = APIRouter(tags=["系統與課程"])
Courses = Annotated[CourseService, Depends(get_courses)]
Analytics = Annotated[AnalyticsService, Depends(get_analytics)]


@router.get("/", response_model=Root)
def root():
    return {"system": "AI 智慧程式設計學習分析系統", "status": "running"}


@router.get("/api/health", response_model=Health)
def health(service: Courses):
    return service.health()


@router.get("/api/overview", response_model=Totals)
def overview(service: Courses):
    return service.overview()


@router.get("/api/courses", response_model=list[Course])
def courses(service: Courses, oop_only: bool = False):
    return service.courses(oop_only)


@router.get("/api/dashboard", response_model=Totals)
def dashboard(service: Analytics, unit_id: int | None = None):
    return service.dashboard(unit_id)


@router.get("/api/courses/{unit_id}/students", response_model=list[Student])
def students(unit_id: int, service: Courses):
    return service.students(unit_id)


@router.get("/api/courses/{unit_id}/students/{student_id}/overview", response_model=StudentOverview)
def student_overview(unit_id: int, student_id: int, service: Analytics):
    return service.student_overview(unit_id, student_id)
