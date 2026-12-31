import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowLeftRight,
  Columns3,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import Chart from "../components/Chart";
import { Button } from "../components/ui/button";
import {
  columnLabels,
  Empty,
  Export,
  Field,
  Normalization,
  Pager,
  SeasonTypeFilter,
  PageTitle,
  StatTable,
  Status,
} from "../components/Shared";
import { fmt, params, useAPI, useStored, type Page, type Row } from "../lib";
import { useSeason } from "../App";

export function Explorer({ leaderboard = false }: { leaderboard?: boolean }) {
  const season = useSeason(),
    [p, setP] = useSearchParams(),
    [expanded, setExpanded] = useState(leaderboard),
    [columnsOpen, setColumnsOpen] = useState(false);
  const [columns, setColumns] = useStored<string[]>("table-columns", [
    "games",
    "pts",
    "reb",
    "ast",
    "fg_pct",
    "fg3_pct",
    "ts_pct",
  ]);
  const sort = p.get("sort") || "pts",
    direction = p.get("direction") || "desc",
    normalization = p.get("normalization") || "per_game";
  const values = Object.fromEntries(p),
    page = Number(p.get("page") || 1);
  const result = useAPI<Page>("/api/players", {
    ...values,
    season,
    normalization,
    sort,
    direction,
    page_size: 25,
  });
  const teams = useAPI("/api/teams", { season });
  function update(key: string, value: string) {
    const next = new URLSearchParams(p);
    value ? next.set(key, value) : next.delete(key);
    if (key !== "page") next.delete("page");
    setP(next);
  }
  function onSort(key: string) {
    const next = new URLSearchParams(p);
    next.set("sort", key);
    next.set(
      "direction",
      sort === key && direction === "desc" ? "asc" : "desc",
    );
    next.delete("page");
    setP(next);
  }
  return (
    <>
      <PageTitle
        eyebrow={`EXPLORE / ${leaderboard ? "LEADERBOARDS" : "PLAYERS"}`}
        title={
          leaderboard
            ? "Define your own leaderboard."
            : "Find the players. Follow the numbers."
        }
        description={`Explore imported player seasons with transparent filters and ${normalization.replaceAll("_", " ")} statistics.`}
      >
        <Export rows={result.data?.items || []} />
      </PageTitle>
      <section className="panel">
        <div className="filter-bar">
          <Field label="SEARCH PLAYERS">
            <input
              type="search"
              placeholder="Player name…"
              value={p.get("q") || ""}
              onChange={(e) => update("q", e.target.value)}
            />
          </Field>
          <Field label="TEAM">
            <select
              aria-label="Team filter"
              value={p.get("team") || ""}
              onChange={(e) => update("team", e.target.value)}
            >
              <option value="">All teams</option>
              {teams.data?.items.map((t: Row) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="POSITION">
            <select
              value={p.get("position") || ""}
              onChange={(e) => update("position", e.target.value)}
            >
              <option value="">All positions</option>
              {["G", "F", "C", "G-F", "F-C"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Field>
          <Field label="STAT BASIS">
            <Normalization
              value={normalization}
              onChange={(v) => update("normalization", v)}
            />
          </Field>
          <Button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            <SlidersHorizontal size={14} />
            Filters
          </Button>
          <Button
            onClick={() => setColumnsOpen(!columnsOpen)}
            aria-expanded={columnsOpen}
          >
            <Columns3 size={14} />
            Columns
          </Button>
        </div>
        {expanded && (
          <div className="filter-bar extra-filters">
            {[
              ["min_games", "MIN GAMES", "0"],
              ["min_minutes", "MIN TOTAL MINUTES", "0"],
              ["age_min", "MIN AGE", "0"],
              ["age_max", "MAX AGE", "0"],
              ["height_min", "MIN HEIGHT (CM)", "0"],
              ["draft_year", "DRAFT YEAR", "1947"],
              ["min_pts", "MIN POINTS", "0"],
              ["min_fg3_pct", "MIN 3P (0–1)", "0"],
              ["min_ts_pct", "MIN TS (0–1)", "0"],
            ].map(([key, label, min]) => (
              <Field label={label} key={key}>
                <input
                  aria-label={label}
                  type="number"
                  min={min}
                  step={key.includes("pct") ? ".01" : "1"}
                  max={key.includes("pct") ? "1" : undefined}
                  value={p.get(key) || ""}
                  onChange={(e) => update(key, e.target.value)}
                />
              </Field>
            ))}
            <Field label="SEASON TYPE">
              <select
                value={p.get("season_type") || "Regular Season"}
                onChange={(e) => update("season_type", e.target.value)}
              >
                <option>Regular Season</option>
                <option>Playoffs</option>
              </select>
            </Field>
            <Button variant="ghost" onClick={() => setP({ season })}>
              Reset filters
            </Button>
          </div>
        )}
        {columnsOpen && (
          <div className="column-options">
            {Object.entries(columnLabels).map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={columns.includes(key)}
                  onChange={(e) =>
                    setColumns(
                      e.target.checked
                        ? [...columns, key]
                        : columns.filter((k) => k !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        )}
        <div className="table-caption">
          <strong>
            {season}{" "}
            <span className="muted">
              / {result.data?.total?.toLocaleString() ?? "…"} player seasons
            </span>
          </strong>
          <span>
            {normalization.replaceAll("_", " ")} · missing values shown as —
          </span>
        </div>
        <Status query={result}>
          <StatTable
            rows={result.data?.items || []}
            columns={columns}
            sort={sort}
            direction={direction}
            onSort={onSort}
          />
        </Status>
        <Pager
          page={page}
          total={result.data?.total || 0}
          size={25}
          onChange={(n) => update("page", String(n))}
        />
      </section>
      <p className="footnote">
        Filters apply to the imported cohort. CSV export includes the current
        page and statistical normalization. Whole-season totals avoid double
        counting traded-team splits.
      </p>
    </>
  );
}
export function Profile() {
  const { id } = useParams(),
    season = useSeason(),
    [search, setSearch] = useSearchParams(),
    season_type = search.get("season_type") || "Regular Season",
    player = useAPI(`/api/players/${id}`),
    stats = useAPI(`/api/players/${id}/stats`, { season_type }),
    logs = useAPI<Page>(`/api/players/${id}/game-logs`, {
      season,
      season_type,
    });
  const [favorite, setFavorite] = useStored<string[]>("favorites", []),
    [recent, setRecent] = useStored<Row[]>("recent", []);
  const [metric, setMetric] = useState("pts");
  useEffect(() => {
    if (player.data)
      setRecent(
        [
          { id, name: player.data.name },
          ...recent.filter((r) => r.id !== id),
        ].slice(0, 12),
      );
  }, [player.data?.id]);
  const rows: Row[] = stats.data?.items || [],
    selected = rows.find((r) => r.season === season),
    advanced = selected?.advanced;
  return (
    <>
      <Link to="/players" className="back-link">
        <ArrowLeft size={14} />
        All players
      </Link>
      <Status query={player}>
        <PageTitle
          eyebrow="PLAYER ANALYTICS"
          title={player.data?.name || "Player profile"}
          description={
            [
              player.data?.position,
              player.data?.height_cm ? `${player.data.height_cm} cm` : null,
              player.data?.weight_kg ? `${player.data.weight_kg} kg` : null,
              player.data?.draft_year
                ? `Draft ${player.data.draft_year}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ") || "Biographical data has not been imported."
          }
        >
          <Button
            onClick={() =>
              setFavorite(
                favorite.includes(id!)
                  ? favorite.filter((v) => v !== id)
                  : [...favorite, id!],
              )
            }
          >
            <Star
              size={15}
              fill={favorite.includes(id!) ? "currentColor" : "none"}
            />
            {favorite.includes(id!) ? "Favorited" : "Favorite"}
          </Button>
          <Link
            className="button button-primary"
            to={`/compare/players?${params({ selection: `${id}:${season}`, season_type })}`}
          >
            <ArrowLeftRight size={14} />
            Compare
          </Link>
        </PageTitle>
      </Status>
      <div className="profile-summary">
        {["pts", "reb", "ast", "ts_pct", "games", "mpg"].map((key) => (
          <div key={key}>
            <span>{columnLabels[key]}</span>
            <strong>{fmt(selected?.[key], key)}</strong>
            <small>
              {season} ·{" "}
              {key === "games"
                ? "games played"
                : key.includes("pct")
                  ? "efficiency"
                  : "per game"}
            </small>
          </div>
        ))}
      </div>
      {selected?.percentiles && (
        <section className="panel prose section-space">
          <h2>Within the imported cohort</h2>
          <p>
            Percentile rank · {selected.percentile_cohort_size} qualified player
            seasons · minimum 10 games
          </p>
          <div className="percentile-grid">
            {Object.entries(selected.percentiles).map(([key, value]) => (
              <div key={key}>
                <span>{columnLabels[key]}</span>
                <div className="percentile-track">
                  <i style={{ width: `${value ?? 0}%` }} />
                </div>
                <strong>{fmt(value)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
      <Status query={stats}>
        <div className="chart-controls">
          <h2>Career progression</h2>
          <select
            aria-label="Career metric"
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
          >
            {Object.entries(columnLabels).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <Chart
          title={`${columnLabels[metric]} through the seasons`}
          subtitle={`Per game · imported ${season_type.toLowerCase()}`}
          empty={!rows.length}
          option={{
            tooltip: { trigger: "axis" },
            grid: { left: 55, right: 30, top: 25, bottom: 40 },
            xAxis: { type: "category", data: rows.map((r) => r.season) },
            yAxis: { type: "value", min: 0 },
            series: [
              {
                type: "line",
                data: rows.map((r) =>
                  r[metric] == null
                    ? null
                    : r[metric] * (metric.includes("pct") ? 100 : 1),
                ),
                symbolSize: 8,
                lineStyle: { width: 3 },
              },
            ],
          }}
        />
        <section className="panel section-space">
          <div className="panel-heading">
            <h2>Season by season</h2>
            <Export rows={rows} />
          </div>
          <StatTable rows={rows} />
        </section>
      </Status>
      <div className="two-col section-space">
        <section className="panel prose">
          <h2>Advanced metrics · {season}</h2>
          {advanced ? (
            <div className="metric-list">
              {[
                "usage_pct",
                "off_rating",
                "def_rating",
                "ast_pct",
                "reb_pct",
                "per",
                "win_shares",
              ].map((k) => (
                <div key={k}>
                  <span>{k.replaceAll("_", " ")}</span>
                  <strong>{fmt(advanced[k], k)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Advanced statistics unavailable">
              Import advanced metrics to explore usage, ratings and efficiency.
              These values are never estimated.
            </Empty>
          )}
        </section>
        <section className="panel prose">
          <h2>Achievements & draft</h2>
          {player.data?.awards?.length ? (
            player.data.awards.map((a: Row) => (
              <p key={`${a.season}-${a.name}`}>
                {a.season} · {a.name}
              </p>
            ))
          ) : (
            <p>No achievements imported.</p>
          )}
          {player.data?.draft && (
            <p>
              Draft {player.data.draft.year} · round{" "}
              {player.data.draft.round ?? "—"} · pick{" "}
              {player.data.draft.pick ?? "—"}
            </p>
          )}
          <Link
            className="button button-outline"
            to={`/shots?${params({ player: id, season, season_type })}`}
          >
            Explore shot locations
          </Link>
        </section>
      </div>
      <section className="panel section-space">
        <div className="panel-heading">
          <h2>
            Game log {season}
            {logs.data && ` · ${logs.data.total.toLocaleString()} imported`}
          </h2>
          <SeasonTypeFilter
            value={season_type}
            onChange={(value) => {
              const next = new URLSearchParams(search);
              next.set("season_type", value);
              setSearch(next);
            }}
          />
        </div>
        <Status query={logs}>
          {logs.data?.items.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>GAME</th>
                    <th>PTS</th>
                    <th>REB</th>
                    <th>AST</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.data.items.map((r) => (
                    <tr key={r.game_id}>
                      <td>{r.game?.date}</td>
                      <td>
                        <Link to={`/games/${r.game_id}`}>{r.game_id}</Link>
                      </td>
                      {["pts", "reb", "ast"].map((k) => (
                        <td key={k}>{fmt(r[k])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No game logs imported" />
          )}
        </Status>
      </section>
    </>
  );
}
