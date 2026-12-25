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
    "data/chapter_class_map.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

# 檢查重複關聯
duplicate_count = df.duplicated(
    subset=["class_id", "chap_id"]
).sum()

print("重複關聯筆數：", duplicate_count)

# 移除重複關聯，保留 ID 最小的一筆
df = df.sort_values("id").drop_duplicates(
    subset=["class_id", "chap_id"],
    keep="first"
)

# 檢查主鍵是否重複
if df["id"].duplicated().any():
    raise ValueError("發現重複 ID，停止匯入")

print("清理後資料筆數：", len(df))
print("清理後欄位數量：", len(df.columns))
print("欄位名稱：", df.columns.tolist())

# 上傳 Supabase
with engine.begin() as conn:
    df.to_sql(
        "chapter_class_map",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("chapter_class_map 資料匯入成功！")
