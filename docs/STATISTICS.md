# Statistical definitions

Stored base observations are totals, not pre-rounded per-game values. API ratios use fractions; the UI multiplies percentages by 100 once. Null means missing and is never silently replaced with zero.

| Metric              | Formula / assumption                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FG%, 3P%, FT%       | Total makes / total attempts; null with zero or missing attempts                                                                                                                                     |
| TS%                 | PTS / [2 × (FGA + 0.44 × FTA)]. 0.44 is an approximation, not an exact possession count.                                                                                                             |
| eFG%                | (FGM + 0.5 × 3PM) / FGA                                                                                                                                                                              |
| Per game            | Total statistic / games played                                                                                                                                                                       |
| Per 36              | Total statistic × 36 / total minutes                                                                                                                                                                 |
| Per 100             | Total statistic × 100 / actual imported possessions. Missing possessions => null; minutes are never used as a proxy.                                                                                 |
| Career              | Aggregate imported seasons for the selected season type. Rates recomputed from totals. Incomplete observation fields yield missing aggregates rather than lower-bound totals mislabeled as complete. |
| Percentile          | 100 × (count below + half count equal) / valid cohort size. Qualified imported player/team seasons with >=10 games, not an asserted complete NBA population.                                         |
| Rolling mean        | Arithmetic mean of the trailing window, including the current observation and partial initial windows. Any missing observation makes that window unavailable.                                        |
| Pearson correlation | Paired nonmissing observations, at least three pairs, nonzero variances. No causal interpretation.                                                                                                   |
| Zone FG%            | Sum makes / sum attempts, never mean of individual percentages                                                                                                                                       |
| Points per shot     | Sum made shot point values / all shot attempts; excludes free throws                                                                                                                                 |
| Shot frequency      | Bin/zone attempts / attempts inside the displayed half-court                                                                                                                                         |

Shot efficiency is suppressed when attempts < the chosen threshold (default 10). Raw counts remain visible. Hexagon area scales with volume and color with efficiency. Identical thresholds, coordinates, and bin sizes are used across entity filters. League efficiency baselines remain null unless complete, verified baselines are imported; no inferred league baseline is generated. Spatial binning retains shot locations in source coordinates. Exact shot scatter is paginated/capped with disclosure.

Advanced usage, ratings, assist/rebound percentages and pace are provider observations, kept separately from derived base formulas. PER and win shares are nullable and require another verified source. No cross-era adjustment is implied by per-100 normalization alone. League-relative values, age/experience alignment and peak-season selection remain future work.
