import pandas as pd

# 讀取原始資料
df = pd.read_csv(
    "data/judge_jobs.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查 ID
if df["id"].isnull().any() or df["id"].duplicated().any():
    raise ValueError("ID 缺失或重複，停止處理")

# 移除不需要的欄位
df = df.drop(columns=["error", "dest"])

# 轉換時間欄位
time_cols = [
    "started_at",
    "finished_at",
    "created_at",
    "updated_at"
]

for col in time_cols:
    df[col] = pd.to_datetime(
        df[col],
        errors="raise"
    )

# 保留未完成的評測任務
# finished_at 缺失值不進行填補

# 清理後統計
print("移除欄位：", ["error", "dest"])
print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

print("\n清理後資料型態：")
print(df.dtypes)

print("\n清理後缺失值統計：")
print(df.isnull().sum())

print("\n評測狀態分布：")
print(df["status"].value_counts())

# 計算排隊等待時間
waiting_time = (
    df["started_at"] - df["created_at"]
).dt.total_seconds()

# 計算評測執行時間
execution_time = (
    df["finished_at"] - df["started_at"]
).dt.total_seconds()

print("\n平均排隊等待時間（秒）：")
print(round(waiting_time.mean(), 4))

print("\n平均評測執行時間（秒）：")
print(round(execution_time.mean(), 4))

print("\njudge_jobs 本機資料清理完成！")

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine

load_dotenv()

engine = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"sslmode": "require"}
)

# 上傳 Supabase
with engine.begin() as conn:
    df.to_sql(
        "judge_jobs",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("\njudge_jobs 資料匯入成功！")
