from typing import Annotated

from fastapi import APIRouter, Depends, Query

from backend.dependencies import get_analytics
from backend.schemas.analytics import (Advanced, AnalyticsStatus, BehaviorStatus, Difficulty,
                                       Metadata, Participation, ResultPage)
from backend.schemas.behavior import Behavior
from backend.services.analytics import AnalyticsService

router = APIRouter(prefix="/api/analytics", tags=["學習分析"])
behavior_router = APIRouter(prefix="/api/behavior", tags=["學習行為分析"])
advanced_router = APIRouter(prefix="/api/advanced", tags=["進階分析"])
Service = Annotated[AnalyticsService, Depends(get_analytics)]


@router.get("/participation", response_model=Participation, response_model_exclude_unset=True)
def participation(service: Service, unit_id: int | None = None, student_id: int | None = None):
    return service.participation(unit_id, student_id)


@router.get("/difficulty", response_model=Difficulty, response_model_exclude_unset=True)
def difficulty(service: Service, unit_id: int | None = None):
    return service.difficulty(unit_id)


@router.get("/cache-status", response_model=AnalyticsStatus)
def cache_status(service: Service):
    return service.cache_status("analytics")


@router.get("/results/{unit_id}/{number}/{dataset}", response_model=Metadata | ResultPage)
def analysis_result(unit_id: int, number: int, dataset: str, service: Service,
                    offset: Annotated[int, Query(ge=0)] = 0,
                    limit: Annotated[int, Query(ge=1, le=1000)] = 100):
    return service.analysis_result(unit_id, number, dataset, offset, limit)


@behavior_router.get("/cache-status", response_model=BehaviorStatus)
def behavior_status(service: Service):
    return service.cache_status("behavior")


@behavior_router.get("/{feature}", response_model=Behavior, response_model_exclude_unset=True)
def behavior(feature: str, service: Service, unit_id: int | None = None, student_id: int | None = None):
    return service.behavior(feature, unit_id, student_id)


@advanced_router.get("/overview", response_model=Advanced)
def advanced(service: Service, unit_id: int | None = None, student_id: int | None = None):
    return service.advanced(unit_id, student_id)
