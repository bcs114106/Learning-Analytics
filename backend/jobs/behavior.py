from backend.analysis.behavior_metrics import build_behavior
from backend.repositories.cache import CacheRepository
from backend.repositories.reference import table
from backend.repositories.sources import read_actions, read_base


def main():
    enrollments, _ = read_base()
    data = build_behavior(enrollments, read_actions(), table)
    CacheRepository().write("behavior", data)
    print("行為分析快取建立成功")


if __name__ == "__main__":
    main()
