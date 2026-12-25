import os
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv


# ==========================================
# 1. 已識別的單一評測狀態
# ==========================================

KNOWN_STATUSES = {
    "All_Pass",
    "Some_Case_Not_Pass",
    "Compiler_Error",
    "Some_case_have_runtime_exception_error",
    "Some_case_have_java_runtime_exception_error",
    "Timeout(可能為無限回圈，或是程式IO卡住)",
}


# ==========================================
# 2. 共用資料範圍
# ==========================================

BASE_SQL = """
WITH enrolled AS (
    SELECT DISTINCT st_id
    FROM oop_learning.course
    WHERE unit_id = :unit_id
),

chapters AS (
    SELECT
        id AS chapter_id,
        name AS chapter_name
    FROM oop_learning.chapter
    WHERE unit_id = :unit_id
      AND valid = 1
      AND (
          CAST(:excluded_chapter_id AS bigint) IS NULL
          OR id <> CAST(:excluded_chapter_id AS bigint)
      )
),

assignments AS (
    SELECT
        cp.id AS assignment_id,
        cp.reference_id AS original_problem_id,
        ch.chapter_id,
        ch.chapter_name

    FROM oop_learning.chapter_problems cp

    JOIN chapters ch
        ON ch.chapter_id = cp.chap_id

    WHERE cp.valid = 1
)
"""


# ==========================================
# 3. 每位學生、每個題目配置的提交摘要
# ==========================================

PAIR_SQL = BASE_SQL + """
, ranked AS (
    SELECT
        r.st_id,
        r.pid AS assignment_id,
        r.status,
        r.upload_time,

        ROW_NUMBER() OVER (
            PARTITION BY r.st_id, r.pid
            ORDER BY r.upload_time NULLS LAST, r.id
        ) AS submission_order

    FROM oop_learning.result r

    JOIN assignments a
        ON a.assignment_id = r.pid

    JOIN enrolled e
        ON e.st_id = r.st_id
)

SELECT
    st_id,
    assignment_id,

    COUNT(*) AS submission_count,

    MAX(status) FILTER (
        WHERE submission_order = 1
    ) AS first_status,

    MIN(submission_order) FILTER (
        WHERE status = 'All_Pass'
    ) AS first_confirmed_pass_order,

    MIN(submission_order) FILTER (
        WHERE status = 'All_Pass'
           OR SPLIT_PART(
               status,
               '|Functional:',
               2
           ) = 'All_Pass'
    ) AS first_functional_pass_order,

    COUNT(*) FILTER (
        WHERE upload_time IS NULL
    ) AS missing_time_count,

    MIN(upload_time) AS first_submission_time,
    MAX(upload_time) AS last_submission_time

FROM ranked

GROUP BY st_id, assignment_id;
"""


# ==========================================
# 4. 計算分析指標
# ==========================================

def calculate_metrics(group):
    """
    統計單位為學生 × 題目配置。

    章節中位數直接使用人題資料，
    不會將各題中位數再取平均。
    """

    n = len(group)

    counts = pd.to_numeric(group["submission_count"])

    confirmed = pd.to_numeric(
        group["first_confirmed_pass_order"]
    )

    functional = pd.to_numeric(
        group["first_functional_pass_order"]
    )

    status = group["first_status"].fillna("").astype(str)

    first_confirmed = status.eq("All_Pass")

    first_functional = (
        first_confirmed
        | status.str.split(
            "|Functional:",
            n=1,
            regex=False
        ).str[-1].eq("All_Pass")
    )

    def rate(number):
        if n == 0:
            return float("nan")

        return round(100.0 * number / n, 2)

    return {
        "attempted_pairs": n,

        "participating_students":
            group["st_id"].nunique(),

        "submission_count":
            int(counts.sum()),

        "confirmed_passed_pairs":
            int(confirmed.notna().sum()),

        "functional_passed_pairs":
            int(functional.notna().sum()),

        "first_confirmed_pass_pairs":
            int(first_confirmed.sum()),

        "first_functional_pass_pairs":
            int(first_functional.sum()),

        "first_review_pairs":
            int((~status.isin(KNOWN_STATUSES)).sum()),

        "missing_time_count":
            int(group["missing_time_count"].sum()),

        "confirmed_pass_rate_pct":
            rate(confirmed.notna().sum()),

        "functional_pass_rate_pct":
            rate(functional.notna().sum()),

        "first_confirmed_pass_rate_pct":
            rate(first_confirmed.sum()),

        "first_functional_pass_rate_pct":
            rate(first_functional.sum()),

        "avg_submissions_per_student":
            round(float(counts.mean()), 2),

        "median_submissions_per_pair":
            counts.median(),

        "median_repeat_submissions":
            (counts - 1).median(),

        "median_submissions_to_confirmed_pass":
            confirmed.median(),

        "median_submissions_to_functional_pass":
            functional.median(),
    }


# ==========================================
# 5. 分析結果驗算
# ==========================================

def validate_results(results):

    summary = results["summary"].iloc[0]

    columns = [
        "submission_count",
        "attempted_pairs",
        "confirmed_passed_pairs",
        "functional_passed_pairs",
        "first_confirmed_pass_pairs",
        "first_functional_pass_pairs",
        "first_review_pairs",
    ]

    for name in ("problems", "chapters"):

        df = results[name]

        for column in columns:

            actual = (
                0
                if df.empty
                else int(df[column].sum())
            )

            if actual != int(summary[column]):
                raise ValueError(
                    f"{name} 的 {column} 加總不一致。"
                )

        if df.empty:
            continue

        valid = (
            (
                df["first_confirmed_pass_pairs"]
                <= df["confirmed_passed_pairs"]
            )
            & (
                df["confirmed_passed_pairs"]
                <= df["functional_passed_pairs"]
            )
            & (
                df["functional_passed_pairs"]
                <= df["attempted_pairs"]
            )
            & (
                df["first_functional_pass_pairs"]
                <= df["functional_passed_pairs"]
            )
        )

        if not valid.all():
            raise ValueError(
                f"{name} 的通過數量關係不一致。"
            )


# ==========================================
# 6. 整理題目、章節、排序與四象限
# ==========================================

def build_results(
    assignments,
    chapters,
    pairs,
    enrolled_students,
    unit_id,
    excluded_chapter_id,
    min_students
):

    if assignments["assignment_id"].duplicated().any():
        raise ValueError(
            "題目配置 ID 重複，請檢查關聯。"
        )

    if pairs.duplicated(
        ["st_id", "assignment_id"]
    ).any():
        raise ValueError(
            "人題組合重複，請檢查查詢。"
        )

    groups = {
        assignment_id: group
        for assignment_id, group
        in pairs.groupby("assignment_id")
    }

    empty_group = pairs.iloc[:0]

    # 每個題目配置一列，包含無提交題目。
    problem_rows = []

    for row in assignments.to_dict("records"):

        group = groups.get(
            row["assignment_id"],
            empty_group
        )

        row.update(calculate_metrics(group))
        problem_rows.append(row)

    problems = pd.DataFrame(problem_rows)

    # 每個章節一列，包含無提交章節。
    chapter_rows = []

    for row in chapters.to_dict("records"):

        selected_ids = assignments.loc[
            assignments["chapter_id"].eq(
                row["chapter_id"]
            ),
            "assignment_id"
        ]

        group = pairs[
            pairs["assignment_id"].isin(selected_ids)
        ]

        row["assignment_count"] = len(selected_ids)
        row.update(calculate_metrics(group))

        chapter_rows.append(row)

    chapter_results = pd.DataFrame(chapter_rows)

    # 題目比較條件。
    if not problems.empty:

        def exclusion_reason(row):

            reasons = []

            if row["attempted_pairs"] == 0:
                reasons.append("無提交")

            elif row["attempted_pairs"] < min_students:
                reasons.append("樣本不足")

            if row["first_review_pairs"] > 0:
                reasons.append("首次評測待確認")

            if row["missing_time_count"] > 0:
                reasons.append("提交時間缺失")

            return "、".join(reasons)

        problems["comparison_exclusion_reason"] = (
            problems.apply(exclusion_reason, axis=1)
        )

        problems["comparison_eligible"] = (
            problems["comparison_exclusion_reason"].eq("")
        )

        eligible = problems[
            problems["comparison_eligible"]
        ].copy()

    else:
        eligible = problems.copy()

    # 排序：首次確認通過比例由低到高，
    # 同比例時按重複提交中位數由高到低。
    if not eligible.empty:

        ranking = eligible.sort_values(
            [
                "first_confirmed_pass_rate_pct",
                "median_repeat_submissions",
                "assignment_id",
            ],
            ascending=[True, False, True]
        ).copy()

    else:
        ranking = eligible.copy()

    ranking.insert(
        0,
        "display_order",
        range(1, len(ranking) + 1)
    )

    # 四象限：只使用符合比較條件的題目。
    quadrants = eligible.copy()

    x_threshold = None
    y_threshold = None

    if not quadrants.empty:

        x_threshold = float(
            quadrants[
                "first_confirmed_pass_rate_pct"
            ].median()
        )

        y_threshold = float(
            quadrants[
                "median_repeat_submissions"
            ].median()
        )

        def quadrant_label(row):

            pass_label = (
                "低首次通過"
                if row["first_confirmed_pass_rate_pct"]
                < x_threshold
                else "高首次通過"
            )

            repeat_label = (
                "高重複提交"
                if row["median_repeat_submissions"]
                > y_threshold
                else "低重複提交"
            )

            return pass_label + "／" + repeat_label

        quadrants["quadrant"] = quadrants.apply(
            quadrant_label,
            axis=1
        )

    summary = {
        "unit_id": unit_id,
        "enrolled_students": enrolled_students,
        "chapter_count": len(chapters),
        "assignment_count": len(assignments),

        **calculate_metrics(pairs),

        "comparison_eligible_assignments":
            len(eligible),

        "comparison_excluded_assignments":
            len(assignments) - len(eligible),
    }

    results = {
        "summary": pd.DataFrame([summary]),
        "problems": problems,
        "chapters": chapter_results,
        "ranking": ranking,
        "quadrants": quadrants,

        "metadata": {
            "unit_id": unit_id,
            "excluded_chapter_id":
                excluded_chapter_id,
            "min_students": min_students,
            "date_filter": None,

            "quadrant_x_threshold_pct":
                x_threshold,

            "quadrant_y_threshold_repeats":
                y_threshold,

            "comparison_rule":
                "樣本足夠、首次無待確認狀態、提交時間無缺失",

            "confirmed_pass_rule":
                "status 精確等於 All_Pass",

            "functional_pass_rule":
                "All_Pass 或 Functional:All_Pass",

            "note":
                "排序是觀察指標；四象限不是模型分群或難度定論。",
        },
    }

    validate_results(results)

    return results


# ==========================================
# 7. 提供網頁組員呼叫的主要函式
# ==========================================

def analyze_problem_difficulty(
    unit_id=64,
    excluded_chapter_id=740,
    min_students=10
):
    """
    回傳五份 DataFrame 與 metadata：
    summary、problems、chapters、ranking、quadrants。

    只讀取資料，不修改資料庫、不自動存檔。
    """

    from sqlalchemy import create_engine, text
    from sqlalchemy.engine import make_url

    if (
        isinstance(min_students, bool)
        or not isinstance(min_students, int)
        or min_students < 1
    ):
        raise ValueError(
            "min_students 必須是正整數。"
        )

    unit_id = int(unit_id)

    excluded_chapter_id = (
        None
        if excluded_chapter_id is None
        else int(excluded_chapter_id)
    )

    project_root = (
        Path(__file__).resolve().parent.parent
    )

    load_dotenv(project_root / ".env")

    database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise ValueError(
            "找不到 DATABASE_URL，請檢查專案根目錄 .env。"
        )

    connection_url = make_url(database_url).set(
        drivername="postgresql+psycopg2"
    )

    engine = create_engine(
        connection_url,
        connect_args={"connect_timeout": 15}
    )

    params = {
        "unit_id": unit_id,
        "excluded_chapter_id": excluded_chapter_id,
    }

    try:

        with engine.connect().execution_options(
            isolation_level="REPEATABLE READ"
        ) as conn:

            with conn.begin():

                conn.execute(
                    text("SET TRANSACTION READ ONLY")
                )

                conn.execute(
                    text(
                        "SET LOCAL statement_timeout = '60s'"
                    )
                )

                enrolled_students = conn.execute(
                    text(
                        BASE_SQL
                        + "SELECT COUNT(*) FROM enrolled"
                    ),
                    params
                ).scalar_one()

                chapters = pd.read_sql_query(
                    text(
                        BASE_SQL
                        + """
                        SELECT *
                        FROM chapters
                        ORDER BY chapter_id
                        """
                    ),
                    conn,
                    params=params
                )

                assignments = pd.read_sql_query(
                    text(
                        BASE_SQL
                        + """
                        SELECT
                            a.*,
                            p.title AS problem_title

                        FROM assignments a

                        LEFT JOIN oop_learning.problem p
                            ON p.id = a.original_problem_id

                        ORDER BY
                            a.chapter_id,
                            a.assignment_id
                        """
                    ),
                    conn,
                    params=params
                )

                pairs = pd.read_sql_query(
                    text(PAIR_SQL),
                    conn,
                    params=params
                )

        return build_results(
            assignments=assignments,
            chapters=chapters,
            pairs=pairs,
            enrolled_students=int(enrolled_students),
            unit_id=unit_id,
            excluded_chapter_id=excluded_chapter_id,
            min_students=min_students
        )

    finally:
        engine.dispose()


# ==========================================
# 8. 本機執行
# ==========================================

if __name__ == "__main__":

    from sqlalchemy.exc import SQLAlchemyError

    try:

        results = analyze_problem_difficulty(
            unit_id=64,
            excluded_chapter_id=740,
            min_students=10
        )

    except SQLAlchemyError as exc:

        print("資料庫連線或查詢失敗。")
        print("請檢查連線、權限及欄位。")
        print("錯誤類型：", type(exc).__name__)

        error_code = getattr(
            getattr(exc, "orig", None),
            "pgcode",
            None
        )

        if error_code:
            print("資料庫錯誤代碼：", error_code)

        raise SystemExit(1)

    except ValueError as exc:

        print(str(exc))
        raise SystemExit(1)

        # ==========================================
    # 清楚易讀的終端機顯示
    # ==========================================

    def show_number(value, decimals=0, suffix=""):
        if pd.isna(value):
            return "無資料"

        return f"{float(value):,.{decimals}f}{suffix}"


    summary = results["summary"].iloc[0]

    print("\n" + "=" * 50)
    print("02｜題目與章節難度分析")
    print("分析完成，加總檢查通過")
    print("=" * 50)

    print("\n【課程概況】")

    overview = [
        ("課程 ID", "unit_id"),
        ("修課名單人數", "enrolled_students"),
        ("參與學生人數", "participating_students"),
        ("章節數", "chapter_count"),
        ("題目配置數", "assignment_count"),
        ("提交總次數", "submission_count"),
        ("已嘗試人題組合", "attempted_pairs"),
        ("首次確認通過組合", "first_confirmed_pass_pairs"),
        ("期間曾確認通過組合", "confirmed_passed_pairs"),
        ("期間曾功能通過組合", "functional_passed_pairs"),
        ("首次評測待確認組合", "first_review_pairs"),
        ("符合比較條件的題目", "comparison_eligible_assignments"),
        ("未納入比較的題目", "comparison_excluded_assignments"),
    ]

    for label, column in overview:
        print(f"{label}：{show_number(summary[column])}")

    print("\n【整體首次提交表現】")

    print(
        "首次確認通過比例："
        + show_number(
            summary["first_confirmed_pass_rate_pct"],
            2,
            "%"
        )
    )

    print(
        "首次功能通過比例："
        + show_number(
            summary["first_functional_pass_rate_pct"],
            2,
            "%"
        )
    )

    print("\n" + "=" * 50)
    print("【章節比較】")
    print("比例分母為已嘗試的人題組合，不是全班應作答數")
    print("=" * 50)

    for row in results["chapters"].to_dict("records"):

        print(
            f"\n章節 {row['chapter_id']}｜"
            f"{row['chapter_name']}"
        )

        print(
            "  配置數："
            + show_number(row["assignment_count"])
            + "｜參與學生："
            + show_number(row["participating_students"])
            + " 人"
        )

        print(
            "  首次確認通過："
            + show_number(
                row["first_confirmed_pass_rate_pct"],
                2,
                "%"
            )
            + "｜期間曾確認通過："
            + show_number(
                row["confirmed_pass_rate_pct"],
                2,
                "%"
            )
        )

        print(
            "  首次功能通過："
            + show_number(
                row["first_functional_pass_rate_pct"],
                2,
                "%"
            )
            + "｜期間曾功能通過："
            + show_number(
                row["functional_pass_rate_pct"],
                2,
                "%"
            )
        )

        print(
            "  提交次數中位數："
            + show_number(
                row["median_submissions_per_pair"],
                1
            )
            + "｜首次評測待確認："
            + show_number(row["first_review_pairs"])
            + " 組"
        )

    print("\n" + "=" * 50)
    print("【題目比較：前 10 筆】")
    print("首次確認通過比例由低到高排序，不代表難度定論")
    print("=" * 50)

    ranking = results["ranking"].head(10)

    if ranking.empty:
        print("\n目前沒有符合比較條件的題目。")

    for row in ranking.to_dict("records"):

        print(
            f"\n{int(row['display_order'])}. "
            f"{row['problem_title']}"
        )

        print(
            f"  配置 ID：{row['assignment_id']}"
        )

        print(
            f"  所屬章節：{row['chapter_name']}"
        )

        print(
            "  嘗試學生："
            + show_number(row["attempted_pairs"])
            + " 人｜首次確認通過："
            + show_number(
                row["first_confirmed_pass_rate_pct"],
                2,
                "%"
            )
        )

        print(
            "  期間曾確認通過："
            + show_number(
                row["confirmed_pass_rate_pct"],
                2,
                "%"
            )
            + "｜重複提交中位數："
            + show_number(
                row["median_repeat_submissions"],
                1
            )
        )

    print("\n" + "=" * 50)
    print("【四象限設定】")
    print("=" * 50)

    metadata = results["metadata"]

    print(
        "最低嘗試人數："
        + show_number(metadata["min_students"])
        + " 人"
    )

    print(
        "首次確認通過比例分界："
        + show_number(
            metadata["quadrant_x_threshold_pct"],
            2,
            "%"
        )
    )

    print(
        "重複提交中位數分界："
        + show_number(
            metadata["quadrant_y_threshold_repeats"],
            1
        )
    )

    print("\n【四象限題目數】")

    if results["quadrants"].empty:
        print("目前沒有符合條件的題目。")
    else:
        quadrant_counts = (
            results["quadrants"]["quadrant"]
            .value_counts()
        )

        for label, count in quadrant_counts.items():
            print(f"{label}：{count} 題")

    print("\n【回傳資料】")

    for name, label in [
        ("summary", "分析總覽"),
        ("problems", "全部題目指標"),
        ("chapters", "章節比較"),
        ("ranking", "符合條件的題目排序"),
        ("quadrants", "四象限資料"),
    ]:
        print(f"{label}：{len(results[name])} 列")

    print("\n注意：確認通過與功能通過不同。")
    print("樣本不足或首次評測待確認的題目，仍保留在全部題目資料中。")
    print("本程式不修改資料庫、不自動匯出資料。")