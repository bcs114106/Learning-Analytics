import os
import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()

engine = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"sslmode": "require"}
)

# 讀取 CSV，處理中文編碼
df = pd.read_csv(
    "data/chapter.csv",
    encoding="cp950",
    sep=";"
)

# 移除不需要的密碼欄位
df = df.drop(columns=["password"])

# 顯示資料基本資訊
print("資料筆數：", len(df))
print("欄位名稱：", df.columns.tolist())
print(df[["id", "name"]].head(20))

# 匯入 Supabase 測試資料表
with engine.begin() as conn:
    conn.execute(text(
        "CREATE SCHEMA IF NOT EXISTS oop_learning"
    ))

    df.to_sql(
        "chapter",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

print("chapter_test 資料匯入成功！")
