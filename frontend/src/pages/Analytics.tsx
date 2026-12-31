import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { useSeason } from "../App";
import { fmt, params, useAPI, type Page, type Row } from "../lib";
import {
  columnLabels,
  Empty,
  Export,
  Field,
  Pager,
  PageTitle,
  SeasonTypeFilter,
  Status,
} from "../components/Shared";
import Chart from "../components/Chart";

export function Games() {
  const season = useSeason(),
    [p, setP] = useSearchParams(),
    page = Number(p.get("page") || 1),
    season_type = p.get("season_type") || "Regular Season";
  const query = useAPI<Page>("/api/games", {
    ...Object.fromEntries(p),
    season,
    season_type,
  });
  function update(key: string, value: string) {
    const next = new URLSearchParams(p);
    next.set(key, value);
    if (key !== "page") next.delete("page");
    setP(next);
  }
  return (
    <>
      <PageTitle
        eyebrow="EXPLORE / GAMES"
        title="Go beyond the final score."
        description="Browse the games in your database. Open a matchup to explore the box score."
      />
      <section className="panel">
        <div className="filter-bar">
          <Field label="FROM DATE">
            <input
              type="date"
              value={p.get("date_from") || ""}
              onChange={(e) => update("date_from", e.target.value)}
            />
          </Field>
          <Field label="TO DATE">
            <input
              type="date"
              value={p.get("date_to") || ""}
              onChange={(e) => update("date_to", e.target.value)}
            />
          </Field>
          <SeasonTypeFilter
            value={season_type}
            onChange={(value) => update("season_type", value)}
          />
          <Export rows={query.data?.items || []} />
        </div>
        <Status query={query}>
          {query.data?.items.length ? (
            <div className="game-list">
              {query.data.items.map((g) => (
                <Link to={`/games/${g.id}`} key={g.id}>
                  <span className="muted">{g.date}</span>
                  <strong>{g.away_team}</strong>
                  <b>{g.away_score ?? "—"}</b>
                  <span className="muted">at</span>
                  <strong>{g.home_team}</strong>
                  <b>{g.home_score ?? "—"}</b>
                  <span className="badge">{g.status}</span>
                  <ArrowUpRight size={15} />
                </Link>
              ))}
            </div>
          ) : (
            <Empty title="No imported games match this season" />
          )}
        </Status>
        <Pager
          page={page}
          size={25}
          total={query.data?.total || 0}
          onChange={(n) => update("page", String(n))}
        />
      </section>
    </>
  );
}
export function Game() {
  const { id } = useParams(),
    game = useAPI(`/api/games/${id}`),
    pbp = useAPI<Page>(`/api/games/${id}/play-by-play`);
  const g = game.data;
  return (
    <>
      <Status query={game}>
        <PageTitle
          eyebrow="GAME EXPLORER"
          title={`${g?.away_team?.name || "Away"} at ${g?.home_team?.name || "Home"}`}
          description={`${g?.date || ""} · ${g?.season || ""} · ${g?.status || ""}`}
        />
        <div className="scoreboard panel">
          <span>{g?.away_team?.abbreviation}</span>
          <strong>{g?.away_score ?? "—"}</strong>
          <span>–</span>
          <strong>{g?.home_score ?? "—"}</strong>
          <span>{g?.home_team?.abbreviation}</span>
        </div>
        <section className="panel section-space">
          <div className="panel-heading">
            <h2>Player box score</h2>
            <Export rows={g?.players || []} />
          </div>
          {g?.players?.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>PLAYER</th>
                    {["pts", "reb", "ast", "stl", "blk", "fg_pct"].map((k) => (
                      <th key={k}>{columnLabels[k]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {g.players.map((r: Row) => (
                    <tr key={r.player_id}>
                      <td>
                        <Link
                          to={`/players/${r.player_id}?${params({ season: g.season, season_type: g.season_type })}`}
                        >
                          {r.name}
                        </Link>
                      </td>
                      {["pts", "reb", "ast", "stl", "blk", "fg_pct"].map(
                        (k) => (
                          <td key={k}>{fmt(r[k], k)}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Individual box score unavailable">
              Team results and individual game statistics have separate
              coverage. Import player game totals to populate this view.
            </Empty>
          )}
        </section>
      </Status>
      <section className="panel section-space">
        <div className="panel-heading">
          <h2>Play-by-play</h2>
        </div>
        <Status query={pbp}>
          {pbp.data?.items.length ? (
            <div className="timeline">
              {pbp.data.items.map((r) => (
                <div key={r.event_id}>
                  <strong>
                    Q{r.period} · {Math.floor(r.seconds_remaining / 60)}:
                    {String(r.seconds_remaining % 60).padStart(2, "0")}
                  </strong>
                  <span>{r.description}</span>
                  <b>
                    {r.away_score ?? "—"} – {r.home_score ?? "—"}
                  </b>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Play-by-play unavailable for this game" />
          )}
        </Status>
      </section>
      {g && (
        <Link
          className="button button-outline section-space"
          to={`/shots?${params({ game: id, season: g.season, season_type: g.season_type })}`}
        >
          Explore game shot chart
          <ArrowUpRight size={14} />
        </Link>
      )}
    </>
  );
}
export function League() {
  const season = useSeason(),
    [p, setP] = useSearchParams(),
    x = p.get("x") || "pts",
    y = p.get("y") || "ts_pct",
    min = Number(p.get("min_games") || 10);
  const players = useAPI<Page>("/api/players", {
      season,
      min_games: min,
      page_size: 100,
      sort: x,
    }),
    distribution = useAPI("/api/league/distributions", {
      season,
      metric: x,
      min_games: min,
    }),
    correlation = useAPI("/api/analytics/correlation", {
      season,
      x,
      y,
      min_games: min,
    });
  const rows = (players.data?.items || []).filter(
    (r) => r[x] != null && r[y] != null,
  );
  function update(key: string, value: string) {
    const next = new URLSearchParams(p);
    next.set(key, value);
    setP(next);
  }
  const scale = (value: number, key: string) =>
    value * (key.includes("pct") ? 100 : 1);
  return (
    <>
      <PageTitle
        eyebrow="ANALYZE / LEAGUE ANALYTICS"
        title="Connect the dots."
        description="Explore relationships, distributions, and the shape of a season."
      />
      <section className="panel filter-bar">
        <Field label="X AXIS">
          <select value={x} onChange={(e) => update("x", e.target.value)}>
            {Object.entries(columnLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Y AXIS">
          <select value={y} onChange={(e) => update("y", e.target.value)}>
            {Object.entries(columnLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="MINIMUM GAMES">
          <input
            type="number"
            min="0"
            value={min}
            onChange={(e) => update("min_games", e.target.value)}
          />
        </Field>
        <div className="correlation-readout">
          <span>PEARSON CORRELATION</span>
          <strong>{fmt(correlation.data?.r)}</strong>
          <small>n = {correlation.data?.sample_size ?? "—"}</small>
        </div>
        <Export rows={rows} />
      </section>
      <Status query={players}>
        <Chart
          title={`${columnLabels[x]} vs ${columnLabels[y]}`}
          subtitle={`Per game · bubble size: minutes per game · color: team cohort · ${rows.length} visible player seasons`}
          empty={!rows.length}
          height={420}
          option={{
            tooltip: {
              trigger: "item",
              formatter: (raw: any) => {
                const r = rows[raw.dataIndex];
                return r
                  ? `${r.name.replaceAll("<", "&lt;")}<br/>${columnLabels[x]}: ${fmt(r[x], x)}<br/>${columnLabels[y]}: ${fmt(r[y], y)}<br/>GP: ${r.games}`
                  : "";
              },
            },
            grid: { left: 65, right: 45, top: 35, bottom: 70 },
            xAxis: {
              type: "value",
              name: columnLabels[x],
              nameLocation: "middle",
              nameGap: 35,
              min: 0,
              splitLine: { lineStyle: { color: "#aab3c320" } },
            },
            yAxis: {
              type: "value",
              name: columnLabels[y],
              min: 0,
              splitLine: { lineStyle: { color: "#aab3c320" } },
            },
            dataZoom: [
              { type: "inside" },
              { type: "slider", height: 16, bottom: 12 },
            ],
            series: [
              {
                type: "scatter",
                symbolSize: (v: number[]) =>
                  Math.max(8, Math.min(34, v[2] * 0.65)),
                data: rows.map((r, i) => ({
                  value: [scale(r[x], x), scale(r[y], y), r.mpg || 10],
                  itemStyle: {
                    color: ["#2973cf", "#d18428", "#209b84"][
                      [...new Set(rows.map((a) => a.team))].indexOf(r.team) % 3
                    ],
                    opacity: 0.72,
                  },
                })),
              },
            ],
          }}
        />
      </Status>
      {(players.data?.total || 0) > 100 && (
        <p className="footnote">
          Scatter shows the top 100 qualified player seasons by{" "}
          {columnLabels[x]}. Distribution and correlation use the complete
          qualified imported cohort.
        </p>
      )}
      <div className="two-col section-space">
        <Chart
          title={`${columnLabels[x]} distribution`}
          subtitle={`${distribution.data?.sample_size ?? 0} eligible imported player seasons · per game`}
          empty={!distribution.data?.items.length}
          option={{
            tooltip: { trigger: "axis" },
            grid: { left: 50, right: 20, top: 20, bottom: 65 },
            xAxis: {
              type: "category",
              data: distribution.data?.items.map(
                (r: Row) =>
                  `${scale(r.from, x).toFixed(1)}–${scale(r.to, x).toFixed(1)}`,
              ),
              axisLabel: { rotate: 35 },
            },
            yAxis: { type: "value", name: "Players", minInterval: 1, min: 0 },
            series: [
              {
                type: "bar",
                data: distribution.data?.items.map((r: Row) => r.count),
                itemStyle: { color: "#2973cf" },
                barCategoryGap: "8%",
              },
            ],
          }}
        />
        <section className="panel prose">
          <span className="eyebrow">READING THE RELATIONSHIP</span>
          <h2>Context before conclusions.</h2>
          <p>
            Pearson’s r measures the linear relationship between two statistics
            in the qualified imported cohort. It requires at least three paired
            observations and nonzero variance.
          </p>
          <p>
            Correlation does not establish causation. Minutes, role, schedule
            and sample selection can affect the relationship you see.
          </p>
          <p>
            Percentage axes show 0–100 units. Missing values are excluded, not
            assigned zero. Charts show only observed data.
          </p>
          <div className="methodology-rule" />
          <h3>Looking across eras?</h3>
          <p>
            Pace-adjusted and league-relative comparisons require possession
            counts and complete season baselines. These are not inferred from
            partial imports.
          </p>
        </section>
      </div>
    </>
  );
}
