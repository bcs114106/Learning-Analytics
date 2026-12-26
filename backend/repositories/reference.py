import gzip
import json

from backend.core.config import PRIVATE, MODULES, OOP_UNIT_IDS
from backend.core.errors import NotFound, Unavailable

ROOT = PRIVATE / "reference"


def directory(unit, number):
    return ROOT / str(unit) / f"{number:02}"


def table(unit, number, key):
    with gzip.open(directory(unit, number) / (key + ".json.gz"), "rt", encoding="utf8") as file:
        return json.load(file)


def ready():
    return all((directory(u,n) / "metadata.json.gz").is_file()
               for u in OOP_UNIT_IDS for n in range(1,len(MODULES)+1))


class ReferenceRepository:
    def read(self, unit, number, dataset):
        root = directory(unit, number)
        if not (root / "metadata.json.gz").is_file():
            raise Unavailable("尚未建立完整分析快取")
        if not dataset.isidentifier():
            raise NotFound("查無分析表")
        try:
            return table(unit, number, dataset)
        except FileNotFoundError as exc:
            raise NotFound("查無分析表") from exc
        except (OSError, ValueError, EOFError) as exc:
            raise Unavailable("分析表讀取失敗") from exc

    def datasets(self, unit, number):
        return sorted(p.name.split(".")[0] for p in directory(unit, number).glob("*.json.gz")
                      if p.name != "metadata.json.gz")
