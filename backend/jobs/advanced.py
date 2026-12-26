from backend.analysis.advanced_metrics import build_advanced, excerpt
from backend.repositories.cache import CacheRepository
from backend.repositories.sources import problem_contents, read_base, submission_rows


def main():
    cache = CacheRepository()
    enrollments, required = read_base()
    pids = {int(row["pid"]) for row in required}
    originals = {int(row["pid"]): int(row["original_problem_id"]) for row in required
                 if row["original_problem_id"] is not None}
    bodies = {int(pid): excerpt(body) for pid, body in problem_contents(sorted(set(originals.values())))}
    contents = {pid: bodies.get(oid, "") for pid, oid in originals.items()}
    data = build_advanced(enrollments, required, submission_rows(pids),
                          cache.read("analytics"), cache.read("behavior"), contents)
    cache.write("advanced", data)
    print("進階分析完成，產生", len(data["scopes"]), "個分析範圍")


if __name__ == "__main__":
    main()
