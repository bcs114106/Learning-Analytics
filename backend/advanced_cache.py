import json, os
from sqlalchemy import text, bindparam
from backend.database import engine
from backend.analytics_cache import read_base, submission_rows
from backend.analytics import snapshot as analysis
from backend.behavior import snapshot as behavior
from backend.advanced import PATH
from backend.advanced_metrics import build_advanced, excerpt

def main():
    enrollments,required=read_base()
    pids=sorted({int(r["pid"]) for r in required})
    contents={}
    with engine.connect() as conn:
        columns=set(conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_schema='oop_learning' AND table_name='problem'")).scalars())
        field=next((c for c in ("content","description","question") if c in columns),None)
        if field:
            for start in range(0,len(pids),250):
                for r in conn.execute(text(f'SELECT id, "{field}" AS body FROM oop_learning.problem WHERE id IN :ids').bindparams(bindparam("ids",expanding=True)),{"ids":pids[start:start+250]}).mappings():
                    contents[int(r["id"])]=excerpt(r["body"])
        else: print("找不到題目敘述欄位；推薦仍提供題目名稱與原因")
    d=build_advanced(enrollments,required,submission_rows(pids),analysis(),behavior(),contents)
    PATH.parent.mkdir(parents=True,exist_ok=True)
    tmp=PATH.with_suffix(".tmp")
    with tmp.open("w",encoding="utf-8") as f:json.dump(d,f,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    os.replace(tmp,PATH)
    print("進階分析完成：",len(d["scopes"]),"個分析範圍")
if __name__=="__main__":main()
