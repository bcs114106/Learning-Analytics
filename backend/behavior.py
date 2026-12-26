"""讀取第二批分析快取；不在 API 請求期間執行耗時分析。"""
import json
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter, HTTPException
from backend.cache_metrics import OOP_UNIT_IDS

router=APIRouter(prefix="/api/behavior", tags=["學習行為分析"])
BEHAVIOR_PATH=Path.home()/".learning_analytics"/"behavior_v4.json"
FEATURES={"errors","habits","deadlines","feedback","progress"}

@lru_cache(maxsize=2)
def read_cache(path,mtime):
    with open(path,encoding="utf-8") as f:data=json.load(f)
    if data.get("version")!=1:raise ValueError("快取版本錯誤")
    return data

def snapshot():
    try:return read_cache(str(BEHAVIOR_PATH),BEHAVIOR_PATH.stat().st_mtime_ns)
    except (OSError,ValueError):raise HTTPException(503,"請先執行 python -m backend.behavior_cache 建立行為分析快取")

@router.get("/cache-status")
def cache_status():
    d=snapshot()
    return {"ready":True,"generated_at":d["generated_at"],"features":sorted(FEATURES)}

@router.get("/{feature}")
def behavior(feature:str,unit_id:int|None=None,student_id:int|None=None):
    if feature not in FEATURES:raise HTTPException(404,"找不到分析功能")
    if unit_id is not None and unit_id not in OOP_UNIT_IDS:raise HTTPException(404,"找不到課程")
    if student_id is not None and unit_id is None:raise HTTPException(422,"請指定課程")
    key="all" if unit_id is None else "course:"+str(unit_id) if student_id is None else "student:"+str(unit_id)+":"+str(student_id)
    data=snapshot()["scopes"].get(key)
    if data is None:raise HTTPException(404,"找不到該修課紀錄")
    return data[feature]
