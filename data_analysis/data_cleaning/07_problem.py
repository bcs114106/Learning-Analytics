import pandas as pd

# 讀取原始資料
df = pd.read_csv(
    "data/problem.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查 ID
if df["id"].isnull().any() or df["id"].duplicated().any():
    raise ValueError("ID 缺失或重複，停止處理")

# 移除不需要的欄位
drop_columns = [
    "password",
    "attachment",
    "saveTarget",
    "fill_code"
]

df = df.drop(columns=drop_columns)

# 保留所有題目
# 保留 valid = 0 的歷史紀錄
# 保留 content 與 code_language 缺失值
# 保留原始時間與特殊設定值

# 清理後統計
print("移除欄位：", drop_columns)
print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

print("\n清理後資料型態：")
print(df.dtypes)

print("\n清理後缺失值統計：")
print(df.isnull().sum())

print("\n題目有效狀態分布：")
print(df["valid"].value_counts())

print("\n程式語言分布：")
print(df["code_language"].value_counts(dropna=False))

print("\nAI 功能啟用分布：")
print(df["AI_Section_Enable"].value_counts())

print("\n反思功能啟用分布：")
print(df["Reflection_Enable"].value_counts())

print("\nproblem 本機資料清理完成！")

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
        "problem",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("\nproblem 資料匯入成功！")
