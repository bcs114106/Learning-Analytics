import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
DATABASE_URL = os.getenv("DATABASE_URL")
PRIVATE = ROOT / ".private"
OOP_UNIT_IDS = (1, 4, 5, 6, 11, 21, 26, 27, 33, 42, 49, 64)
CACHE_VERSION = 3
CACHE_PATHS = {
    "analytics": Path(os.getenv("LEARNING_ANALYTICS_CACHE", PRIVATE / "analysis_v3.json")),
    "behavior": PRIVATE / "behavior_v4.json",
    "advanced": PRIVATE / "advanced_v5.json",
}
MODULES = ("course_participation", "problem_difficulty", "error_history",
           "learning_habits", "assignment_deadlines", "feedback_usage", "learning_progress")
