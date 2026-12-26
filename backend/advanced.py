import json
from functools import lru_cache
from pathlib import Path
from fastapi import APIRouter, HTTPException
router=APIRouter(prefix="/api/advanced",tags=["進階分析"])
PATH=Path.home()/".learning_analytics"/"advanced_v5.json"
@lru_cache(maxsize=2)
def read(path,mtime):
    with open(path,encoding="utf-8") as f: d=json.load(f)
    if d.get("version")!=1: raise ValueError("version")
    return d
def snapshot():
    try: return read(str(PATH),PATH.stat().st_mtime_ns)
    except (OSError,ValueError): raise HTTPException(503,"請先執行 python -m backend.prepare_project")
@router.get("/overview")
def overview(unit_id:int|None=None,student_id:int|None=None):
    if student_id is not None and unit_id is None: raise HTTPException(422,"請指定課程")
    key="all" if unit_id is None else f"course:{unit_id}" if student_id is None else f"student:{unit_id}:{student_id}"
    scope=snapshot()["scopes"].get(key)
    if scope is None: raise HTTPException(404,"找不到分析資料")
    return scope
