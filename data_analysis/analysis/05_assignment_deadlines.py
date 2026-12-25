"""
05｜作業期限行為分析（參考版）

整合：
5.1 時間欄位確認
5.2 期限格式、轉換及章節與題目期限差異
5.3 首次提交距截止時間
5.4 參考作答區間內通過情況
5.5 截止前後提交分布

直接連線 Supabase，只查詢資料，不修改資料庫。

注意：
1. 提交時間的來源時區尚未確認。
2. 預設暫將 upload_time 視為 Asia/Taipei 的當地時間。
3. 使用 chapter_problems 的開始及截止時間作為參考。
4. 結果不是正式準時完成率或最終逾期名單。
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


BUCKET_NAMES = {
    1: "開放前提交",
    2: "截止前7天以上",
    3: "截止前1天以上、未滿7天",
    4: "截止前1小時以上、未滿1天",
    5: "截止前未滿1小時，含截止當下",
    6: "截止後提交",
    7: "缺少提交時間",
    8: "期限缺失或時間區間無效",
}

FIRST_BEFORE = "開放前首次提交"
FIRST_WITHIN = "參考作答區間內首次提交"
FIRST_AFTER = "截止後首次提交"
FIRST_MISSING = "缺少提交時間"
FIRST_INVALID = "期限缺失或時間區間無效"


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


def median(values):
    series = pd.Series(
        list(values),
        dtype="float64",
    ).dropna()

    return None if series.empty else float(series.median())


def show_number(value, decimals=0):
    if value is None or pd.isna(value):
        return "無資料"

    return f"{float(value):,.{decimals}f}"


def show_time(value):
    if value is None or pd.isna(value):
        return "無資料"

    return pd.Timestamp(value).strftime(
        "%Y-%m-%d %H:%M:%S"
    )


def is_confirmed_pass(status):
    return isinstance(status, str) and status == "All_Pass"


def is_functional_pass(status):
    if is_confirmed_pass(status):
        return True

    if not isinstance(status, str):
        return False

    parts = status.split("|Functional:")

    return len(parts) > 1 and parts[1] == "All_Pass"


def valid_unix_seconds(value):
    if value is None or pd.isna(value):
        return False

    return 1000000000 <= value <= 9999999999


def make_frame(records, columns):
    return pd.DataFrame(records, columns=columns)


# --------------------------------------------------
# 二、Supabase 查詢
# --------------------------------------------------

SCOPE_SQL = """
WITH selected_chapters AS (
    SELECT
        ch.id,
        ch.name,
        ch.start_time,
        ch.end_time
    FROM oop_learning.chapter ch
    WHERE ch.unit_id = :unit_id
      AND ch.valid = 1
      AND (
          :excluded_chapter_id IS NULL
          OR ch.id <> :excluded_chapter_id
      )
),

selected_assignments AS (
    SELECT
        cp.id AS assignment_id,
        cp.reference_id,
        cp.chap_id AS chapter_id,
        cp.start_time AS assignment_start_raw,
        cp.end_time AS assignment_end_raw,
        ch.start_time AS chapter_start_raw,
        ch.end_time AS chapter_end_raw,
        ch.name AS chapter_name
    FROM oop_learning.chapter_problems cp
    JOIN selected_chapters ch
      ON ch.id = cp.chap_id
    WHERE cp.valid = 1
)
"""


def epoch_expression(column, timezone_parameter):
    """
    column 與 timezone_parameter 只由程式內固定名稱提供，
    不接受使用者輸入 SQL 欄位名稱。

    目前僅將已確認的 10 位正整數依 Unix 秒轉換。
    其他格式保留為 NULL，留待盤點。
    """
    return f"""
        CASE
            WHEN a.{column}
                 BETWEEN 1000000000 AND 9999999999
            THEN
                TO_TIMESTAMP(
                    a.{column}::double precision
                ) AT TIME ZONE {timezone_parameter}
            ELSE NULL
        END
    """


def read_source_data(
    unit_id,
    excluded_chapter_id,
    assumed_upload_timezone,
):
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
        "assumed_upload_timezone": assumed_upload_timezone,
    }

    conversion_columns = [
        (
            "assignment_start_raw",
            ":assumed_upload_timezone",
            "reference_start_time",
        ),
        (
            "assignment_end_raw",
            ":assumed_upload_timezone",
            "reference_end_time",
        ),
        (
            "chapter_start_raw",
            ":assumed_upload_timezone",
            "chapter_reference_start_time",
        ),
        (
            "chapter_end_raw",
            ":assumed_upload_timezone",
            "chapter_reference_end_time",
        ),
        (
            "assignment_start_raw",
            "'UTC'",
            "assignment_start_utc",
        ),
        (
            "assignment_end_raw",
            "'UTC'",
            "assignment_end_utc",
        ),
        (
            "assignment_start_raw",
            "'Asia/Taipei'",
            "assignment_start_taipei",
        ),
        (
            "assignment_end_raw",
            "'Asia/Taipei'",
            "assignment_end_taipei",
        ),
    ]

    conversion_sql = ",\n".join(
        epoch_expression(column, zone) + f" AS {alias}"
        for column, zone, alias in conversion_columns
    )

    assignment_sql = (
        SCOPE_SQL
        + """
        SELECT
            a.*,
            p.title AS problem_title,
            p.manual_judge,
        """
        + conversion_sql
        + """
        FROM selected_assignments a
        LEFT JOIN oop_learning.problem p
          ON p.id = a.reference_id
        ORDER BY a.chapter_id, a.assignment_id
        """
    )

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
                                  table_name = 'result'
                                  AND column_name = 'upload_time'
                              )
                              OR
                              (
                                  table_name IN (
                                      'chapter',
                                      'chapter_problems'
                                  )
                                  AND column_name IN (
                                      'start_time',
                                      'end_time'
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

                chapters = pd.read_sql_query(
                    text(
                        SCOPE_SQL
                        + """
                        SELECT *
                        FROM selected_chapters
                        ORDER BY id
                        """
                    ),
                    connection,
                    params=params,
                )

                assignments = pd.read_sql_query(
                    text(assignment_sql),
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
                        JOIN selected_assignments a
                          ON a.assignment_id = r.pid
                        WHERE EXISTS (
                            SELECT 1
                            FROM oop_learning.course c
                            WHERE c.unit_id = :unit_id
                              AND c.st_id = r.st_id
                        )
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
        raise ValueError(
            "修課名單存在缺少學生 ID 的紀錄。"
        )

    if assignments["assignment_id"].duplicated().any():
        raise ValueError(
            "題目配置 ID 重複，請檢查題目名稱串接關係。"
        )

    if submissions["submission_id"].duplicated().any():
        raise ValueError(
            "提交 ID 重複，請檢查資料關聯。"
        )

    submissions["upload_time"] = pd.to_datetime(
        submissions["upload_time"],
        errors="raise",
    )

    if submissions["upload_time"].dt.tz is not None:
        raise ValueError(
            "upload_time 帶有時區資訊，"
            "與目前的無時區時間比較方式不同，請先確認。"
        )

    for _, _, alias in conversion_columns:
        assignments[alias] = pd.to_datetime(
            assignments[alias],
            errors="raise",
        )

    return (
        field_types,
        enrolled,
        chapters,
        assignments,
        submissions,
    )


# --------------------------------------------------
# 三、5.2 原始期限盤點
# --------------------------------------------------

def build_raw_time_audit(chapters, assignments):
    sources = [
        ("chapter.start_time", chapters["start_time"]),
        ("chapter.end_time", chapters["end_time"]),
        (
            "chapter_problems.start_time",
            assignments["assignment_start_raw"],
        ),
        (
            "chapter_problems.end_time",
            assignments["assignment_end_raw"],
        ),
    ]

    records = []

    for field_name, values in sources:
        nonnull = values.dropna()

        ten_digit = nonnull.map(valid_unix_seconds)

        thirteen_digit = nonnull.map(
            lambda value:
                1000000000000 <= value <= 9999999999999
        )

        records.append({
            "field_name": field_name,
            "record_count": len(values),
            "null_count": int(values.isna().sum()),
            "zero_count": int((nonnull == 0).sum()),
            "negative_count": int((nonnull < 0).sum()),
            "min_raw_time":
                nonnull.min() if not nonnull.empty else None,
            "max_raw_time":
                nonnull.max() if not nonnull.empty else None,
            "positive_10_digit_count":
                int(ten_digit.sum()),
            "positive_13_digit_count":
                int(thirteen_digit.sum()),
            "other_positive_value_count":
                int(
                    (
                        (nonnull > 0)
                        & ~ten_digit
                        & ~thirteen_digit
                    ).sum()
                ),
        })

    return pd.DataFrame(records)


# --------------------------------------------------
# 四、提交分類與通過判定
# --------------------------------------------------

def submission_bucket(upload_time, start_time, end_time, valid):
    if pd.isna(upload_time):
        return 7

    if not valid:
        return 8

    if upload_time < start_time:
        return 1

    if upload_time > end_time:
        return 6

    hours_before = (
        end_time - upload_time
    ).total_seconds() / 3600

    if hours_before >= 168:
        return 2

    if hours_before >= 24:
        return 3

    if hours_before >= 1:
        return 4

    return 5


def first_submission_category(
    upload_time,
    start_time,
    end_time,
    valid,
):
    if pd.isna(upload_time):
        return FIRST_MISSING

    if not valid:
        return FIRST_INVALID

    if upload_time < start_time:
        return FIRST_BEFORE

    if upload_time <= end_time:
        return FIRST_WITHIN

    return FIRST_AFTER


PAIR_COLUMNS = [
    "st_id",
    "assignment_id",
    "submission_count",
    "first_submission_time",
    "first_submission_category",
    "hours_before_deadline",
    "ever_confirmed_pass",
    "confirmed_pass_in_window",
    "functional_pass_in_window",
    "confirmed_pass_only_outside_window",
    "confirmed_pass_without_comparable_time",
]


def build_pair_details(submissions):
    records = []

    for (student_id, assignment_id), group in submissions.groupby(
        ["st_id", "assignment_id"],
        sort=False,
    ):
        first_time = group["upload_time"].min()
        start_time = group["reference_start_time"].iloc[0]
        end_time = group["reference_end_time"].iloc[0]
        valid = bool(group["valid_reference_window"].iloc[0])

        ever_confirmed = bool(
            group["is_confirmed_pass"].any()
        )

        confirmed_in_window = bool(
            (
                group["is_confirmed_pass"]
                & group["within_reference_window"]
            ).any()
        )

        functional_in_window = bool(
            (
                group["is_functional_pass"]
                & group["within_reference_window"]
            ).any()
        )

        confirmed_outside = bool(
            (
                group["is_confirmed_pass"]
                & group["has_comparable_time"]
                & ~group["within_reference_window"]
            ).any()
        )

        hours_before = None

        if valid and pd.notna(first_time):
            hours_before = (
                end_time - first_time
            ).total_seconds() / 3600

        records.append({
            "st_id": student_id,
            "assignment_id": assignment_id,
            "submission_count": len(group),
            "first_submission_time": first_time,

            "first_submission_category":
                first_submission_category(
                    first_time,
                    start_time,
                    end_time,
                    valid,
                ),

            "hours_before_deadline": hours_before,
            "ever_confirmed_pass": ever_confirmed,
            "confirmed_pass_in_window": confirmed_in_window,
            "functional_pass_in_window": functional_in_window,

            "confirmed_pass_only_outside_window":
                ever_confirmed
                and not confirmed_in_window
                and confirmed_outside,

            "confirmed_pass_without_comparable_time":
                ever_confirmed
                and not confirmed_in_window
                and not confirmed_outside,
        })

    return make_frame(records, PAIR_COLUMNS)


def pair_metrics(frame):
    categories = frame["first_submission_category"]

    return {
        "attempted_student_assignment_pairs": len(frame),

        "first_before_start_pairs":
            int((categories == FIRST_BEFORE).sum()),

        "first_within_reference_window_pairs":
            int((categories == FIRST_WITHIN).sum()),

        "first_after_deadline_pairs":
            int((categories == FIRST_AFTER).sum()),

        "missing_first_submission_time_pairs":
            int((categories == FIRST_MISSING).sum()),

        "invalid_reference_window_pairs":
            int((categories == FIRST_INVALID).sum()),

        "median_hours_before_deadline":
            rounded(median(frame["hours_before_deadline"])),

        "ever_confirmed_pass_pairs":
            int(frame["ever_confirmed_pass"].sum()),

        "confirmed_pass_in_window_pairs":
            int(frame["confirmed_pass_in_window"].sum()),

        "functional_pass_in_window_pairs":
            int(frame["functional_pass_in_window"].sum()),

        "no_confirmed_pass_in_window_pairs":
            len(frame)
            - int(frame["confirmed_pass_in_window"].sum()),

        "confirmed_pass_only_outside_window_pairs":
            int(
                frame["confirmed_pass_only_outside_window"].sum()
            ),

        "confirmed_pass_without_comparable_time_pairs":
            int(
                frame[
                    "confirmed_pass_without_comparable_time"
                ].sum()
            ),

        "confirmed_pass_in_window_rate_among_attempted_pct":
            percentage(
                int(frame["confirmed_pass_in_window"].sum()),
                len(frame),
            ),
    }


# --------------------------------------------------
# 五、5.5 截止前後提交分布
# --------------------------------------------------

def build_submission_distribution(submissions):
    groups = {
        key: group
        for key, group in submissions.groupby(
            "bucket_order",
            sort=False,
        )
    }

    bucket_orders = list(range(1, 8))

    # 若未來有無法比較的期限，另外列出，不強行分類。
    if 8 in groups:
        bucket_orders.append(8)

    records = []

    for order in bucket_orders:
        group = groups.get(order)

        count = len(group) if group is not None else 0

        records.append({
            "bucket_order": order,
            "time_bucket": BUCKET_NAMES[order],
            "submission_count": count,

            "pct_of_all_submissions":
                percentage(count, len(submissions)),

            "student_count":
                int(group["st_id"].nunique())
                if group is not None else 0,

            "assignment_count":
                int(group["assignment_id"].nunique())
                if group is not None else 0,

            "student_assignment_pairs":
                len(
                    group[
                        ["st_id", "assignment_id"]
                    ].drop_duplicates()
                )
                if group is not None else 0,
        })

    return pd.DataFrame(records)


# --------------------------------------------------
# 六、題目與學生明細
# --------------------------------------------------

def build_assignment_results(
    assignments,
    pair_details,
    submissions,
    enrolled_count,
    reference_observation_time,
):
    pair_groups = {
        key: group
        for key, group in pair_details.groupby(
            "assignment_id",
            sort=False,
        )
    }

    submission_groups = {
        key: group
        for key, group in submissions.groupby(
            "assignment_id",
            sort=False,
        )
    }

    records = []

    for assignment in assignments.to_dict("records"):
        assignment_id = assignment["assignment_id"]

        pairs = pair_groups.get(
            assignment_id,
            pair_details.iloc[0:0],
        )

        source = submission_groups.get(assignment_id)

        metrics = pair_metrics(pairs)

        end_time = assignment["reference_end_time"]
        valid = bool(assignment["valid_reference_window"])

        if (
            valid
            and pd.notna(reference_observation_time)
        ):
            deadline_reached = (
                end_time <= reference_observation_time
            )
        else:
            deadline_reached = None

        record = dict(assignment)

        record.update(metrics)

        record.update({
            "enrolled_students": enrolled_count,
            "submitting_enrolled_students":
                int(pairs["st_id"].nunique()),
            "no_submission_students":
                enrolled_count - int(pairs["st_id"].nunique()),
            "enrolled_submission_count":
                len(source) if source is not None else 0,

            "first_submission_time_raw":
                source["upload_time"].min()
                if source is not None else pd.NaT,

            "last_submission_time_raw":
                source["upload_time"].max()
                if source is not None else pd.NaT,

            "deadline_reached_by_reference_observation":
                deadline_reached,
        })

        records.append(record)

    if not records:
        result = assignments.copy()

        empty_metrics = pair_metrics(
            pair_details.iloc[0:0]
        )

        extra_columns = list(empty_metrics) + [
            "enrolled_students",
            "submitting_enrolled_students",
            "no_submission_students",
            "enrolled_submission_count",
            "first_submission_time_raw",
            "last_submission_time_raw",
            "deadline_reached_by_reference_observation",
        ]

        for column in extra_columns:
            result[column] = pd.Series(dtype="object")

        return result

    return pd.DataFrame(records)


def build_student_results(enrolled, pair_details):
    groups = {
        key: group
        for key, group in pair_details.groupby(
            "st_id",
            sort=False,
        )
    }

    records = []

    for student_id in enrolled["st_id"].tolist():
        pairs = groups.get(
            student_id,
            pair_details.iloc[0:0],
        )

        record = {
            "st_id": student_id,
            "submission_count":
                int(pairs["submission_count"].sum()),
        }

        record.update(pair_metrics(pairs))
        records.append(record)

    columns = (
        ["st_id", "submission_count"]
        + list(pair_metrics(pair_details.iloc[0:0]))
    )

    return make_frame(records, columns)


# --------------------------------------------------
# 七、加總檢查
# --------------------------------------------------

def validate_results(
    enrolled,
    submissions,
    pair_details,
    assignment_results,
    student_results,
    distribution,
):
    def require(condition, message):
        if not condition:
            raise ValueError(
                "分析結果檢查失敗：" + message
            )

    require(
        distribution["submission_count"].sum()
        == len(submissions),
        "截止前後分布的提交加總不一致。",
    )

    require(
        pair_details["submission_count"].sum()
        == len(submissions),
        "人題組合的提交加總不一致。",
    )

    require(
        assignment_results[
            "attempted_student_assignment_pairs"
        ].sum() == len(pair_details),
        "題目明細的人題組合加總不一致。",
    )

    require(
        assignment_results[
            "enrolled_submission_count"
        ].sum() == len(submissions),
        "題目明細的提交加總不一致。",
    )

    require(
        len(student_results) == len(enrolled),
        "學生明細列數與修課名單不一致。",
    )

    require(
        student_results["submission_count"].sum()
        == len(submissions),
        "學生明細的提交加總不一致。",
    )

    allowed_categories = {
        FIRST_BEFORE,
        FIRST_WITHIN,
        FIRST_AFTER,
        FIRST_MISSING,
        FIRST_INVALID,
    }

    require(
        pair_details["first_submission_category"]
        .isin(allowed_categories).all(),
        "首次提交有未分類紀錄。",
    )

    metrics = pair_metrics(pair_details)

    category_total = sum(
        metrics[key]
        for key in [
            "first_before_start_pairs",
            "first_within_reference_window_pairs",
            "first_after_deadline_pairs",
            "missing_first_submission_time_pairs",
            "invalid_reference_window_pairs",
        ]
    )

    require(
        category_total == len(pair_details),
        "首次提交分類加總不一致。",
    )

    require(
        metrics["confirmed_pass_in_window_pairs"]
        + metrics["no_confirmed_pass_in_window_pairs"]
        == len(pair_details),
        "區間內通過結果加總不一致。",
    )

    require(
        metrics["confirmed_pass_in_window_pairs"]
        <= metrics["ever_confirmed_pass_pairs"],
        "區間內確認通過超過全部確認通過。",
    )

    require(
        metrics["confirmed_pass_in_window_pairs"]
        <= metrics["functional_pass_in_window_pairs"],
        "區間內確認通過超過功能通過。",
    )


# --------------------------------------------------
# 八、提供給網頁或 AI Agent 的分析函式
# --------------------------------------------------

def analyze_assignment_deadlines(
    unit_id=64,
    excluded_chapter_id=740,
    assumed_upload_timezone="Asia/Taipei",
):
    if assumed_upload_timezone not in {
        "Asia/Taipei",
        "UTC",
    }:
        raise ValueError(
            "目前支援的時區假設為 Asia/Taipei 或 UTC。"
        )

    (
        field_types,
        enrolled,
        chapters,
        assignments,
        submissions,
    ) = read_source_data(
        unit_id,
        excluded_chapter_id,
        assumed_upload_timezone,
    )

    raw_time_audit = build_raw_time_audit(
        chapters,
        assignments,
    )

    assignments = assignments.copy()

    assignments["valid_reference_window"] = (
        assignments["reference_start_time"].notna()
        & assignments["reference_end_time"].notna()
        & (
            assignments["reference_start_time"]
            <= assignments["reference_end_time"]
        )
    )

    assignments["start_time_mismatch"] = (
        assignments["assignment_start_raw"].notna()
        & assignments["chapter_start_raw"].notna()
        & (
            assignments["assignment_start_raw"]
            != assignments["chapter_start_raw"]
        )
    )

    assignments["end_time_mismatch"] = (
        assignments["assignment_end_raw"].notna()
        & assignments["chapter_end_raw"].notna()
        & (
            assignments["assignment_end_raw"]
            != assignments["chapter_end_raw"]
        )
    )

    assignments["assignment_deadline_later_days"] = (
        assignments["assignment_end_raw"]
        - assignments["chapter_end_raw"]
    ) / 86400.0

    linked = submissions.merge(
        assignments[
            [
                "assignment_id",
                "reference_start_time",
                "reference_end_time",
                "valid_reference_window",
            ]
        ],
        on="assignment_id",
        how="left",
        validate="many_to_one",
    )

    linked["is_confirmed_pass"] = (
        linked["status"].map(is_confirmed_pass)
    )

    linked["is_functional_pass"] = (
        linked["status"].map(is_functional_pass)
    )

    linked["has_comparable_time"] = (
        linked["upload_time"].notna()
        & linked["valid_reference_window"]
    )

    linked["within_reference_window"] = (
        linked["has_comparable_time"]
        & (
            linked["upload_time"]
            >= linked["reference_start_time"]
        )
        & (
            linked["upload_time"]
            <= linked["reference_end_time"]
        )
    )

    linked["bucket_order"] = [
        submission_bucket(
            row.upload_time,
            row.reference_start_time,
            row.reference_end_time,
            row.valid_reference_window,
        )
        for row in linked.itertuples(index=False)
    ]

    pair_details = build_pair_details(linked)

    # 這只是參考觀察點，不是正式資料擷取時間。
    reference_observation_time = (
        linked["upload_time"].max()
    )

    assignment_results = build_assignment_results(
        assignments,
        pair_details,
        linked,
        enrolled_count=len(enrolled),
        reference_observation_time=reference_observation_time,
    )

    student_results = build_student_results(
        enrolled,
        pair_details,
    )

    distribution = build_submission_distribution(linked)

    deadline_conflicts = assignment_results.loc[
        assignment_results["start_time_mismatch"]
        | assignment_results["end_time_mismatch"]
    ].copy()

    validate_results(
        enrolled,
        linked,
        pair_details,
        assignment_results,
        student_results,
        distribution,
    )

    # 將題目、章節與期限資訊補到人題組合明細。
    pair_details = pair_details.merge(
        assignments[
            [
                "assignment_id",
                "chapter_id",
                "chapter_name",
                "problem_title",
                "reference_start_time",
                "reference_end_time",
                "valid_reference_window",
                "start_time_mismatch",
                "end_time_mismatch",
            ]
        ],
        on="assignment_id",
        how="left",
        validate="many_to_one",
    )

    summary = {
        "unit_id": unit_id,
        "assumed_upload_timezone": assumed_upload_timezone,
        "chapter_count": len(chapters),
        "reference_assignment_count": len(assignments),
        "enrolled_students": len(enrolled),
        "participating_students":
            linked["st_id"].nunique(),
        "submission_count": len(linked),
        "missing_upload_time_count":
            int(linked["upload_time"].isna().sum()),

        "invalid_reference_window_assignment_count":
            int(
                (~assignments["valid_reference_window"]).sum()
            ),

        "assignment_start_after_end_count":
            int(
                (
                    assignments["assignment_start_raw"]
                    > assignments["assignment_end_raw"]
                ).sum()
            ),

        "chapter_start_after_end_count":
            int(
                (
                    chapters["start_time"]
                    > chapters["end_time"]
                ).sum()
            ),

        "start_time_mismatch_assignment_count":
            int(assignments["start_time_mismatch"].sum()),

        "end_time_mismatch_assignment_count":
            int(assignments["end_time_mismatch"].sum()),

        "chapter_ends_before_assignment_count":
            int(
                (
                    assignments["chapter_end_raw"]
                    < assignments["assignment_end_raw"]
                ).sum()
            ),

        "students_with_confirmed_pass_in_window":
            pair_details.loc[
                pair_details["confirmed_pass_in_window"],
                "st_id",
            ].nunique(),

        "first_submission_time":
            linked["upload_time"].min(),

        "last_submission_time":
            linked["upload_time"].max(),

        "reference_observation_time":
            reference_observation_time,

        "earliest_reference_start_time":
            assignments["reference_start_time"].min(),

        "earliest_reference_end_time":
            assignments["reference_end_time"].min(),

        "latest_reference_end_time":
            assignments["reference_end_time"].max(),
    }

    summary.update(pair_metrics(pair_details))

    if pd.notna(reference_observation_time):
        valid = assignments["valid_reference_window"]

        summary[
            "deadline_reached_assignment_count_at_reference"
        ] = int(
            (
                valid
                & (
                    assignments["reference_end_time"]
                    <= reference_observation_time
                )
            ).sum()
        )

        summary[
            "deadline_not_reached_assignment_count_at_reference"
        ] = int(
            (
                valid
                & (
                    assignments["reference_end_time"]
                    > reference_observation_time
                )
            ).sum()
        )
    else:
        summary[
            "deadline_reached_assignment_count_at_reference"
        ] = None

        summary[
            "deadline_not_reached_assignment_count_at_reference"
        ] = None

    return {
        "summary": pd.DataFrame([summary]),
        "field_types": field_types,
        "raw_time_audit": raw_time_audit,
        "assignments": assignment_results,
        "deadline_conflicts": deadline_conflicts,
        "pair_details": pair_details,
        "students": student_results,
        "submission_distribution": distribution,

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
            "assumed_upload_timezone":
                assumed_upload_timezone,
            "source_timezone_confirmed": False,
            "deadline_rule_confirmed": False,
            "deadline_source":
                "chapter_problems.start_time / end_time",
            "epoch_conversion":
                "已確認的10位正整數，暫按Unix秒轉換",
            "upload_time_handling":
                "保留原始無時區日期時間，不直接加減8小時；"
                "將Unix期限轉為假設時區的當地時間後比較",
            "confirmed_pass_rule":
                "status 精確等於 All_Pass",
            "functional_pass_rule":
                "All_Pass 或 Functional:All_Pass",
            "reference_window_rule":
                "開始時間 <= 提交時間 <= 截止時間",
            "reference_observation_time":
                None
                if pd.isna(reference_observation_time)
                else reference_observation_time.isoformat(),
            "reference_observation_source":
                "本次分析範圍最後一筆有時間紀錄的提交，"
                "不是正式資料擷取時間",
            "relationship_note":
                "result.pid = chapter_problems.id "
                "仍需配合平台定義確認",
            "validation_passed": True,
            "warnings": [
                "來源時區與正式期限規則仍待確認。",
                "目前結果為參考分析，不是正式準時完成率。",
                "使用目前保存的期限，無法還原歷次期限調整。",
                "功能通過包含確認通過，兩者不能相加。",
                "未觀察到區間內通過不代表逾期失敗。",
                "未提交不直接代表未完成必做作業。",
                "沒有截止後紀錄不代表學生未曾逾期。",
                "人工評分方式不依題目名稱或未知旗標自行推定。",
                "未自動產生最終逾期或失敗學生名單。",
                "明細包含學生ID，網頁後端必須限制存取權限。",
            ],
        },
    }


# --------------------------------------------------
# 九、容易閱讀的終端機摘要
# --------------------------------------------------

def print_results(results):
    s = results["summary"].iloc[0]

    print("\n作業期限行為分析完成（參考版）！")
    print("分析結果加總檢查通過。")

    print("\n【分析範圍與時間假設】")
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
        f"參考題目配置："
        f"{show_number(s['reference_assignment_count'])} 個"
    )
    print(
        f"提交紀錄："
        f"{show_number(s['submission_count'])} 筆"
    )
    print(
        f"提交時間暫視為："
        f"{s['assumed_upload_timezone']}"
    )
    print("來源時區及正式期限規則仍待確認。")

    print("\n【5.1｜時間欄位確認】")

    for row in results["field_types"].to_dict("records"):
        print(
            f"• {row['table_name']}.{row['column_name']}"
            f"：{row['data_type']}"
        )

    print("\n【5.2｜期限盤點】")

    for row in results["raw_time_audit"].to_dict("records"):
        print(
            f"• {row['field_name']}："
            f"{show_number(row['record_count'])} 筆；"
            f"10位正整數 "
            f"{show_number(row['positive_10_digit_count'])} 筆；"
            f"缺失 {show_number(row['null_count'])} 筆"
        )

    print(
        "題目開始晚於截止："
        f"{show_number(s['assignment_start_after_end_count'])} 個"
    )
    print(
        "章節開始晚於結束："
        f"{show_number(s['chapter_start_after_end_count'])} 個"
    )
    print(
        "題目與章節截止不同："
        f"{show_number(s['end_time_mismatch_assignment_count'])} 個"
    )
    print(
        "無法比較的題目作答區間："
        f"{show_number(s['invalid_reference_window_assignment_count'])} 個"
    )
    print(
        "最早參考截止："
        f"{show_time(s['earliest_reference_end_time'])}"
    )
    print(
        "最晚參考截止："
        f"{show_time(s['latest_reference_end_time'])}"
    )

    for row in results["deadline_conflicts"].head(5).to_dict(
        "records"
    ):
        print(
            f"• 章節 {row['chapter_id']}／"
            f"配置 {row['assignment_id']}："
            f"{row['problem_title']}"
        )
        print(
            "  章節結束："
            f"{show_time(row['chapter_reference_end_time'])}"
        )
        print(
            "  配置截止："
            f"{show_time(row['reference_end_time'])}"
        )
        print(
            "  配置截止較章節結束晚："
            f"{show_number(row['assignment_deadline_later_days'], 2)} 天"
        )

    print("\n【5.3｜首次提交與期限】")
    print(
        "已嘗試人題組合："
        f"{show_number(s['attempted_student_assignment_pairs'])} 組"
    )

    first_labels = {
        "first_before_start_pairs": "開放前首次提交",
        "first_within_reference_window_pairs":
            "參考作答區間內首次提交",
        "first_after_deadline_pairs": "截止後首次提交",
        "missing_first_submission_time_pairs":
            "缺少首次提交時間",
        "invalid_reference_window_pairs":
            "期限無法比較",
    }

    for column, label in first_labels.items():
        print(f"• {label}：{show_number(s[column])} 組")

    print(
        "首次提交距截止時間中位數："
        f"{show_number(s['median_hours_before_deadline'], 2)} 小時"
    )

    print("\n【5.4｜參考作答區間內通過情況】")
    print(
        "區間內確認通過："
        f"{show_number(s['confirmed_pass_in_window_pairs'])} 組"
    )
    print(
        "區間內功能通過（包含確認通過）："
        f"{show_number(s['functional_pass_in_window_pairs'])} 組"
    )
    print(
        "未觀察到區間內確認通過："
        f"{show_number(s['no_confirmed_pass_in_window_pairs'])} 組"
    )
    print(
        "只有區間外確認通過："
        f"{show_number(s['confirmed_pass_only_outside_window_pairs'])} 組"
    )
    print(
        "曾通過但缺少可比較時間："
        f"{show_number(s['confirmed_pass_without_comparable_time_pairs'])} 組"
    )
    print(
        "曾在區間內確認通過的學生："
        f"{show_number(s['students_with_confirmed_pass_in_window'])} 人"
    )
    print(
        "區間內確認通過／已嘗試組合："
        f"{show_number(s['confirmed_pass_in_window_rate_among_attempted_pct'], 2)}%"
    )
    print("此比例不是正式課程準時完成率。")

    print("\n【5.5｜截止前後提交分布】")

    for row in results["submission_distribution"].to_dict(
        "records"
    ):
        print(
            f"• {row['time_bucket']}："
            f"{show_number(row['submission_count'])} 次"
            f"（{show_number(row['pct_of_all_submissions'], 2)}%）"
        )

    print("\n【資料觀察範圍】")
    print(
        "最後提交時間／參考觀察點："
        f"{show_time(s['reference_observation_time'])}"
    )
    print("這不是正式資料擷取時間，也不是今天日期。")
    print(
        "依此參考點，期限尚未到的配置："
        f"{show_number(s['deadline_not_reached_assignment_count_at_reference'])} 個"
    )

    print("\n【回傳資料列數】")

    for key in [
        "summary",
        "field_types",
        "raw_time_audit",
        "assignments",
        "deadline_conflicts",
        "pair_details",
        "students",
        "submission_distribution",
    ]:
        print(f"• {key}：{len(results[key]):,} 列")

    print("\n【解讀提醒】")
    print("• 目前依題目配置期限進行參考分析。")
    print("• 來源時區與正式期限規則尚未確認。")
    print("• 目前保存的期限可能與當時公布的期限不同。")
    print("• 未觀察到通過，不直接代表逾期失敗。")
    print("• 沒有截止後提交，不代表已證明沒有拖延。")
    print("• 學生明細已回傳，不在終端機列印 ID。")
    print("• 本程式不修改資料庫、不自動匯出資料。")


def main():
    parser = argparse.ArgumentParser(
        description="作業期限行為分析（參考版）"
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
        "--assumed-upload-timezone",
        choices=["Asia/Taipei", "UTC"],
        default="Asia/Taipei",
        help="原始提交時間的假設時區，預設 Asia/Taipei",
    )

    args = parser.parse_args()

    excluded_chapter_id = (
        None
        if args.include_all_chapters
        else args.excluded_chapter_id
    )

    try:
        results = analyze_assignment_deadlines(
            unit_id=args.unit_id,
            excluded_chapter_id=excluded_chapter_id,
            assumed_upload_timezone=args.assumed_upload_timezone,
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