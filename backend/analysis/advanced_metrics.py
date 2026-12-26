"""Advanced learning analysis, deterministic and independent of HTTP."""
from collections import defaultdict
from datetime import datetime, timezone
from html.parser import HTMLParser
from backend.core.config import OOP_UNIT_IDS, CACHE_VERSION
from backend.analysis.cache_metrics import outcome, pct
import numpy as np
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from threadpoolctl import threadpool_limits

FEATURES = ["attempt_rate", "completion_rate", "avg_attempts", "error_rate", "active_days"]
DEFAULTS = {"completion":40, "error":50, "active":3, "repeat":3}
class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts=[]
    def handle_data(self, value): self.parts.append(value)
def excerpt(value):
    try:
        p=Text(); p.feed(str(value or ""))
        return " ".join(" ".join(p.parts).split())[:1200]
    except Exception: return ""

def diagnosis(r, limits=DEFAULTS):
    flags=[]
    if not r["required"]: return flags
    if not r["attempted"]: flags.append("尚無作答紀錄")
    else:
        if r["completion_rate"] < limits["completion"]: flags.append("完成率偏低")
        if r["judged"] >= 5 and r["error_rate"] >= limits["error"]: flags.append("錯誤率偏高")
        if r["active_days"] <= limits["active"]: flags.append("活躍天數偏少")
        if r["repeat_problems"] >= limits["repeat"]: flags.append("多題反覆失敗")
    if r["overdue"]: flags.append("存在逾期未提交題目")
    return flags

def cluster(rows):
    eligible=[r for r in rows if r["attempted"] and r["judged"] and all(r[k] is not None for k in FEATURES)]
    assignments=[{"unit_id":r["unit_id"],"student_id":r["student_id"],"group":"尚無作答" if not r["attempted"] else "評測資料不足"} for r in rows if r not in eligible]
    result={"features":FEATURES,"sample_count":len(eligible),"candidates":[],"groups":[],"assignments":assignments,"selected_k":None}
    if len(eligible)<3:
        assignments.extend({"unit_id":r["unit_id"],"student_id":r["student_id"],"group":"樣本不足"} for r in eligible)
        return result
    x=StandardScaler().fit_transform([[r[k] for k in FEATURES] for r in eligible])
    limit=min(6,len(eligible)-1,len(np.unique(x,axis=0)))
    best=None
    with threadpool_limits(limits=1):
        for k in range(1,limit+1):
            model=KMeans(n_clusters=k,random_state=42,n_init=10).fit(x)
            score=float(silhouette_score(x,model.labels_)) if 1<len(set(model.labels_))<len(x) else None
            result["candidates"].append({"k":k,"inertia":round(float(model.inertia_),3),"silhouette":round(score,4) if score is not None else None})
            if score is not None and (best is None or score>best[0]): best=(score,model)
    if best is None:
        assignments.extend({"unit_id":r["unit_id"],"student_id":r["student_id"],"group":"樣本差異不足"} for r in eligible)
        return result
    labels=best[1].labels_
    order=sorted(set(labels),key=lambda label:-np.mean([r["completion_rate"] for r,l in zip(eligible,labels) if l==label]))
    names={label:f"群組 {i+1}" for i,label in enumerate(order)}
    result["selected_k"]=len(order)
    for lab in order:
        members=[r for r,l in zip(eligible,labels) if l==lab]
        result["groups"].append({"group":names[lab],"count":len(members),**{k:round(float(np.mean([r[k] for r in members])),2) for k in FEATURES}})
    assignments.extend({"unit_id":r["unit_id"],"student_id":r["student_id"],"group":names[l]} for r,l in zip(eligible,labels))
    return result

def build_advanced(enrollments,required,submissions,analysis,behavior,contents):
    names={(int(r["unit_id"]),int(r["student_id"])):r.get("course_name") for r in enrollments}
    problems=defaultdict(dict); owner={}
    for r in required:
        u,p=int(r["unit_id"]),int(r["pid"]); owner[p]=u
        problems[u].setdefault(p,{"pid":p,"problem_name":r.get("problem_name"),"chapter":r.get("chapter_name"),"chapter_id":int(r["chapter_id"])})
    pairs=defaultdict(lambda:[0,0,0,False])
    for r in submissions:
        p=int(r["pid"]); u=owner.get(p); s=r["st_id"]
        if s is None or (u,int(s)) not in names: continue
        a=pairs[u,int(s),p]; a[0]+=1
        state=outcome(r["status"]); a[1]+=state!="unknown"; a[2]+=state=="failed"; a[3]|=state=="passed"
    data={}; rows=[]; by_unit=defaultdict(list); dmap={}
    for u in OOP_UNIT_IDS:
        dmap[u]={r["pid"]:r for r in analysis["difficulty"]["courses"][str(u)]["problems"]}
    def rec_problem(u,p):
        return {**problems[u][p],"unit_id":u,"pass_rate":dmap[u][p]["pass_rate"],"assessed":dmap[u][p]["assessed"],"excerpt":contents.get(p,"")}
    for (u,s),name in sorted(names.items()):
        key=f"{u}:{s}"; a=analysis["participation"]["students"][key]; scope=behavior["scopes"]["student:"+key]
        base=a["students"][0]; e=scope["errors"]["summary"]; h=scope["habits"]["summary"]; d=scope["deadlines"]["summary"]
        solved={p:v for p in problems[u] if (v:=pairs.get((u,s,p))) is not None}
        row={**base,"attempt_rate":pct(base["attempted"],base["required"]),"avg_attempts":round(sum(v[0] for v in solved.values())/len(solved),2) if solved else 0,
             "judged":e["judged"],"error_rate":e["error_rate"],"active_days":h["average_active_days"] or 0,"repeat_problems":sum(v[2]>=3 and not v[3] for v in solved.values()),"overdue":d["overdue"]}
        rows.append(row); by_unit[u].append(row)
        chapter_rates={r["chapter_id"]:r["completion_rate"] for r in a["chapters"]}
        candidates=[]
        for p in problems[u]:
            v=solved.get(p,[0,0,0,False])
            if v[3]: continue
            pr=dmap[u][p]; weak=chapter_rates.get(problems[u][p]["chapter_id"])
            priority=(0 if v[2]>=3 else 1 if v[0] else 2, weak if weak is not None else 100, -(pr["pass_rate"] if pr["pass_rate"] is not None and pr["assessed"]>=5 else -1), p)
            reason="曾多次失敗，建議先修正" if v[2]>=3 else "曾作答但未通過，建議重試" if v[0] else "尚未作答，優先練習完成率較低章節"
            candidates.append((priority,p,v,reason))
        rec=[{**rec_problem(u,p),"attempts":v[0],"failures":v[2],"reason":reason} for _,p,v,reason in sorted(candidates)[:10]]
        data["student:"+key]={"features":[row],"diagnoses":[{**row,"flags":diagnosis(row)}],"recommendations":rec}
    for u, rs in [(None,rows),*((u,by_unit[u]) for u in OOP_UNIT_IDS)]:
        key="all" if u is None else f"course:{u}"
        scope_cluster=cluster(rs)
        candidates=[(r["pass_rate"],uid,r["pid"]) for uid in (OOP_UNIT_IDS if u is None else [u]) for r in dmap[uid].values() if r["assessed"]>=5 and r["pass_rate"] is not None]
        rec=[{**rec_problem(uid,p),"reason":"至少五名學生有明確評測，期間通過率相對較低，建議檢視題意及教學範例"} for _,uid,p in sorted(candidates)[:10]]
        data[key]={"features":rs,"clustering":scope_cluster,"diagnoses":[{**r,"flags":diagnosis(r)} for r in rs],"recommendations":rec}
        if u is not None:
            groups={ (r["unit_id"],r["student_id"]):r["group"] for r in scope_cluster["assignments"]}
            for r in rs:
                s=r["student_id"]; group=groups[u,s]
                data[f"student:{u}:{s}"]["clustering"]={**{k:v for k,v in scope_cluster.items() if k!="assignments"},"assignments":[{"unit_id":u,"student_id":s,"group":group}],"personal_group":group}
    return {"version":CACHE_VERSION,"generated_at":datetime.now(timezone.utc).isoformat(),"scopes":data}
