import os
import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import create_engine

load_dotenv()

engine = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"sslmode": "require"}
)

# 讀取原始資料
df = pd.read_csv(
    "data/course.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查 ID
if df["id"].isnull().any() or df["id"].duplicated().any():
    raise ValueError("ID 缺失或重複，停止匯入")

# 檢查重複修課關聯
duplicate_count = df.duplicated(
    subset=["st_id", "unit_id", "chk"]
).sum()

print("重複修課關聯筆數：", duplicate_count)

# 移除重複修課關聯，保留較小的 ID
df = df.sort_values("id").drop_duplicates(
    subset=["st_id", "unit_id", "chk"],
    keep="first"
)

# 重新整理索引
df = df.reset_index(drop=True)

# 清理後統計
print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

print("不重複學生人數：", df["st_id"].nunique())
print("不重複課程數量：", df["unit_id"].nunique())

print("chk = 1：", (df["chk"] == 1).sum())
print("chk = 0：", (df["chk"] == 0).sum())

# 上傳 Supabase
with engine.begin() as conn:
    df.to_sql(
        "course",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("course 資料匯入成功！")
