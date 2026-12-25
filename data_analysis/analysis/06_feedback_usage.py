"""
06｜評測回饋使用分析

整合：
6.1 操作事件種類盤點
6.2 回饋事件關聯及時間順序檢查
6.3 重試前查看本次評測回饋
6.4 查看回饋與下一次通過情況比較
6.5 查看回饋與重試間隔比較

注意：
- 主要回饋候選事件為 viewGradingLog。
- 事件必須對上提交、學生、題目配置及章節。
- 查看時間必須嚴格位於本次與下次提交之間。
- 比較結果是關聯性描述，不是因果效果。
"""

import argparse
import os
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError


KNOWN_FAILURES = {
    "Some_Case_Not_Pass",
    "Compiler_Error",
    "Some_case_have_runtime_exception_error",
    "Some_case_have_java_runtime_exception_error",
    "Timeout(可能為無限回圈，或是程式IO卡住)",
}

CANDIDATE_ACTIONS = {
    "viewGradingLog",
    "backToTestResult",
    "viewHistoryRecord",
}

PRIMARY_ACTION = "viewGradingLog"

GROUP_VIEWED = "重試前有查看本次回饋紀錄"
GROUP_NOT_OBSERVED = "未觀察到重試前查看本次回饋"
GROUP_BOUNDARY = "僅在提交邊界有查看紀錄"
GROUP_INVALID_TIME = "時間區間無法判定"

STATUS_NAMES = {
    "Some_Case_Not_Pass": "測試案例未全通過",
    "Compiler_Error": "編譯錯誤",
    "Some_case_have_runtime_exception_error": "執行階段例外",
    "Some_case_have_java_runtime_exception_error": "Java 執行階段例外",
    "Timeout(可能為無限回圈，或是程式IO卡住)": "逾時",
}


# --------------------------------------------------
# 一、共用工具
# --------------------------------------------------

def rounded(value, decimals=2):
    if value is None or pd.isna(value):
        return None

    unit = Decimal("1").scaleb(-decimals)

    return float(
        Decimal(str(value)).quantize(
            unit,
            rounding=ROUND_HALF_UP,
        )
    )


def percentage(numerator, denominator):
    if denominator == 0:
        return None

    return rounded(100 * numerator / denominator)


def numeric_stat(values, method, quantile=None):
    series = pd.Series(
        list(values),
        dtype="float64",
    ).dropna()

    if series.empty:
        return None

    if method == "quantile":
        value = series.quantile(quantile)
    else:
        value = getattr(series, method)()

    return rounded(value)


def show_number(value, decimals=0):
    if value is None or pd.isna(value):
        return "無資料"

    return f"{float(value):,.{decimals}f}"


def is_confirmed_pass(status):
    return isinstance(status, str) and status == "All_Pass"


def is_functional_pass(status):
    if is_confirmed_pass(status):
        return True

    if not isinstance(status, str):
        return False

    parts = status.split("|Functional:")

    return len(parts) > 1 and parts[1] == "All_Pass"


def status_category(status):
    if is_confirmed_pass(status):
        return "確認通過"

    if isinstance(status, str) and status in KNOWN_FAILURES:
        return "明確未通過"

    return "其他待確認"


def same_values(left, right):
    """只有兩邊都有值且相等時，才判定吻合。"""
    return (
        left.notna()
        & right.notna()
        & left.eq(right)
    ).fillna(False)


def make_frame(records, columns):
    return pd.DataFrame(records, columns=columns)


# --------------------------------------------------
# 二、讀取 Supabase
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

    load_dotenv(
        project_root / ".env",
        override=False,
    )

    database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise ValueError(
            "找不到 DATABASE_URL，請檢查專案根目錄的 .env。"
        )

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

                field_types = pd.read_sql_query(
                    text(
                        """
                        SELECT
                            table_name,
                            column_name,
                            data_type
                        FROM information_schema.columns
                        WHERE table_schema = 'oop_learning'
                          AND (
                              (
                                  table_name = 'user_actions'
                                  AND column_name = 'created_at'
                              )
                              OR
                              (
                                  table_name = 'result'
                                  AND column_name IN (
                                      'upload_time',
                                      'judge_time'
                                  )
                              )
                          )
                        ORDER BY table_name, column_name
                        """
                    ),
                    connection,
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
                        SELECT *
                        FROM assignments
                        ORDER BY chapter_id, assignment_id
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
                            a.chapter_id,
                            a.chapter_name,
                            r.status,
                            r.score,
                            r.upload_time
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

                actions = pd.read_sql_query(
                    text(
                        SCOPE_SQL
                        + """
                        SELECT
                            ua.id AS event_id,
                            ua.user_id,
                            ua.problem_id,
                            ua.chapter_id,
                            ua.action_type,
                            ua.created_at,
                            ua.result_id,
                            ua.result_link_status,

                            r.id AS linked_submission_id,
                            r.st_id AS linked_student_id,
                            r.pid AS linked_assignment_id,
                            r.upload_time AS linked_upload_time,

                            a.assignment_id
                                AS scoped_assignment_id,
                            a.reference_id
                                AS scoped_reference_id,
                            a.chapter_id
                                AS scoped_chapter_id

                        FROM oop_learning.user_actions ua

                        JOIN enrolled e
                          ON e.st_id = ua.user_id

                        LEFT JOIN oop_learning.result r
                          ON r.id = ua.result_id

                        LEFT JOIN assignments a
                          ON a.assignment_id = r.pid

                        WHERE ua.unit_id = :unit_id

                        ORDER BY ua.created_at NULLS LAST, ua.id
                        """
                    ),
                    connection,
                    params=params,
                )

    finally:
        engine.dispose()

    if enrolled["st_id"].isna().any():
        raise ValueError("修課名單存在缺少學生 ID 的紀錄。")

    if assignments["assignment_id"].duplicated().any():
        raise ValueError("題目配置 ID 重複，請檢查資料關聯。")

    if submissions["submission_id"].duplicated().any():
        raise ValueError("提交 ID 重複，請檢查資料關聯。")

    if actions["event_id"].duplicated().any():
        raise ValueError("操作事件 ID 重複，請檢查資料關聯。")

    for frame, column in [
        (submissions, "upload_time"),
        (actions, "created_at"),
        (actions, "linked_upload_time"),
    ]:
        frame[column] = pd.to_datetime(
            frame[column],
            errors="raise",
        )

        if frame[column].dt.tz is not None:
            raise ValueError(
                f"{column} 帶有時區資訊，"
                "與目前使用的無時區時間比較方式不同。"
            )

    return (
        field_types,
        enrolled,
        assignments,
        submissions,
        actions,
    )


# --------------------------------------------------
# 三、6.1 操作事件盤點
# --------------------------------------------------

def build_event_inventory(actions):
    records = []

    for action_type, group in actions.groupby(
        "action_type",
        dropna=False,
        sort=False,
    ):
        link_statuses = sorted(
            group["result_link_status"]
            .dropna()
            .astype(str)
            .unique()
            .tolist()
        )

        records.append({
            "action_type": action_type,
            "event_count": len(group),
            "student_count": group["user_id"].nunique(),
            "recorded_chapter_count":
                group["chapter_id"].nunique(),
            "recorded_problem_id_count":
                group["problem_id"].nunique(),
            "events_with_result_id":
                int(group["result_id"].notna().sum()),
            "missing_event_time_count":
                int(group["created_at"].isna().sum()),
            "first_event_time": group["created_at"].min(),
            "last_event_time": group["created_at"].max(),
            "observed_result_link_statuses":
                ", ".join(link_statuses),
        })

    result = make_frame(records, [
        "action_type",
        "event_count",
        "student_count",
        "recorded_chapter_count",
        "recorded_problem_id_count",
        "events_with_result_id",
        "missing_event_time_count",
        "first_event_time",
        "last_event_time",
        "observed_result_link_statuses",
    ])

    return result.sort_values(
        "event_count",
        ascending=False,
        kind="stable",
    ).reset_index(drop=True)


# --------------------------------------------------
# 四、6.2 關聯與時間檢查
# --------------------------------------------------

def mark_action_links(actions):
    actions = actions.copy()

    actions["result_found"] = (
        actions["linked_submission_id"].notna()
    )

    actions["same_student"] = same_values(
        actions["user_id"],
        actions["linked_student_id"],
    )

    actions["result_in_analysis_scope"] = (
        actions["scoped_assignment_id"].notna()
    )

    actions["problem_matches_assignment"] = same_values(
        actions["problem_id"],
        actions["scoped_assignment_id"],
    )

    actions["problem_matches_reference"] = same_values(
        actions["problem_id"],
        actions["scoped_reference_id"],
    )

    actions["chapter_matches"] = same_values(
        actions["chapter_id"],
        actions["scoped_chapter_id"],
    )

    actions["verified_link"] = (
        actions["result_link_status"].eq("matched").fillna(False)
        & actions["result_found"]
        & actions["same_student"]
        & actions["result_in_analysis_scope"]
        & actions["problem_matches_assignment"]
        & actions["chapter_matches"]
    )

    return actions


def build_linkage_audit(actions):
    candidates = actions.loc[
        actions["action_type"].isin(CANDIDATE_ACTIONS)
    ]

    records = []

    for (action_type, link_status), group in candidates.groupby(
        ["action_type", "result_link_status"],
        dropna=False,
        sort=False,
    ):
        same_scope = (
            group["result_found"]
            & group["same_student"]
            & group["result_in_analysis_scope"]
        )

        records.append({
            "action_type": action_type,
            "result_link_status": link_status,
            "event_count": len(group),

            "missing_result_id_count":
                int(group["result_id"].isna().sum()),

            "result_not_found_count":
                int(
                    (
                        group["result_id"].notna()
                        & ~group["result_found"]
                    ).sum()
                ),

            "result_found_count":
                int(group["result_found"].sum()),

            "same_student_count":
                int(
                    (
                        group["result_found"]
                        & group["same_student"]
                    ).sum()
                ),

            "different_student_count":
                int(
                    (
                        group["result_found"]
                        & ~group["same_student"]
                    ).sum()
                ),

            "result_in_analysis_scope_count":
                int(group["result_in_analysis_scope"].sum()),

            "problem_id_matches_assignment_count":
                int(
                    (
                        same_scope
                        & group["problem_matches_assignment"]
                    ).sum()
                ),

            "problem_id_matches_reference_count":
                int(
                    (
                        same_scope
                        & group["problem_matches_reference"]
                    ).sum()
                ),

            "chapter_matches_count":
                int(
                    (
                        same_scope
                        & group["chapter_matches"]
                    ).sum()
                ),
        })

    return make_frame(records, [
        "action_type",
        "result_link_status",
        "event_count",
        "missing_result_id_count",
        "result_not_found_count",
        "result_found_count",
        "same_student_count",
        "different_student_count",
        "result_in_analysis_scope_count",
        "problem_id_matches_assignment_count",
        "problem_id_matches_reference_count",
        "chapter_matches_count",
    ])


def build_event_time_audit(actions):
    verified = actions.loc[
        actions["action_type"].isin(CANDIDATE_ACTIONS)
        & actions["verified_link"]
    ].copy()

    verified["seconds_after_submission"] = (
        verified["created_at"]
        - verified["linked_upload_time"]
    ).dt.total_seconds()

    records = []

    for action_type, group in verified.groupby(
        "action_type",
        sort=True,
    ):
        seconds = group["seconds_after_submission"]

        records.append({
            "action_type": action_type,
            "linked_event_count": len(group),

            "missing_comparison_time_count":
                int(seconds.isna().sum()),

            "event_before_submission_count":
                int((seconds < 0).sum()),

            "event_same_time_as_submission_count":
                int((seconds == 0).sum()),

            "event_after_submission_count":
                int((seconds > 0).sum()),

            "min_seconds_after_submission":
                numeric_stat(seconds, "min"),

            "median_seconds_after_submission":
                numeric_stat(seconds, "median"),

            "max_seconds_after_submission":
                numeric_stat(seconds, "max"),
        })

    return make_frame(records, [
        "action_type",
        "linked_event_count",
        "missing_comparison_time_count",
        "event_before_submission_count",
        "event_same_time_as_submission_count",
        "event_after_submission_count",
        "min_seconds_after_submission",
        "median_seconds_after_submission",
        "max_seconds_after_submission",
    ])


# --------------------------------------------------
# 五、建立提交序列與主要回饋事件
# --------------------------------------------------

def build_submission_sequence(submissions):
    sequence = submissions.copy()

    groups = sequence.groupby(
        ["st_id", "assignment_id"],
        sort=False,
    )

    sequence["next_submission_id"] = (
        groups["submission_id"].shift(-1).astype("Int64")
    )

    sequence["next_status"] = (
        groups["status"].shift(-1)
    )

    sequence["next_submission_time"] = (
        groups["upload_time"].shift(-1)
    )

    sequence = sequence.rename(columns={
        "submission_id": "current_submission_id",
        "status": "current_status",
        "score": "current_score",
        "upload_time": "current_submission_time",
    })

    sequence["valid_time_interval"] = (
        sequence["current_submission_time"].notna()
        & sequence["next_submission_time"].notna()
        & (
            sequence["next_submission_time"]
            > sequence["current_submission_time"]
        )
    )

    sequence["retry_interval_seconds"] = (
        sequence["next_submission_time"]
        - sequence["current_submission_time"]
    ).dt.total_seconds()

    sequence["current_status_category"] = (
        sequence["current_status"].map(status_category)
    )

    sequence["next_status_category"] = (
        sequence["next_status"].map(status_category)
    )

    sequence["next_functional_pass"] = (
        sequence["next_status"].map(is_functional_pass)
    )

    return sequence


def feedback_position(row):
    event_time = row.event_time
    current_time = row.current_submission_time
    next_time = row.next_submission_time

    if pd.isna(event_time) or pd.isna(current_time):
        return "缺少比較時間"

    if event_time < current_time:
        return "本次提交之前"

    if event_time == current_time:
        return "本次提交時間邊界"

    if pd.isna(row.next_submission_id):
        return "本次提交後，沒有下一次提交紀錄"

    if not row.valid_time_interval:
        return "重試時間區間無法判定"

    if event_time == next_time:
        return "下一次提交時間邊界"

    if event_time < next_time:
        return "本次提交後、下次提交前"

    return "下一次提交後回看本次紀錄"


def build_feedback_events(actions, sequence):
    primary = actions.loc[
        actions["action_type"].eq(PRIMARY_ACTION)
        & actions["verified_link"],
        [
            "event_id",
            "user_id",
            "problem_id",
            "chapter_id",
            "result_id",
            "action_type",
            "result_link_status",
            "created_at",
        ],
    ].copy()

    primary = primary.rename(columns={
        "user_id": "st_id",
        "problem_id": "assignment_id",
        "created_at": "event_time",
    })

    sequence_columns = [
        "current_submission_id",
        "chapter_name",
        "current_status",
        "current_submission_time",
        "next_submission_id",
        "next_status",
        "next_submission_time",
        "valid_time_interval",
    ]

    events = primary.merge(
        sequence[sequence_columns],
        left_on="result_id",
        right_on="current_submission_id",
        how="left",
        validate="many_to_one",
    )

    # 與 SQL 的閉區間 JOIN 條件一致，
    # 再區分嚴格區間及時間邊界。
    within_closed_interval = (
        events["event_time"].notna()
        & events["current_submission_time"].notna()
        & events["next_submission_time"].notna()
        & (
            events["event_time"]
            >= events["current_submission_time"]
        )
        & (
            events["event_time"]
            <= events["next_submission_time"]
        )
    )

    events["strictly_before_retry"] = (
        within_closed_interval
        & (
            events["event_time"]
            > events["current_submission_time"]
        )
        & (
            events["event_time"]
            < events["next_submission_time"]
        )
    )

    events["at_submission_boundary"] = (
        within_closed_interval
        & (
            (
                events["event_time"]
                == events["current_submission_time"]
            )
            | (
                events["event_time"]
                == events["next_submission_time"]
            )
        )
    )

    events["seconds_after_submission"] = (
        events["event_time"]
        - events["current_submission_time"]
    ).dt.total_seconds()

    events["event_position"] = [
        feedback_position(row)
        for row in events.itertuples(index=False)
    ]

    return events


# --------------------------------------------------
# 六、6.3 重試區間分類
# --------------------------------------------------

def build_retry_intervals(sequence, feedback_events):
    intervals = sequence.loc[
        sequence["next_submission_id"].notna()
    ].copy()

    counts = (
        feedback_events.groupby(
            "current_submission_id",
            as_index=False,
            sort=False,
        )
        .agg(
            before_retry_view_count=(
                "strictly_before_retry", "sum"
            ),
            boundary_view_count=(
                "at_submission_boundary", "sum"
            ),
        )
    )

    strict_events = feedback_events.loc[
        feedback_events["strictly_before_retry"]
    ]

    first_views = (
        strict_events.groupby(
            "current_submission_id",
            as_index=False,
            sort=False,
        )
        .agg(
            first_view_time=("event_time", "min"),
            last_view_time=("event_time", "max"),
        )
    )

    intervals = intervals.merge(
        counts,
        on="current_submission_id",
        how="left",
        validate="one_to_one",
    )

    intervals = intervals.merge(
        first_views,
        on="current_submission_id",
        how="left",
        validate="one_to_one",
    )

    for column in [
        "before_retry_view_count",
        "boundary_view_count",
    ]:
        intervals[column] = (
            intervals[column].fillna(0).astype("int64")
        )

    for column in ["first_view_time", "last_view_time"]:
        intervals[column] = pd.to_datetime(
            intervals[column],
            errors="raise",
        )

    def classify(row):
        if not row.valid_time_interval:
            return GROUP_INVALID_TIME

        if row.before_retry_view_count > 0:
            return GROUP_VIEWED

        if row.boundary_view_count > 0:
            return GROUP_BOUNDARY

        return GROUP_NOT_OBSERVED

    intervals["feedback_group"] = [
        classify(row)
        for row in intervals.itertuples(index=False)
    ]

    intervals["seconds_to_first_view"] = (
        intervals["first_view_time"]
        - intervals["current_submission_time"]
    ).dt.total_seconds()

    intervals["seconds_from_first_view_to_retry"] = (
        intervals["next_submission_time"]
        - intervals["first_view_time"]
    ).dt.total_seconds()

    return intervals


def pair_count(frame):
    return len(
        frame[["st_id", "assignment_id"]].drop_duplicates()
    )


def build_interval_coverage(intervals):
    records = []

    for feedback_group, group in intervals.groupby(
        "feedback_group",
        sort=False,
    ):
        valid = group.loc[group["valid_time_interval"]]

        records.append({
            "feedback_group": feedback_group,
            "retry_interval_count": len(group),
            "student_count": group["st_id"].nunique(),
            "student_assignment_pairs": pair_count(group),

            "current_known_failure_intervals":
                int(
                    (
                        group["current_status_category"]
                        == "明確未通過"
                    ).sum()
                ),

            "current_confirmed_pass_intervals":
                int(
                    (
                        group["current_status_category"]
                        == "確認通過"
                    ).sum()
                ),

            "current_other_review_intervals":
                int(
                    (
                        group["current_status_category"]
                        == "其他待確認"
                    ).sum()
                ),

            "before_retry_view_event_count":
                int(group["before_retry_view_count"].sum()),

            "boundary_view_event_count":
                int(group["boundary_view_count"].sum()),

            "median_retry_interval_seconds":
                numeric_stat(
                    valid["retry_interval_seconds"],
                    "median",
                ),
        })

    result = make_frame(records, [
        "feedback_group",
        "retry_interval_count",
        "student_count",
        "student_assignment_pairs",
        "current_known_failure_intervals",
        "current_confirmed_pass_intervals",
        "current_other_review_intervals",
        "before_retry_view_event_count",
        "boundary_view_event_count",
        "median_retry_interval_seconds",
    ])

    return result.sort_values(
        "retry_interval_count",
        ascending=False,
        kind="stable",
    ).reset_index(drop=True)


# --------------------------------------------------
# 七、6.4 下一次通過情況
# --------------------------------------------------

PASS_COMPARISON_COLUMNS = [
    "analysis_level",
    "feedback_group",
    "current_error_status",
    "retry_interval_count",
    "student_count",
    "student_assignment_pairs",
    "next_confirmed_pass_count",
    "next_functional_pass_count",
    "next_known_failure_count",
    "next_other_review_count",
    "next_confirmed_pass_rate_pct",
    "next_functional_pass_rate_pct",
]


def pass_metrics(group):
    confirmed_count = int(
        (
            group["next_status_category"] == "確認通過"
        ).sum()
    )

    functional_count = int(
        group["next_functional_pass"].sum()
    )

    return {
        "retry_interval_count": len(group),
        "student_count": group["st_id"].nunique(),
        "student_assignment_pairs": pair_count(group),
        "next_confirmed_pass_count": confirmed_count,
        "next_functional_pass_count": functional_count,

        "next_known_failure_count":
            int(
                (
                    group["next_status_category"]
                    == "明確未通過"
                ).sum()
            ),

        "next_other_review_count":
            int(
                (
                    group["next_status_category"]
                    == "其他待確認"
                ).sum()
            ),

        "next_confirmed_pass_rate_pct":
            percentage(confirmed_count, len(group)),

        "next_functional_pass_rate_pct":
            percentage(functional_count, len(group)),
    }


def build_pass_comparison(eligible):
    records = []

    for feedback_group, group in eligible.groupby(
        "feedback_group",
        sort=True,
    ):
        row = {
            "analysis_level": "整體比較",
            "feedback_group": feedback_group,
            "current_error_status":
                "全部五種明確未通過狀態",
        }

        row.update(pass_metrics(group))
        records.append(row)

    for (feedback_group, error_status), group in eligible.groupby(
        ["feedback_group", "current_status"],
        sort=True,
    ):
        row = {
            "analysis_level": "按本次錯誤類型比較",
            "feedback_group": feedback_group,
            "current_error_status": error_status,
        }

        row.update(pass_metrics(group))
        records.append(row)

    return make_frame(records, PASS_COMPARISON_COLUMNS)


# --------------------------------------------------
# 八、6.5 重試間隔比較
# --------------------------------------------------

def build_retry_timing(eligible):
    records = []

    for feedback_group, group in eligible.groupby(
        "feedback_group",
        sort=False,
    ):
        retry_seconds = group["retry_interval_seconds"]

        records.append({
            "feedback_group": feedback_group,
            "retry_interval_count": len(group),

            "before_retry_view_event_count":
                int(group["before_retry_view_count"].sum()),

            "avg_retry_interval_seconds":
                numeric_stat(retry_seconds, "mean"),

            "p25_retry_interval_seconds":
                numeric_stat(
                    retry_seconds,
                    "quantile",
                    quantile=0.25,
                ),

            "median_retry_interval_seconds":
                numeric_stat(retry_seconds, "median"),

            "p75_retry_interval_seconds":
                numeric_stat(
                    retry_seconds,
                    "quantile",
                    quantile=0.75,
                ),

            "max_retry_interval_seconds":
                numeric_stat(retry_seconds, "max"),

            "median_seconds_to_first_view":
                numeric_stat(
                    group["seconds_to_first_view"],
                    "median",
                ),

            "median_seconds_from_first_view_to_retry":
                numeric_stat(
                    group["seconds_from_first_view_to_retry"],
                    "median",
                ),
        })

    result = make_frame(records, [
        "feedback_group",
        "retry_interval_count",
        "before_retry_view_event_count",
        "avg_retry_interval_seconds",
        "p25_retry_interval_seconds",
        "median_retry_interval_seconds",
        "p75_retry_interval_seconds",
        "max_retry_interval_seconds",
        "median_seconds_to_first_view",
        "median_seconds_from_first_view_to_retry",
    ])

    return result.sort_values(
        "retry_interval_count",
        ascending=False,
        kind="stable",
    ).reset_index(drop=True)


# --------------------------------------------------
# 九、提交與回饋時間軸
# --------------------------------------------------

def build_timeline(submissions, feedback_events):
    submission_rows = pd.DataFrame({
        "st_id": submissions["st_id"],
        "assignment_id": submissions["assignment_id"],
        "chapter_id": submissions["chapter_id"],
        "chapter_name": submissions["chapter_name"],
        "event_time": submissions["upload_time"],
        "event_kind": "提交",
        "submission_id": submissions["submission_id"],
        "action_event_id": pd.Series(
            pd.NA,
            index=submissions.index,
            dtype="Int64",
        ),
        "reference_status": submissions["status"],
        "feedback_position": None,
        "display_order": 0,
        "record_id": submissions["submission_id"],
    })

    feedback_rows = pd.DataFrame({
        "st_id": feedback_events["st_id"],
        "assignment_id": feedback_events["assignment_id"],
        "chapter_id": feedback_events["chapter_id"],
        "chapter_name": feedback_events["chapter_name"],
        "event_time": feedback_events["event_time"],
        "event_kind": "查看評測紀錄",
        "submission_id": feedback_events["result_id"],
        "action_event_id": feedback_events["event_id"],
        "reference_status": feedback_events["current_status"],
        "feedback_position": feedback_events["event_position"],
        "display_order": 1,
        "record_id": feedback_events["event_id"],
    })

    timeline = pd.concat(
        [submission_rows, feedback_rows],
        ignore_index=True,
    )

    timeline = timeline.sort_values(
        [
            "st_id",
            "assignment_id",
            "event_time",
            "display_order",
            "record_id",
        ],
        na_position="last",
        kind="stable",
    ).reset_index(drop=True)

    return timeline.drop(
        columns=["display_order", "record_id"]
    )


# --------------------------------------------------
# 十、學生摘要
# --------------------------------------------------

def build_student_results(
    enrolled,
    intervals,
    eligible,
    feedback_events,
):
    interval_groups = {
        key: group
        for key, group in intervals.groupby(
            "st_id", sort=False
        )
    }

    eligible_groups = {
        key: group
        for key, group in eligible.groupby(
            "st_id", sort=False
        )
    }

    event_groups = {
        key: group
        for key, group in feedback_events.groupby(
            "st_id", sort=False
        )
    }

    records = []

    for student_id in enrolled["st_id"].tolist():
        all_intervals = interval_groups.get(
            student_id,
            intervals.iloc[0:0],
        )

        comparisons = eligible_groups.get(
            student_id,
            eligible.iloc[0:0],
        )

        events = event_groups.get(
            student_id,
            feedback_events.iloc[0:0],
        )

        viewed = comparisons.loc[
            comparisons["feedback_group"] == GROUP_VIEWED
        ]

        not_observed = comparisons.loc[
            comparisons["feedback_group"]
            == GROUP_NOT_OBSERVED
        ]

        viewed_passes = int(
            (
                viewed["next_status_category"]
                == "確認通過"
            ).sum()
        )

        not_observed_passes = int(
            (
                not_observed["next_status_category"]
                == "確認通過"
            ).sum()
        )

        records.append({
            "st_id": student_id,
            "verified_feedback_event_count": len(events),
            "retry_interval_count": len(all_intervals),
            "eligible_failure_retry_intervals": len(comparisons),
            "viewed_failure_retry_intervals": len(viewed),
            "not_observed_failure_retry_intervals":
                len(not_observed),
            "viewed_next_confirmed_pass_count": viewed_passes,
            "not_observed_next_confirmed_pass_count":
                not_observed_passes,
            "viewed_next_confirmed_pass_rate_pct":
                percentage(viewed_passes, len(viewed)),
            "not_observed_next_confirmed_pass_rate_pct":
                percentage(
                    not_observed_passes,
                    len(not_observed),
                ),
        })

    return make_frame(records, [
        "st_id",
        "verified_feedback_event_count",
        "retry_interval_count",
        "eligible_failure_retry_intervals",
        "viewed_failure_retry_intervals",
        "not_observed_failure_retry_intervals",
        "viewed_next_confirmed_pass_count",
        "not_observed_next_confirmed_pass_count",
        "viewed_next_confirmed_pass_rate_pct",
        "not_observed_next_confirmed_pass_rate_pct",
    ])


# --------------------------------------------------
# 十一、加總檢查
# --------------------------------------------------

def validate_results(
    enrolled,
    submissions,
    actions,
    feedback_events,
    results,
):
    def require(condition, message):
        if not condition:
            raise ValueError(
                "分析結果檢查失敗：" + message
            )

    intervals = results["retry_intervals"]
    eligible = results["eligible_intervals"]
    coverage = results["interval_coverage"]
    comparison = results["pass_comparison"]
    timing = results["retry_timing"]

    require(
        results["event_inventory"]["event_count"].sum()
        == len(actions),
        "操作種類盤點加總不一致。",
    )

    require(
        len(intervals)
        == len(submissions) - pair_count(submissions),
        "重試區間數不等於提交數減已嘗試人題組合數。",
    )

    require(
        coverage["retry_interval_count"].sum()
        == len(intervals),
        "重試區間分類加總不一致。",
    )

    current_status_columns = [
        "current_known_failure_intervals",
        "current_confirmed_pass_intervals",
        "current_other_review_intervals",
    ]

    require(
        (
            coverage[current_status_columns].sum(axis=1)
            == coverage["retry_interval_count"]
        ).all(),
        "本次提交狀態分類加總不一致。",
    )

    require(
        intervals["before_retry_view_count"].sum()
        == feedback_events["strictly_before_retry"].sum(),
        "區間內查看事件加總不一致。",
    )

    overall = comparison.loc[
        comparison["analysis_level"] == "整體比較"
    ]

    by_error = comparison.loc[
        comparison["analysis_level"]
        == "按本次錯誤類型比較"
    ]

    require(
        overall["retry_interval_count"].sum()
        == len(eligible),
        "整體比較區間數不一致。",
    )

    require(
        by_error["retry_interval_count"].sum()
        == len(eligible),
        "錯誤類型比較區間數不一致。",
    )

    next_status_columns = [
        "next_confirmed_pass_count",
        "next_known_failure_count",
        "next_other_review_count",
    ]

    require(
        (
            comparison[next_status_columns].sum(axis=1)
            == comparison["retry_interval_count"]
        ).all(),
        "下一次提交結果加總不一致。",
    )

    require(
        (
            comparison["next_functional_pass_count"]
            >= comparison["next_confirmed_pass_count"]
        ).all(),
        "功能通過數小於確認通過數。",
    )

    require(
        timing["retry_interval_count"].sum()
        == len(eligible),
        "重試間隔比較的區間數不一致。",
    )

    require(
        timing["before_retry_view_event_count"].sum()
        == eligible["before_retry_view_count"].sum(),
        "重試間隔比較的查看事件數不一致。",
    )

    for row in overall.to_dict("records"):
        matched_timing = timing.loc[
            timing["feedback_group"] == row["feedback_group"]
        ]

        require(
            len(matched_timing) == 1
            and int(
                matched_timing["retry_interval_count"].iloc[0]
            ) == row["retry_interval_count"],
            "6.4 與 6.5 的同組區間數不一致。",
        )

    not_observed = eligible.loc[
        eligible["feedback_group"] == GROUP_NOT_OBSERVED
    ]

    require(
        not_observed["first_view_time"].isna().all(),
        "未觀察到查看紀錄者不應有區間內首次查看時間。",
    )

    require(
        len(results["students"]) == len(enrolled),
        "學生摘要列數與修課名單不一致。",
    )

    require(
        results["students"][
            "eligible_failure_retry_intervals"
        ].sum() == len(eligible),
        "學生摘要的合格區間加總不一致。",
    )

    require(
        len(results["timeline"])
        == len(submissions) + len(feedback_events),
        "提交與回饋時間軸列數不一致。",
    )

    time_audit = results["event_time_audit"]

    time_columns = [
        "missing_comparison_time_count",
        "event_before_submission_count",
        "event_same_time_as_submission_count",
        "event_after_submission_count",
    ]

    require(
        (
            time_audit[time_columns].sum(axis=1)
            == time_audit["linked_event_count"]
        ).all(),
        "事件時間順序檢查加總不一致。",
    )


# --------------------------------------------------
# 十二、提供給網頁或 AI Agent 的分析函式
# --------------------------------------------------

def analyze_feedback_usage(
    unit_id=64,
    excluded_chapter_id=740,
):
    (
        field_types,
        enrolled,
        assignments,
        submissions,
        actions,
    ) = read_source_data(
        unit_id,
        excluded_chapter_id,
    )

    actions = mark_action_links(actions)

    sequence = build_submission_sequence(submissions)

    feedback_events = build_feedback_events(
        actions,
        sequence,
    )

    intervals = build_retry_intervals(
        sequence,
        feedback_events,
    )

    eligible = intervals.loc[
        intervals["current_status_category"].eq("明確未通過")
        & intervals["valid_time_interval"]
        & intervals["feedback_group"].isin([
            GROUP_VIEWED,
            GROUP_NOT_OBSERVED,
        ])
    ].copy()

    inventory = build_event_inventory(actions)
    linkage_audit = build_linkage_audit(actions)
    event_time_audit = build_event_time_audit(actions)
    coverage = build_interval_coverage(intervals)
    comparison = build_pass_comparison(eligible)
    retry_timing = build_retry_timing(eligible)
    timeline = build_timeline(submissions, feedback_events)

    students = build_student_results(
        enrolled,
        intervals,
        eligible,
        feedback_events,
    )

    primary_source_count = int(
        actions["action_type"].eq(PRIMARY_ACTION).sum()
    )

    summary = {
        "unit_id": unit_id,
        "enrolled_students": len(enrolled),
        "participating_students":
            submissions["st_id"].nunique(),
        "reference_assignment_count": len(assignments),
        "submission_count": len(submissions),
        "attempted_student_assignment_pairs":
            pair_count(submissions),
        "course_action_event_count": len(actions),
        "primary_feedback_candidate_event_count":
            primary_source_count,
        "verified_primary_feedback_event_count":
            len(feedback_events),
        "unverified_primary_feedback_event_count":
            primary_source_count - len(feedback_events),
        "retry_interval_count": len(intervals),
        "eligible_failure_retry_interval_count":
            len(eligible),
        "viewed_failure_retry_interval_count":
            int(
                eligible["feedback_group"].eq(
                    GROUP_VIEWED
                ).sum()
            ),
        "not_observed_failure_retry_interval_count":
            int(
                eligible["feedback_group"].eq(
                    GROUP_NOT_OBSERVED
                ).sum()
            ),
        "invalid_time_interval_count":
            int(
                intervals["feedback_group"].eq(
                    GROUP_INVALID_TIME
                ).sum()
            ),
        "boundary_only_interval_count":
            int(
                intervals["feedback_group"].eq(
                    GROUP_BOUNDARY
                ).sum()
            ),
        "first_submission_time":
            submissions["upload_time"].min(),
        "last_submission_time":
            submissions["upload_time"].max(),
        "first_action_time":
            actions["created_at"].min(),
        "last_action_time":
            actions["created_at"].max(),
    }

    results = {
        "summary": pd.DataFrame([summary]),
        "time_field_types": field_types,
        "event_inventory": inventory,
        "linkage_audit": linkage_audit,
        "event_time_audit": event_time_audit,
        "interval_coverage": coverage,
        "pass_comparison": comparison,
        "retry_timing": retry_timing,
        "retry_intervals": intervals,
        "eligible_intervals": eligible,
        "feedback_events": feedback_events,
        "timeline": timeline,
        "students": students,
    }

    validate_results(
        enrolled,
        submissions,
        actions,
        feedback_events,
        results,
    )

    results["metadata"] = {
        "unit_id": unit_id,
        "excluded_chapter_id": excluded_chapter_id,
        "date_filter": None,
        "source_schema": "oop_learning",
        "source_tables": [
            "course",
            "chapter",
            "chapter_problems",
            "result",
            "user_actions",
        ],
        "primary_feedback_action": PRIMARY_ACTION,
        "primary_event_meaning":
            "將 viewGradingLog 作為查看評測回饋的候選事件，"
            "實際介面意義仍需配合平台確認",
        "auxiliary_actions": [
            "backToTestResult",
            "viewHistoryRecord",
        ],
        "event_inventory_scope":
            "指定課程修課學生的全部課程操作，"
            "尚未以有效配置限制操作種類盤點",
        "comparison_scope":
            "有效章節與配置的相鄰提交；"
            "本次為五種明確未通過狀態，"
            "且時間區間有效、回饋分組可判定",
        "link_rule":
            "matched 且提交ID、學生、題目配置及章節皆吻合",
        "feedback_window_rule":
            "本次提交時間 < 查看本次提交回饋時間 "
            "< 下一次提交時間",
        "boundary_rule":
            "只有時間邊界事件、無明確區間內查看者，"
            "不納入通過率與間隔比較",
        "sequence_rule":
            "同一學生與配置，依 upload_time NULLS LAST、id 排序",
        "time_basis":
            "沿用原始無時區日期時間，未額外轉換時區",
        "source_timezone_confirmed": False,
        "confirmed_pass_rule":
            "status 精確等於 All_Pass",
        "functional_pass_rule":
            "All_Pass 或 Functional:All_Pass",
        "known_failure_statuses":
            sorted(KNOWN_FAILURES),
        "relationship_note":
            "result.pid = chapter_problems.id "
            "仍需配合平台定義確認",
        "validation_passed": True,
        "warnings": [
            "未觀察到查看紀錄，不代表學生一定沒有查看。",
            "無法關聯的事件不強行配對。",
            "只認定指向本次提交的回饋，不自動納入其他歷史提交。",
            "事件可能為重複開啟，查看次數不是閱讀品質。",
            "僅分析後續有再次提交的區間。",
            "同一學生及題目可貢獻多個區間，資料並非獨立樣本。",
            "下一次通過率不是最終通過率。",
            "功能通過包含確認通過，兩者不能相加。",
            "經過時間包含離線時間，不是修正工時。",
            "整體比較與按錯誤類型比較是同批資料，不可重複加總。",
            "結果呈現關聯，不證明查看回饋造成改善。",
            "時間順序合理，不單獨證明來源時區相同。",
            "提交與操作資料涵蓋時間可能不同。",
            "學生明細必須由網頁後端限制存取權限。",
        ],
    }

    return results


# --------------------------------------------------
# 十三、容易閱讀的終端機摘要
# --------------------------------------------------

def print_results(results):
    s = results["summary"].iloc[0]

    print("\n評測回饋使用分析完成！")
    print("分析結果加總檢查通過。")

    print("\n【分析範圍】")
    print(f"課程 ID：{show_number(s['unit_id'])}")
    print(
        f"修課學生："
        f"{show_number(s['enrolled_students'])} 人"
    )
    print(
        f"有提交學生："
        f"{show_number(s['participating_students'])} 人"
    )
    print(
        f"提交紀錄："
        f"{show_number(s['submission_count'])} 筆"
    )
    print(
        f"已嘗試人題組合："
        f"{show_number(s['attempted_student_assignment_pairs'])} 組"
    )
    print("時間沿用原始紀錄，來源時區仍待確認。")

    print("\n【6.1｜操作事件種類盤點】")

    for row in results["event_inventory"].to_dict("records"):
        print(
            f"• {row['action_type']}："
            f"{show_number(row['event_count'])} 次；"
            f"涉及 {show_number(row['student_count'])} 人"
        )

    print("\n【6.2｜主要回饋事件關聯檢查】")
    print("主要候選事件：viewGradingLog")
    print(
        "候選事件："
        f"{show_number(s['primary_feedback_candidate_event_count'])} 筆"
    )
    print(
        "通過提交、學生、配置及章節關聯檢查："
        f"{show_number(s['verified_primary_feedback_event_count'])} 筆"
    )
    print(
        "未通過關聯檢查、不強行配對："
        f"{show_number(s['unverified_primary_feedback_event_count'])} 筆"
    )

    for row in results["event_time_audit"].to_dict("records"):
        print(f"• {row['action_type']}")
        print(
            "  提交前事件："
            f"{show_number(row['event_before_submission_count'])} 筆；"
            "缺少比較時間："
            f"{show_number(row['missing_comparison_time_count'])} 筆"
        )
        print(
            "  提交至事件的時間中位數："
            f"{show_number(row['median_seconds_after_submission'], 2)} 秒"
        )

    print("\n【6.3｜重試前查看本次回饋】")
    print(
        "全部相鄰提交區間："
        f"{show_number(s['retry_interval_count'])} 個"
    )

    for row in results["interval_coverage"].to_dict("records"):
        print(f"• {row['feedback_group']}")
        print(
            f"  {show_number(row['retry_interval_count'])} 個區間；"
            f"涉及 {show_number(row['student_count'])} 人"
        )
        print(
            "  本次明確未通過："
            f"{show_number(row['current_known_failure_intervals'])} 個區間"
        )

    print("\n【6.4｜下一次通過情況】")
    print("以下只比較本次明確未通過、且時間有效的重試區間。")

    overall = results["pass_comparison"].loc[
        results["pass_comparison"]["analysis_level"]
        == "整體比較"
    ]

    for row in overall.to_dict("records"):
        print(f"• {row['feedback_group']}")
        print(
            "  重試區間："
            f"{show_number(row['retry_interval_count'])} 個；"
            "下一次確認通過："
            f"{show_number(row['next_confirmed_pass_count'])} 個"
        )
        print(
            "  下一次確認通過率："
            f"{show_number(row['next_confirmed_pass_rate_pct'], 2)}%"
        )

    print("\n【按本次錯誤類型比較】")

    by_error = results["pass_comparison"].loc[
        results["pass_comparison"]["analysis_level"]
        == "按本次錯誤類型比較"
    ]

    for error_status in sorted(
        by_error["current_error_status"].unique()
    ):
        label = STATUS_NAMES.get(error_status, error_status)
        print(f"• {label}")

        rows = by_error.loc[
            by_error["current_error_status"] == error_status
        ]

        for row in rows.to_dict("records"):
            short_label = (
                "有查看紀錄"
                if row["feedback_group"] == GROUP_VIEWED
                else "未觀察到查看紀錄"
            )

            print(
                f"  {short_label}："
                f"{show_number(row['retry_interval_count'])} 個區間；"
                "下一次通過率 "
                f"{show_number(row['next_confirmed_pass_rate_pct'], 2)}%"
            )

    print("\n【6.5｜重試間隔比較】")

    for row in results["retry_timing"].to_dict("records"):
        print(f"• {row['feedback_group']}")
        print(
            "  重試間隔中位數："
            f"{show_number(row['median_retry_interval_seconds'], 2)} 秒"
        )
        print(
            "  第25～75百分位數："
            f"{show_number(row['p25_retry_interval_seconds'], 2)}"
            " ～ "
            f"{show_number(row['p75_retry_interval_seconds'], 2)} 秒"
        )
        print(
            "  提交至首次查看中位數："
            f"{show_number(row['median_seconds_to_first_view'], 2)} 秒"
        )
        print(
            "  首次查看至重試中位數："
            f"{show_number(row['median_seconds_from_first_view_to_retry'], 2)} 秒"
        )

    print("\n【回傳資料列數】")

    for key in [
        "summary",
        "time_field_types",
        "event_inventory",
        "linkage_audit",
        "event_time_audit",
        "interval_coverage",
        "pass_comparison",
        "retry_timing",
        "retry_intervals",
        "eligible_intervals",
        "feedback_events",
        "timeline",
        "students",
    ]:
        print(f"• {key}：{len(results[key]):,} 列")

    print("\n【解讀提醒】")
    print("• 未觀察到查看紀錄，不代表一定沒有查看。")
    print("• 下一次通過率不是最終通過率。")
    print("• 有查看組比例較高，不證明查看回饋造成改善。")
    print("• 同一學生可以貢獻多個重試區間。")
    print("• 整體列與分錯誤類型列不可重複加總。")
    print("• 時間間隔包含離線時間，不是修正工時。")
    print("• 個別時間軸已回傳，不在終端機列印學生 ID。")
    print("• 本程式不修改資料庫、不自動匯出資料。")


def main():
    parser = argparse.ArgumentParser(
        description="評測回饋使用分析"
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

    args = parser.parse_args()

    excluded_chapter_id = (
        None
        if args.include_all_chapters
        else args.excluded_chapter_id
    )

    try:
        results = analyze_feedback_usage(
            unit_id=args.unit_id,
            excluded_chapter_id=excluded_chapter_id,
        )

        print_results(results)

    except SQLAlchemyError:
        raise SystemExit(
            "資料庫查詢失敗。請檢查 DATABASE_URL、網路、"
            "資料表欄位及查詢權限。"
            "請勿貼出包含密碼的連線網址。"
        ) from None

    except ValueError as error:
        raise SystemExit(str(error)) from None


if __name__ == "__main__":
    main()