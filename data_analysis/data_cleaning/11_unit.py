import pandas as pd

# 讀取原始資料
df = pd.read_csv(
    "data/unit.csv",
    encoding="utf-8-sig",
    sep=";"
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

original_count = len(df)

# 1. 移除不必要欄位
drop_cols = ["tch_id", "unit_order"]

df = df.drop(columns=drop_cols)

print("移除欄位：", drop_cols)

# 2. 資料品質驗證
if len(df) != original_count:
    raise ValueError("資料筆數發生改變")

if df["id"].isna().any():
    raise ValueError("ID 存在缺失值")

if df["id"].duplicated().any():
    raise ValueError("ID 存在重複值")

if df["name"].isna().any():
    raise ValueError("課程名稱存在缺失值")

if df["name"].str.strip().eq("").any():
    raise ValueError("存在空白課程名稱")

for col in ["hide", "studentApply", "valid"]:

    if not df[col].isin([0, 1]).all():
        raise ValueError(f"{col} 存在異常數值")

# 3. 清理後資料統計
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

print("\n重複課程名稱筆數：")
print(df["name"].duplicated().sum())

# 4. 課程設定統計
for col in ["hide", "studentApply", "valid"]:

    print(f"\n{col} 欄位分布：")
    print(df[col].value_counts(dropna=False))

# 5. 初步 OOP 正式課程確認
OOP_UNIT_IDS = [
    1, 4, 5, 6, 11, 21,
    26, 27, 33, 42, 49, 64
]

oop_units = df[
    df["id"].isin(OOP_UNIT_IDS)
]

print("\nOOP 正式課程數量：")
print(len(oop_units))

print("\nOOP 正式課程清單：")
print(
    oop_units
    .sort_values("id")
    .to_string(index=False)
)

print("\nunit 本機資料清理完成！")

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()

engine = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"sslmode": "require"}
)

print("\n開始匯入 unit 資料表...")
print("預計匯入筆數：", len(df))

with engine.begin() as conn:

    df.to_sql(
        "unit",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False
    )

    # 驗證資料庫筆數
    db_count = conn.execute(
        text("""
            SELECT COUNT(*)
            FROM oop_learning.unit
        """)
    ).scalar_one()

    print("\nSupabase 資料表筆數：", db_count)

    if db_count != len(df):
        raise ValueError("資料庫筆數與本機資料不一致")

print("\nunit 資料匯入成功！")

engine.dispose()
