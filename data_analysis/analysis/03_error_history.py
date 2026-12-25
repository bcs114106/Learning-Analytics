"""
03｜解題行為與錯誤修正歷程分析

整合：
3.1 錯誤狀態轉移
3.2 連續相同錯誤
3.3 首次未通過後續修正
3.4 常見錯誤與評測狀態分布
3.5 連續明確未通過歷程

直接連線 Supabase，只查詢資料，不修改資料庫。
"""

import argparse
import os
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError


# --------------------------------------------------
# 一、評測狀態定義
# --------------------------------------------------

KNOWN_FAILURES = {
    "Some_Case_Not_Pass",
    "Compiler_Error",
    "Some_case_have_runtime_exception_error",
    "Some_case_have_java_runtime_exception_error",
    "Timeout(可能為無限回圈，或是程式IO卡住)",
}

STATUS_NAMES = {
    "All_Pass": "確認通過",
    "Some_Case_Not_Pass": "測試案例未全通過",
    "Compiler_Error": "編譯錯誤",
    "Some_case_have_runtime_exception_error": "執行階段例外",
    "Some_case_have_java_runtime_exception_error": "Java 執行階段例外",
    "Timeout(可能為無限回圈，或是程式IO卡住)": "逾時",
    "Waiting": "等待評測",
}

OUTCOME_CONFIRMED = "下一次確認通過"
OUTCOME_FUNCTIONAL = "下一次功能通過，整體待確認"
OUTCOME_REVIEW = "下一次為其他待確認狀態"
OUTCOME_NONE = "後續無提交紀錄"


def normalize_status(value):
    """保留原始狀態，不自行修正大小寫或空白。"""
    return None if pd.isna(value) else str(value)


def is_confirmed_pass(status):
    return status == "All_Pass"


def is_functional_pass(status):
    if status == "All_Pass":
        return True

    if not isinstance(status, str):
        return False

    # 對應 SQL：
    # SPLIT_PART(status, '|Functional:', 2) = 'All_Pass'
    parts = status.split("|Functional:")
    return len(parts) > 1 and parts[1] == "All_Pass"


def classify_status(status):
    if is_confirmed_pass(status):
        return "確認通過"

    if status in KNOWN_FAILURES:
        return "明確未通過"

    if is_functional_pass(status):
        return "功能通過，整體待確認"

    return "其他待確認"


def status_name(status):
    if pd.isna(status):
        return "缺少狀態"

    return STATUS_NAMES.get(status, str(status))


def elapsed_seconds(start, end):
    if pd.isna(start) or pd.isna(end):
        return None

    return (end - start).total_seconds()


def median_value(values):
    series = pd.Series(list(values), dtype="float64").dropna()

    if series.empty:
        return None

    return float(series.median())


def pair_count(frame):
    return len(
        frame[["st_id", "assignment_id"]].drop_duplicates()
    )


def records_frame(records, columns):
    """即使沒有資料，也保留固定欄位。"""
    return pd.DataFrame(records, columns=columns)


# --------------------------------------------------
# 二、Supabase 資料讀取
# --------------------------------------------------

SCOPE_SQL = """
WITH enrolled AS (
    SELECT DISTINCT st_id
    FROM oop_learning.course
    WHERE unit_id = :unit_id
),

assignments AS (
    SELECT
        cp.id AS assignment_id,
        cp.reference_id,
        ch.id AS chapter_id,
        ch.name AS chapter_name
    FROM oop_learning.chapter_problems cp
    JOIN oop_learning.chapter ch
      ON ch.id = cp.chap_id
    WHERE ch.unit_id = :unit_id
      AND ch.valid = 1
      AND cp.valid = 1
      AND (
          :excluded_chapter_id IS NULL
          OR ch.id <> :excluded_chapter_id
      )
)
"""


def read_source_data(unit_id, excluded_chapter_id):
    project_root = Path(__file__).resolve().parent.parent

    # 若部署環境已設定 DATABASE_URL，優先使用環境變數。
    load_dotenv(project_root / ".env", override=False)

    database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise ValueError(
            "找不到 DATABASE_URL，請檢查專案根目錄的 .env。"
        )

    # 明確使用已安裝的 psycopg2 驅動。
    url = make_url(database_url).set(
        drivername="postgresql+psycopg2"
    )

    engine = create_engine(
        url,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 15},
    )

    params = {
        "unit_id": unit_id,
        "excluded_chapter_id": excluded_chapter_id,
    }

    try:
        with engine.connect().execution_options(
            isolation_level="REPEATABLE READ"
        ) as connection:

            with connection.begin():
                connection.execute(
                    text("SET TRANSACTION READ ONLY")
                )
                connection.execute(
                    text("SET LOCAL statement_timeout = '60s'")
                )

                enrolled = pd.read_sql_query(
                    text(
                        """
                        SELECT DISTINCT st_id
                        FROM oop_learning.course
                        WHERE unit_id = :unit_id
                        """
                    ),
                    connection,
                    params={"unit_id": unit_id},
                )

                assignments = pd.read_sql_query(
                    text(
                        SCOPE_SQL
                        + """
                        SELECT
                            a.assignment_id,
                            a.reference_id,
                            a.chapter_id,
                            a.chapter_name,
                            p.title AS problem_title
                        FROM assignments a
                        LEFT JOIN oop_learning.problem p
                          ON p.id = a.reference_id
                        ORDER BY a.chapter_id, a.assignment_id
                        """
                    ),
                    connection,
                    params=params,
                )

                submissions = pd.read_sql_query(
                    text(
                        SCOPE_SQL
                        + """
                        SELECT
                            r.id AS submission_id,
                            r.st_id,
                            r.pid AS assignment_id,
                            r.status,
                            r.score,
                            r.upload_time,

                            ROW_NUMBER() OVER (
                                PARTITION BY r.st_id, r.pid
                                ORDER BY
                                    r.upload_time NULLS LAST,
                                    r.id
                            ) AS submission_order

                        FROM oop_learning.result r
                        JOIN assignments a
                          ON a.assignment_id = r.pid
                        JOIN enrolled e
                          ON e.st_id = r.st_id

                        ORDER BY
                            r.st_id,
                            r.pid,
                            r.upload_time NULLS LAST,
                            r.id
                        """
                    ),
                    connection,
                    params=params,
                )

    finally:
        engine.dispose()

    if assignments["assignment_id"].duplicated().any():
        raise ValueError(
            "題目配置 ID 重複，請先檢查資料關聯。"
        )

    if submissions["submission_id"].duplicated().any():
        raise ValueError(
            "提交 ID 重複，請先檢查資料關聯。"
        )

    submissions["status"] = (
        submissions["status"]
        .astype("object")
        .map(normalize_status)
    )

    submissions["upload_time"] = pd.to_datetime(
        submissions["upload_time"],
        errors="raise",
    )

    submissions = submissions.merge(
        assignments,
        on="assignment_id",
        how="left",
        validate="many_to_one",
    )

    submissions = submissions.sort_values(
        ["st_id", "assignment_id", "submission_order"],
        kind="stable",
    ).reset_index(drop=True)

    return enrolled, assignments, submissions


# --------------------------------------------------
# 三、建立提交時間軸及歷程明細
# --------------------------------------------------

TRANSITION_COLUMNS = [
    "st_id",
    "assignment_id",
    "current_submission_id",
    "next_submission_id",
    "current_status",
    "next_status",
    "interval_seconds",
]

SAME_RUN_COLUMNS = [
    "st_id",
    "assignment_id",
    "chapter_id",
    "chapter_name",
    "error_status",
    "run_length",
    "start_submission_id",
    "end_submission_id",
]

FAILURE_RUN_COLUMNS = [
    "st_id",
    "assignment_id",
    "chapter_id",
    "chapter_name",
    "failure_run_length",
    "error_type_count",
    "start_submission_id",
    "end_submission_id",
    "next_submission_id",
    "next_status",
    "following_outcome",
]

RECOVERY_COLUMNS = [
    "st_id",
    "assignment_id",
    "first_error_status",
    "submission_count",
    "first_confirmed_pass_order",
    "first_functional_pass_order",
    "additional_submissions_to_confirmed_pass",
    "seconds_to_confirmed_pass",
]


def build_history_details(submissions):
    transitions = []
    same_runs = []
    failure_runs = []
    recoveries = []

    for _, group in submissions.groupby(
        ["st_id", "assignment_id"],
        sort=False,
    ):
        rows = group.to_dict("records")
        first = rows[0]
        size = len(rows)

        # 3.1：所有相鄰提交，不略過待確認狀態。
        for current, following in zip(rows, rows[1:]):
            transitions.append({
                "st_id": current["st_id"],
                "assignment_id": current["assignment_id"],
                "current_submission_id": current["submission_id"],
                "next_submission_id": following["submission_id"],
                "current_status": current["status"],
                "next_status": following["status"],
                "interval_seconds": elapsed_seconds(
                    current["upload_time"],
                    following["upload_time"],
                ),
            })

        # 3.2：先依完整序列分段，再保留五種明確錯誤。
        index = 0

        while index < size:
            end = index + 1
            current_status = rows[index]["status"]

            while (
                end < size
                and rows[end]["status"] == current_status
            ):
                end += 1

            if current_status in KNOWN_FAILURES:
                same_runs.append({
                    "st_id": first["st_id"],
                    "assignment_id": first["assignment_id"],
                    "chapter_id": first["chapter_id"],
                    "chapter_name": first["chapter_name"],
                    "error_status": current_status,
                    "run_length": end - index,
                    "start_submission_id":
                        rows[index]["submission_id"],
                    "end_submission_id":
                        rows[end - 1]["submission_id"],
                })

            index = end

        # 3.3：只納入首次提交為明確未通過的組合。
        if first["status"] in KNOWN_FAILURES:
            confirmed = next(
                (
                    row for row in rows
                    if is_confirmed_pass(row["status"])
                ),
                None,
            )

            functional = next(
                (
                    row for row in rows
                    if is_functional_pass(row["status"])
                ),
                None,
            )

            recoveries.append({
                "st_id": first["st_id"],
                "assignment_id": first["assignment_id"],
                "first_error_status": first["status"],
                "submission_count": size,

                "first_confirmed_pass_order":
                    confirmed["submission_order"]
                    if confirmed is not None else None,

                "first_functional_pass_order":
                    functional["submission_order"]
                    if functional is not None else None,

                "additional_submissions_to_confirmed_pass":
                    confirmed["submission_order"] - 1
                    if confirmed is not None else None,

                "seconds_to_confirmed_pass":
                    elapsed_seconds(
                        first["upload_time"],
                        confirmed["upload_time"],
                    )
                    if confirmed is not None else None,
            })

        # 3.5：不同錯誤類型可以接續；
        # 確認通過或待確認狀態會中斷這段歷程。
        index = 0

        while index < size:
            if rows[index]["status"] not in KNOWN_FAILURES:
                index += 1
                continue

            end = index + 1

            while (
                end < size
                and rows[end]["status"] in KNOWN_FAILURES
            ):
                end += 1

            following = rows[end] if end < size else None

            if following is None:
                outcome = OUTCOME_NONE
            elif is_confirmed_pass(following["status"]):
                outcome = OUTCOME_CONFIRMED
            elif is_functional_pass(following["status"]):
                outcome = OUTCOME_FUNCTIONAL
            else:
                outcome = OUTCOME_REVIEW

            failure_runs.append({
                "st_id": first["st_id"],
                "assignment_id": first["assignment_id"],
                "chapter_id": first["chapter_id"],
                "chapter_name": first["chapter_name"],
                "failure_run_length": end - index,

                "error_type_count": len({
                    row["status"]
                    for row in rows[index:end]
                }),

                "start_submission_id":
                    rows[index]["submission_id"],

                "end_submission_id":
                    rows[end - 1]["submission_id"],

                "next_submission_id":
                    following["submission_id"]
                    if following is not None else None,

                "next_status":
                    following["status"]
                    if following is not None else None,

                "following_outcome": outcome,
            })

            index = end

    return (
        records_frame(transitions, TRANSITION_COLUMNS),
        records_frame(same_runs, SAME_RUN_COLUMNS),
        records_frame(failure_runs, FAILURE_RUN_COLUMNS),
        records_frame(recoveries, RECOVERY_COLUMNS),
    )


# --------------------------------------------------
# 四、彙整 3.1～3.5
# --------------------------------------------------

def summarize_transitions(details):
    records = []

    for (current, following), group in details.groupby(
        ["current_status", "next_status"],
        dropna=False,
        sort=False,
    ):
        records.append({
            "current_status": current,
            "next_status": following,
            "transition_count": len(group),
            "student_count": group["st_id"].nunique(),
            "student_assignment_pairs": pair_count(group),
            "timed_transition_count":
                group["interval_seconds"].notna().sum(),
            "median_interval_seconds":
                median_value(group["interval_seconds"]),
        })

    result = records_frame(records, [
        "current_status",
        "next_status",
        "transition_count",
        "student_count",
        "student_assignment_pairs",
        "timed_transition_count",
        "median_interval_seconds",
    ])

    return result.sort_values(
        "transition_count",
        ascending=False,
        kind="stable",
    ).reset_index(drop=True)


def summarize_same_errors(details):
    records = []

    for status, group in details.groupby(
        "error_status",
        sort=False,
    ):
        repeated = group[group["run_length"] >= 2]

        records.append({
            "error_status": status,
            "total_run_count": len(group),
            "repeated_run_count": len(repeated),
            "students_with_repeated_error":
                repeated["st_id"].nunique(),
            "pairs_with_repeated_error":
                pair_count(repeated),
            "max_consecutive_submissions":
                group["run_length"].max(),
            "median_repeated_run_length":
                median_value(repeated["run_length"]),
            "same_status_adjacent_transitions":
                (group["run_length"] - 1).sum(),
        })

    result = records_frame(records, [
        "error_status",
        "total_run_count",
        "repeated_run_count",
        "students_with_repeated_error",
        "pairs_with_repeated_error",
        "max_consecutive_submissions",
        "median_repeated_run_length",
        "same_status_adjacent_transitions",
    ])

    return result.sort_values(
        ["max_consecutive_submissions", "repeated_run_count"],
        ascending=[False, False],
        kind="stable",
    ).reset_index(drop=True)


def summarize_recovery(details):
    records = []

    for status, group in details.groupby(
        "first_error_status",
        sort=False,
    ):
        confirmed_count = int(
            group["first_confirmed_pass_order"].notna().sum()
        )

        records.append({
            "first_error_status": status,
            "first_failed_pairs": len(group),
            "student_count": group["st_id"].nunique(),
            "retried_pairs":
                int((group["submission_count"] > 1).sum()),
            "later_confirmed_pass_pairs": confirmed_count,
            "later_functional_pass_pairs":
                int(
                    group["first_functional_pass_order"]
                    .notna().sum()
                ),
            "no_observed_confirmed_pass_pairs":
                len(group) - confirmed_count,
            "later_confirmed_pass_rate_pct":
                round(100 * confirmed_count / len(group), 2),
            "median_additional_submissions_to_confirmed_pass":
                median_value(
                    group[
                        "additional_submissions_to_confirmed_pass"
                    ]
                ),
            "median_seconds_to_confirmed_pass":
                median_value(group["seconds_to_confirmed_pass"]),
        })

    result = records_frame(records, [
        "first_error_status",
        "first_failed_pairs",
        "student_count",
        "retried_pairs",
        "later_confirmed_pass_pairs",
        "later_functional_pass_pairs",
        "no_observed_confirmed_pass_pairs",
        "later_confirmed_pass_rate_pct",
        "median_additional_submissions_to_confirmed_pass",
        "median_seconds_to_confirmed_pass",
    ])

    return result.sort_values(
        "first_failed_pairs",
        ascending=False,
        kind="stable",
    ).reset_index(drop=True)


def summarize_distribution(submissions):
    records = []
    total = len(submissions)

    for status, group in submissions.groupby(
        "status",
        dropna=False,
        sort=False,
    ):
        raw_status = normalize_status(status)

        records.append({
            "status_category": classify_status(raw_status),
            "raw_status": raw_status,
            "submission_count": len(group),
            "pct_of_all_submissions":
                round(100 * len(group) / total, 2),
            "student_count": group["st_id"].nunique(),
            "assignment_count":
                group["assignment_id"].nunique(),
            "student_assignment_pairs": pair_count(group),
        })

    result = records_frame(records, [
        "status_category",
        "raw_status",
        "submission_count",
        "pct_of_all_submissions",
        "student_count",
        "assignment_count",
        "student_assignment_pairs",
    ])

    return result.sort_values(
        "submission_count",
        ascending=False,
        kind="stable",
    ).reset_index(drop=True)


def summarize_failure_streaks(details):
    records = []

    for length, group in details.groupby(
        "failure_run_length",
        sort=True,
    ):
        outcomes = group["following_outcome"]

        records.append({
            "consecutive_failure_count": int(length),
            "run_count": len(group),
            "student_count": group["st_id"].nunique(),
            "student_assignment_pairs": pair_count(group),
            "mixed_error_type_runs":
                int((group["error_type_count"] > 1).sum()),
            "next_confirmed_pass_runs":
                int((outcomes == OUTCOME_CONFIRMED).sum()),
            "next_functional_only_runs":
                int((outcomes == OUTCOME_FUNCTIONAL).sum()),
            "next_other_review_runs":
                int((outcomes == OUTCOME_REVIEW).sum()),
            "no_next_submission_runs":
                int((outcomes == OUTCOME_NONE).sum()),
        })

    return records_frame(records, [
        "consecutive_failure_count",
        "run_count",
        "student_count",
        "student_assignment_pairs",
        "mixed_error_type_runs",
        "next_confirmed_pass_runs",
        "next_functional_only_runs",
        "next_other_review_runs",
        "no_next_submission_runs",
    ])


# --------------------------------------------------
# 五、加總檢查
# --------------------------------------------------

def validate_results(
    submissions,
    transition_details,
    same_error_runs,
    failure_runs,
    recovery_details,
    results,
):
    def require(condition, message):
        if not condition:
            raise ValueError("分析結果檢查失敗：" + message)

    attempted_pairs = pair_count(submissions)

    require(
        len(transition_details)
        == len(submissions) - attempted_pairs,
        "相鄰轉移數不等於提交數減已嘗試人題組合數。",
    )

    require(
        results["transitions"]["transition_count"].sum()
        == len(transition_details),
        "狀態轉移彙總不一致。",
    )

    require(
        results["status_distribution"]["submission_count"].sum()
        == len(submissions),
        "評測狀態分布加總不一致。",
    )

    known_failure_count = int(
        submissions["status"].isin(KNOWN_FAILURES).sum()
    )

    require(
        same_error_runs["run_length"].sum()
        == known_failure_count,
        "相同錯誤分段未完整涵蓋明確未通過紀錄。",
    )

    require(
        failure_runs["failure_run_length"].sum()
        == known_failure_count,
        "連續未通過分段未完整涵蓋明確未通過紀錄。",
    )

    streaks = results["failure_streaks"]

    require(
        (
            streaks["consecutive_failure_count"]
            * streaks["run_count"]
        ).sum() == known_failure_count,
        "連續未通過長度加權總數不一致。",
    )

    outcome_columns = [
        "next_confirmed_pass_runs",
        "next_functional_only_runs",
        "next_other_review_runs",
        "no_next_submission_runs",
    ]

    require(
        (
            streaks[outcome_columns].sum(axis=1)
            == streaks["run_count"]
        ).all(),
        "連續未通過歷程的後續結果加總不一致。",
    )

    recovery = results["first_failure_recovery"]

    require(
        recovery["first_failed_pairs"].sum()
        == len(recovery_details),
        "首次失敗組合數不一致。",
    )

    require(
        (
            recovery["later_confirmed_pass_pairs"]
            + recovery["no_observed_confirmed_pass_pairs"]
            == recovery["first_failed_pairs"]
        ).all(),
        "首次失敗的後續通過結果加總不一致。",
    )

    # 相同錯誤長度減一，應等於該狀態的自我轉移數。
    for row in results["repeated_errors"].to_dict("records"):
        status = row["error_status"]

        actual = (
            (transition_details["current_status"] == status)
            & (transition_details["next_status"] == status)
        ).sum()

        require(
            actual == row["same_status_adjacent_transitions"],
            f"{status} 的相同狀態轉移數不一致。",
        )


# --------------------------------------------------
# 六、提供給網頁或 AI Agent 的分析函式
# --------------------------------------------------

def analyze_error_history(
    unit_id=64,
    excluded_chapter_id=740,
):
    enrolled, assignments, submissions = read_source_data(
        unit_id=unit_id,
        excluded_chapter_id=excluded_chapter_id,
    )

    (
        transition_details,
        same_error_runs,
        failure_runs,
        recovery_details,
    ) = build_history_details(submissions)

    results = {
        "transitions":
            summarize_transitions(transition_details),

        "repeated_errors":
            summarize_same_errors(same_error_runs),

        "first_failure_recovery":
            summarize_recovery(recovery_details),

        "status_distribution":
            summarize_distribution(submissions),

        "failure_streaks":
            summarize_failure_streaks(failure_runs),
    }

    validate_results(
        submissions,
        transition_details,
        same_error_runs,
        failure_runs,
        recovery_details,
        results,
    )

    timeline = submissions.copy()

    timeline["status_category"] = (
        timeline["status"].map(classify_status)
    )

    timeline["is_confirmed_pass"] = (
        timeline["status"].map(is_confirmed_pass)
    )

    timeline["is_functional_pass"] = (
        timeline["status"].map(is_functional_pass)
    )

    timeline["is_known_failure"] = (
        timeline["status"].isin(KNOWN_FAILURES)
    )

    pair_groups = timeline.groupby(
        ["st_id", "assignment_id"],
        sort=False,
    )

    timeline["previous_status"] = (
        pair_groups["status"].shift(1)
    )

    timeline["previous_upload_time"] = (
        pair_groups["upload_time"].shift(1)
    )

    timeline["seconds_since_previous_submission"] = (
        timeline["upload_time"]
        - timeline["previous_upload_time"]
    ).dt.total_seconds()

    known_failure_count = int(
        timeline["is_known_failure"].sum()
    )

    participating_students = int(
        submissions["st_id"].nunique()
    )

    enrolled_students = len(enrolled)

    summary = {
        "unit_id": unit_id,
        "chapter_count": assignments["chapter_id"].nunique(),
        "assignment_count": len(assignments),
        "enrolled_students": enrolled_students,
        "participating_students": participating_students,
        "no_submission_students":
            enrolled_students - participating_students,
        "submission_count": len(submissions),
        "attempted_pairs": pair_count(submissions),
        "transition_count": len(transition_details),
        "confirmed_pass_submission_count":
            int(timeline["is_confirmed_pass"].sum()),
        "functional_pass_submission_count":
            int(timeline["is_functional_pass"].sum()),
        "known_failure_submission_count": known_failure_count,
        "failure_run_count": len(failure_runs),
        "repeated_failure_run_count":
            int(
                (failure_runs["failure_run_length"] >= 2).sum()
            ),
        "mixed_error_type_run_count":
            int((failure_runs["error_type_count"] > 1).sum()),
        "max_consecutive_failure_count":
            int(failure_runs["failure_run_length"].max())
            if not failure_runs.empty else 0,
        "first_failed_pairs": len(recovery_details),
        "first_failure_later_confirmed_pass_pairs":
            int(
                recovery_details["first_confirmed_pass_order"]
                .notna().sum()
            ),
        "missing_upload_time_count":
            int(submissions["upload_time"].isna().sum()),
        "first_submission_time":
            submissions["upload_time"].min(),
        "last_submission_time":
            submissions["upload_time"].max(),
    }

    results.update({
        "summary": pd.DataFrame([summary]),
        "timeline": timeline,
        "same_error_runs": same_error_runs,
        "failure_runs": failure_runs,
        "first_failure_details": recovery_details,

        "metadata": {
            "unit_id": unit_id,
            "excluded_chapter_id": excluded_chapter_id,
            "date_filter": None,
            "source_schema": "oop_learning",
            "source_tables": [
                "course",
                "chapter",
                "chapter_problems",
                "result",
                "problem",
            ],
            "confirmed_pass_rule": "status 精確等於 All_Pass",
            "functional_pass_rule":
                "All_Pass 或複合狀態的 Functional:All_Pass",
            "known_failure_statuses": sorted(KNOWN_FAILURES),
            "sequence_rule":
                "同一學生、同一配置，依 upload_time NULLS LAST、id 排序",
            "failure_run_rule":
                "只串接五種明確未通過狀態，其餘狀態中斷歷程",
            "relationship_note":
                "result.pid = chapter_problems.id "
                "仍需配合平台定義確認",
            "validation_passed": True,
            "warnings": [
                "功能通過包含確認通過，兩者不能相加。",
                "相同評測狀態不代表相同程式碼或相同缺陷。",
                "時間間隔包含離線時間，不是實際修正工時。",
                "歷程可能包含曾通過後再次提交的紀錄。",
                "待確認狀態會中斷明確未通過歷程，不直接算成功。",
                "沒有後續提交不代表放棄學習。",
                "明細包含學生 ID，網頁後端必須限制存取權限。",
            ],
        },
    })

    return results


# --------------------------------------------------
# 七、容易閱讀的終端機摘要
# --------------------------------------------------

def show_number(value, decimals=0):
    if value is None or pd.isna(value):
        return "無資料"

    return f"{float(value):,.{decimals}f}"


def print_results(results, top_n=5):
    summary = results["summary"].iloc[0]

    print("\n解題行為與錯誤修正歷程分析完成！")
    print("分析結果加總檢查通過。")

    print("\n【課程與分析範圍】")
    print(f"課程 ID：{show_number(summary['unit_id'])}")
    print(
        f"修課學生："
        f"{show_number(summary['enrolled_students'])} 人"
    )
    print(
        f"有提交學生："
        f"{show_number(summary['participating_students'])} 人"
    )
    print(
        f"提交紀錄："
        f"{show_number(summary['submission_count'])} 筆"
    )
    print(
        f"已嘗試人題組合："
        f"{show_number(summary['attempted_pairs'])} 組"
    )
    print(
        f"缺少提交時間："
        f"{show_number(summary['missing_upload_time_count'])} 筆"
    )

    print("\n【3.1｜錯誤狀態轉移】")
    print(
        f"相鄰提交轉移："
        f"{show_number(summary['transition_count'])} 次"
    )

    for row in results["transitions"].head(top_n).to_dict("records"):
        print(
            f"• {status_name(row['current_status'])}"
            f" → {status_name(row['next_status'])}"
        )
        print(
            f"  {show_number(row['transition_count'])} 次；"
            f"涉及 {show_number(row['student_count'])} 人；"
            f"間隔中位數 "
            f"{show_number(row['median_interval_seconds'], 2)} 秒"
        )

    print("\n【3.2｜連續相同錯誤】")

    if results["repeated_errors"].empty:
        print("沒有五種明確錯誤狀態的紀錄。")

    for row in results["repeated_errors"].to_dict("records"):
        print(f"• {status_name(row['error_status'])}")
        print(
            f"  連續至少兩次："
            f"{show_number(row['repeated_run_count'])} 段；"
            f"涉及 "
            f"{show_number(row['students_with_repeated_error'])} 人"
        )
        print(
            f"  最長連續 "
            f"{show_number(row['max_consecutive_submissions'])} 次"
        )

    print("\n【3.3｜首次未通過後續修正】")

    if results["first_failure_recovery"].empty:
        print("沒有首次提交為五種明確未通過狀態的組合。")

    for row in results["first_failure_recovery"].to_dict("records"):
        print(f"• 首次為：{status_name(row['first_error_status'])}")
        print(
            f"  首次失敗 "
            f"{show_number(row['first_failed_pairs'])} 組；"
            f"後來確認通過 "
            f"{show_number(row['later_confirmed_pass_pairs'])} 組"
        )
        print(
            f"  後續通過率："
            f"{show_number(row['later_confirmed_pass_rate_pct'], 2)}%"
        )
        print(
            f"  成功者額外提交中位數："
            f"{show_number(row['median_additional_submissions_to_confirmed_pass'], 2)} 次"
        )
        print(
            f"  成功者時間間隔中位數："
            f"{show_number(row['median_seconds_to_confirmed_pass'], 2)} 秒"
        )

    print("\n【3.4｜評測狀態分布】")

    distribution = results["status_distribution"]

    categories = [
        "確認通過",
        "明確未通過",
        "功能通過，整體待確認",
        "其他待確認",
    ]

    total = int(summary["submission_count"])

    for category in categories:
        count = int(
            distribution.loc[
                distribution["status_category"] == category,
                "submission_count",
            ].sum()
        )

        percentage = (
            100 * count / total if total else None
        )

        print(
            f"• {category}：{count:,} 次"
            f"（{show_number(percentage, 2)}%）"
        )

    print("\n【3.5｜連續明確未通過歷程】")
    print(
        f"未通過歷程："
        f"{show_number(summary['failure_run_count'])} 段"
    )
    print(
        f"連續至少兩次未通過："
        f"{show_number(summary['repeated_failure_run_count'])} 段"
    )
    print(
        f"出現不同錯誤類型："
        f"{show_number(summary['mixed_error_type_run_count'])} 段"
    )
    print(
        f"最長連續明確未通過："
        f"{show_number(summary['max_consecutive_failure_count'])} 次"
    )

    outcome_labels = {
        "next_confirmed_pass_runs": "下一次確認通過",
        "next_functional_only_runs": "下一次功能通過、整體待確認",
        "next_other_review_runs": "下一次為其他待確認狀態",
        "no_next_submission_runs": "後續無提交紀錄",
    }

    for column, label in outcome_labels.items():
        count = results["failure_streaks"][column].sum()
        print(f"• {label}：{show_number(count)} 段")

    print("\n【回傳資料列數】")

    for key in [
        "summary",
        "transitions",
        "repeated_errors",
        "first_failure_recovery",
        "status_distribution",
        "failure_streaks",
        "timeline",
        "same_error_runs",
        "failure_runs",
        "first_failure_details",
    ]:
        print(f"• {key}：{len(results[key]):,} 列")

    print("\n【解讀提醒】")
    print("• 提交比例不是學生通過率或課程完成率。")
    print("• 時間間隔不是實際修改程式的工時。")
    print("• 待確認狀態會中斷明確未通過歷程。")
    print("• 後續沒有提交，不代表學生放棄學習。")
    print("• 明細已回傳，不在終端機列印學生 ID。")
    print("• 本程式不修改資料庫、不自動匯出資料。")


def main():
    parser = argparse.ArgumentParser(
        description="解題行為與錯誤修正歷程分析"
    )

    parser.add_argument(
        "--unit-id",
        type=int,
        default=64,
        help="課程 ID，預設 64",
    )

    parser.add_argument(
        "--excluded-chapter-id",
        type=int,
        default=740,
        help="暫排除的章節 ID，預設 740",
    )

    parser.add_argument(
        "--include-all-chapters",
        action="store_true",
        help="不依指定章節 ID 排除；仍只納入有效章節及配置",
    )

    parser.add_argument(
        "--top-n",
        type=int,
        default=5,
        help="終端機顯示前幾種狀態轉移，預設 5",
    )

    args = parser.parse_args()

    excluded_chapter_id = (
        None
        if args.include_all_chapters
        else args.excluded_chapter_id
    )

    try:
        results = analyze_error_history(
            unit_id=args.unit_id,
            excluded_chapter_id=excluded_chapter_id,
        )

        print_results(
            results,
            top_n=max(1, args.top_n),
        )

    except SQLAlchemyError:
        raise SystemExit(
            "資料庫查詢失敗。請檢查 DATABASE_URL、網路、"
            "資料表欄位及資料庫查詢權限。"
            "請勿貼出包含密碼的連線網址。"
        ) from None

    except ValueError as error:
        raise SystemExit(str(error)) from None


if __name__ == "__main__":
    main()