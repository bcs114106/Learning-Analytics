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
    "data/chapter_problems.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查缺失值
print("缺失值總數：", df.isnull().sum().sum())

# 檢查完全重複資料
print("完全重複資料筆數：", df.duplicated().sum())

# 檢查主鍵
if df["id"].isnull().any() or df["id"].duplicated().any():
    raise ValueError("ID 缺失或重複，停止匯入")

# 檢查重複關聯，但不刪除
print("重複關聯筆數：", df.duplicated(
    subset=["chap_id", "reference_id"]
).sum())

# 保留歷史資料
print("valid = 1：", (df["valid"] == 1).sum())
print("valid = 0：", (df["valid"] == 0).sum())

print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))

# 上傳 Supabase
with engine.begin() as conn:
    df.to_sql(
        "chapter_problems",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("chapter_problems 資料匯入成功！")
