# Canonical import contract

Arbitrary Kaggle releases are not assumed to have this schema. Inspect source tables/headers, preserve source identifiers, confirm licensing, and explicitly map a copy into these names before importing. Never import an unknown schema by guessing column meanings. Source SQLite is opened read-only; only allowlisted canonical tables are read.

Each CSV filename is the table name, e.g. `players.csv`. A folder can contain multiple tables; parents are imported first according to foreign keys. Single CSV imports require `--table`. Dates use ISO YYYY-MM-DD, booleans use true/false or 1/0. Blank, null, none and NaN fields become null. Integers must be integral; numeric observations must be finite and nonnegative. Makes must not exceed attempts. Unknown columns fail the batch. Identifiers stay strings, including `0022400010`.

Inspect `backend/app/models.py` or `/docs` together with the migration for the complete schema. The following minimal example is synthetic:

```csv
# seasons.csv
id,start_year
2024-25,2024
```

```csv
# teams.csv
id,name,abbreviation
example-team,Example Team (synthetic),EXA
```

```csv
# players.csv
id,name,position
example-player,Example Player (synthetic),G
```

```csv
# player_season_stats.csv
player_id,season,season_type,scope,team_id,games,minutes,pts,fgm,fga,fg3m,fg3a,ftm,fta
example-player,2024-25,Regular Season,total,example-team,2,60,40,15,30,4,10,6,8
```

The `# filename` annotation above is explanatory; do not include it in the actual CSV. Core parent tables: franchises, players, seasons, teams, games, lineups. Observation tables: player_season_stats, team_season_stats, player_game_stats, team_game_stats, player_advanced_stats, team_advanced_stats, shot_attempts, play_by_play_events, lineup_stats. Link/history tables: lineup_members, player_team_history, draft_records, awards, provider_ids.

For player season rows, `scope=total` is the whole-season record; a team split uses a distinct scope (usually the team ID). A total may retain team_id for a single-team season or null for a traded player. League queries use only `scope=total`. Do not supply both multiple total rows and team splits as whole-season aggregates.

Shots require provider/game/event/player/team/season identifiers, actual x/y, made flag, and shot_value (2/3). Games must already have verified home/away metadata. Coordinates use NBA Stats tenths of feet with basket origin; valid full-court bounds are x in [-250,250], y in [-52.5,887.5]. Court display clips beyond y=417.5, and aggregate responses count those exclusions. For other coordinate systems, transform with a verified provider-specific mapping before import, preserve original data, and test reference court points. Never invent historical locations.

An incremental import upserts by actual primary keys. Full replacement is deliberately narrower: an explicit provider, season and observation table. Rows outside that exact scope fail atomically. Parent-table replacement is rejected. This preserves other seasons/providers and prevents accidental catalog deletion. `provider_ids` supports an explicit external-to-canonical mapping; automatic ID reconciliation for optional providers is future work.

CSV/SQLite readers stream observations instead of loading the entire file into memory. Partition large historical exports by season until bulk import performance is validated. The initial importer validates and flushes each observation, favoring correctness; realistic million-shot throughput has not been benchmarked.
