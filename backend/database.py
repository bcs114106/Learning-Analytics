import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text

BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BASE_DIR / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("找不到 DATABASE_URL，請確認 .env 檔案")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    connect_args={
        "sslmode": "require",
        "connect_timeout": 10
    }
)


def test_connection():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))

        count = conn.execute(
            text("SELECT COUNT(*) FROM oop_learning.course")
        ).scalar()

        print("Supabase 資料庫連線成功！")
        print(f"course 資料表共有 {count} 筆資料")


if __name__ == "__main__":
    test_connection()