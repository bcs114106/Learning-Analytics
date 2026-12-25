"""
07｜學習進展追蹤分析

整合：
7.1 每週新增與累積通過
7.2 個人每週進展
7.3 每週評測結果比例變化
7.4 前後期間比較

時間沿用原始紀錄，未額外轉換時區。

新增通過：
同一學生、同一題目配置，在目前完整分析範圍內，
第一次符合通過條件時才計入，不因重複提交而重複增加。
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

DEFAULT_COMPARISON_START = "2026-09-07"
DEFAULT_COMPARISON_SPLIT = "2026-10-26"
DEFAULT_COMPARISON_END = "2026-12-14"

STATUS_COUNT_COLUMNS = [
    "confirmed_pass_submission_count",
    "known_failure_submission_count",
    "functional_only_submission_count",
    "other_review_submission_count",
]

WEEK_COUNT_COLUMNS = [
    "submission_count",
    "active_days",
    *STATUS_COUNT_COLUMNS,
    "new_confirmed_pass_pairs",
    "new_functional_pass_pairs",
]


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


def show_number(value, decimals=0):
    if value is None or pd.isna(value):
        return "無資料"

    return f"{float(value):,.{decimals}f}"


def show_date(value):
    if value is None or pd.isna(value):
        return "無資料"

    return pd.Timestamp(value).strftime("%Y-%m-%d")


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

    if is_functional_pass(status):
        return "功能通過，整體待確認"

    return "其他待確認"


def add_week_start(frame, time_column):
    result = frame.copy()

    dates = result[time_column].dt.normalize()

    result["week_start"] = (
        dates
        - pd.to_timedelta(
            dates.dt.day_of_week,
            unit="D",
        )
    )

    return result


def parse_comparison_dates(start, split, end_exclusive):
    dates = []

    for value in [start, split, end_exclusive]:
        try:
            parsed = pd.Timestamp(value)
        except (ValueError, TypeError):
            raise ValueError(
                "比較日期格式錯誤，請使用 YYYY-MM-DD。"
            ) from None

        if pd.isna(parsed) or parsed.tzinfo is not None:
            raise ValueError(
                "比較日期必須是沒有時區的有效日期。"
            )

        if parsed != parsed.normalize():
            raise ValueError(
                "比較日期只接受日期，不接受時分秒。"
            )

        dates.append(parsed)

    start, split, end_exclusive = dates

    if not start < split < end_exclusive:
        raise ValueError(
            "比較日期必須符合：開始日期 < 分界日期 < 結束日期。"
        )

    return start, split, end_exclusive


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
                            r.status,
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

    finally:
        engine.dispose()

    if enrolled["st_id"].isna().any():
        raise ValueError("修課名單存在缺少學生 ID 的紀錄。")

    if assignments["assignment_id"].duplicated().any():
        raise ValueError("題目配置 ID 重複，請檢查資料關聯。")

    if submissions["submission_id"].duplicated().any():
        raise ValueError("提交 ID 重複，請檢查資料關聯。")

    submissions["upload_time"] = pd.to_datetime(
        submissions["upload_time"],
        errors="raise",
    )

    if submissions["upload_time"].dt.tz is not None:
        raise ValueError(
            "提交時間帶有時區資訊，與目前採用的"
            "原始無時區日期時間規則不同。"
        )

    submissions["is_confirmed_pass"] = (
        submissions["status"].map(is_confirmed_pass)
    )

    submissions["is_functional_pass"] = (
        submissions["status"].map(is_functional_pass)
    )

    submissions["status_category"] = (
        submissions["status"].map(status_category)
    )

    category_mapping = {
        "confirmed_pass_submission_count": "確認通過",
        "known_failure_submission_count": "明確未通過",
        "functional_only_submission_count":
            "功能通過，整體待確認",
        "other_review_submission_count": "其他待確認",
    }

    for column, category in category_mapping.items():
        submissions[column] = (
            submissions["status_category"] == category
        ).astype("int64")

    return enrolled, assignments, submissions


# --------------------------------------------------
# 三、每個人題組合的首次通過
# --------------------------------------------------

def build_first_pass_details(submissions, assignments):
    source = submissions.copy()

    source["missing_upload_time"] = (
        source["upload_time"].isna().astype("int64")
    )

    pairs = (
        source.groupby(
            ["st_id", "assignment_id"],
            as_index=False,
            sort=False,
        )
        .agg(
            submission_count=("submission_id", "size"),
            first_submission_time=("upload_time", "min"),
            last_submission_time=("upload_time", "max"),
            has_confirmed_pass=("is_confirmed_pass", "max"),
            has_functional_pass=("is_functional_pass", "max"),
            missing_upload_time_count=(
                "missing_upload_time", "sum"
            ),
        )
    )

    confirmed = (
        source.loc[source["is_confirmed_pass"]]
        .groupby(
            ["st_id", "assignment_id"],
            as_index=False,
            sort=False,
        )
        .agg(
            first_confirmed_pass_time=("upload_time", "min")
        )
    )

    functional = (
        source.loc[source["is_functional_pass"]]
        .groupby(
            ["st_id", "assignment_id"],
            as_index=False,
            sort=False,
        )
        .agg(
            first_functional_pass_time=("upload_time", "min")
        )
    )

    pairs = pairs.merge(
        confirmed,
        on=["st_id", "assignment_id"],
        how="left",
        validate="one_to_one",
    )

    pairs = pairs.merge(
        functional,
        on=["st_id", "assignment_id"],
        how="left",
        validate="one_to_one",
    )

    for column in [
        "first_confirmed_pass_time",
        "first_functional_pass_time",
    ]:
        pairs[column] = pd.to_datetime(
            pairs[column],
            errors="raise",
        )

    return pairs.merge(
        assignments,
        on="assignment_id",
        how="left",
        validate="many_to_one",
    )


# --------------------------------------------------
# 四、7.2 個人每週進展
# --------------------------------------------------

def weekly_new_passes(pairs, time_column, count_column):
    dated = pairs.loc[
        pairs[time_column].notna(),
        ["st_id", time_column],
    ].copy()

    dated = add_week_start(dated, time_column)

    return (
        dated.groupby(
            ["st_id", "week_start"],
            as_index=False,
            sort=False,
        )
        .size()
        .rename(columns={"size": count_column})
    )


def build_student_weekly(enrolled, timed, pairs):
    if timed.empty:
        weeks = pd.DatetimeIndex([])
    else:
        weeks = pd.date_range(
            start=timed["week_start"].min(),
            end=timed["week_start"].max(),
            freq="7D",
        )

    grid = pd.MultiIndex.from_product(
        [
            enrolled["st_id"].tolist(),
            weeks,
        ],
        names=["st_id", "week_start"],
    ).to_frame(index=False)

    grid["week_start"] = pd.to_datetime(
        grid["week_start"]
    )

    # 保持空資料情況下的學生 ID 型態一致。
    grid["st_id"] = grid["st_id"].astype(
        enrolled["st_id"].dtype
    )

    activity = (
        timed.groupby(
            ["st_id", "week_start"],
            as_index=False,
            sort=False,
        )
        .agg(
            submission_count=("submission_id", "size"),
            active_days=("activity_date", "nunique"),
            confirmed_pass_submission_count=(
                "confirmed_pass_submission_count", "sum"
            ),
            known_failure_submission_count=(
                "known_failure_submission_count", "sum"
            ),
            functional_only_submission_count=(
                "functional_only_submission_count", "sum"
            ),
            other_review_submission_count=(
                "other_review_submission_count", "sum"
            ),
        )
    )

    confirmed = weekly_new_passes(
        pairs,
        "first_confirmed_pass_time",
        "new_confirmed_pass_pairs",
    )

    functional = weekly_new_passes(
        pairs,
        "first_functional_pass_time",
        "new_functional_pass_pairs",
    )

    result = grid.merge(
        activity,
        on=["st_id", "week_start"],
        how="left",
        validate="one_to_one",
    )

    result = result.merge(
        confirmed,
        on=["st_id", "week_start"],
        how="left",
        validate="one_to_one",
    )

    result = result.merge(
        functional,
        on=["st_id", "week_start"],
        how="left",
        validate="one_to_one",
    )

    for column in WEEK_COUNT_COLUMNS:
        result[column] = (
            result[column].fillna(0).astype("int64")
        )

    result = result.sort_values(
        ["st_id", "week_start"],
        kind="stable",
    ).reset_index(drop=True)

    groups = result.groupby("st_id", sort=False)

    result["cumulative_confirmed_pass_pairs"] = (
        groups["new_confirmed_pass_pairs"].cumsum()
    )

    result["cumulative_functional_pass_pairs"] = (
        groups["new_functional_pass_pairs"].cumsum()
    )

    result["week_end"] = (
        result["week_start"] + pd.Timedelta(days=6)
    )

    result["confirmed_pass_submission_rate_pct"] = [
        percentage(passed, total)
        for passed, total in zip(
            result["confirmed_pass_submission_count"],
            result["submission_count"],
        )
    ]

    result["known_failure_submission_rate_pct"] = [
        percentage(failed, total)
        for failed, total in zip(
            result["known_failure_submission_count"],
            result["submission_count"],
        )
    ]

    return result


# --------------------------------------------------
# 五、7.1 每週新增與累積通過
# --------------------------------------------------

WEEKLY_PROGRESS_COLUMNS = [
    "week_start",
    "week_end",
    "student_rows",
    "active_students",
    "students_with_new_confirmed_pass",
    "submission_count",
    "new_confirmed_pass_pairs",
    "cumulative_confirmed_pass_pairs",
    "avg_new_confirmed_pass_per_enrolled_student",
    "median_student_cumulative_confirmed_pass",
    "new_functional_pass_pairs",
    "cumulative_functional_pass_pairs",
]


def build_weekly_progress(student_weekly):
    records = []

    for week_start, group in student_weekly.groupby(
        "week_start",
        sort=True,
    ):
        records.append({
            "week_start": week_start,
            "week_end":
                week_start + pd.Timedelta(days=6),
            "student_rows": len(group),

            "active_students":
                int((group["submission_count"] > 0).sum()),

            "students_with_new_confirmed_pass":
                int(
                    (
                        group["new_confirmed_pass_pairs"] > 0
                    ).sum()
                ),

            "submission_count":
                int(group["submission_count"].sum()),

            "new_confirmed_pass_pairs":
                int(group["new_confirmed_pass_pairs"].sum()),

            "cumulative_confirmed_pass_pairs":
                int(
                    group["cumulative_confirmed_pass_pairs"].sum()
                ),

            "avg_new_confirmed_pass_per_enrolled_student":
                rounded(
                    group["new_confirmed_pass_pairs"].mean()
                ),

            "median_student_cumulative_confirmed_pass":
                rounded(
                    group["cumulative_confirmed_pass_pairs"]
                    .median()
                ),

            "new_functional_pass_pairs":
                int(group["new_functional_pass_pairs"].sum()),

            "cumulative_functional_pass_pairs":
                int(
                    group["cumulative_functional_pass_pairs"].sum()
                ),
        })

    return pd.DataFrame(
        records,
        columns=WEEKLY_PROGRESS_COLUMNS,
    )


# --------------------------------------------------
# 六、7.3 每週評測結果比例
# --------------------------------------------------

WEEKLY_RESULT_COLUMNS = [
    "week_start",
    "week_end",
    "submission_count",
    *STATUS_COUNT_COLUMNS,
    "confirmed_pass_submission_rate_pct",
    "known_failure_submission_rate_pct",
    "overall_review_submission_rate_pct",
]


def status_metrics(frame):
    total = len(frame)

    counts = {
        column: int(frame[column].sum())
        for column in STATUS_COUNT_COLUMNS
    }

    return {
        "submission_count": total,
        **counts,

        "confirmed_pass_submission_rate_pct":
            percentage(
                counts["confirmed_pass_submission_count"],
                total,
            ),

        "known_failure_submission_rate_pct":
            percentage(
                counts["known_failure_submission_count"],
                total,
            ),

        "overall_review_submission_rate_pct":
            percentage(
                counts["functional_only_submission_count"]
                + counts["other_review_submission_count"],
                total,
            ),
    }


def build_weekly_results(student_weekly):
    records = []

    for week_start, group in student_weekly.groupby(
        "week_start",
        sort=True,
    ):
        total = int(group["submission_count"].sum())

        counts = {
            column: int(group[column].sum())
            for column in STATUS_COUNT_COLUMNS
        }

        records.append({
            "week_start": week_start,
            "week_end":
                week_start + pd.Timedelta(days=6),
            "submission_count": total,
            **counts,

            "confirmed_pass_submission_rate_pct":
                percentage(
                    counts["confirmed_pass_submission_count"],
                    total,
                ),

            "known_failure_submission_rate_pct":
                percentage(
                    counts["known_failure_submission_count"],
                    total,
                ),

            "overall_review_submission_rate_pct":
                percentage(
                    counts["functional_only_submission_count"]
                    + counts["other_review_submission_count"],
                    total,
                ),
        })

    return pd.DataFrame(
        records,
        columns=WEEKLY_RESULT_COLUMNS,
    )


# --------------------------------------------------
# 七、學生整體摘要
# --------------------------------------------------

STUDENT_COLUMNS = [
    "st_id",
    "submission_count",
    "active_days",
    "active_weeks",
    "attempted_assignment_count",
    "confirmed_passed_assignments",
    "functional_passed_assignments",
    "confirmed_passes_with_time",
    "functional_passes_with_time",
]


def build_students(enrolled, submissions, pairs, student_weekly):
    submission_groups = {
        key: group
        for key, group in submissions.groupby(
            "st_id", sort=False
        )
    }

    pair_groups = {
        key: group
        for key, group in pairs.groupby(
            "st_id", sort=False
        )
    }

    week_groups = {
        key: group
        for key, group in student_weekly.groupby(
            "st_id", sort=False
        )
    }

    records = []

    for student_id in enrolled["st_id"].tolist():
        source = submission_groups.get(
            student_id,
            submissions.iloc[0:0],
        )

        student_pairs = pair_groups.get(
            student_id,
            pairs.iloc[0:0],
        )

        weeks = week_groups.get(
            student_id,
            student_weekly.iloc[0:0],
        )

        records.append({
            "st_id": student_id,
            "submission_count": len(source),

            "active_days":
                source["upload_time"].dt.normalize().nunique(),

            "active_weeks":
                int((weeks["submission_count"] > 0).sum()),

            "attempted_assignment_count": len(student_pairs),

            "confirmed_passed_assignments":
                int(student_pairs["has_confirmed_pass"].sum()),

            "functional_passed_assignments":
                int(student_pairs["has_functional_pass"].sum()),

            "confirmed_passes_with_time":
                int(
                    student_pairs["first_confirmed_pass_time"]
                    .notna().sum()
                ),

            "functional_passes_with_time":
                int(
                    student_pairs["first_functional_pass_time"]
                    .notna().sum()
                ),
        })

    return pd.DataFrame(
        records,
        columns=STUDENT_COLUMNS,
    )


# --------------------------------------------------
# 八、7.4 前後期間比較
# --------------------------------------------------

def build_period_comparison(
    enrolled,
    timed,
    pairs,
    comparison_dates,
):
    start, split, end_exclusive = comparison_dates

    first_days = (split - start).days
    second_days = (end_exclusive - split).days

    if first_days == 49 and second_days == 49:
        names = ["前7週", "後7週"]
    else:
        names = ["前期", "後期"]

    periods = [
        (names[0], start, split),
        (names[1], split, end_exclusive),
    ]

    period_records = []
    student_records = []

    for period_name, period_start, period_end in periods:
        source = timed.loc[
            (timed["upload_time"] >= period_start)
            & (timed["upload_time"] < period_end)
        ]

        new_confirmed = pairs.loc[
            (pairs["first_confirmed_pass_time"] >= period_start)
            & (pairs["first_confirmed_pass_time"] < period_end)
        ]

        new_functional = pairs.loc[
            (pairs["first_functional_pass_time"] >= period_start)
            & (pairs["first_functional_pass_time"] < period_end)
        ]

        cumulative_confirmed = pairs.loc[
            pairs["first_confirmed_pass_time"] < period_end
        ]

        cumulative_functional = pairs.loc[
            pairs["first_functional_pass_time"] < period_end
        ]

        period_records.append({
            "period_name": period_name,
            "period_start": period_start,
            "period_end":
                period_end - pd.Timedelta(days=1),
            "period_end_exclusive": period_end,
            "calendar_days": (period_end - period_start).days,
            "enrolled_students": len(enrolled),
            "active_students": source["st_id"].nunique(),

            "student_active_days":
                len(
                    source[
                        ["st_id", "activity_date"]
                    ].drop_duplicates()
                ),

            **status_metrics(source),

            "new_confirmed_pass_pairs": len(new_confirmed),
            "new_functional_pass_pairs": len(new_functional),

            "cumulative_confirmed_pass_pairs":
                len(cumulative_confirmed),

            "cumulative_functional_pass_pairs":
                len(cumulative_functional),

            "avg_new_confirmed_pass_per_enrolled_student":
                rounded(
                    len(new_confirmed) / len(enrolled)
                )
                if len(enrolled) else None,
        })

        source_groups = {
            key: group
            for key, group in source.groupby(
                "st_id", sort=False
            )
        }

        new_confirmed_counts = (
            new_confirmed.groupby("st_id").size().to_dict()
        )

        new_functional_counts = (
            new_functional.groupby("st_id").size().to_dict()
        )

        cumulative_confirmed_counts = (
            cumulative_confirmed.groupby("st_id")
            .size().to_dict()
        )

        cumulative_functional_counts = (
            cumulative_functional.groupby("st_id")
            .size().to_dict()
        )

        for student_id in enrolled["st_id"].tolist():
            student_source = source_groups.get(
                student_id,
                source.iloc[0:0],
            )

            student_records.append({
                "period_name": period_name,
                "period_start": period_start,
                "period_end":
                    period_end - pd.Timedelta(days=1),
                "st_id": student_id,
                "active_days":
                    student_source["activity_date"].nunique(),

                **status_metrics(student_source),

                "new_confirmed_pass_pairs":
                    new_confirmed_counts.get(student_id, 0),

                "new_functional_pass_pairs":
                    new_functional_counts.get(student_id, 0),

                "cumulative_confirmed_pass_pairs":
                    cumulative_confirmed_counts.get(
                        student_id, 0
                    ),

                "cumulative_functional_pass_pairs":
                    cumulative_functional_counts.get(
                        student_id, 0
                    ),
            })

    period_columns = [
        "period_name",
        "period_start",
        "period_end",
        "period_end_exclusive",
        "calendar_days",
        "enrolled_students",
        "active_students",
        "student_active_days",
        "submission_count",
        *STATUS_COUNT_COLUMNS,
        "confirmed_pass_submission_rate_pct",
        "known_failure_submission_rate_pct",
        "overall_review_submission_rate_pct",
        "new_confirmed_pass_pairs",
        "new_functional_pass_pairs",
        "cumulative_confirmed_pass_pairs",
        "cumulative_functional_pass_pairs",
        "avg_new_confirmed_pass_per_enrolled_student",
    ]

    student_period_columns = [
        "period_name",
        "period_start",
        "period_end",
        "st_id",
        "active_days",
        "submission_count",
        *STATUS_COUNT_COLUMNS,
        "confirmed_pass_submission_rate_pct",
        "known_failure_submission_rate_pct",
        "overall_review_submission_rate_pct",
        "new_confirmed_pass_pairs",
        "new_functional_pass_pairs",
        "cumulative_confirmed_pass_pairs",
        "cumulative_functional_pass_pairs",
    ]

    return (
        pd.DataFrame(
            period_records,
            columns=period_columns,
        ),
        pd.DataFrame(
            student_records,
            columns=student_period_columns,
        ),
    )


# --------------------------------------------------
# 九、加總檢查
# --------------------------------------------------

def validate_results(
    enrolled,
    submissions,
    timed,
    pairs,
    comparison_dates,
    results,
):
    def require(condition, message):
        if not condition:
            raise ValueError(
                "分析結果檢查失敗：" + message
            )

    weekly = results["weekly_progress"]
    student_weekly = results["student_weekly"]
    weekly_results = results["weekly_results"]
    students = results["students"]
    periods = results["period_comparison"]
    student_periods = results["student_period_comparison"]

    require(
        pairs["submission_count"].sum() == len(submissions),
        "人題組合提交加總不一致。",
    )

    require(
        len(student_weekly) == len(enrolled) * len(weekly),
        "個人每週明細列數不一致。",
    )

    require(
        (weekly["student_rows"] == len(enrolled)).all(),
        "每週沒有完整保留修課名單。",
    )

    require(
        weekly["submission_count"].sum() == len(timed),
        "每週提交次數加總不一致。",
    )

    require(
        student_weekly["submission_count"].sum() == len(timed),
        "個人每週提交次數加總不一致。",
    )

    require(
        weekly_results["submission_count"].sum() == len(timed),
        "每週評測結果提交加總不一致。",
    )

    require(
        (
            weekly_results[STATUS_COUNT_COLUMNS].sum(axis=1)
            == weekly_results["submission_count"]
        ).all(),
        "每週四類評測結果加總不一致。",
    )

    for column in STATUS_COUNT_COLUMNS:
        require(
            weekly_results[column].sum() == timed[column].sum(),
            f"{column} 的每週加總不一致。",
        )

    pass_definitions = [
        (
            "first_confirmed_pass_time",
            "new_confirmed_pass_pairs",
            "cumulative_confirmed_pass_pairs",
        ),
        (
            "first_functional_pass_time",
            "new_functional_pass_pairs",
            "cumulative_functional_pass_pairs",
        ),
    ]

    for time_column, new_column, cumulative_column in pass_definitions:
        expected = int(pairs[time_column].notna().sum())

        require(
            weekly[new_column].sum() == expected,
            f"{new_column} 加總不一致。",
        )

        require(
            (
                weekly[cumulative_column]
                == weekly[new_column].cumsum()
            ).all(),
            f"{cumulative_column} 計算不一致。",
        )

        expected_student_cumulative = (
            student_weekly.groupby("st_id", sort=False)[
                new_column
            ].cumsum()
        )

        require(
            (
                student_weekly[cumulative_column]
                == expected_student_cumulative
            ).all(),
            f"個人 {cumulative_column} 計算不一致。",
        )

    require(
        (
            student_weekly["cumulative_functional_pass_pairs"]
            >= student_weekly["cumulative_confirmed_pass_pairs"]
        ).all(),
        "個人累積功能通過小於確認通過。",
    )

    require(
        len(students) == len(enrolled),
        "學生摘要列數不一致。",
    )

    require(
        students["submission_count"].sum() == len(submissions),
        "學生摘要提交次數加總不一致。",
    )

    start, _, end_exclusive = comparison_dates

    covered = timed.loc[
        (timed["upload_time"] >= start)
        & (timed["upload_time"] < end_exclusive)
    ]

    require(
        periods["submission_count"].sum() == len(covered),
        "期間提交加總不一致。",
    )

    for time_column, new_column, _ in pass_definitions:
        expected_new = int(
            (
                (pairs[time_column] >= start)
                & (pairs[time_column] < end_exclusive)
            ).sum()
        )

        require(
            periods[new_column].sum() == expected_new,
            f"期間 {new_column} 加總不一致。",
        )

    require(
        len(student_periods) == len(enrolled) * 2,
        "個人期間比較明細列數不一致。",
    )

    for period in periods.to_dict("records"):
        details = student_periods.loc[
            student_periods["period_name"]
            == period["period_name"]
        ]

        for column in [
            "submission_count",
            "new_confirmed_pass_pairs",
            "new_functional_pass_pairs",
            "cumulative_confirmed_pass_pairs",
            "cumulative_functional_pass_pairs",
        ]:
            require(
                details[column].sum() == period[column],
                f"{period['period_name']} 的個人 {column} 加總不一致。",
            )


# --------------------------------------------------
# 十、提供給網頁或 AI Agent 的分析函式
# --------------------------------------------------

def analyze_learning_progress(
    unit_id=64,
    excluded_chapter_id=740,
    comparison_start=DEFAULT_COMPARISON_START,
    comparison_split=DEFAULT_COMPARISON_SPLIT,
    comparison_end_exclusive=DEFAULT_COMPARISON_END,
):
    comparison_dates = parse_comparison_dates(
        comparison_start,
        comparison_split,
        comparison_end_exclusive,
    )

    enrolled, assignments, submissions = read_source_data(
        unit_id,
        excluded_chapter_id,
    )

    timed = submissions.loc[
        submissions["upload_time"].notna()
    ].copy()

    timed["activity_date"] = (
        timed["upload_time"].dt.normalize()
    )

    timed = add_week_start(timed, "upload_time")

    pairs = build_first_pass_details(
        submissions,
        assignments,
    )

    student_weekly = build_student_weekly(
        enrolled,
        timed,
        pairs,
    )

    weekly_progress = build_weekly_progress(student_weekly)
    weekly_results = build_weekly_results(student_weekly)

    students = build_students(
        enrolled,
        submissions,
        pairs,
        student_weekly,
    )

    period_comparison, student_period_comparison = (
        build_period_comparison(
            enrolled,
            timed,
            pairs,
            comparison_dates,
        )
    )

    start, split, end_exclusive = comparison_dates

    outside_comparison = timed.loc[
        (timed["upload_time"] < start)
        | (timed["upload_time"] >= end_exclusive)
    ]

    summary = {
        "unit_id": unit_id,
        "enrolled_students": len(enrolled),
        "participating_students":
            submissions["st_id"].nunique(),
        "no_submission_students":
            len(enrolled) - submissions["st_id"].nunique(),
        "reference_assignment_count": len(assignments),
        "submission_count": len(submissions),
        "timed_submission_count": len(timed),
        "missing_upload_time_count":
            len(submissions) - len(timed),
        "attempted_student_assignment_pairs": len(pairs),

        "confirmed_passed_pairs":
            int(pairs["has_confirmed_pass"].sum()),

        "functional_passed_pairs":
            int(pairs["has_functional_pass"].sum()),

        "confirmed_pass_pairs_with_time":
            int(pairs["first_confirmed_pass_time"].notna().sum()),

        "functional_pass_pairs_with_time":
            int(pairs["first_functional_pass_time"].notna().sum()),

        "confirmed_pass_pairs_without_time":
            int(
                (
                    pairs["has_confirmed_pass"]
                    & pairs["first_confirmed_pass_time"].isna()
                ).sum()
            ),

        "functional_pass_pairs_without_time":
            int(
                (
                    pairs["has_functional_pass"]
                    & pairs["first_functional_pass_time"].isna()
                ).sum()
            ),

        "week_count": len(weekly_progress),
        "student_weekly_rows": len(student_weekly),
        "first_submission_time":
            submissions["upload_time"].min(),
        "last_submission_time":
            submissions["upload_time"].max(),

        "latest_median_student_cumulative_confirmed_pass":
            weekly_progress[
                "median_student_cumulative_confirmed_pass"
            ].iloc[-1]
            if not weekly_progress.empty else None,

        "comparison_start": start,
        "comparison_split": split,
        "comparison_end_exclusive": end_exclusive,
        "first_period_days": (split - start).days,
        "second_period_days": (end_exclusive - split).days,
        "timed_submissions_outside_comparison_periods":
            len(outside_comparison),

        **{
            column: int(submissions[column].sum())
            for column in STATUS_COUNT_COLUMNS
        },
    }

    results = {
        "summary": pd.DataFrame([summary]),
        "weekly_progress": weekly_progress,
        "student_weekly": student_weekly,
        "weekly_results": weekly_results,
        "students": students,
        "first_pass_details": pairs,
        "period_comparison": period_comparison,
        "student_period_comparison": student_period_comparison,
    }

    validate_results(
        enrolled,
        submissions,
        timed,
        pairs,
        comparison_dates,
        results,
    )

    results["metadata"] = {
        "unit_id": unit_id,
        "excluded_chapter_id": excluded_chapter_id,
        "source_schema": "oop_learning",
        "source_tables": [
            "course",
            "chapter",
            "chapter_problems",
            "result",
        ],
        "source_date_filter": None,
        "time_basis":
            "沿用原始無時區日期時間，未額外轉換時區",
        "source_timezone_confirmed": False,
        "week_definition": "星期一至星期日",
        "weekly_calendar_scope":
            "首次至最後一次有時間紀錄的提交所在週",
        "confirmed_pass_rule":
            "status 精確等於 All_Pass",
        "functional_pass_rule":
            "All_Pass 或 Functional:All_Pass",
        "new_pass_rule":
            "同一學生、同一配置在完整分析範圍內的首次通過，"
            "不因週別或比較期間切換而重算",
        "cumulative_rule":
            "累積截至該週或該期末的首次通過組合數",
        "weekly_result_rate_denominator":
            "該週有時間紀錄的提交次數",
        "comparison_start": start.date().isoformat(),
        "comparison_split": split.date().isoformat(),
        "comparison_end_exclusive":
            end_exclusive.date().isoformat(),
        "comparison_periods_equal_length":
            (split - start) == (end_exclusive - split),
        "relationship_note":
            "result.pid = chapter_problems.id "
            "仍需配合平台定義確認",
        "validation_passed": True,
        "warnings": [
            "累積通過數增加不直接證明能力提升。",
            "目前為參考進展，不是正式課程完成率。",
            "同一配置重複通過，不重複計入新增通過。",
            "功能通過包含確認通過，但首次通過週別可能不同。",
            "當週新增功能通過數不一定大於新增確認通過數。",
            "確認通過提交次數與新增通過組合數不同。",
            "明確未通過提交比例不是全部錯誤的完整比例。",
            "待確認提交保留在比例分母中。",
            "沒有提交的週，提交結果比例保留為無資料。",
            "缺少提交時間者不能分配到特定週或期間。",
            "不同週或期間的學生、題目及評測條件可能不同。",
            "累積數不可跨週或跨期間相加。",
            "預設比較日期依目前課程設定，其他課程須調整。",
            "個人明細必須由網頁後端限制存取權限。",
        ],
    }

    return results


# --------------------------------------------------
# 十一、容易閱讀的終端機摘要
# --------------------------------------------------

def print_results(results):
    s = results["summary"].iloc[0]

    print("\n學習進展追蹤分析完成！")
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
    print(
        f"時間範圍："
        f"{show_date(s['first_submission_time'])}"
        " ～ "
        f"{show_date(s['last_submission_time'])}"
    )
    print(
        f"缺少提交時間："
        f"{show_number(s['missing_upload_time_count'])} 筆"
    )

    print("\n【7.1｜每週新增與累積通過】")

    for row in results["weekly_progress"].to_dict("records"):
        print(
            f"• {show_date(row['week_start'])}"
            f" ～ {show_date(row['week_end'])}"
        )
        print(
            "  新增確認通過："
            f"{show_number(row['new_confirmed_pass_pairs'])} 組；"
            "累積："
            f"{show_number(row['cumulative_confirmed_pass_pairs'])} 組"
        )
        print(
            "  新增功能通過："
            f"{show_number(row['new_functional_pass_pairs'])} 組；"
            "累積："
            f"{show_number(row['cumulative_functional_pass_pairs'])} 組"
        )

    print("\n【7.2｜個人每週進展】")
    print(
        f"週數：{show_number(s['week_count'])} 週"
    )
    print(
        "完整個人每週明細："
        f"{show_number(s['student_weekly_rows'])} 列"
    )
    print("每週保留全部修課學生，未提交者也保留。")
    print(
        "最後一週個人累積確認通過中位數："
        f"{show_number(s['latest_median_student_cumulative_confirmed_pass'], 2)} 個配置"
    )

    print("\n【7.3｜每週評測結果比例】")

    for row in results["weekly_results"].to_dict("records"):
        print(
            f"• {show_date(row['week_start'])}"
            f" ～ {show_date(row['week_end'])}"
        )
        print(
            f"  提交 {show_number(row['submission_count'])} 次；"
            "確認通過 "
            f"{show_number(row['confirmed_pass_submission_rate_pct'], 2)}%；"
            "明確未通過 "
            f"{show_number(row['known_failure_submission_rate_pct'], 2)}%；"
            "整體待確認 "
            f"{show_number(row['overall_review_submission_rate_pct'], 2)}%"
        )

    print("\n【7.4｜前後期間比較】")

    for row in results["period_comparison"].to_dict("records"):
        print(
            f"• {row['period_name']}："
            f"{show_date(row['period_start'])}"
            f" ～ {show_date(row['period_end'])}"
        )
        print(
            f"  {show_number(row['calendar_days'])} 天；"
            f"活躍 {show_number(row['active_students'])} 人；"
            f"提交 {show_number(row['submission_count'])} 次"
        )
        print(
            "  新增確認通過："
            f"{show_number(row['new_confirmed_pass_pairs'])} 組；"
            "新增功能通過："
            f"{show_number(row['new_functional_pass_pairs'])} 組"
        )
        print(
            "  確認通過提交比例："
            f"{show_number(row['confirmed_pass_submission_rate_pct'], 2)}%；"
            "明確未通過："
            f"{show_number(row['known_failure_submission_rate_pct'], 2)}%；"
            "整體待確認："
            f"{show_number(row['overall_review_submission_rate_pct'], 2)}%"
        )

    if s["first_period_days"] != s["second_period_days"]:
        print("注意：兩個比較期間長度不同，總量不宜直接比較。")

    if s["timed_submissions_outside_comparison_periods"] > 0:
        print(
            "注意：比較日期以外仍有 "
            f"{show_number(s['timed_submissions_outside_comparison_periods'])}"
            " 筆有時間紀錄的提交；週趨勢仍保留這些紀錄。"
        )

    print("\n【回傳資料列數】")

    for key in [
        "summary",
        "weekly_progress",
        "student_weekly",
        "weekly_results",
        "students",
        "first_pass_details",
        "period_comparison",
        "student_period_comparison",
    ]:
        print(f"• {key}：{len(results[key]):,} 列")

    print("\n【解讀提醒】")
    print("• 新增通過只計目前資料範圍內的首次通過。")
    print("• 通過提交次數與新增通過組合數不同。")
    print("• 功能通過包含確認通過，但首次通過週別可能不同。")
    print("• 累積數不能跨週或跨期間相加。")
    print("• 未通過比例變化需搭配待確認比例與題目情況。")
    print("• 目前追蹤可觀察進展，不直接判定能力提升。")
    print("• 時間沿用原始紀錄，來源時區仍待確認。")
    print("• 個人明細已回傳，不在終端機列印學生 ID。")
    print("• 本程式不修改資料庫、不自動匯出資料。")


def main():
    parser = argparse.ArgumentParser(
        description="學習進展追蹤分析"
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
        "--comparison-start",
        default=DEFAULT_COMPARISON_START,
        help="前期開始日期，預設 2026-09-07",
    )

    parser.add_argument(
        "--comparison-split",
        default=DEFAULT_COMPARISON_SPLIT,
        help="後期開始日期，預設 2026-10-26",
    )

    parser.add_argument(
        "--comparison-end-exclusive",
        default=DEFAULT_COMPARISON_END,
        help="比較結束日期，不含當天，預設 2026-12-14",
    )

    args = parser.parse_args()

    excluded_chapter_id = (
        None
        if args.include_all_chapters
        else args.excluded_chapter_id
    )

    try:
        results = analyze_learning_progress(
            unit_id=args.unit_id,
            excluded_chapter_id=excluded_chapter_id,
            comparison_start=args.comparison_start,
            comparison_split=args.comparison_split,
            comparison_end_exclusive=args.comparison_end_exclusive,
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
