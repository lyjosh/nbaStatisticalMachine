import pytest
from app.stats import metrics, aggregate, ratio, percentile, rolling, correlation


def test_shooting_uses_aggregate_counts():
    totals = aggregate([dict(games=1, minutes=10, fgm=1, fga=1, fg3m=0, pts=2, fta=0),
                        dict(games=1, minutes=30, fgm=0, fga=9, fg3m=0, pts=0, fta=0)])
    result = metrics(totals)
    assert result["fg_pct"] == .1  # not (.100 + .000) / 2
    assert result["ts_pct"] == .1
    assert result["pts"] == 1


def test_normalization_and_missing_denominators():
    row = dict(pts=100, games=5, minutes=180, possessions=200, fga=60, fgm=30, fg3m=10, fta=20)
    assert metrics(row, "per_36")["pts"] == 20
    assert metrics(row, "per_100")["pts"] == 50
    assert metrics(row, "totals")["pts"] == 100
    assert metrics({"pts": 5}, "per_100")["pts"] is None
    assert metrics(row)["ts_pct"] == pytest.approx(100/(2*(60+.44*20)))
    assert ratio(None, 4) is None and ratio(1, 0) is None
    assert aggregate([{"pts": 5}, {"pts": None}])["pts"] is None


def test_cohort_and_rolling():
    assert percentile(2, [1, 2, 3, None]) == 50
    assert rolling([1, 3, 5], 2) == [1, 2, 4]
    assert rolling([None, 2], 2) == [None, None]
    assert correlation([1, 2, 3], [2, 4, 6]) == pytest.approx(1)
    assert correlation([1, 1, 1], [1, 2, 3]) is None
