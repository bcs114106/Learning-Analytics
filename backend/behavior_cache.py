"""python -m backend.behavior_cache（沿用 v3.1 的分批讀取方式）"""
import json, os
from sqlalchemy import bindparam,text
from backend.database import engine
from backend.analytics_cache import read_base, submission_rows
from backend.behavior import BEHAVIOR_PATH
from backend.behavior_metrics import build_behavior
from backend.cache_metrics import OOP_UNIT_IDS


def read_deadlines():
    with engine.connect() as conn:
        stmt=text("""
            SELECT ch.unit_id,ch.id AS chapter_id,cp.reference_id AS pid,cp.end_time
            FROM oop_learning.chapter_problems cp
            JOIN oop_learning.chapter ch ON ch.id=cp.chap_id
            WHERE ch.unit_id IN :ids
        """).bindparams(bindparam("ids",expanding=True))
        return [dict(r) for r in conn.execute(stmt,{"ids":OOP_UNIT_IDS}).mappings()]


def read_actions():
    with engine.connect() as conn:
        cols=set(conn.execute(text("""
            SELECT column_name FROM information_schema.columns
            WHERE table_schema='oop_learning' AND table_name='user_actions'
        """)).scalars())
    unit_expr="COALESCE(NULLIF(a.unit_id,0),ch.unit_id,p.unit_id)" if "unit_id" in cols else "COALESCE(ch.unit_id,p.unit_id)"
    result_expr="a.result_id" if "result_id" in cols else "NULL"
    duration_expr="a.duration_ms" if "duration_ms" in cols else "NULL"
    if "result_id" not in cols:print("注意：user_actions 無 result_id，評測查看事件無法與提交配對。",flush=True)
    stmt=text(f"""
       SELECT {unit_expr} AS unit_id,a.user_id,a.action_type,a.created_at,
              {result_expr} AS result_id,{duration_expr} AS duration_ms
       FROM oop_learning.user_actions a
       LEFT JOIN oop_learning.chapter ch ON ch.id=a.chapter_id
       LEFT JOIN oop_learning.problem p ON p.id=a.problem_id
       WHERE {unit_expr} IN :ids
    """).bindparams(bindparam("ids",expanding=True))
    for start in range(0,len(OOP_UNIT_IDS),3):
        ids=OOP_UNIT_IDS[start:start+3]
        print(f"讀取操作紀錄：課程 {start+1}–{start+len(ids)}/{len(OOP_UNIT_IDS)}",flush=True)
        with engine.connect() as conn:
            conn.execute(text("SET LOCAL statement_timeout = '120s'"))
            for r in conn.execution_options(stream_results=True).execute(stmt,{"ids":ids}).mappings():
                yield dict(r)


def main():
    print("讀取課程／題目／期限設定...",flush=True)
    enroll, required=read_base()
    deadlines=read_deadlines()
    pids={int(r["pid"]) for r in required}
    if not enroll or not pids:raise RuntimeError("課程或納入題目為空")
    data=build_behavior(enroll,required,deadlines,submission_rows(pids),read_actions())
    BEHAVIOR_PATH.parent.mkdir(parents=True,exist_ok=True)
    temp=BEHAVIOR_PATH.with_suffix(".tmp")
    with temp.open("w",encoding="utf-8") as f:json.dump(data,f,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    os.replace(temp,BEHAVIOR_PATH)
    print("五項分析快取建立成功！")
    for feature in ("errors","habits","deadlines","feedback","progress"):
        print(feature, data["scopes"]["all"][feature]["summary"])
    print("資料路徑：",BEHAVIOR_PATH)

if __name__=="__main__":main()
