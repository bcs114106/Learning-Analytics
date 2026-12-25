import pandas as pd

# 讀取原始資料
df = pd.read_csv(
    "data/result.csv",
    encoding="cp950",
    sep=";",
    low_memory=False
)

print("原始資料筆數：", len(df))
print("原始欄位數量：", len(df.columns))

original_count = len(df)

# ==========================================
# 1. 移除不必要欄位
# ==========================================

drop_cols = ["ip", "a0", "a1", "a2"]

df = df.drop(columns=drop_cols)

print("移除欄位：", drop_cols)

# ==========================================
# 2. 轉換時間欄位
# ==========================================

for col in ["upload_time", "judge_time"]:

    original_time = df[col].copy()

    df[col] = pd.to_datetime(
        original_time,
        format="%Y-%m-%d %H:%M:%S",
        errors="coerce"
    )

    invalid_time = (
        original_time.notna()
        & df[col].isna()
    )

    print(f"\n{col} 轉換失敗筆數：")
    print(invalid_time.sum())

# ==========================================
# 3. 資料品質驗證
# ==========================================

# 確認資料筆數沒有改變
if len(df) != original_count:
    raise ValueError("資料筆數發生改變")

# 確認 ID 沒有缺失
if df["id"].isna().any():
    raise ValueError("ID 存在缺失值")

# 確認 ID 唯一性
if df["id"].duplicated().any():
    raise ValueError("ID 存在重複值")

# 確認分數範圍
if not df["score"].between(0, 100).all():
    raise ValueError("score 超出預期範圍")

# 確認提交序號
if not df["upload_count"].gt(0).all():
    raise ValueError("upload_count 存在非正數")

# 確認測試案例數量
for col in ["total_pass", "total_data"]:

    if not df[col].ge(0).all():
        raise ValueError(f"{col} 存在負數")

# ==========================================
# 4. 清理後資料統計
# ==========================================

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

print("\nscore 數值統計：")
print(df["score"].describe())

print("\nupload_count 數值統計：")
print(df["upload_count"].describe())

print("\n不重複學生數量：")
print(df["st_id"].nunique())

print("\n不重複題目數量：")
print(df["pid"].nunique())

# ==========================================
# 5. 保留異常資料統計
# ==========================================

print("\nstatus 缺失值筆數：")
print(df["status"].isna().sum())

print("\ntotal_data 等於 0 的筆數：")
print(df["total_data"].eq(0).sum())

print("\ntotal_pass 大於 total_data 的筆數：")
print((df["total_pass"] > df["total_data"]).sum())

print("\n重複提交序號組合筆數：")
print(
    df.duplicated(
        subset=["st_id", "pid", "upload_count"]
    ).sum()
)

# ==========================================
# 6. 時間範圍統計
# ==========================================

for col in ["upload_time", "judge_time"]:

    print(f"\n{col} 時間範圍：")
    print("最早時間：", df[col].min())
    print("最晚時間：", df[col].max())

# ==========================================
# 7. 記憶體使用量
# ==========================================

print("\n清理後記憶體使用量（MB）：")
print(
    round(
        df.memory_usage(deep=True).sum() / 1024**2,
        2
    )
)

print("\nresult 本機資料清理完成！")

import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, text

load_dotenv()

engine = create_engine(
    os.environ["DATABASE_URL"],
    connect_args={"sslmode": "require"}
)

print("\n開始匯入 result 資料表...")
print("預計匯入筆數：", len(df))

# 分批匯入 Supabase
with engine.begin() as conn:

    df.to_sql(
        "result",
        conn,
        schema="oop_learning",
        if_exists="fail",
        index=False,
        chunksize=5000
    )

    # 驗證資料庫筆數
    db_count = conn.execute(
        text("""
            SELECT COUNT(*)
            FROM oop_learning.result
        """)
    ).scalar_one()

    print("\nSupabase 資料表筆數：", db_count)

    # 確認匯入筆數正確
    if db_count != len(df):
        raise ValueError("資料庫筆數與本機資料不一致")

print("\nresult 資料匯入成功！")

engine.dispose()
