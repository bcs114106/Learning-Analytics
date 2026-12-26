"""Project canonical 03–07 tables into the existing dashboard contracts."""
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
from importlib import import_module
from statistics import median, quantiles

from backend.core.config import OOP_UNIT_IDS, CACHE_VERSION
from backend.analysis.cache_metrics import outcome, functional_pass, pct

deadlines = import_module("data_analysis.analysis.05_assignment_deadlines")
feedback = import_module("data_analysis.analysis.06_feedback_usage")
progress = import_module("data_analysis.analysis.07_learning_progress")

CATEGORIES = ["全部通過", "編譯錯誤", "部分案例未通過", "執行錯誤", "執行逾時", "功能通過，整體待確認", "未判定"]
FIRST = {deadlines.FIRST_BEFORE: "before_start", deadlines.FIRST_WITHIN: "on_time",
         deadlines.FIRST_AFTER: "late", deadlines.FIRST_MISSING: "unknown_time",
         deadlines.FIRST_INVALID: "invalid_window"}


def category(status):
    if outcome(status) == "passed":
        return CATEGORIES[0]
    if outcome(status) == "failed":
        if status == "Compiler_Error":
            return CATEGORIES[1]
        if status == "Some_Case_Not_Pass":
            return CATEGORIES[2]
        return CATEGORIES[4 if status.startswith("Timeout") else 3]
    return CATEGORIES[5 if functional_pass(status) else 6]


def grouped(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[row["st_id"]].append(row)
    return groups


def people(unit, names, actions, table):
    """Read one course at a time, retaining only the columns needed across courses."""
    timeline = grouped(table(unit, 3, "timeline"))
    same = grouped(table(unit, 3, "same_error_runs"))
    runs = grouped(table(unit, 3, "failure_runs"))
    recovery = grouped(table(unit, 3, "first_failure_details"))
    pairs = grouped(table(unit, 5, "pair_details"))
    assignments = table(unit, 5, "assignments")
    cutoff = table(unit, 5, "summary")[0]["reference_observation_time"]
    intervals = grouped(table(unit, 6, "eligible_intervals"))
    verified = {r["st_id"]:r["verified_feedback_event_count"] for r in table(unit, 6, "students")}
    weeks = grouped(table(unit, 7, "student_weekly"))
    periods = grouped(table(unit, 7, "student_period_comparison"))
    for student in table(unit, 4, "students"):
        sid = student["st_id"]
        identity = dict(unit_id=unit, student_id=sid, course_name=names[unit, sid])
        counts = Counter()
        transitions = Counter()
        recent, retry = [], []
        heat, dates, buckets = Counter(), Counter(), Counter()
        by_id = {r["assignment_id"]:r for r in assignments}
        for r in timeline[sid]:
            cat = category(r["status"])
            counts[cat] += 1
            if r["submission_order"] > 1:
                transitions[category(r["previous_status"]), cat] += 1
            at = datetime.fromisoformat(r["upload_time"]) if r["upload_time"] else None
            if at:
                heat[at.weekday(), at.hour] += 1
                dates[at.date().isoformat()] += 1
                recent.append(dict(time=r["upload_time"], problem=r["problem_title"],
                                   attempt=r["submission_order"], category=cat))
            a = by_id[r["assignment_id"]]
            valid = a["valid_reference_window"]
            start = datetime.fromisoformat(a["reference_start_time"]) if valid else None
            end = datetime.fromisoformat(a["reference_end_time"]) if valid else None
            buckets[deadlines.submission_bucket(at, start, end, valid)] += 1

        err = Counter(first_failed_pairs=len(recovery[sid]),
                      repair_pairs=sum(r["first_confirmed_pass_order"] is not None for r in recovery[sid]),
                      functional_repair_pairs=sum(r["first_functional_pass_order"] is not None for r in recovery[sid]),
                      same_error_runs=sum(r["run_length"] >= 2 for r in same[sid]), failure_runs=len(runs[sid]),
                      repeat_failure_pairs=len({r["assignment_id"] for r in runs[sid] if r["failure_run_length"] >= 2}),
                      repeat_same_error_pairs=len({r["assignment_id"] for r in same[sid] if r["run_length"] >= 2}))
        due = Counter()
        rows = []
        tried = {r["assignment_id"]:r for r in pairs[sid]}
        for pid, a in by_id.items():
            pair = tried.get(pid)
            if pair:
                status = FIRST[pair["first_submission_category"]]
            elif not a["valid_reference_window"]:
                status = "invalid_window"
            else:
                status = "overdue" if a["deadline_reached_by_reference_observation"] else "not_due_or_unknown"
            due[status] += 1
            due["eligible"] += int(a["valid_reference_window"])
            due["timely_pass"] += int(bool(pair and pair["confirmed_pass_in_window"]))
            due["functional_timely_pass"] += int(bool(pair and pair["functional_pass_in_window"]))
            rows.append(dict(problem=a["problem_title"], deadline=a["reference_end_time"],
                             first_submission=pair and pair["first_submission_time"], status=status,
                             timely_pass=bool(pair and pair["confirmed_pass_in_window"])))
        groups = defaultdict(list)
        for r in intervals[sid]:
            seen = r["feedback_group"] == feedback.GROUP_VIEWED
            minutes = r["retry_interval_seconds"] / 60
            groups["viewed" if seen else "not_observed"].append(
                (minutes, r["next_status"] == "All_Pass", r["next_functional_pass"]))
            retry.append(dict(problem=by_id[r["assignment_id"]]["problem_title"],
                              previous=r["current_submission_time"], next=r["next_submission_time"],
                              viewed=seen, next_category=category(r["next_status"]), minutes=round(minutes, 2)))
        yield dict(identity=identity, counts=counts, transitions=transitions, err=err,
                   recent=sorted(recent, key=lambda r:r["time"], reverse=True)[:80],
                   retry=sorted(retry, key=lambda r:r["next"], reverse=True)[:60],
                   dates=dates, heat=heat, student=student, actions=actions[unit,sid],
                   due=due, buckets=buckets, rows=rows, cutoff=cutoff, groups=groups,
                   verified=verified[sid], weeks=weeks[sid], periods=periods[sid])


def weekly_summary(items):
    by_week = defaultdict(Counter)
    for person in items:
        for r in person["weeks"]:
            row = by_week[r["week_start"][:10]]
            for k in ("submission_count", "known_failure_submission_count", "confirmed_pass_submission_count",
                      "new_confirmed_pass_pairs", "new_functional_pass_pairs"):
                row[k] += r[k]
    weeks = []
    cumulative = functional = 0
    if by_week:
        date = datetime.fromisoformat(min(by_week))
        last = datetime.fromisoformat(max(by_week))
        while date <= last:
            key = date.date().isoformat()
            r = by_week[key]
            n, failed = r["submission_count"], r["known_failure_submission_count"]
            judged = failed + r["confirmed_pass_submission_count"]
            cumulative += r["new_confirmed_pass_pairs"]
            functional += r["new_functional_pass_pairs"]
            weeks.append(dict(week=key, submissions=n, failed=failed, assessed=judged,
                              new_passed=r["new_confirmed_pass_pairs"], cumulative_passed=cumulative,
                              new_functional_passed=r["new_functional_pass_pairs"],
                              cumulative_functional_passed=functional,
                              error_rate=progress.percentage(failed,n) if n else None,
                              pass_rate=progress.percentage(judged-failed,n) if n else None,
                              review_rate=progress.percentage(n-judged,n) if n else None))
            date += timedelta(days=7)
    return dict(weeks=weeks, summary=dict(weeks=len(weeks), dated_passed_pairs=cumulative,
                dated_submissions=sum(w["submissions"] for w in weeks),
                latest_week=weeks[-1]["week"] if weeks else None,
                latest_new_passed=weeks[-1]["new_passed"] if weeks else None,
                previous_new_passed=weeks[-2]["new_passed"] if len(weeks)>1 else None))


def summarize(items, personal=False):
    def total(key):
        result = Counter()
        for item in items:
            result.update(item[key])
        return result

    counts, err, transitions = total("counts"), total("err"), total("transitions")
    n = sum(counts.values())
    failed = sum(counts[c] for c in CATEGORIES[1:5])
    judged = failed + counts[CATEGORIES[0]]
    err.update(dict(submissions=n, judged=judged, failed=failed))
    err["error_rate"] = pct(failed,judged)
    err["repair_rate"] = pct(err["repair_pairs"],err["first_failed_pairs"])
    errors = dict(summary=dict(err), categories=[dict(name=c,count=counts[c]) for c in CATEGORIES],
                  transitions=[{"from":a,"to":b,"count":v} for (a,b),v in sorted(transitions.items())],
                  timeline=items[0]["recent"] if personal else [])
    heat, dates, actions = total("heat"), total("dates"), total("actions")
    students = []
    for person in items:
        r = person["student"]
        students.append({**person["identity"], **{k:v for k,v in r.items() if k!="st_id"},
                         "submissions":r["timed_submission_count"], "peak_day_share":r["top_1_day_share_pct"]})
    vals = [r["active_days"] for r in students]
    lo = hi = None
    if len(vals)>=4:
        q1,_,q3 = quantiles(vals,n=4,method="inclusive")
        lo,hi = q1-1.5*(q3-q1), q3+1.5*(q3-q1)
    for r in students:
        r["iqr_flag"] = ("樣本不足" if lo is None else "偏低" if r["active_days"]<lo
                         else "偏高" if r["active_days"]>hi else "範圍內")
    habit_summary = dict(enrollments=len(vals), active_enrollments=sum(v>0 for v in vals),
                         average_active_days=round(sum(vals)/len(vals),2) if vals else None,
                         dated_submissions=sum(dates.values()), action_records=actions["events"],
                         editing_minutes=round(actions["ms"]/60000,1), editing_records=actions["edits"],
                         peak_day_share=pct(max(dates.values(),default=0),sum(dates.values())),
                         longest_streak=max((r["longest_active_streak"] or 0 for r in students),default=0))
    habits = dict(summary=habit_summary, heatmap=[[heat[i,h] for h in range(24)] for i in range(7)],
                  daily=[dict(date=d,count=c) for d,c in sorted(dates.items())],
                  students=sorted(students,key=lambda r:r["active_days"]), iqr=dict(lower=lo,upper=hi))
    due, buckets = total("due"), total("buckets")
    fields = ["eligible","timely_pass","functional_timely_pass","overdue","not_due_or_unknown",*FIRST.values()]
    summary = {key:due[key] for key in fields}
    summary["on_time_rate"] = pct(due["on_time"],due["before_start"]+due["on_time"]+due["late"])
    cutoffs = {p["identity"]["unit_id"]:p["cutoff"] for p in items}
    deadline = dict(summary=summary, buckets=[dict(name=v,count=buckets[k]) for k,v in deadlines.BUCKET_NAMES.items() if k != 8 or buckets[k]],
                    overdue_students=[{**p["identity"], "overdue":p["due"]["overdue"]} for p in items if p["due"]["overdue"]],
                    rows=items[0]["rows"] if personal else [],
                    cutoff_by_course=[dict(unit_id=u,cutoff=c) for u,c in cutoffs.items()])
    groups = []
    for key in ("viewed","not_observed"):
        pairs = [v for p in items for v in p["groups"][key]]
        passed = sum(v[1] for v in pairs)
        groups.append(dict(group=key,pairs=len(pairs),next_passed=passed,
                           next_functional_passed=sum(v[2] for v in pairs),
                           next_pass_rate=feedback.percentage(passed,len(pairs)) if pairs else None,
                           median_minutes=round(median(v[0] for v in pairs),2) if pairs else None))
    usage = dict(groups=groups, timeline=items[0]["retry"] if personal else [],
                 summary=dict(view_events=actions["views"],linked_events=sum(p["verified"] for p in items),
                              eligible_pairs=sum(g["pairs"] for g in groups),
                              covered_enrollments=sum(bool(p["actions"]["events"]) for p in items)))
    trend = weekly_summary(items)
    if personal:
        trend["periods"] = items[0]["periods"]
    return dict(errors=errors, habits=habits, deadlines=deadline, feedback=usage, progress=trend)


def build_behavior(enrollments, actions, table):
    names = {(r["unit_id"],r["student_id"]):r["course_name"] for r in enrollments}
    scopes = {}
    everyone = []
    for unit in OOP_UNIT_IDS:
        cohort = list(people(unit,names,actions,table))
        scope = summarize(cohort)
        for number, feature in enumerate(("errors","habits","deadlines","feedback","progress"),3):
            ref = table(unit,number,"summary")[0]
            scope[feature]["summary"].update(ref)
        scope["habits"]["summary"]["average_active_days"] = scope["habits"]["summary"]["avg_active_days_all_students"]
        scope["habits"]["weekly"] = table(unit,4,"weekly")
        scope["progress"]["periods"] = table(unit,7,"period_comparison")
        scope["errors"]["repeated_errors"] = table(unit,3,"repeated_errors")
        scope["feedback"]["comparison"] = table(unit,6,"pass_comparison")
        scope["feedback"]["timing"] = table(unit,6,"retry_timing")
        scopes[f"course:{unit}"] = scope
        for p in cohort:
            sid = p["identity"]["student_id"]
            scopes[f"student:{unit}:{sid}"] = summarize([p], True)
        everyone.extend(cohort)
    scopes["all"] = summarize(everyone)
    return {"version":CACHE_VERSION,"generated_at":datetime.now(timezone.utc).isoformat(),"scopes":scopes}
