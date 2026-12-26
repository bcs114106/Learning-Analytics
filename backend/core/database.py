from functools import lru_cache

from sqlalchemy import Engine, create_engine

from backend.core import config
from backend.core.errors import Unavailable


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    url = config.DATABASE_URL
    if not url:
        raise Unavailable("尚未設定 DATABASE_URL")
    return create_engine(url, pool_pre_ping=True,
                         connect_args={"sslmode": "require", "connect_timeout": 10})
