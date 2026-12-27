"""SQLite / SQLAlchemy database configuration and session management."""

import os
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

BASE_DIR = Path(__file__).resolve().parent


def _resolve_database_url() -> str:
    # Vercel's Supabase integration provides POSTGRES_URL. DATABASE_URL remains
    # supported for local development and other hosting environments.
    env_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if env_url:
        if env_url.startswith("postgres://"):
            return env_url.replace("postgres://", "postgresql+psycopg2://", 1)
        if env_url.startswith("postgresql://"):
            return env_url.replace("postgresql://", "postgresql+psycopg2://", 1)
        return env_url
    if os.environ.get("VERCEL"):
        raise RuntimeError("DATABASE_URL or POSTGRES_URL must be configured for Vercel deployments")
    if not os.access(BASE_DIR, os.W_OK):
        db_path = Path("/tmp") / "threatintel.db"
    else:
        db_path = BASE_DIR / "threatintel.db"
    return f"sqlite:///{db_path.as_posix()}"


DATABASE_URL = _resolve_database_url()
_is_sqlite = DATABASE_URL.startswith("sqlite")
database_url = make_url(DATABASE_URL)
if not _is_sqlite and "supa" in database_url.query:
    # Vercel's Supabase integration appends a `supa` marker that psycopg2
    # doesn't recognize as a PostgreSQL connection option.
    database_url = database_url.set(
        query={key: value for key, value in database_url.query.items() if key != "supa"}
    )

engine = create_engine(
    database_url,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
    poolclass=NullPool if os.environ.get("VERCEL") else None,
    future=True,
)


if _is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def get_db():
    """Yield a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
