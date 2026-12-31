# Data sources and coverage

Provider documentation inspected 2026-12-26. Coverage is a property of imported records, not a promise inferred from an endpoint's existence.

| Provider                                                                                                                   | Intended use                                                                                  | Access and limitations                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [nba_api](https://github.com/swar/nba_api) / NBA Stats                                                                     | Player/team season totals, games, shots                                                       | Community client, not an NBA service guarantee. NBA endpoints can time out or block hosting IPs. No authenticated access is assumed. Conservative serialized requests, bounded retries, explicit sync only.                                       |
| [ShotChartDetail](https://github.com/swar/nba_api/blob/master/docs/nba_api/stats/endpoints/shotchartdetail.md)             | Actual attempts with LOC_X/LOC_Y, event/game/player/team IDs, outcome, period, zone, distance | Fetch with ContextMeasure=FGA so misses are included. Preserve source coordinates (tenths of feet; basket origin). Historical availability must be checked per import.                                                                            |
| [LeagueDashPlayerStats](https://github.com/swar/nba_api/blob/master/docs/nba_api/stats/endpoints/leaguedashplayerstats.md) | Base season totals, separate advanced measures                                                | Totals are stored before deriving rates. Missing advanced metrics remain null. Player traded-team splits require deliberate treatment.                                                                                                            |
| [Kaggle NBA Database](https://www.kaggle.com/datasets/wyattowalsh/basketball)                                              | User-downloaded historical CSV/SQLite                                                         | The dataset page was not machine-readable during inspection. Schema, update date, exact coverage, and license were **not verified**. Inspect the downloaded version and map it to canonical import tables; do not assume arbitrary exports match. |
| [PBP Stats](https://github.com/dblackrun/pbpstats)                                                                         | Future possession and lineup enrichment                                                       | README describes lineup-on-floor, possessions, shot zones and event-order fixes. Package MIT license does not establish rights to redistribute underlying NBA data. Adapter not initially enabled.                                                |
| [BALLDONTLIE](https://docs.balldontlie.io/)                                                                                | Optional alternative                                                                          | API key required; documented endpoints and tier access must be checked for the subscribed account. Not enabled without credentials and an explicit ID mapping.                                                                                    |

## Licensing and publication

Software licenses do not confer rights to provider content. No provider dataset or player photograph is bundled. Before public redistribution, independently review the applicable provider terms and the specific dataset's license. The importer records provider and retrieval time. User-supplied data stays local. Synthetic fixtures are visibly labeled and must not be published as NBA facts.

## Freshness and missingness

Sync history records start, finish, status, row count, provider, and errors. Current-season refreshes should run as an external scheduled job after games, subject to access and provider terms. Historical seasons are imported on demand, then corrected through idempotent reimports. The API exposes actual stored seasons, counts and last successful imports. Empty data is not zero production performance. Tracking, awards, PER, win shares, historical coordinates and possessions are unavailable until explicitly imported. No coordinate estimation is allowed.

## Local regular-season coverage as of December 30, 2026

The local SQLite database combines traditional NBA Stats totals and game results across five seasons using NBA player, team and game IDs. The 2026–27 snapshot includes games through December 29, 2026. Advanced rows include available provider-reported possessions, and the enrichment also imports available height, weight and draft year. [NBA player totals](https://www.nba.com/stats/players/traditional?Season=2026-27&PerMode=Totals) · [NBA games](https://www.nba.com/games)

| Season | Player totals | Team totals | Games | Player advanced | Team advanced |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2022–23 | 539 | 30 | 1,230 | 0 | 0 |
| 2023–24 | 572 | 30 | 1,230 | 0 | 0 |
| 2024–25 | 569 | 30 | 1,225 | 569 | 30 |
| 2025–26 | 582 | 30 | 1,225 | 582 | 30 |
| 2026–27 | 506 | 30 | 489 | 506 | 30 |

The game importer skipped five games each in 2024–25 and 2025–26 and one in 2026–27 because LeagueGameLog supplied ambiguous home and away labels. Season totals come from separate NBA endpoints. Shot charts cover 4,624 attempts across Stephen Curry, Luka Dončić, and Nikola Jokić. The 2024–25 snapshot has 3,647 attempts across all three players. The 2026–27 snapshot has 977 attempts across Curry and Dončić.

The database has 115,809 player-game rows and team splits across all five seasons. Player game rows require verified participating teams and game IDs. Team splits use the team ID observed on the source player log and can include games with ambiguous home and away designations. Player game logs and season totals come from separate snapshots, so in-progress season counts can differ. Synthetic fixtures reside in `backend/fixture.db`. The NBA Stats data resides in the Git-ignored `backend/nba.db`.
