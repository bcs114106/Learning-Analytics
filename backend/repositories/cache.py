import json
import os
from functools import lru_cache
from pathlib import Path
from uuid import uuid4

from backend.core.config import CACHE_PATHS, CACHE_VERSION
from backend.core.errors import Unavailable


@lru_cache(maxsize=6)
def _read(path: Path, mtime_ns: int, size: int) -> dict:
    with path.open(encoding="utf-8") as stream:
        data = json.load(stream)
    if not isinstance(data, dict) or data.get("version") != CACHE_VERSION:
        raise ValueError("快取版本不符")
    return data


class CacheRepository:
    def __init__(self, paths=None):
        self.paths = CACHE_PATHS if paths is None else paths

    def read(self, name: str) -> dict:
        path = self.paths[name]
        try:
            stat = path.stat()
            data = _read(path, stat.st_mtime_ns, stat.st_size)
            required = ("participation", "difficulty") if name == "analytics" else ("scopes",)
            if not data.get("generated_at") or not all(isinstance(data.get(k), dict) for k in required):
                raise ValueError("快取欄位不完整")
            return data
        except (OSError, ValueError) as exc:
            raise Unavailable("分析快取無法讀取，請執行 python -m backend.prepare_project") from exc

    def write(self, name: str, data: dict) -> None:
        path = self.paths[name]
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_name(f".{path.name}.{uuid4().hex}.tmp")
        try:
            with temp.open("x", encoding="utf-8") as output:
                json.dump(data, output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            os.replace(temp, path)
            _read.cache_clear()
        finally:
            temp.unlink(missing_ok=True)
