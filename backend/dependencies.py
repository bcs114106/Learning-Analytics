"""Composition shared by the HTTP application and offline export."""
from backend.core.database import get_engine
from backend.repositories.cache import CacheRepository
from backend.repositories.courses import CourseRepository
from backend.repositories.reference import ReferenceRepository
from backend.services.analytics import AnalyticsService
from backend.services.courses import CourseService


def get_analytics() -> AnalyticsService:
    return AnalyticsService(CacheRepository(), ReferenceRepository())


def get_courses() -> CourseService:
    return CourseService(CourseRepository(get_engine()))
