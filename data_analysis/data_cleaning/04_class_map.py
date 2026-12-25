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
    "data/class_map.csv",
    encoding="cp950",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查資料品質
print("缺失值總數：", df.isnull().sum().sum())
print("完全重複資料筆數：", df.duplicated().sum())
print("重複班級名稱筆數：", df["name"].duplicated().sum())

# 檢查 ID
if df["id"].isnull().any() or df["id"].duplicated().any():
    raise ValueError("ID 缺失或重複，停止匯入")

# 保留全部班級資料
print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

# 上傳 Supabase
with engine.begin() as conn:
    df.to_sql(
        "class_map",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("class_map 資料匯入成功！")
