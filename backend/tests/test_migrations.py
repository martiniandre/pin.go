from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

EXPECTED_TABLES = {
    "users",
    "consents",
    "refresh_tokens",
    "email_verification_tokens",
    "pets",
    "points_events",
    "water_logs",
    "container_presets",
    "daily_goals",
    "reminders",
    "push_tokens",
    "feature_flags",
    "subscriptions",
    "webhook_events",
    "auth_identities",
    "password_reset_tokens",
}


def test_alembic_upgrade_and_downgrade_phase1_and_phase2_tables(tmp_path: Path) -> None:
    db_path = tmp_path / "alembic_phase1_phase2.db"
    backend_dir = Path(__file__).resolve().parent.parent

    alembic_cfg = Config(str(backend_dir / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", f"sqlite+aiosqlite:///{db_path}")

    command.upgrade(alembic_cfg, "head")

    sync_engine = create_engine(f"sqlite:///{db_path}")
    try:
        tables = set(inspect(sync_engine).get_table_names())
        assert EXPECTED_TABLES.issubset(tables)
    finally:
        sync_engine.dispose()

    command.downgrade(alembic_cfg, "base")

    sync_engine = create_engine(f"sqlite:///{db_path}")
    try:
        tables_after = set(inspect(sync_engine).get_table_names())
        assert EXPECTED_TABLES.isdisjoint(tables_after)
    finally:
        sync_engine.dispose()
