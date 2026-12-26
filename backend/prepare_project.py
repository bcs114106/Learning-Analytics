"""One command to prepare all analyses and GitHub Pages data."""
import argparse, json, os, shutil
from pathlib import Path
from backend import analytics, behavior, advanced
from backend import analytics_cache, behavior_cache, advanced_cache
from backend.main import dashboard, courses
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/"frontend"/"public"/"data"

def export():
    a=analytics.snapshot(); b=behavior.snapshot(); v=advanced.snapshot()
    c=courses(oop_only=True)
    tmp=DEST.with_name("data_build")
    if tmp.exists(): shutil.rmtree(tmp)
    def write(path,data):
        p=tmp/path;p.parent.mkdir(parents=True,exist_ok=True)
        with p.open("w",encoding="utf-8") as f:json.dump(data,f,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    for u in [None,*analytics.OOP_UNIT_IDS]:
        key="all" if u is None else f"course:{u}"
        p=a["participation"]["all"] if u is None else a["participation"]["courses"][str(u)]
        d=a["difficulty"]["all"] if u is None else a["difficulty"]["courses"][str(u)]
        print("匯出課程：",key,flush=True)
        write("all.json" if u is None else f"course/{u}.json",{"dashboard":dashboard(u),"courses":c,"students":[{"student_id":r["student_id"]} for r in sorted(p["students"],key=lambda r:r["student_id"])] if u is not None else [],"participation":p,"difficulty":d,"behavior":b["scopes"][key],"advanced":v["scopes"][key],"generated_at":v["generated_at"]})
    for key,p in a["participation"]["students"].items():
        u,s=key.split(":"); k="student:"+key
        row=p["students"][0]; scope=b["scopes"][k]
        write(f"student/{u}/{s}.json",{"overview":{"submissions":scope["errors"]["summary"]["submissions"],"attempted_problems":row["attempted"],"total_problems":row["required"],"actions":scope["habits"]["summary"]["action_records"]},"participation":p,"behavior":scope,"advanced":v["scopes"][k],"generated_at":v["generated_at"]})
    if DEST.exists(): shutil.rmtree(DEST)
    os.replace(tmp,DEST)
    print(f"網站資料完成：{sum(1 for _ in DEST.rglob('*.json'))} 個 JSON 檔")
def main():
    parser=argparse.ArgumentParser();parser.add_argument("--refresh",action="store_true");args=parser.parse_args()
    changed=args.refresh
    for name,mod,build in [("課程分析",analytics,analytics_cache),("行為分析",behavior,behavior_cache),("進階分析",advanced,advanced_cache)]:
        try:
            if changed:raise ValueError()
            mod.snapshot();print(name+"：使用既有快取")
        except Exception:
            print(name+"：開始計算",flush=True);build.main();changed=True
    export()
if __name__=="__main__":main()
