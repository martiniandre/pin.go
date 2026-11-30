from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect


def test_alembic_upgrade_and_downgrade_phase1_tables(tmp_path: Path) -> None:
    db_path = tmp_path / "alembic_phase1.db"
    backend_dir = Path(__file__).resolve().parent.parent

    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", f"sqlite+aiosqlite:///{db_path}")

    command.upgrade(alembic_cfg, "head")

    sync_engine = create_engine(f"sqlite:///{db_path}")
    try:
        tables = set(inspect(sync_engine).get_table_names())
        assert {
            "users",
            "consents",
            "refresh_tokens",
            "email_verification_tokens",
        }.issubset(tables)
    finally:
        sync_engine.dispose()

    command.downgrade(alembic_cfg, "base")

    sync_engine = create_engine(f"sqlite:///{db_path}")
    try:
        tables_after = set(inspect(sync_engine).get_table_names())
        assert {
            "users",
            "consents",
            "refresh_tokens",
            "email_verification_tokens",
        }.isdisjoint(tables_after)
    finally:
        sync_engine.dispose()
