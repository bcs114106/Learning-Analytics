"""第二批分析：錯誤、習慣、期限、回饋與每週進展。
純 Python 計算；輸入僅包含實際分析所需的資料欄位。
"""
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from statistics import median, quantiles
from backend.cache_metrics import OOP_UNIT_IDS, outcome, pct

TZ = timezone(timedelta(hours=8))
CATEGORIES = ["全部通過", "編譯錯誤", "部分案例未通過", "執行錯誤", "執行逾時", "結構／類別錯誤", "其他失敗", "未判定"]
FAIL = set(CATEGORIES[1:-1])


def dt(value):
    if value is None or value == "":
        return None
    try:
        if isinstance(value, datetime):
            d = value
        else:
            d = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
        return d.replace(tzinfo=TZ) if d.tzinfo is None else d.astimezone(TZ)
    except (ValueError, OverflowError, TypeError):
        return None


def epoch(value):
    try:
        sec = int(value)
        if sec < 946684800 or sec >= 2147483647:
            return None
        return datetime.fromtimestamp(sec, TZ)
    except (ValueError, OverflowError, TypeError):
        return None


def category(status):
    result = outcome(status)
    if result == "passed":
        return CATEGORIES[0]
    if result != "failed":
        return CATEGORIES[-1]
    s = str(status or "").lower()
    if "compiler_error" in s or "javac" in s: return CATEGORIES[1]
    if "class_defination" in s or "class_name" in s or "structure_test" in s or "target_class" in s: return CATEGORIES[5]
    if "timeout" in s or "time_out" in s: return CATEGORIES[4]
    if "runtime" in s or "some_case_have" in s: return CATEGORIES[3]
    if "not_pass" in s: return CATEGORIES[2]
    return CATEGORIES[6]


def week(d):
    return (d.date() - timedelta(days=d.weekday())).isoformat()


def stamp(d):
    return d.isoformat() if d else None


def build_behavior(enrollments, required, deadlines, submissions, actions):
    names = {(int(r["unit_id"]), int(r["student_id"])): r.get("course_name") for r in enrollments}
    eligible = {(int(r["unit_id"]), int(r["chapter_id"]), int(r["pid"])) for r in required}
    pids = defaultdict(set)
    p_title = {}
    p_unit = {}
    for r in required:
        u, p = int(r["unit_id"]), int(r["pid"])
        pids[u].add(p); p_unit[p] = u; p_title[p] = r.get("problem_name")
    deadline_candidates = defaultdict(set)
    for r in deadlines:
        key = (int(r["unit_id"]), int(r["chapter_id"]), int(r["pid"]))
        if key in eligible:
            d = epoch(r["end_time"])
            if d: deadline_candidates[key[0],key[2]].add(d)
    due = {key: next(iter(vals)) for key, vals in deadline_candidates.items() if len(vals)==1}

    pairs = defaultdict(lambda: defaultdict(list))
    act = defaultdict(list)
    cutoff = {}
    for r in submissions:
        p = int(r["pid"])
        u = p_unit.get(p)
        if u is None or r["st_id"] is None: continue
        k = (u, int(r["st_id"]))
        if k not in names: continue
        at = dt(r.get("upload_time"))
        count = r.get("upload_count")
        order = int(count) if count not in (None,"") else 10**12
        pairs[k][p].append((order, at, int(r["id"]), category(r.get("status"))))
        if at and (u not in cutoff or at>cutoff[u]): cutoff[u]=at
    for r in actions:
        if r.get("unit_id") is None or r.get("user_id") is None: continue
        k=(int(r["unit_id"]), int(r["user_id"]))
        if k not in names: continue
        at=dt(r.get("created_at"))
        if not at: continue
        result_id=r.get("result_id")
        try: result_id=int(result_id) if result_id not in (None,"") else None
        except (TypeError,ValueError): result_id=None
        try: duration=float(r.get("duration_ms") or 0)
        except (TypeError,ValueError): duration=0
        act[k].append((at, str(r.get("action_type") or ""),result_id,max(0,duration)))
        if k[0] not in cutoff or at>cutoff[k[0]]:cutoff[k[0]]=at
    for groups in pairs.values():
        for records in groups.values():
            records.sort(key=lambda r:(r[0],r[1] or datetime.max.replace(tzinfo=TZ),r[2]))
    by_unit=defaultdict(list)
    for k in names:by_unit[k[0]].append(k)

    def analyze(keys, individual=False):
        counts=Counter(); transitions=Counter(); repair_opportunities=0; repeat_pairs=0
        timeline=[]
        heat=[[0]*24 for _ in range(7)]
        date_counts=Counter(); student_activity=[]; editing_minutes=0; edit_records=0; actions_total=0
        weeks=defaultdict(lambda:{"submissions":0,"failed":0,"assessed":0,"new_passed":0})
        views=Counter(); feedback_groups={"viewed":{"n":0,"passed":0,"intervals":[]},"not_observed":{"n":0,"passed":0,"intervals":[]}}
        feedback_timeline=[]
        deadline_count=Counter(); deadline_buckets=Counter(); deadline_rows=[]; overdue_students=[]
        for k in keys:
            u,sid=k; student_days=set(); student_dates=Counter(); my_actions=act[k]
            actions_total+=len(my_actions)
            viewed=defaultdict(list)
            for at,kind,rid,duration in my_actions:
                student_days.add(at.date())
                if kind=="viewGradingLog":
                    views["logged"]+=1
                    if rid is not None: viewed[rid].append(at); views["linked"]+=1
                if kind=="endCodeEditing" and 0<duration<=86400000:
                    edit_records+=1; editing_minutes+=duration/60000
            overdue=0
            for p,records in pairs[k].items():
                previous=None; has_repeat=False; first_dated_pass=None
                for order,at,rid,cat in records:
                    counts[cat]+=1
                    if at:
                        day=at.date().isoformat(); student_days.add(at.date());student_dates[day]+=1;date_counts[day]+=1
                        heat[at.weekday()][at.hour]+=1
                        w=weeks[week(at)];w["submissions"]+=1
                        if cat!=CATEGORIES[-1]:w["assessed"]+=1
                        if cat in FAIL:w["failed"]+=1
                        if cat==CATEGORIES[0] and (first_dated_pass is None or at<first_dated_pass):first_dated_pass=at
                        if individual:timeline.append({"time":stamp(at),"problem":p_title[p],"attempt":order if order<10**12 else None,"category":cat})
                    if previous:
                        _,prev_at,prev_rid,prev_cat=previous
                        if cat!=CATEGORIES[-1] and prev_cat!=CATEGORIES[-1]:
                            transitions[prev_cat,cat]+=1
                            if prev_cat in FAIL:
                                repair_opportunities+=1
                                if cat in FAIL: has_repeat=True
                                # 只比較具操作紀錄、前次失敗、下次有明確評測且時間順序有效的配對
                                if my_actions and prev_at and at and at>prev_at:
                                    seen=any(prev_at<=v<at for v in viewed.get(prev_rid,[]))
                                    group="viewed" if seen else "not_observed"
                                    g=feedback_groups[group]; g["n"]+=1;g["passed"]+=int(cat==CATEGORIES[0])
                                    minutes=(at-prev_at).total_seconds()/60
                                    g["intervals"].append(minutes)
                                    if individual:feedback_timeline.append({"problem":p_title[p],"previous":stamp(prev_at),"next":stamp(at),"viewed":seen,"next_category":cat,"minutes":round(minutes,1)})
                    previous=(order,at,rid,cat)
                if first_dated_pass: weeks[week(first_dated_pass)]["new_passed"]+=1
                repeat_pairs+=int(has_repeat)
            for p in pids[u]:
                deadline=due.get((u,p))
                if deadline is None:continue
                deadline_count["eligible"]+=1
                records=pairs[k].get(p,[])
                dates=[r[1] for r in records if r[1]]
                first=min(dates) if dates else None
                first_pass=min((r[1] for r in records if r[1] and r[3]==CATEGORIES[0]),default=None)
                if first:
                    status="on_time" if first<=deadline else "late"
                    delta=(deadline-first).total_seconds()/3600
                    bucket="逾期" if delta<0 else "24 小時內" if delta<=24 else "1–7 天前" if delta<=168 else "7 天以上"
                    deadline_buckets[bucket]+=1
                elif records:status="unknown_time"
                elif u in cutoff and deadline<=cutoff[u]:status="overdue";overdue+=1
                else:status="not_due_or_unknown"
                deadline_count[status]+=1
                if first_pass and first_pass<=deadline:deadline_count["timely_pass"]+=1
                if individual:deadline_rows.append({"problem":p_title[p],"deadline":stamp(deadline),"first_submission":stamp(first),"status":status,"timely_pass":bool(first_pass and first_pass<=deadline)})
            if overdue:overdue_students.append({"student_id":sid,"unit_id":u,"course_name":names[k],"overdue":overdue})
            sum_sub=sum(student_dates.values())
            student_activity.append({"student_id":sid,"unit_id":u,"course_name":names[k],"active_days":len(student_days),"submissions":sum_sub,
                                     "peak_day_share":pct(max(student_dates.values(),default=0),sum_sub)})
        n=sum(counts.values()); judged=n-counts[CATEGORIES[-1]]; failed=sum(counts[c] for c in FAIL)
        repair=sum(v for (a,b),v in transitions.items() if a in FAIL and b==CATEGORIES[0])
        vals=[r["active_days"] for r in student_activity]
        if len(vals)>=4:
            q1,_,q3=quantiles(vals,n=4,method="inclusive");lo=q1-1.5*(q3-q1);hi=q3+1.5*(q3-q1)
        else:lo=hi=None
        for r in student_activity:
            r["iqr_flag"]="偏低" if lo is not None and r["active_days"]<lo else "偏高" if hi is not None and r["active_days"]>hi else "範圍內" if lo is not None else "樣本不足"
        cumulative=0; weekly=[]
        for w, row in sorted(weeks.items()):
            cumulative+=row["new_passed"]
            weekly.append({"week":w,**row,"cumulative_passed":cumulative,"error_rate":pct(row["failed"],row["assessed"])})
        fg=[]
        for key,g in feedback_groups.items():
            fg.append({"group":key,"pairs":g["n"],"next_passed":g["passed"],"next_pass_rate":pct(g["passed"],g["n"]),
                       "median_minutes":round(median(g["intervals"]),1) if g["intervals"] else None})
        return {
            "errors":{"summary":{"submissions":n,"judged":judged,"failed":failed,"error_rate":pct(failed,judged),
                         "repair_pairs":repair,"failure_next_pairs":repair_opportunities,"repair_rate":pct(repair,repair_opportunities),
                         "repeat_failure_pairs":repeat_pairs},
                      "categories":[{"name":c,"count":counts[c]} for c in CATEGORIES],
                      "transitions":[{"from":a,"to":b,"count":v} for (a,b),v in sorted(transitions.items())],
                      "timeline":sorted(timeline,key=lambda r:r["time"],reverse=True)[:80]},
            "habits":{"summary":{"enrollments":len(keys),"active_enrollments":sum(r["active_days"]>0 for r in student_activity),
                        "average_active_days":round(sum(vals)/len(vals),1) if vals else None,
                        "dated_submissions":sum(date_counts.values()),"action_records":actions_total,
                        "editing_minutes":round(editing_minutes,1),"editing_records":edit_records,
                        "peak_day_share":pct(max(date_counts.values(),default=0),sum(date_counts.values()))},
                      "heatmap":heat,"daily":[{"date":d,"count":c} for d,c in sorted(date_counts.items())],
                      "students":sorted(student_activity,key=lambda r:r["active_days"]),"iqr":{"lower":lo,"upper":hi}},
            "deadlines":{"summary":{**{k:deadline_count[k] for k in ("eligible","on_time","late","overdue","not_due_or_unknown","unknown_time","timely_pass")},
                                "on_time_rate":pct(deadline_count["on_time"],deadline_count["on_time"]+deadline_count["late"])},
                         "buckets":[{"name":b,"count":deadline_buckets[b]} for b in ("7 天以上","1–7 天前","24 小時內","逾期")],
                         "overdue_students":sorted(overdue_students,key=lambda r:-r["overdue"]),
                         "rows":sorted(deadline_rows,key=lambda r:r["deadline"]),
                         "cutoff_by_course":[{"unit_id":u,"cutoff":stamp(cutoff.get(u))} for u in sorted({k[0] for k in keys})]},
            "feedback":{"summary":{"view_events":views["logged"],"linked_events":views["linked"],
                                   "eligible_pairs":sum(g["pairs"] for g in fg),
                                   "covered_enrollments":sum(bool(act[k]) for k in keys)},
                        "groups":fg,"timeline":sorted(feedback_timeline,key=lambda r:r["next"],reverse=True)[:60]},
            "progress":{"summary":{"weeks":len(weekly),"dated_submissions":sum(r["submissions"] for r in weekly),
                                  "dated_passed_pairs":cumulative,
                                  "latest_week":weekly[-1]["week"] if weekly else None,
                                  "latest_new_passed":weekly[-1]["new_passed"] if weekly else None,
                                  "previous_new_passed":weekly[-2]["new_passed"] if len(weekly)>1 else None},
                        "weeks":weekly},
        }
    data={"all":analyze(list(names))}
    for u in OOP_UNIT_IDS:
        data["course:"+str(u)]=analyze(by_unit[u])
    for k in names:
        data["student:"+str(k[0])+":"+str(k[1])]=analyze([k],True)
    return {"version":1,"generated_at":datetime.now(timezone.utc).isoformat(),"scopes":data}
