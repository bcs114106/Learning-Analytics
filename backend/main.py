"""FastAPI application entry point."""
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from backend.core.errors import ApplicationError, InvalidScope, NotFound, Unavailable
from backend.routers import analytics, courses

app = FastAPI(
    title="AI 智慧程式設計學習分析系統",
    version="1.4.0",
)


@app.exception_handler(ApplicationError)
async def application_error(request: Request, exc: ApplicationError):
    status = {InvalidScope: 422, NotFound: 404, Unavailable: 503}
    return JSONResponse({"detail": str(exc)}, status_code=status.get(type(exc), 500))


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, exc: SQLAlchemyError):
    return JSONResponse({"detail": "資料庫連線或查詢失敗"}, status_code=503)


app.include_router(courses.router)
app.include_router(analytics.router)
app.include_router(analytics.behavior_router)
app.include_router(analytics.advanced_router)
