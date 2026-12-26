"""Build offline snapshots and export public data."""
import argparse

from backend.core.errors import Unavailable
from backend.jobs import advanced, analytics, behavior, reference
from backend.jobs.export import export
from backend.repositories.cache import CacheRepository
from backend.repositories.reference import ready


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    changed = args.refresh or not ready()
    if changed:
        reference.main()

    cache = CacheRepository()
    for name, build in (("analytics", analytics.main), ("behavior", behavior.main),
                        ("advanced", advanced.main)):
        if not changed:
            try:
                cache.read(name)
                print(name, "使用既有快取")
                continue
            except Unavailable:
                changed = True
        build()
    export()


if __name__ == "__main__":
    main()
