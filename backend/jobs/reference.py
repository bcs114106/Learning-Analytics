"""Run the original analysis functions without importing the web app."""
import gzip
import json
from concurrent.futures import ThreadPoolExecutor
from importlib import import_module

from backend.core.config import MODULES, OOP_UNIT_IDS
from backend.repositories.reference import directory


def build(unit, number):
    name = MODULES[number - 1]
    module = import_module(f"data_analysis.analysis.{number:02}_{name}")
    result = getattr(module, f"analyze_{name}")(unit_id=unit)
    dest = directory(unit, number)
    dest.mkdir(parents=True, exist_ok=True)
    # Write the completion marker last, even if a module changes its output order.
    marker = dest / "metadata.json.gz"
    marker.unlink(missing_ok=True)
    for key in sorted(result, key=lambda k: k == "metadata"):
        value = result[key]
        if key == "metadata":
            raw = json.dumps(value, ensure_ascii=False, default=str, allow_nan=False)
        else:
            raw = value.to_json(orient="records", date_format="iso", date_unit="us",
                                force_ascii=False, double_precision=12)
        path = dest / (key + ".json.gz")
        temp = path.with_suffix(".tmp")
        with gzip.open(temp, "wt", encoding="utf8", compresslevel=2) as file:
            file.write(raw)
        temp.replace(path)
    print(f"課程 {unit} 分析 {number:02} 完成", flush=True)


def main():
    jobs = [(u, n) for u in reversed(OOP_UNIT_IDS) for n in range(1, len(MODULES) + 1)]
    failed = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        work = [pool.submit(build, *job) for job in jobs]
        for job, task in zip(jobs, work):
            try:
                task.result()
            except Exception as exc:
                import traceback
                print(job, type(exc).__name__, traceback.extract_tb(exc.__traceback__)[-1],
                      str(exc)[:160] if isinstance(exc, (ValueError, KeyError, TypeError)) else "", flush=True)
                failed.append(job)
    if failed:
        for unit, number in failed:
            (directory(unit, number) / "metadata.json.gz").unlink(missing_ok=True)
        raise RuntimeError(f"未完成的分析 {failed}")


if __name__ == "__main__":
    main()
