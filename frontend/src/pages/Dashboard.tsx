import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Crosshair,
  Database,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import Chart from "../components/Chart";
import { Button } from "../components/ui/button";
import { Empty, PageTitle, StatTable, Status } from "../components/Shared";
import { fmt, useAPI, type Page, type Row } from "../lib";
import { useSeason } from "../App";
import { useState } from "react";

export default function Dashboard({ coverage }: { coverage?: Row }) {
  const season = useSeason(),
    [metric, setMetric] = useState("pts");
  const leaders = useAPI<Page>("/api/league/leaders", {
    season,
    metric,
    limit: 5,
  });
  const scoring = useAPI<Page>("/api/league/leaders", {
    season,
    metric: "pts",
    limit: 5,
  });
  const teams = useAPI("/api/teams", { season }),
    games = useAPI<Page>("/api/games", { season, page_size: 3 }),
    trends = useAPI("/api/league/trends");
  const rows = leaders.data?.items || [],
    teamRows = (teams.data?.items || []).filter((r: Row) => r.stats);
  const stats = [
    {
      label: "IMPORTED PLAYERS",
      value: coverage?.players?.toLocaleString() ?? "—",
      note: "Active & historical records",
      Icon: Users,
    },
    {
      label: "TEAM COVERAGE",
      value: coverage?.teams?.toLocaleString() ?? "—",
      note: "Franchises in your database",
      Icon: Shield,
    },
    {
      label: "TOP IMPORTED SCORER",
      value: fmt(scoring.data?.items[0]?.pts),
      note: scoring.data?.items[0]?.name || "No season data imported",
      Icon: Trophy,
    },
    {
      label: "SHOT OBSERVATIONS",
      value: coverage?.shots?.toLocaleString() ?? "—",
      note: "Actual imported attempts",
      Icon: Crosshair,
    },
  ];
  return (
    <>
      <PageTitle
        title="The league, at a glance."
        description="Follow the numbers. Find the stories behind them."
      >
        <Link className="button button-outline" to="/league">
          Explore league
          <ArrowUpRight size={15} />
        </Link>
      </PageTitle>
      <div className="dashboard-note">
        <span className="pill">
          <span className="status-dot" />
          {season} SEASON
        </span>
        <span>Database snapshot</span>
        <span className="note-dot">·</span>
        <span>{coverage?.seasons?.length || 0} seasons available</span>
      </div>
      <div className="stat-grid">
        {stats.map(({ label, value, note, Icon }, i) => (
          <section className="panel stat-card" key={label}>
            <div className="stat-label">
              {label}
              <Icon size={16} />
            </div>
            <div className="stat-value">
              {value}
              {i === 2 && <small>PPG</small>}
            </div>
            <p>{note}</p>
          </section>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel leaders-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">SETTING THE STANDARD</span>
              <h2>League leaders</h2>
            </div>
            <Link className="text-link" to="/leaderboards">
              Full leaderboard
              <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="tabs">
            {[
              ["pts", "Points"],
              ["reb", "Rebounds"],
              ["ast", "Assists"],
              ["stl", "Steals"],
              ["blk", "Blocks"],
            ].map(([key, label]) => (
              <button
                key={key}
                className={metric === key ? "active" : ""}
                onClick={() => setMetric(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <Status query={leaders}>
            <StatTable
              rows={rows}
              columns={[metric, "games", "mpg", "ts_pct"]}
              sort={metric}
            />
          </Status>
          <div className="panel-foot">
            <span>Per game · imported regular-season records</span>
            <Link to="/players">
              Discover players <ArrowRight size={14} />
            </Link>
          </div>
        </section>
        <section className="panel standings">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">THE BIG PICTURE</span>
              <h2>Team standings</h2>
            </div>
            <Shield size={18} className="muted" />
          </div>
          <Status query={teams}>
            {teamRows.length ? (
              <>
                <div className="standings-header">
                  <span>TEAM</span>
                  <span>W</span>
                  <span>L</span>
                  <span>WIN%</span>
                </div>
                {[...teamRows]
                  .sort(
                    (a, b) =>
                      b.stats.wins / (b.stats.games || 1) -
                      a.stats.wins / (a.stats.games || 1),
                  )
                  .slice(0, 6)
                  .map((t: Row, i) => (
                    <Link
                      to={`/teams/${t.id}`}
                      className="standing-row"
                      key={t.id}
                    >
                      <span>
                        <small>{i + 1}</small>
                        <span className="team-icon">
                          {t.abbreviation.slice(0, 1)}
                        </span>
                        <strong>{t.abbreviation}</strong>
                      </span>
                      <span>{t.stats.wins ?? "—"}</span>
                      <span>{t.stats.losses ?? "—"}</span>
                      <span>
                        {t.stats.wins == null
                          ? "—"
                          : ((t.stats.wins / t.stats.games) * 100).toFixed(1) +
                            "%"}
                      </span>
                    </Link>
                  ))}
              </>
            ) : (
              <Empty title="Standings await a season import" />
            )}
          </Status>
          <Link className="standings-link" to="/teams">
            Explore all teams
            <ArrowRight size={14} />
          </Link>
        </section>
      </div>
      <div className="two-col">
        <Chart
          title="Scoring, in context"
          subtitle={`${metric.toUpperCase()} leaderboard · ${season} · points per game`}
          empty={!rows.length}
          option={{
            tooltip: { trigger: "axis" },
            grid: { left: 135, right: 35, bottom: 35, top: 20 },
            xAxis: {
              type: "value",
              min: 0,
              splitLine: { lineStyle: { color: "#aab3c320", type: "dashed" } },
            },
            yAxis: {
              type: "category",
              inverse: true,
              data: rows.map((r) => r.name.replace(" (demo)", "")),
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: {
                width: 112,
                overflow: "truncate",
                fontSize: 10,
                formatter: (name: string) =>
                  name.length > 17 ? `${name.slice(0, 15)}…` : name,
              },
            },
            series: [
              {
                type: "bar",
                data: rows.map((r) => r.pts),
                barWidth: 19,
                itemStyle: { color: "#2973cf", borderRadius: [0, 3, 3, 0] },
                label: {
                  show: true,
                  position: "right",
                  color: "#8993a2",
                  formatter: (p: any) => Number(p.value).toFixed(1),
                },
              },
            ],
          }}
        />
        <Chart
          title="The evolution of scoring"
          subtitle="Points per team game · imported team cohort"
          empty={!trends.data?.items.length}
          option={{
            tooltip: { trigger: "axis" },
            grid: { left: 52, right: 25, top: 30, bottom: 40 },
            xAxis: {
              type: "category",
              data: trends.data?.items.map((r: Row) => r.season),
              boundaryGap: false,
              axisLine: { lineStyle: { color: "#aab3c350" } },
            },
            yAxis: {
              type: "value",
              name: "PPG",
              min: 0,
              splitLine: { lineStyle: { color: "#aab3c320", type: "dashed" } },
            },
            series: [
              {
                type: "line",
                data: trends.data?.items.map((r: Row) => r.pts),
                symbolSize: 7,
                lineStyle: { width: 3 },
                areaStyle: { opacity: 0.06 },
              },
            ],
          }}
        />
      </div>
      <div className="dashboard-grid lower-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">ON THE SCOREBOARD</span>
              <h2>Latest imported games</h2>
            </div>
            <Link className="text-link" to="/games">
              All games <ArrowUpRight size={14} />
            </Link>
          </div>
          <Status query={games}>
            {games.data?.items.length ? (
              <div className="game-cards">
                {games.data.items.map((g) => (
                  <Link to={`/games/${g.id}`} className="mini-game" key={g.id}>
                    <span className="game-date">
                      {g.date}
                      <small>{g.status}</small>
                    </span>
                    <div>
                      <strong>{g.away_team}</strong>
                      <b>{g.away_score ?? "—"}</b>
                    </div>
                    <div>
                      <strong>{g.home_team}</strong>
                      <b>{g.home_score ?? "—"}</b>
                    </div>
                    <span className="box-link">
                      View box score <ChevronRight size={12} />
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <Empty title="No games imported for this season" />
            )}
          </Status>
        </section>
        <section className="shot-promo">
          <div className="court-decoration">
            <svg viewBox="0 0 200 170">
              <path
                d="M10 165V10H190V165M65 165V100H135V165M20 165V138A83 83 0 0 1 180 138V165M80 165A20 20 0 0 1 120 165"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              />
              <circle
                cx="100"
                cy="150"
                r="4"
                fill="none"
                stroke="currentColor"
              />
              {[
                [60, 70],
                [130, 55],
                [145, 110],
                [95, 120],
                [35, 120],
              ].map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="3" fill="currentColor" />
              ))}
            </svg>
          </div>
          <div className="eyebrow">EVERY ATTEMPT TELLS A STORY</div>
          <h2>
            See the game
            <br />
            from a different angle.
          </h2>
          <p>
            Explore shot locations, volume,
            <br />
            and efficiency on the court.
          </p>
          <Link className="button button-primary" to="/shots">
            Open shot explorer <ArrowUpRight size={14} />
          </Link>
        </section>
      </div>
      <div className="data-caption">
        <Database size={14} />
        <p>
          Transparent by design. All views use your imported database. Missing
          statistics stay missing.
        </p>
        <Link to="/settings">
          View coverage <ArrowUpRight size={12} />
        </Link>
      </div>
    </>
  );
}
