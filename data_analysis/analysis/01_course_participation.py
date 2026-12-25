import os
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.engine import make_url

# ==========================================
# 1. 共用資料範圍與評測分類
# ==========================================

COMMON_SQL = """
WITH enrolled AS (
    SELECT DISTINCT st_id
    FROM oop_learning.course
    WHERE unit_id = :unit_id
),

chapters AS (
    SELECT id, name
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
        cp.id,
        cp.chap_id,
        cp.reference_id
    FROM oop_learning.chapter_problems cp
    JOIN chapters ch
        ON ch.id = cp.chap_id
    WHERE cp.valid = 1
),

scoped_results AS (
    SELECT r.*
    FROM oop_learning.result r

    JOIN assignments a
        ON a.id = r.pid

    JOIN enrolled e
        ON e.st_id = r.st_id
),

student_problem AS (
    SELECT
        r.st_id,
        r.pid,
        a.chap_id,

        COUNT(*) AS submission_count,

        BOOL_OR(
            COALESCE(r.status = 'All_Pass', FALSE)
        ) AS has_confirmed_pass,

        BOOL_OR(
            COALESCE(
                r.status = 'All_Pass'
                OR SPLIT_PART(
                    r.status,
                    '|Functional:',
                    2
                ) = 'All_Pass',
                FALSE
            )
        ) AS has_functional_pass,

        BOOL_OR(
            r.status IS NULL
            OR r.status NOT IN (
                'All_Pass',
                'Some_Case_Not_Pass',
                'Compiler_Error',
                'Some_case_have_runtime_exception_error',
                'Some_case_have_java_runtime_exception_error',
                'Timeout(可能為無限回圈，或是程式IO卡住)'
            )
        ) AS has_review_status

    FROM scoped_results r

    JOIN assignments a
        ON a.id = r.pid

    GROUP BY
        r.st_id,
        r.pid,
        a.chap_id
)
"""


# ==========================================
# 2. 四份分析結果的查詢
# ==========================================

QUERY_PARTS = {

    # 課程總覽：一列資料
    "summary": """
    , roster_stats AS (
        SELECT COUNT(*) AS enrolled_students
        FROM enrolled
    ),

    submission_stats AS (
        SELECT
            COUNT(*) AS submission_count,
            COUNT(DISTINCT st_id) AS participating_students,
            MIN(upload_time) AS first_submission_time,
            MAX(upload_time) AS last_submission_time
        FROM scoped_results
    ),

    pair_stats AS (
        SELECT
            COUNT(*) AS attempted_pairs,

            COUNT(*) FILTER (
                WHERE has_confirmed_pass
            ) AS confirmed_passed_pairs,

            COUNT(*) FILTER (
                WHERE has_functional_pass
            ) AS functional_passed_pairs,

            COUNT(DISTINCT st_id) FILTER (
                WHERE has_confirmed_pass
            ) AS students_with_confirmed_pass

        FROM student_problem
    )

    SELECT
        :unit_id AS unit_id,

        (SELECT COUNT(*) FROM chapters)
            AS chapter_count,

        (SELECT COUNT(*) FROM assignments)
            AS assignment_count,

        rs.enrolled_students,
        ss.participating_students,

        rs.enrolled_students - ss.participating_students
            AS no_submission_students,

        ROUND(
            100.0 * ss.participating_students
            / NULLIF(rs.enrolled_students, 0),
            2
        ) AS participation_rate_pct,

        ss.submission_count,
        ps.students_with_confirmed_pass,
        ps.attempted_pairs,
        ps.confirmed_passed_pairs,
        ps.functional_passed_pairs,
        ss.first_submission_time,
        ss.last_submission_time

    FROM roster_stats rs
    CROSS JOIN submission_stats ss
    CROSS JOIN pair_stats ps;
    """,

    # 題目明細：每個題目配置一列
    "problems": """
    , problem_stats AS (
        SELECT
            pid,

            COUNT(*) AS attempted_pairs,

            COUNT(*) FILTER (
                WHERE has_confirmed_pass
            ) AS confirmed_passed_pairs,

            COUNT(*) FILTER (
                WHERE has_functional_pass
            ) AS functional_passed_pairs,

            COUNT(*) FILTER (
                WHERE NOT has_confirmed_pass
                  AND has_review_status
            ) AS review_pairs,

            COUNT(*) FILTER (
                WHERE NOT has_confirmed_pass
                  AND NOT has_review_status
            ) AS no_observed_pass_pairs

        FROM student_problem
        GROUP BY pid
    )

    SELECT
        a.id AS assignment_id,
        a.reference_id AS original_problem_id,
        a.chap_id AS chapter_id,
        ch.name AS chapter_name,
        p.title AS problem_title,

        (SELECT COUNT(*) FROM enrolled)
            AS reference_student_count,

        COALESCE(ps.attempted_pairs, 0)
            AS attempted_pairs,

        COALESCE(ps.confirmed_passed_pairs, 0)
            AS confirmed_passed_pairs,

        COALESCE(ps.functional_passed_pairs, 0)
            AS functional_passed_pairs,

        COALESCE(ps.review_pairs, 0)
            AS review_pairs,

        COALESCE(ps.no_observed_pass_pairs, 0)
            AS no_observed_pass_pairs,

        ROUND(
            100.0 * ps.confirmed_passed_pairs
            / NULLIF(ps.attempted_pairs, 0),
            2
        ) AS confirmed_pass_rate_among_attempted_pct,

        ROUND(
            100.0 * COALESCE(ps.confirmed_passed_pairs, 0)
            / NULLIF((SELECT COUNT(*) FROM enrolled), 0),
            2
        ) AS reference_progress_pct

    FROM assignments a

    JOIN chapters ch
        ON ch.id = a.chap_id

    LEFT JOIN oop_learning.problem p
        ON p.id = a.reference_id

    LEFT JOIN problem_stats ps
        ON ps.pid = a.id

    ORDER BY a.chap_id, a.id;
    """,

    # 章節明細：每個章節一列
    "chapters": """
    , assignment_counts AS (
        SELECT
            chap_id,
            COUNT(*) AS assignment_count
        FROM assignments
        GROUP BY chap_id
    ),

    chapter_stats AS (
        SELECT
            chap_id,

            COUNT(DISTINCT st_id)
                AS participating_students,

            COUNT(*) AS attempted_pairs,

            COUNT(*) FILTER (
                WHERE has_confirmed_pass
            ) AS confirmed_passed_pairs,

            COUNT(*) FILTER (
                WHERE NOT has_confirmed_pass
                  AND has_review_status
            ) AS review_pairs,

            COUNT(*) FILTER (
                WHERE NOT has_confirmed_pass
                  AND NOT has_review_status
            ) AS no_observed_pass_pairs

        FROM student_problem
        GROUP BY chap_id
    )

    SELECT
        ch.id AS chapter_id,
        ch.name AS chapter_name,

        COALESCE(ac.assignment_count, 0)
            AS assignment_count,

        COALESCE(cs.participating_students, 0)
            AS participating_students,

        COALESCE(cs.attempted_pairs, 0)
            AS attempted_pairs,

        COALESCE(cs.confirmed_passed_pairs, 0)
            AS confirmed_passed_pairs,

        COALESCE(cs.review_pairs, 0)
            AS review_pairs,

        COALESCE(cs.no_observed_pass_pairs, 0)
            AS no_observed_pass_pairs,

        ROUND(
            100.0 * cs.confirmed_passed_pairs
            / NULLIF(cs.attempted_pairs, 0),
            2
        ) AS confirmed_pass_rate_among_attempted_pct

    FROM chapters ch

    LEFT JOIN assignment_counts ac
        ON ac.chap_id = ch.id

    LEFT JOIN chapter_stats cs
        ON cs.chap_id = ch.id

    ORDER BY ch.id;
    """,

    # 學生明細：每位修課學生一列，包含沒有提交者
    "students": """
    , student_stats AS (
        SELECT
            e.st_id,

            COALESCE(SUM(sp.submission_count), 0)
                AS submission_count,

            COUNT(sp.pid)
                AS attempted_assignments,

            COUNT(sp.pid) FILTER (
                WHERE sp.has_confirmed_pass
            ) AS confirmed_passed_assignments,

            COUNT(sp.pid) FILTER (
                WHERE sp.has_functional_pass
            ) AS functional_passed_assignments

        FROM enrolled e

        LEFT JOIN student_problem sp
            ON sp.st_id = e.st_id

        GROUP BY e.st_id
    ),

    scope AS (
        SELECT COUNT(*) AS reference_assignment_count
        FROM assignments
    )

    SELECT
        ss.st_id,
        s.reference_assignment_count,
        ss.submission_count,
        ss.attempted_assignments,

        s.reference_assignment_count
            - ss.attempted_assignments
            AS not_attempted_in_reference_scope,

        ss.confirmed_passed_assignments,
        ss.functional_passed_assignments,

        ss.attempted_assignments
            - ss.confirmed_passed_assignments
            AS attempted_without_confirmed_pass,

        ROUND(
            100.0 * ss.confirmed_passed_assignments
            / NULLIF(s.reference_assignment_count, 0),
            2
        ) AS reference_progress_pct

    FROM student_stats ss
    CROSS JOIN scope s

    ORDER BY
        reference_progress_pct DESC NULLS LAST,
        ss.st_id;
    """
}


# ==========================================
# 3. 分析結果驗算
# ==========================================

def validate_results(results):

    summary = results["summary"]
    problems = results["problems"]
    chapters = results["chapters"]
    students = results["students"]

    if len(summary) != 1:
        raise ValueError("課程摘要應回傳一列資料。")

    s = summary.iloc[0]

    checks = {
        "學生明細列數":
            len(students) == int(s["enrolled_students"]),

        "學生識別碼唯一性":
            students["st_id"].nunique() == len(students),

        "題目明細列數":
            len(problems) == int(s["assignment_count"]),

        "題目配置識別碼唯一性":
            problems["assignment_id"].nunique() == len(problems),

        "章節明細列數":
            len(chapters) == int(s["chapter_count"]),

        "參與人數加總":
            int(s["participating_students"])
            + int(s["no_submission_students"])
            == int(s["enrolled_students"]),

        "提交次數加總":
            int(students["submission_count"].sum())
            == int(s["submission_count"]),

        "學生已嘗試數加總":
            int(students["attempted_assignments"].sum())
            == int(s["attempted_pairs"]),

        "學生確認通過數加總":
            int(students["confirmed_passed_assignments"].sum())
            == int(s["confirmed_passed_pairs"]),

        "學生功能通過數加總":
            int(students["functional_passed_assignments"].sum())
            == int(s["functional_passed_pairs"]),
    }

    for name, df in (
        ("題目", problems),
        ("章節", chapters),
    ):
        checks[f"{name}已嘗試數加總"] = (
            int(df["attempted_pairs"].sum())
            == int(s["attempted_pairs"])
        )

        checks[f"{name}確認通過數加總"] = (
            int(df["confirmed_passed_pairs"].sum())
            == int(s["confirmed_passed_pairs"])
        )

        checks[f"{name}評測分類加總"] = (
            (
                df["confirmed_passed_pairs"]
                + df["review_pairs"]
                + df["no_observed_pass_pairs"]
            )
            == df["attempted_pairs"]
        ).all()

    failed = [
        name
        for name, passed in checks.items()
        if not passed
    ]

    if failed:
        raise ValueError(
            "分析結果驗算失敗：" + "、".join(failed)
        )


# ==========================================
# 4. 提供組員呼叫的主要函式
# ==========================================

def analyze_course_participation(
    unit_id=64,
    excluded_chapter_id=740
):
    """
    回傳：
        summary：課程總覽 DataFrame
        problems：題目明細 DataFrame
        chapters：章節明細 DataFrame
        students：學生明細 DataFrame
        metadata：分析條件與限制

    目前使用全部既有紀錄，尚未提供日期篩選。
    """

    project_root = Path(__file__).resolve().parent.parent

    load_dotenv(project_root / ".env")

    database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise ValueError(
            "找不到 DATABASE_URL，請檢查專案根目錄的 .env。"
        )

    params = {
        "unit_id": int(unit_id),
        "excluded_chapter_id": (
            None
            if excluded_chapter_id is None
            else int(excluded_chapter_id)
        ),
    }

    # 明確使用已安裝的 psycopg2 驅動
    connection_url = make_url(database_url).set(
        drivername="postgresql+psycopg2"
    )

    engine = create_engine(
        connection_url,
        connect_args={"connect_timeout": 15}
    )

    try:
        # 四份查詢使用同一個唯讀資料快照。
        with engine.connect().execution_options(
            isolation_level="REPEATABLE READ"
        ) as conn:

            with conn.begin():

                conn.execute(
                    text("SET TRANSACTION READ ONLY")
                )

                conn.execute(
                    text("SET LOCAL statement_timeout = '60s'")
                )

                results = {}

                for name, query_part in QUERY_PARTS.items():

                    sql = COMMON_SQL + query_part

                    results[name] = pd.read_sql_query(
                        text(sql),
                        conn,
                        params=params
                    )

        validate_results(results)

        results["metadata"] = {
            "unit_id": params["unit_id"],
            "excluded_chapter_id":
                params["excluded_chapter_id"],
            "date_filter": None,
            "progress_definition":
                "參考進度，非正式課程完成率",
            "confirmed_pass_rule":
                "status 精確等於 All_Pass",
            "functional_pass_rule":
                "All_Pass 或 Functional:All_Pass",
        }

        return results

    finally:
        engine.dispose()


# ==========================================
# 5. 在自己電腦執行時顯示分析結果
# ==========================================

def main():

    try:
        results = analyze_course_participation(
            unit_id=64,
            excluded_chapter_id=740
        )

    except SQLAlchemyError as exc:
        print("資料庫連線或查詢失敗。")
        print("請確認 .env、資料庫權限與欄位名稱。")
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

    def show_time(value):
        if pd.isna(value):
            return "無資料"

        return str(value)

    summary = results["summary"].iloc[0]

    print("\n" + "=" * 50)
    print("01｜課程參與與進度分析")
    print("分析完成，加總檢查通過")
    print("=" * 50)

    print("\n【課程概況】")

    for label, column in [
        ("課程 ID", "unit_id"),
        ("納入章節數", "chapter_count"),
        ("參考題目配置數", "assignment_count"),
        ("修課名單人數", "enrolled_students"),
        ("參與學生人數", "participating_students"),
        ("範圍內未提交人數", "no_submission_students"),
        ("提交總次數", "submission_count"),
    ]:
        print(f"{label}：{show_number(summary[column])}")

    print(
        "參與率："
        + show_number(
            summary["participation_rate_pct"],
            2,
            "%"
        )
    )

    print("\n【解題進度】")

    for label, column in [
        (
            "至少一題確認通過的學生",
            "students_with_confirmed_pass"
        ),
        ("已嘗試人題組合", "attempted_pairs"),
        ("確認通過組合", "confirmed_passed_pairs"),
        ("功能通過組合", "functional_passed_pairs"),
    ]:
        print(f"{label}：{show_number(summary[column])}")

    print("功能通過包含確認通過，兩者不能相加。")

    print("\n【本次資料範圍的提交時間】")

    print(
        "最早提交："
        + show_time(summary["first_submission_time"])
    )

    print(
        "最晚提交："
        + show_time(summary["last_submission_time"])
    )

    print("\n" + "=" * 50)
    print("【章節參與與進度】")
    print("通過比例以已嘗試人題組合為分母")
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
            "  已嘗試人題："
            + show_number(row["attempted_pairs"])
            + " 組｜確認通過："
            + show_number(row["confirmed_passed_pairs"])
            + " 組"
        )

        print(
            "  待確認："
            + show_number(row["review_pairs"])
            + " 組｜未觀察到通過："
            + show_number(row["no_observed_pass_pairs"])
            + " 組"
        )

        print(
            "  已嘗試人題中的確認通過比例："
            + show_number(
                row["confirmed_pass_rate_among_attempted_pct"],
                2,
                "%"
            )
        )

        if row["attempted_pairs"] == 0:
            print("  提醒：沒有提交樣本，不能解讀為全章失敗。")

        elif row["review_pairs"] > 0:
            print("  提醒：部分評測待確認，通過比例需謹慎解讀。")

    print("\n" + "=" * 50)
    print("【回傳資料】")
    print("=" * 50)

    for name, label in [
        ("summary", "課程總覽"),
        ("problems", "題目進度"),
        ("chapters", "章節進度"),
        ("students", "學生進度"),
    ]:
        print(f"{label}：{len(results[name])} 列")

    print("\n【分析條件與限制】")
    print("目前沒有日期篩選，使用符合條件的既有紀錄。")
    print(
        "暫排除章節：",
        results["metadata"]["excluded_chapter_id"]
    )
    print("目前是參考進度，不是正式課程完成率。")
    print("確認通過與功能通過採不同判定。")
    print("學生明細已回傳，不在終端機列印。")
    print("本程式不修改資料庫、不自動匯出資料。")


if __name__ == "__main__":
    main()
