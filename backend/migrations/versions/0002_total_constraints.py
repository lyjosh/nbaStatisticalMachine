"""Validate observation totals at the database boundary."""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

TABLES = ("player_season_stats", "team_season_stats", "player_game_stats", "team_game_stats")
COUNTS = ("games", "minutes", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "possessions")
PAIRS = (("fgm", "fga"), ("fg3m", "fg3a"), ("ftm", "fta"))


def upgrade():
    for name in TABLES:
        with op.batch_alter_table(name) as batch:
            for column in COUNTS:
                batch.create_check_constraint(f"ck_{name}_{column}_nonnegative", f"{column} IS NULL OR {column} >= 0")
            for makes, attempts in PAIRS:
                batch.create_check_constraint(f"ck_{name}_{makes}_attempts", f"{makes} IS NULL OR {attempts} IS NULL OR {makes} <= {attempts}")


def downgrade():
    for name in reversed(TABLES):
        with op.batch_alter_table(name) as batch:
            for makes, _ in PAIRS:
                batch.drop_constraint(f"ck_{name}_{makes}_attempts", type_="check")
            for column in COUNTS:
                batch.drop_constraint(f"ck_{name}_{column}_nonnegative", type_="check")
