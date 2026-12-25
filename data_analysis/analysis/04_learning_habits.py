"""
04｜學習習慣分析

整合：
4.1 學習活躍概況
4.2 每週練習頻率
4.3 星期與小時提交分布
4.4 提交集中程度
4.5 練習持續性

直接連線 Supabase，只查詢資料，不修改資料庫。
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


WEEKDAY_NAMES = {
    1: "星期一",
    2: "星期二",
    3: "星期三",
    4: "星期四",
    5: "星期五",
    6: "星期六",
    7: "星期日",
}


# --------------------------------------------------
# 一、共用計算工具
# --------------------------------------------------

def rounded(value, decimals=2):
    """使用與 SQL numeric 相近的四捨五入方式。"""
    if value is None or pd.isna(value):
        return None

    unit = Decimal("1").scaleb(-decimals)

    return float(
        Decimal(str(value)).quantize(
            unit,
            rounding=ROUND_HALF_UP,
        )
    )


def safe_ratio(numerator, denominator, percentage=False):
    if denominator == 0:
        return None

    multiplier = 100 if percentage else 1
    return multiplier * numerator / denominator


def average(values):
    series = pd.Series(list(values), dtype="float64").dropna()
    return None if series.empty else float(series.mean())


def median(values):
    series = pd.Series(list(values), dtype="float64").dropna()
    return None if series.empty else float(series.median())


def maximum(values):
    series = pd.Series(list(values), dtype="float64").dropna()
    return None if series.empty else float(series.max())


def make_frame(records, columns):
    return pd.DataFrame(records, columns=columns)


def show_number(value, decimals=0):
    if value is None or pd.isna(value):
        return "無資料"

    return f"{float(value):,.{decimals}f}"


def show_date(value):
    if value is None or pd.isna(value):
        return "無資料"

    return pd.Timestamp(value).strftime("%Y-%m-%d")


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
                            r.upload_time
                        FROM oop_learning.result r
                        JOIN assignments a
                          ON a.assignment_id = r.pid
                        JOIN enrolled e
                          ON e.st_id = r.st_id
                        ORDER BY
                            r.st_id,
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
            "修課名單存在缺少學生 ID 的紀錄，請先確認。"
        )

    if assignments["assignment_id"].duplicated().any():
        raise ValueError(
            "題目配置 ID 重複，請檢查資料關聯。"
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
            "提交時間帶有時區資訊，與目前採用的無時區規則不同，"
            "請先確認時區處理方式。"
        )

    return enrolled, assignments, submissions


# --------------------------------------------------
# 三、建立每日活動、連續活躍與日期間隔
# --------------------------------------------------

STUDENT_DAILY_COLUMNS = [
    "st_id",
    "activity_date",
    "daily_submission_count",
    "attempted_assignment_count",
]

STREAK_COLUMNS = [
    "st_id",
    "streak_start",
    "streak_end",
    "consecutive_active_days",
]

GAP_COLUMNS = [
    "st_id",
    "previous_activity_date",
    "activity_date",
    "gap_between_active_dates_days",
    "inactive_days_between",
]


def build_activity_details(submissions):
    timed = submissions.loc[
        submissions["upload_time"].notna()
    ].copy()

    timed["activity_date"] = (
        timed["upload_time"].dt.normalize()
    )

    timed["week_start"] = (
        timed["activity_date"]
        - pd.to_timedelta(
            timed["activity_date"].dt.day_of_week,
            unit="D",
        )
    )

    timed["weekday_no"] = (
        timed["upload_time"].dt.day_of_week + 1
    )

    timed["hour_of_day"] = (
        timed["upload_time"].dt.hour
    )

    if timed.empty:
        student_daily = make_frame(
            [],
            STUDENT_DAILY_COLUMNS,
        )
    else:
        student_daily = (
            timed.groupby(
                ["st_id", "activity_date"],
                as_index=False,
                sort=True,
            )
            .agg(
                daily_submission_count=(
                    "submission_id", "size"
                ),
                attempted_assignment_count=(
                    "assignment_id", "nunique"
                ),
            )
        )

    streak_records = []
    gap_records = []

    for student_id, group in student_daily.groupby(
        "st_id",
        sort=False,
    ):
        dates = sorted(group["activity_date"].tolist())

        streak_start = dates[0]
        previous_date = dates[0]
        streak_length = 1

        for activity_date in dates[1:]:
            gap_days = (activity_date - previous_date).days

            gap_records.append({
                "st_id": student_id,
                "previous_activity_date": previous_date,
                "activity_date": activity_date,
                "gap_between_active_dates_days": gap_days,
                "inactive_days_between": gap_days - 1,
            })

            if gap_days == 1:
                streak_length += 1
            else:
                streak_records.append({
                    "st_id": student_id,
                    "streak_start": streak_start,
                    "streak_end": previous_date,
                    "consecutive_active_days": streak_length,
                })

                streak_start = activity_date
                streak_length = 1

            previous_date = activity_date

        streak_records.append({
            "st_id": student_id,
            "streak_start": streak_start,
            "streak_end": previous_date,
            "consecutive_active_days": streak_length,
        })

    streaks = make_frame(
        streak_records,
        STREAK_COLUMNS,
    )

    date_gaps = make_frame(
        gap_records,
        GAP_COLUMNS,
    )

    return timed, student_daily, streaks, date_gaps


# --------------------------------------------------
# 四、每位學生的習慣明細
# --------------------------------------------------

STUDENT_COLUMNS = [
    "st_id",
    "submission_count",
    "timed_submission_count",
    "missing_upload_time_count",
    "attempted_assignment_count",
    "active_days",
    "first_submission_time",
    "last_submission_time",
    "submissions_per_active_day",
    "peak_daily_submissions",
    "top_1_day_share_pct",
    "top_3_days_share_pct",
    "longest_active_streak",
    "observed_date_gap_count",
    "median_gap_between_active_dates_days",
    "max_gap_between_active_dates_days",
    "median_inactive_days_between",
    "max_inactive_days_between",
]


def build_student_metrics(
    enrolled,
    submissions,
    student_daily,
    streaks,
    date_gaps,
):
    submission_groups = {
        key: group
        for key, group in submissions.groupby(
            "st_id", sort=False
        )
    }

    daily_groups = {
        key: group
        for key, group in student_daily.groupby(
            "st_id", sort=False
        )
    }

    streak_groups = {
        key: group
        for key, group in streaks.groupby(
            "st_id", sort=False
        )
    }

    gap_groups = {
        key: group
        for key, group in date_gaps.groupby(
            "st_id", sort=False
        )
    }

    records = []

    for student_id in enrolled["st_id"].tolist():
        source = submission_groups.get(student_id)
        daily = daily_groups.get(student_id)
        student_streaks = streak_groups.get(student_id)
        gaps = gap_groups.get(student_id)

        submission_count = (
            len(source) if source is not None else 0
        )

        timed_count = (
            int(source["upload_time"].notna().sum())
            if source is not None else 0
        )

        active_days = (
            len(daily) if daily is not None else 0
        )

        peak = (
            int(daily["daily_submission_count"].max())
            if daily is not None else 0
        )

        if daily is not None:
            top_three_count = int(
                daily["daily_submission_count"]
                .nlargest(3)
                .sum()
            )
        else:
            top_three_count = 0

        records.append({
            "st_id": student_id,
            "submission_count": submission_count,
            "timed_submission_count": timed_count,
            "missing_upload_time_count":
                submission_count - timed_count,

            "attempted_assignment_count":
                int(source["assignment_id"].nunique())
                if source is not None else 0,

            "active_days": active_days,

            "first_submission_time":
                source["upload_time"].min()
                if source is not None else pd.NaT,

            "last_submission_time":
                source["upload_time"].max()
                if source is not None else pd.NaT,

            # 只用有時間紀錄的提交計算每日提交量。
            "submissions_per_active_day":
                safe_ratio(timed_count, active_days),

            "peak_daily_submissions": peak,

            # 與 4.4 SQL 一致，先將個人比例四捨五入。
            "top_1_day_share_pct": rounded(
                safe_ratio(
                    peak,
                    timed_count,
                    percentage=True,
                )
            ),

            "top_3_days_share_pct": rounded(
                safe_ratio(
                    top_three_count,
                    timed_count,
                    percentage=True,
                )
            ),

            "longest_active_streak":
                int(
                    student_streaks[
                        "consecutive_active_days"
                    ].max()
                )
                if student_streaks is not None else 0,

            "observed_date_gap_count":
                len(gaps) if gaps is not None else 0,

            "median_gap_between_active_dates_days":
                median(
                    gaps["gap_between_active_dates_days"]
                )
                if gaps is not None else None,

            "max_gap_between_active_dates_days":
                maximum(
                    gaps["gap_between_active_dates_days"]
                )
                if gaps is not None else None,

            "median_inactive_days_between":
                median(gaps["inactive_days_between"])
                if gaps is not None else None,

            "max_inactive_days_between":
                maximum(gaps["inactive_days_between"])
                if gaps is not None else None,
        })

    return make_frame(records, STUDENT_COLUMNS)


# --------------------------------------------------
# 五、每週練習頻率
# --------------------------------------------------

WEEKLY_COLUMNS = [
    "week_start",
    "week_end",
    "enrolled_students",
    "active_students",
    "weekly_participation_rate_pct",
    "submission_count",
    "student_active_days",
    "avg_active_days_all_students",
    "avg_active_days_participating_students",
    "avg_submissions_participating_students",
]


def build_weekly_metrics(timed, enrolled_count):
    if timed.empty:
        return make_frame([], WEEKLY_COLUMNS)

    week_starts = pd.date_range(
        start=timed["week_start"].min(),
        end=timed["week_start"].max(),
        freq="7D",
    )

    week_groups = {
        key: group
        for key, group in timed.groupby(
            "week_start", sort=False
        )
    }

    records = []

    for week_start in week_starts:
        group = week_groups.get(week_start)

        if group is None:
            submission_count = 0
            active_students = 0
            student_active_days = 0
        else:
            submission_count = len(group)
            active_students = int(
                group["st_id"].nunique()
            )
            student_active_days = len(
                group[
                    ["st_id", "activity_date"]
                ].drop_duplicates()
            )

        records.append({
            "week_start": week_start,
            "week_end":
                week_start + pd.Timedelta(days=6),
            "enrolled_students": enrolled_count,
            "active_students": active_students,

            "weekly_participation_rate_pct": rounded(
                safe_ratio(
                    active_students,
                    enrolled_count,
                    percentage=True,
                )
            ),

            "submission_count": submission_count,
            "student_active_days": student_active_days,

            "avg_active_days_all_students": rounded(
                safe_ratio(
                    student_active_days,
                    enrolled_count,
                )
            ),

            "avg_active_days_participating_students":
                rounded(
                    safe_ratio(
                        student_active_days,
                        active_students,
                    )
                ),

            "avg_submissions_participating_students":
                rounded(
                    safe_ratio(
                        submission_count,
                        active_students,
                    )
                ),
        })

    return make_frame(records, WEEKLY_COLUMNS)


# --------------------------------------------------
# 六、星期與小時分布
# --------------------------------------------------

def build_weekday_hour_metrics(timed):
    groups = {
        key: group
        for key, group in timed.groupby(
            ["weekday_no", "hour_of_day"],
            sort=False,
        )
    }

    records = []
    total = len(timed)

    for weekday_no in range(1, 8):
        for hour in range(24):
            group = groups.get((weekday_no, hour))

            count = len(group) if group is not None else 0

            records.append({
                "weekday_no": weekday_no,
                "weekday_name":
                    WEEKDAY_NAMES[weekday_no],
                "hour_of_day": hour,
                "hour_start": f"{hour:02d}:00",
                "submission_count": count,

                "pct_of_timed_submissions": rounded(
                    safe_ratio(
                        count,
                        total,
                        percentage=True,
                    )
                ),

                "active_students":
                    int(group["st_id"].nunique())
                    if group is not None else 0,

                "active_dates":
                    int(group["activity_date"].nunique())
                    if group is not None else 0,
            })

    return pd.DataFrame(records)


# --------------------------------------------------
# 七、全班每日活動
# --------------------------------------------------

def build_daily_metrics(timed):
    columns = [
        "activity_date",
        "submission_count",
        "active_students",
    ]

    if timed.empty:
        return make_frame([], columns)

    calendar = pd.date_range(
        start=timed["activity_date"].min(),
        end=timed["activity_date"].max(),
        freq="D",
    )

    groups = {
        key: group
        for key, group in timed.groupby(
            "activity_date", sort=False
        )
    }

    records = []

    for activity_date in calendar:
        group = groups.get(activity_date)

        records.append({
            "activity_date": activity_date,
            "submission_count":
                len(group) if group is not None else 0,
            "active_students":
                int(group["st_id"].nunique())
                if group is not None else 0,
        })

    return make_frame(records, columns)


# --------------------------------------------------
# 八、課程摘要
# --------------------------------------------------

def build_summary(
    unit_id,
    enrolled,
    assignments,
    submissions,
    timed,
    student_daily,
    students,
    date_gaps,
):
    participants = students.loc[
        students["submission_count"] > 0
    ]

    timed_students = students.loc[
        students["active_days"] > 0
    ]

    summary = {
        "unit_id": unit_id,
        "chapter_count":
            assignments["chapter_id"].nunique(),
        "assignment_count": len(assignments),

        "enrolled_students": len(enrolled),
        "participating_students": len(participants),
        "no_submission_students":
            len(enrolled) - len(participants),

        "submission_count": len(submissions),
        "timed_submission_count": len(timed),
        "missing_upload_time_count":
            len(submissions) - len(timed),

        "first_submission_time":
            submissions["upload_time"].min(),
        "last_submission_time":
            submissions["upload_time"].max(),

        "course_active_dates":
            timed["activity_date"].nunique(),

        # 4.1：有提交但全數缺時間者，其活躍天數為 0。
        "avg_active_days_all_students":
            rounded(average(students["active_days"])),

        "avg_active_days_participating_students":
            rounded(average(participants["active_days"])),

        "median_active_days_participating_students":
            rounded(median(participants["active_days"])),

        "max_active_days":
            int(students["active_days"].max())
            if not students.empty else 0,

        "avg_student_submissions_per_active_day":
            rounded(
                average(
                    timed_students[
                        "submissions_per_active_day"
                    ]
                )
            ),

        # 4.4
        "students_with_timed_submissions":
            len(timed_students),

        "students_active_only_one_day":
            int((timed_students["active_days"] == 1).sum()),

        "students_active_at_most_three_days":
            int((timed_students["active_days"] <= 3).sum()),

        "avg_student_peak_daily_submissions":
            rounded(
                average(
                    timed_students["peak_daily_submissions"]
                )
            ),

        "median_student_peak_daily_submissions":
            rounded(
                median(
                    timed_students["peak_daily_submissions"]
                )
            ),

        "max_student_daily_submissions":
            int(timed_students["peak_daily_submissions"].max())
            if not timed_students.empty else None,

        "avg_top_1_day_share_pct":
            rounded(
                average(timed_students["top_1_day_share_pct"])
            ),

        "median_top_1_day_share_pct":
            rounded(
                median(timed_students["top_1_day_share_pct"])
            ),

        "avg_top_3_days_share_pct":
            rounded(
                average(timed_students["top_3_days_share_pct"])
            ),

        "median_top_3_days_share_pct":
            rounded(
                median(timed_students["top_3_days_share_pct"])
            ),

        # 4.5
        "total_student_active_days": len(student_daily),

        "students_with_two_day_streak":
            int(
                (
                    timed_students["longest_active_streak"]
                    >= 2
                ).sum()
            ),

        "students_with_three_day_streak":
            int(
                (
                    timed_students["longest_active_streak"]
                    >= 3
                ).sum()
            ),

        "avg_student_longest_streak_days":
            rounded(
                average(
                    timed_students["longest_active_streak"]
                )
            ),

        "median_student_longest_streak_days":
            rounded(
                median(
                    timed_students["longest_active_streak"]
                )
            ),

        "max_consecutive_active_days":
            int(
                timed_students["longest_active_streak"].max()
            )
            if not timed_students.empty else None,

        "students_with_date_gaps":
            date_gaps["st_id"].nunique(),

        "observed_date_gap_count": len(date_gaps),

        # 以下中位數是全部間隔一起計算，
        # 不是個人中位數的平均。
        "median_gap_between_active_dates_days":
            rounded(
                median(
                    date_gaps["gap_between_active_dates_days"]
                )
            ),

        "max_gap_between_active_dates_days":
            maximum(
                date_gaps["gap_between_active_dates_days"]
            ),

        "median_inactive_days_between":
            rounded(
                median(date_gaps["inactive_days_between"])
            ),

        "max_inactive_days_between":
            maximum(date_gaps["inactive_days_between"]),
    }

    return pd.DataFrame([summary])


# --------------------------------------------------
# 九、加總檢查
# --------------------------------------------------

def validate_results(
    enrolled,
    submissions,
    timed,
    results,
):
    def require(condition, message):
        if not condition:
            raise ValueError(
                "分析結果檢查失敗：" + message
            )

    students = results["students"]
    student_daily = results["student_daily"]
    weekly = results["weekly"]
    weekday_hour = results["weekday_hour"]
    daily = results["daily"]
    streaks = results["streaks"]
    gaps = results["date_gaps"]

    require(
        len(students) == len(enrolled),
        "學生明細列數與修課名單不一致。",
    )

    require(
        students["submission_count"].sum()
        == len(submissions),
        "學生提交次數加總不一致。",
    )

    require(
        students["timed_submission_count"].sum()
        == len(timed),
        "學生有時間紀錄的提交加總不一致。",
    )

    require(
        student_daily["daily_submission_count"].sum()
        == len(timed),
        "學生每日提交次數加總不一致。",
    )

    require(
        weekly["submission_count"].sum()
        == len(timed),
        "每週提交次數加總不一致。",
    )

    require(
        len(weekday_hour) == 168,
        "星期與小時分布不是 168 列。",
    )

    require(
        weekday_hour["submission_count"].sum()
        == len(timed),
        "星期與小時分布加總不一致。",
    )

    require(
        daily["submission_count"].sum()
        == len(timed),
        "全班每日提交次數加總不一致。",
    )

    require(
        students["active_days"].sum()
        == len(student_daily),
        "學生活躍天數加總不一致。",
    )

    require(
        weekly["student_active_days"].sum()
        == len(student_daily),
        "每週學生－活躍日加總不一致。",
    )

    require(
        streaks["consecutive_active_days"].sum()
        == len(student_daily),
        "連續活躍區段未完整涵蓋活躍日期。",
    )

    timed_student_count = int(
        (students["active_days"] > 0).sum()
    )

    require(
        len(gaps)
        == len(student_daily) - timed_student_count,
        "日期間隔數不等於活躍人天減有時間紀錄學生數。",
    )

    if not gaps.empty:
        require(
            (
                gaps["gap_between_active_dates_days"] >= 1
            ).all(),
            "活躍日期間隔小於一天。",
        )

        require(
            (
                gaps["inactive_days_between"]
                == gaps["gap_between_active_dates_days"] - 1
            ).all(),
            "中間未提交天數計算不一致。",
        )

    if not students.empty:
        require(
            (
                students["longest_active_streak"]
                <= students["active_days"]
            ).all(),
            "最長連續活躍天數超過總活躍天數。",
        )

    for column in [
        "top_1_day_share_pct",
        "top_3_days_share_pct",
    ]:
        shares = students[column].dropna()

        require(
            shares.between(0, 100).all(),
            f"{column} 超出 0～100%。",
        )

    active = students.loc[students["active_days"] > 0]

    require(
        (
            active["top_3_days_share_pct"]
            >= active["top_1_day_share_pct"]
        ).all(),
        "前三天占比小於單日占比。",
    )


# --------------------------------------------------
# 十、提供給網頁或 AI Agent 的分析函式
# --------------------------------------------------

def analyze_learning_habits(
    unit_id=64,
    excluded_chapter_id=740,
):
    enrolled, assignments, submissions = read_source_data(
        unit_id=unit_id,
        excluded_chapter_id=excluded_chapter_id,
    )

    (
        timed,
        student_daily,
        streaks,
        date_gaps,
    ) = build_activity_details(submissions)

    students = build_student_metrics(
        enrolled,
        submissions,
        student_daily,
        streaks,
        date_gaps,
    )

    results = {
        "students": students,
        "student_daily": student_daily,
        "weekly": build_weekly_metrics(
            timed,
            enrolled_count=len(enrolled),
        ),
        "weekday_hour": build_weekday_hour_metrics(timed),
        "daily": build_daily_metrics(timed),
        "streaks": streaks,
        "date_gaps": date_gaps,
    }

    results["summary"] = build_summary(
        unit_id,
        enrolled,
        assignments,
        submissions,
        timed,
        student_daily,
        students,
        date_gaps,
    )

    validate_results(
        enrolled,
        submissions,
        timed,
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
        ],
        "time_basis":
            "沿用 timestamp without time zone 原始紀錄，"
            "未額外轉換時區",
        "timezone_confirmed": False,
        "week_definition": "星期一至星期日",
        "active_day_definition":
            "同一學生在同一日期至少提交一次",
        "top_3_days_definition":
            "個人提交最多的三個日期，不要求連續",
        "gap_definition":
            "同一學生相鄰兩個活躍日期的日曆天數差",
        "gap_median_definition":
            "課程摘要將所有學生的日期間隔放在一起計算中位數",
        "calendar_scope":
            "每日與每週日曆只涵蓋首次至最後一次有時間紀錄的提交",
        "relationship_note":
            "result.pid = chapter_problems.id "
            "仍需配合平台定義確認",
        "validation_passed": True,
        "warnings": [
            "提交行為不等於完整學習行為。",
            "提交次數不是練習時數。",
            "來源時區尚未確認，不直接稱為臺灣時間。",
            "集中提交不直接代表拖延或學習成效較差。",
            "大量提交不直接代表異常或作弊。",
            "未提交日期不代表完全沒有學習。",
            "日期間隔未包含首次提交前及最後提交後的空白期間。",
            "學生明細必須由網頁後端限制存取權限。",
        ],
    }

    return results


# --------------------------------------------------
# 十一、容易閱讀的終端機摘要
# --------------------------------------------------

def print_results(results, top_n=5):
    s = results["summary"].iloc[0]

    print("\n學習習慣分析完成！")
    print("分析結果加總檢查通過。")

    print("\n【課程與分析範圍】")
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
        f"未提交學生："
        f"{show_number(s['no_submission_students'])} 人"
    )
    print(
        f"提交紀錄："
        f"{show_number(s['submission_count'])} 筆"
    )
    print(
        f"缺少提交時間："
        f"{show_number(s['missing_upload_time_count'])} 筆"
    )
    print(
        "有時間紀錄的提交日期範圍："
        f"{show_date(s['first_submission_time'])}"
        " ～ "
        f"{show_date(s['last_submission_time'])}"
    )

    print("\n【4.1｜學習活躍概況】")
    print(
        f"全班有提交的日期："
        f"{show_number(s['course_active_dates'])} 天"
    )
    print(
        f"全部修課學生平均活躍："
        f"{show_number(s['avg_active_days_all_students'], 2)} 天"
    )
    print(
        f"有提交學生平均活躍："
        f"{show_number(s['avg_active_days_participating_students'], 2)} 天"
    )
    print(
        f"有提交學生活躍天數中位數："
        f"{show_number(s['median_active_days_participating_students'], 2)} 天"
    )
    print(
        f"個人最多活躍天數："
        f"{show_number(s['max_active_days'])} 天"
    )
    print(
        f"個人每活躍日提交量的平均："
        f"{show_number(s['avg_student_submissions_per_active_day'], 2)} 次"
    )

    print("\n【4.2｜每週練習頻率】")

    if results["weekly"].empty:
        print("沒有可計算每週分布的時間紀錄。")

    for row in results["weekly"].to_dict("records"):
        print(
            f"• {show_date(row['week_start'])}"
            f" ～ {show_date(row['week_end'])}"
        )
        print(
            f"  活躍 {show_number(row['active_students'])} 人；"
            f"提交 {show_number(row['submission_count'])} 次；"
            f"參與率 "
            f"{show_number(row['weekly_participation_rate_pct'], 2)}%"
        )

    print("\n【4.3｜星期與小時提交分布】")
    print("共保留 168 個時段，包含零提交時段。")
    print("時間沿用原始紀錄，來源時區待確認。")

    top_slots = (
        results["weekday_hour"]
        .loc[
            results["weekday_hour"]["submission_count"] > 0
        ]
        .sort_values(
            ["submission_count", "weekday_no", "hour_of_day"],
            ascending=[False, True, True],
            kind="stable",
        )
        .head(top_n)
    )

    for row in top_slots.to_dict("records"):
        hour = int(row["hour_of_day"])

        print(
            f"• {row['weekday_name']} "
            f"{hour:02d}:00～{hour:02d}:59"
        )
        print(
            f"  提交 {show_number(row['submission_count'])} 次；"
            f"占 "
            f"{show_number(row['pct_of_timed_submissions'], 2)}%；"
            f"涉及 {show_number(row['active_students'])} 人"
        )

    print("\n【4.4｜提交集中程度】")
    print(
        f"只在一天提交："
        f"{show_number(s['students_active_only_one_day'])} 人"
    )
    print(
        f"活躍不超過三天："
        f"{show_number(s['students_active_at_most_three_days'])} 人"
        "（包含只在一天提交者）"
    )
    print(
        f"個人提交最多一天的次數中位數："
        f"{show_number(s['median_student_peak_daily_submissions'], 2)} 次"
    )
    print(
        f"單一學生單日最多提交："
        f"{show_number(s['max_student_daily_submissions'])} 次"
    )
    print(
        f"個人單日最高提交占比中位數："
        f"{show_number(s['median_top_1_day_share_pct'], 2)}%"
    )
    print(
        f"個人提交最多三天占比中位數："
        f"{show_number(s['median_top_3_days_share_pct'], 2)}%"
    )

    print("\n【4.5｜練習持續性】")
    print(
        f"學生－活躍日總數："
        f"{show_number(s['total_student_active_days'])} 人天"
    )
    print(
        f"曾連續至少兩天提交："
        f"{show_number(s['students_with_two_day_streak'])} 人"
    )
    print(
        f"曾連續至少三天提交："
        f"{show_number(s['students_with_three_day_streak'])} 人"
    )
    print(
        f"個人最長連續活躍天數中位數："
        f"{show_number(s['median_student_longest_streak_days'], 2)} 天"
    )
    print(
        f"全班最長連續活躍紀錄："
        f"{show_number(s['max_consecutive_active_days'])} 天"
    )
    print(
        f"相鄰活躍日期間隔："
        f"{show_number(s['observed_date_gap_count'])} 筆"
    )
    print(
        f"所有日期間隔的中位數："
        f"{show_number(s['median_gap_between_active_dates_days'], 2)} 天"
    )
    print(
        f"最長日期間隔："
        f"{show_number(s['max_gap_between_active_dates_days'])} 天；"
        f"中間 "
        f"{show_number(s['max_inactive_days_between'])} 天沒有提交"
    )

    print("\n【回傳資料列數】")

    for key in [
        "summary",
        "students",
        "weekly",
        "weekday_hour",
        "daily",
        "student_daily",
        "streaks",
        "date_gaps",
    ]:
        print(f"• {key}：{len(results[key]):,} 列")

    print("\n【解讀提醒】")
    print("• 提交時段不等於完整讀書時段。")
    print("• 時間沿用原始紀錄，未額外轉換時區。")
    print("• 集中提交不直接代表拖延。")
    print("• 沒有提交不代表沒有學習。")
    print("• 未自動判定異常學生或學習風險。")
    print("• 學生明細已回傳，不在終端機列印 ID。")
    print("• 本程式不修改資料庫、不自動匯出資料。")


def main():
    parser = argparse.ArgumentParser(
        description="學習習慣分析"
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
        help="終端機顯示前幾個提交時段，預設 5",
    )

    args = parser.parse_args()

    excluded_chapter_id = (
        None
        if args.include_all_chapters
        else args.excluded_chapter_id
    )

    try:
        results = analyze_learning_habits(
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