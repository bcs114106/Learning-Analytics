import pandas as pd
import json

# ==========================================
# 1. 讀取原始資料
# ==========================================

df = pd.read_csv(
    "data/user_actions.csv",
    encoding="utf-8-sig",
    sep=";",
    low_memory=False
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# ==========================================
# 2. 解析 context JSON
# ==========================================

def parse_context(value):
    try:
        obj = json.loads(value)
        if isinstance(obj, dict):
            return obj
    except (ValueError, TypeError):
        pass

    return {}


parsed_context = df["context"].map(parse_context)

# ==========================================
# 3. 擷取 result_id
# ==========================================

def extract_result_id(obj):

    value = obj.get("result_id")

    if isinstance(value, bool):
        return None

    if isinstance(value, int):
        return value

    if isinstance(value, str) and value.isdigit():
        return int(value)

    return None


df["result_id"] = pd.array(
    [
        extract_result_id(obj)
        for obj in parsed_context
    ],
    dtype="Int64"
)

# ==========================================
# 4. 擷取程式編輯時間
# ==========================================

def extract_duration(obj):

    value = obj.get("duration_ms")

    if isinstance(value, bool):
        return None

    if isinstance(value, (int, float, str)):
        return value

    return None


duration = pd.to_numeric(
    parsed_context.map(extract_duration),
    errors="coerce"
)

df["duration_ms"] = duration.where(
    duration.between(0, float("inf"), inclusive="left")
)

# ==========================================
# 5. 透過章節取得課程 ID
# ==========================================

chapter = pd.read_csv(
    "data/chapter.csv",
    encoding="cp950",
    sep=";",
    usecols=["id", "unit_id"]
)

chapter_unit = chapter.set_index("id")["unit_id"]

df["unit_id"] = (
    df["chapter_id"]
    .map(chapter_unit)
    .astype("Int64")
)

# ==========================================
# 6. 檢查 result 關聯
# ==========================================

result = pd.read_csv(
    "data/result.csv",
    encoding="cp950",
    sep=";",
    usecols=["id", "pid", "st_id"],
    low_memory=False
)

result_lookup = result.set_index("id")

has_result = df["result_id"].notna()

matched = (
    has_result
    & df["result_id"].isin(result["id"])
)

linked_student = df["result_id"].map(
    result_lookup["st_id"]
)

linked_problem = df["result_id"].map(
    result_lookup["pid"]
)

student_match = (
    df["user_id"].eq(linked_student).fillna(False)
)

problem_match = (
    df["problem_id"].eq(linked_problem).fillna(False)
)

# 標記關聯狀態

df["result_link_status"] = "not_recorded"

df.loc[
    has_result & ~matched,
    "result_link_status"
] = "unmatched"

df.loc[
    matched & student_match & problem_match,
    "result_link_status"
] = "matched"

df.loc[
    matched & ~student_match & problem_match,
    "result_link_status"
] = "student_mismatch"

df.loc[
    matched & student_match & ~problem_match,
    "result_link_status"
] = "problem_mismatch"

df.loc[
    matched & ~student_match & ~problem_match,
    "result_link_status"
] = "both_mismatch"

# ==========================================
# 7. 轉換時間欄位
# ==========================================

df["created_at"] = pd.to_datetime(
    df["created_at"],
    format="mixed",
    errors="coerce"
)

# ==========================================
# 8. 移除不必要欄位
# ==========================================

drop_columns = [
    "context",
    "ip_address",
    "updated_at"
]

df = df.drop(columns=drop_columns)

print("移除欄位：", drop_columns)

# ==========================================
# 9. 清理後資料檢查
# ==========================================

print("\n清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

print("\n清理後資料型態：")
print(df.dtypes)

print("\n清理後缺失值統計：")
print(df.isna().sum())

print("\n完全重複資料筆數：")
print(df.duplicated().sum())

print("\n重複 ID 筆數：")
print(df["id"].duplicated().sum())

print("\n不重複使用者數量：")
print(df["user_id"].nunique())

print("\n操作行為類型數量：")
print(df["action_type"].nunique())

print("\nresult_id 成功擷取筆數：")
print(df["result_id"].notna().sum())

print("\n評測資料關聯狀態：")
print(df["result_link_status"].value_counts())

print("\n程式編輯時間統計（毫秒）：")
print(df["duration_ms"].describe())

# ==========================================
# 10. OOP 課程資料統計
# ==========================================

OOP_UNIT_IDS = [
    1, 4, 5, 6, 11, 21,
    26, 27, 33, 42, 49, 64
]

oop_actions = df[
    df["unit_id"].isin(OOP_UNIT_IDS)
]

target_actions = df[
    df["unit_id"].eq(64)
]

print("\n正式 OOP 操作紀錄筆數：")
print(len(oop_actions))

print("\n115 學年度 OOP 操作紀錄筆數：")
print(len(target_actions))

print("\n115 學年度 OOP 使用者數量：")
print(target_actions["user_id"].nunique())

print("\n115 學年度 OOP 操作類型分布：")
print(target_actions["action_type"].value_counts())

print("\n清理後記憶體使用量（MB）：")
print(round(
    df.memory_usage(deep=True).sum() / 1024**2,
    2
))

# ==========================================
# 11. 儲存本機清理後資料
# ==========================================

df.to_csv(
    "data/user_actions_cleaned.csv",
    encoding="utf-8-sig",
    sep=";",
    index=False
)

print("\nuser_actions 本機資料清理完成！")

# ==========================================
# 12. 匯入 Supabase
# ==========================================

import os

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("找不到 DATABASE_URL")

engine = create_engine(DATABASE_URL)

print("\n開始匯入 user_actions 資料表...")
print("預計匯入筆數：", len(df))

with engine.begin() as conn:

    df.to_sql(
        name="user_actions",
        con=conn,
        schema="oop_learning",
        if_exists="fail",
        index=False,
        chunksize=1000,
        method="multi"
    )

    row_count = conn.execute(
        text(
            "SELECT COUNT(*) "
            "FROM oop_learning.user_actions"
        )
    ).scalar()

    print("\nSupabase 資料表筆數：", row_count)

    if row_count != len(df):
        raise ValueError("匯入筆數與原始資料不一致")

print("\nuser_actions 資料匯入成功！")

engine.dispose()
