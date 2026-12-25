import pandas as pd
import numpy as np

# 讀取原始資料
df = pd.read_csv(
    "data/report_export_source.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查複合鍵
keys = ["chap_id", "ver", "pid", "st_id"]

if df[keys].isnull().any().any():
    raise ValueError("複合鍵存在缺失值")

if df.duplicated(subset=keys).any():
    raise ValueError("複合鍵存在重複資料")

# 檢查 source 數值範圍
if not df["source"].between(0, 100).all():
    raise ValueError("source 存在超出目前預期範圍的數值")

# 檢查數值欄位
for col in ["source", "source_fix"]:
    if not np.isfinite(df[col]).all():
        raise ValueError(f"{col} 存在非有限數值")

# 檢查 status
if not df["status"].isin([0, 1]).all():
    raise ValueError("status 存在未預期的狀態值")

# 不刪除任何資料及欄位

print("移除欄位：", [])
print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

print("\n清理後資料型態：")
print(df.dtypes)

print("\n清理後缺失值統計：")
print(df.isnull().sum())

print("\n重複複合鍵筆數：")
print(df.duplicated(subset=keys).sum())

print("\nsource 數值統計：")
print(df["source"].describe())

print("\nsource_fix 欄位分布：")
print(df["source_fix"].value_counts())

print("\nstatus 欄位分布：")
print(df["status"].value_counts())

print("\n報表版本分布：")
print(df["ver"].value_counts())

print("\n不重複學生數量：")
print(df["st_id"].nunique())

print("\n不重複題目數量：")
print(df["pid"].nunique())

print("\n不重複章節數量：")
print(df["chap_id"].nunique())

print("\nreport_export_source 本機資料清理完成！")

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
        "report_export_source",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False,
        chunksize=5000
    )

print("\nreport_export_source 資料匯入成功！")
