import os
import subprocess
import sys
from sqlalchemy import create_engine, inspect


def test_migration_upgrade_downgrade(tmp_path):
    url = f"sqlite:///{tmp_path / 'migration.db'}"
    env = {**os.environ, "DATABASE_URL": url}
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True, env=env)
    engine = create_engine(url)
    assert "shot_attempts" in inspect(engine).get_table_names()
    assert len(inspect(engine).get_foreign_keys("shot_attempts")) >= 4
    engine.dispose()
    subprocess.run([sys.executable, "-m", "alembic", "downgrade", "base"], check=True, env=env)
    engine = create_engine(url)
    assert "players" not in inspect(engine).get_table_names()
    engine.dispose()
