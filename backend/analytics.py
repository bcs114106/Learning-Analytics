"""快取分析 API：每次瀏覽僅讀取已計算資料，不在 HTTP 請求內重跑 SQL 分析。"""
import json
import os
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter, HTTPException
from backend.cache_metrics import OOP_UNIT_IDS

router = APIRouter(prefix="/api/analytics", tags=["學習分析"])
# 真實學生分析資料預設存於使用者家目錄，避免意外上傳到 GitHub。
CACHE_PATH = Path(os.environ.get(
    "LEARNING_ANALYTICS_CACHE",
    str(Path.home() / ".learning_analytics" / "analysis_v3.json")
))


@lru_cache(maxsize=2)
def _read_snapshot(path, mtime):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if data.get("version") != 1:
        raise ValueError("分析快取版本不相容")
    return data


def snapshot():
    try:
        return _read_snapshot(str(CACHE_PATH), CACHE_PATH.stat().st_mtime_ns)
    except (OSError, ValueError, KeyError):
        raise HTTPException(
            503, "分析結果尚未建立，請先於專案根目錄執行 python -m backend.analytics_cache"
        )


def validate_course(unit_id):
    if unit_id is not None and unit_id not in OOP_UNIT_IDS:
        raise HTTPException(404, "找不到指定的 OOP 課程")


@router.get("/participation")
def participation(unit_id: int | None = None, student_id: int | None = None):
    validate_course(unit_id)
    if student_id is not None and unit_id is None:
        raise HTTPException(422, "個人分析須指定課程")
    data = snapshot()["participation"]
    if student_id is not None:
        key = str(unit_id) + ":" + str(student_id)
        if key not in data["students"]:
            raise HTTPException(404, "找不到該課程的修課紀錄")
        return data["students"][key]
    return data["all"] if unit_id is None else data["courses"][str(unit_id)]


@router.get("/difficulty")
def difficulty(unit_id: int | None = None):
    validate_course(unit_id)
    data = snapshot()["difficulty"]
    return data["all"] if unit_id is None else data["courses"][str(unit_id)]


@router.get("/cache-status")
def cache_status():
    data = snapshot()
    return {"ready": True, "generated_at": data["generated_at"],
            "enrollments": data["participation"]["all"]["summary"]["enrollments"],
            "problem_count": data["difficulty"]["all"]["summary"]["problem_count"]}
