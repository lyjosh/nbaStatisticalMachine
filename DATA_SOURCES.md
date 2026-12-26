# Data sources and coverage

Provider documentation inspected 2026-12-26. Coverage is a property of imported records, not a promise inferred from an endpoint's existence.

| Provider | Intended use | Access and limitations |
|---|---|---|
| [nba_api](https://github.com/swar/nba_api) / NBA Stats | Player/team season totals, games, shots | Community client, not an NBA service guarantee. NBA endpoints can time out or block hosting IPs. No authenticated access is assumed. Conservative serialized requests, bounded retries, explicit sync only. |
| [ShotChartDetail](https://github.com/swar/nba_api/blob/master/docs/nba_api/stats/endpoints/shotchartdetail.md) | Actual attempts with LOC_X/LOC_Y, event/game/player/team IDs, outcome, period, zone, distance | Fetch with ContextMeasure=FGA so misses are included. Preserve source coordinates (tenths of feet; basket origin). Historical availability must be checked per import. |
| [LeagueDashPlayerStats](https://github.com/swar/nba_api/blob/master/docs/nba_api/stats/endpoints/leaguedashplayerstats.md) | Base season totals, separate advanced measures | Totals are stored before deriving rates. Missing advanced metrics remain null. Player traded-team splits require deliberate treatment. |
| [Kaggle NBA Database](https://www.kaggle.com/datasets/wyattowalsh/basketball) | User-downloaded historical CSV/SQLite | The dataset page was not machine-readable during inspection. Schema, update date, exact coverage, and license were **not verified**. Inspect the downloaded version and map it to canonical import tables; do not assume arbitrary exports match. |
| [PBP Stats](https://github.com/dblackrun/pbpstats) | Future possession and lineup enrichment | README describes lineup-on-floor, possessions, shot zones and event-order fixes. Package MIT license does not establish rights to redistribute underlying NBA data. Adapter not initially enabled. |
| [BALLDONTLIE](https://docs.balldontlie.io/) | Optional alternative | API key required; documented endpoints and tier access must be checked for the subscribed account. Not enabled without credentials and an explicit ID mapping. |

## Licensing and publication
Software licenses do not confer rights to provider content. No provider dataset or player photograph is bundled. Before public redistribution, independently review the applicable provider terms and the specific dataset's license. The importer records provider and retrieval time. User-supplied data stays local. Synthetic fixtures are visibly labeled and must not be published as NBA facts.

## Freshness and missingness
Sync history records start, finish, status, row count, provider, and errors. Current-season refreshes should run as an external scheduled job after games, subject to access and provider terms. Historical seasons are imported on demand, then corrected through idempotent reimports. The API exposes actual stored seasons, counts and last successful imports. Empty data is not zero production performance. Tracking, awards, PER, win shares, historical coordinates and possessions are unavailable until explicitly imported. No coordinate estimation is allowed.
