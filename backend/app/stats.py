"""Central calculations. Percentages use fractions, not 0–100 values."""
from collections.abc import Iterable
import math
import numpy as np

COUNTS = ("pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta")


def ratio(numerator, denominator):
    if numerator is None or denominator is None or denominator <= 0:
        return None
    return numerator / denominator


def metrics(row, mode="per_game"):
    result = dict(row)
    fga, fgm, fta, threes = (row.get(k) for k in ("fga", "fgm", "fta", "fg3m"))
    result.update(fg_pct=ratio(fgm, fga), fg3_pct=ratio(threes, row.get("fg3a")),
                  ft_pct=ratio(row.get("ftm"), fta),
                  ts_pct=ratio(row.get("pts"), 2 * (fga + .44 * fta) if fga is not None and fta is not None else None),
                  efg_pct=ratio(fgm + .5 * threes if fgm is not None and threes is not None else None, fga))
    divisor = {"per_game": row.get("games"), "per_36": ratio(row.get("minutes"), 36),
               "per_100": ratio(row.get("possessions"), 100), "totals": 1}.get(mode)
    for key in COUNTS:
        result[key] = ratio(row.get(key), divisor)
    result["mpg"] = ratio(row.get("minutes"), row.get("games"))
    result["normalization"] = mode
    result["denominator_available"] = divisor is not None and divisor > 0
    return result


def aggregate(rows: Iterable[dict]):
    rows = list(rows)
    return {key: sum(r[key] for r in rows) if rows and all(r.get(key) is not None for r in rows) else None
            for key in (*COUNTS, "games", "minutes", "possessions")}


def rolling(values, window=5):
    if window < 1:
        raise ValueError("window must be positive")
    return [sum(chunk) / len(chunk) if all(v is not None for v in chunk) else None
            for i in range(len(values)) for chunk in [values[max(0, i-window+1):i+1]]]


def percentile(value, cohort):
    valid = [v for v in cohort if v is not None]
    return None if value is None or not valid else 100 * (sum(v < value for v in valid) + .5 * sum(v == value for v in valid)) / len(valid)


def correlation(x, y):
    pairs = [(a, b) for a, b in zip(x, y) if a is not None and b is not None]
    if len(pairs) < 3:
        return None
    a, b = np.array(pairs).T
    if np.std(a) == 0 or np.std(b) == 0:
        return None
    value = float(np.corrcoef(a, b)[0, 1])
    return value if math.isfinite(value) else None
