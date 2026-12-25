import pandas as pd

# 讀取原始資料
df = pd.read_csv(
    "data/report_export_setting.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查複合鍵
keys = ["chap_id", "ver"]

if df[keys].isnull().any().any():
    raise ValueError("複合鍵存在缺失值")

if df.duplicated(subset=keys).any():
    raise ValueError("複合鍵存在重複資料")

# 轉換時間欄位
df["created_at"] = pd.to_datetime(
    df["created_at"],
    errors="raise"
)

# 不刪除任何資料及欄位

# 清理後統計
print("移除欄位：", [])
print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

print("\n清理後資料型態：")
print(df.dtypes)

print("\n清理後缺失值統計：")
print(df.isnull().sum())

print("\n重複 chap_id + ver 筆數：")
print(df.duplicated(subset=keys).sum())

print("\n報表版本分布：")
print(df["ver"].value_counts())

print("\nlimit_100 欄位分布：")
print(df["limit_100"].value_counts())

print("\n報表設定建立時間範圍：")
print("最早時間：", df["created_at"].min())
print("最晚時間：", df["created_at"].max())

print("\nreport_export_setting 本機資料清理完成！")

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
        "report_export_setting",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("\nreport_export_setting 資料匯入成功！")
