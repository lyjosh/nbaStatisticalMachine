import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, Info } from "lucide-react";
import { useSeason } from "../App";
import { csv, fmt, useAPI, type Page, type Row } from "../lib";
import { Empty, Field, PageTitle, Status } from "../components/Shared";
import { Button } from "../components/ui/button";

export default function Shots() {
  const season = useSeason(),
    [p, setP] = useSearchParams(),
    [tooltip, setTooltip] = useState<Row | null>(null),
    [playerSearch, setPlayerSearch] = useState(""),
    court = useRef<SVGSVGElement>(null);
  const mode = p.get("mode") || "hex",
    player = p.get("player") || "",
    team = p.get("team") || "",
    size = Number(p.get("bin_size") || 30),
    minimum = Number(p.get("min_attempts") || 10);
  const season_type = p.get("season_type") || "Regular Season",
    game = p.get("game");
  const coverage = useAPI<{
    players: { player_id: string; name: string; shots: number }[];
    shots: number;
    selected_player_name: string | null;
  }>("/api/shots/coverage", { season, season_type, player, team, game });
  const coveredPlayers = coverage.data?.players || [],
    eligiblePlayers = coveredPlayers.filter(
      (r) =>
        r.player_id === player ||
        r.name
          .toLocaleLowerCase()
          .includes(playerSearch.trim().toLocaleLowerCase()),
    ),
    selectedHasCoverage = coveredPlayers.some((r) => r.player_id === player);
  const teams = useAPI("/api/teams", { season, season_type });
  const filters = {
    ...Object.fromEntries(p),
    season,
    season_type,
    player,
    team,
  };
  delete (filters as Row).mode;
  const shots = useAPI<Page>(
    "/api/shots",
    {
      ...filters,
      bin_size: undefined,
      min_attempts: undefined,
      page_size: 2000,
    },
    mode === "scatter",
  );
  const aggregate = useAPI(
    "/api/shots/aggregate",
    {
      ...filters,
      grouping: ["zones", "frequency", "pps"].includes(mode)
        ? "zone"
        : mode === "heatmap"
          ? "grid"
          : "hex",
      bin_size: size,
      min_attempts: minimum,
    },
    mode !== "scatter",
  );
  const result = mode === "scatter" ? shots : aggregate,
    rows: Row[] = result.data?.items || [],
    total = result.data?.total || 0;
  const outside =
    mode === "scatter"
      ? rows.filter((r) => r.y > 417.5).length
      : aggregate.data?.outside_halfcourt || 0;
  const visible = rows.filter((r) => r.y <= 417.5),
    maxVolume = Math.max(1, ...rows.map((r) => r.attempts || 1));
  function update(key: string, value: string) {
    const next = new URLSearchParams(p);
    value ? next.set(key, value) : next.delete(key);
    setP(next);
    setTooltip(null);
  }
  function color(r: Row) {
    if (r.fg_pct == null) return "#a4adba";
    return r.fg_pct >= 0.55
      ? "#278d87"
      : r.fg_pct >= 0.4
        ? "#d3a655"
        : "#9c72aa";
  }
  function exportCourt() {
    if (!court.current) return;
    const blob = new Blob(
        [new XMLSerializer().serializeToString(court.current)],
        { type: "image/svg+xml" },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `shot-chart-${season}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <>
      <PageTitle
        eyebrow="ANALYZE / SHOT EXPLORER"
        title="Every shot has a story."
        description="Explore where shots happen, how often they fall, and what the sample can tell you."
      >
        <Button onClick={exportCourt}>
          <Download size={14} />
          Export court
        </Button>
        <Button
          disabled={!rows.length}
          onClick={() => csv(rows, "shot-observations.csv")}
        >
          Export visible data
        </Button>
      </PageTitle>
      <section className="panel">
        <div className="filter-bar">
          <Field label="Find a player with shots">
            <input
              type="search"
              value={playerSearch}
              onChange={(event) => setPlayerSearch(event.target.value)}
            />
          </Field>
          <Field label="Player">
            <select
              value={player}
              onChange={(e) => update("player", e.target.value)}
            >
              <option value="">All players with shots</option>
              {player && !selectedHasCoverage && (
                <option value={player}>
                  {coverage.data?.selected_player_name || player}
                </option>
              )}
              {eligiblePlayers.map((r) => (
                <option key={r.player_id} value={r.player_id}>
                  {r.name} ({r.shots.toLocaleString()} shots)
                </option>
              ))}
            </select>
          </Field>
          <Field label="TEAM">
            <select
              value={team}
              onChange={(e) => update("team", e.target.value)}
            >
              <option value="">All teams</option>
              {teams.data?.items.map((r: Row) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="OPPONENT">
            <select
              value={p.get("opponent") || ""}
              onChange={(e) => update("opponent", e.target.value)}
            >
              <option value="">All opponents</option>
              {teams.data?.items.map((r: Row) => (
                <option key={r.id} value={r.id}>
                  {r.abbreviation}
                </option>
              ))}
            </select>
          </Field>
          <Field label="PERIOD">
            <select
              value={p.get("period") || ""}
              onChange={(e) => update("period", e.target.value)}
            >
              <option value="">All periods</option>
              {[1, 2, 3, 4, 5, 6].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </Field>
          <Field label="RESULT">
            <select
              value={p.get("made") || ""}
              onChange={(e) => update("made", e.target.value)}
            >
              <option value="">All attempts</option>
              <option value="true">Made</option>
              <option value="false">Missed</option>
            </select>
          </Field>
        </div>
        <div className="filter-bar extra-filters">
          <Field label="FROM">
            <input
              type="date"
              value={p.get("date_from") || ""}
              onChange={(e) => update("date_from", e.target.value)}
            />
          </Field>
          <Field label="TO">
            <input
              type="date"
              value={p.get("date_to") || ""}
              onChange={(e) => update("date_to", e.target.value)}
            />
          </Field>
          <Field label="LOCATION">
            <select
              value={p.get("home") || ""}
              onChange={(e) => update("home", e.target.value)}
            >
              <option value="">Home & away</option>
              <option value="true">Home</option>
              <option value="false">Away</option>
            </select>
          </Field>
          <Field label="SHOT VALUE">
            <select
              value={p.get("shot_value") || ""}
              onChange={(e) => update("shot_value", e.target.value)}
            >
              <option value="">All shots</option>
              <option value="2">2 points</option>
              <option value="3">3 points</option>
            </select>
          </Field>
          <Field label="SEASON TYPE">
            <select
              value={p.get("season_type") || "Regular Season"}
              onChange={(e) => update("season_type", e.target.value)}
            >
              <option>Regular Season</option>
              <option>Playoffs</option>
            </select>
          </Field>
        </div>
        <div className="tabs shot-tabs">
          {[
            ["scatter", "Individual shots"],
            ["hex", "Hexbin efficiency"],
            ["heatmap", "Shot density"],
            ["zones", "Zone FG%"],
            ["frequency", "Zone frequency"],
            ["pps", "Points / shot"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={mode === key ? "active" : ""}
              onClick={() => update("mode", key)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <div className="shot-layout section-space">
        <section className="panel court-panel">
          <div className="panel-heading">
            <div>
              <h2>
                {coverage.data?.selected_player_name ||
                  teams.data?.items.find((r: Row) => r.id === team)?.name ||
                  "Imported shot observations"}
              </h2>
              <p>
                {season} · {season_type} · {total.toLocaleString()} matching
                attempts
                {coverage.data &&
                  ` of ${coverage.data.shots.toLocaleString()} imported`}
                {outside > 0 ? ` · ${outside} beyond half-court` : ""}
              </p>
            </div>
            <span className="badge">
              {mode === "scatter" ? "MADE / MISSED" : mode.toUpperCase()}
            </span>
          </div>
          <Status query={result}>
            {total ? (
              ["zones", "frequency", "pps"].includes(mode) ? (
                <div className="zone-list">
                  {rows.map((r) => (
                    <div
                      key={r.zone || "Unknown"}
                      onMouseEnter={() => setTooltip(r)}
                    >
                      <span>{r.zone || "Unknown zone"}</span>
                      <div className="zone-track">
                        <span
                          style={{
                            width: `${mode === "frequency" ? (r.frequency || 0) * 100 : mode === "pps" ? ((r.points_per_shot || 0) / 3) * 100 : (r.fg_pct || 0) * 100}%`,
                            background: color(r),
                          }}
                        />
                      </div>
                      <strong>
                        {mode === "frequency"
                          ? fmt(r.frequency, "frequency")
                          : mode === "pps"
                            ? fmt(r.points_per_shot)
                            : fmt(r.fg_pct, "fg_pct")}
                      </strong>
                      <small>{r.attempts} FGA</small>
                    </div>
                  ))}
                </div>
              ) : (
                <svg
                  className="court"
                  ref={court}
                  viewBox="-15 -15 530 500"
                  xmlns="http://www.w3.org/2000/svg"
                  role="img"
                  aria-label="NBA half-court shot chart; basket near the baseline"
                >
                  <rect x="0" y="0" width="500" height="470" fill="#f7f4ee" />
                  {mode === "heatmap" && (
                    <defs>
                      <radialGradient id="density">
                        <stop
                          offset="0%"
                          stopColor="#d08931"
                          stopOpacity=".9"
                        />
                        <stop
                          offset="100%"
                          stopColor="#d08931"
                          stopOpacity="0"
                        />
                      </radialGradient>
                    </defs>
                  )}
                  <g stroke="#b6ae9e" fill="none" strokeWidth="1.5">
                    <rect x="0" y="0" width="500" height="470" />
                    <path d="M170 470V280H330V470 M190 470V280H310V470" />
                    <path d="M190 280 A60 60 0 0 1 310 280" />
                    <path
                      d="M190 280 A60 60 0 0 0 310 280"
                      strokeDasharray="5 5"
                    />
                    <path d="M30 470V328.02 A237.5 237.5 0 0 1 470 328.02V470" />
                    <path d="M210 417.5 A40 40 0 0 1 290 417.5" />
                    <path d="M220 430H280" />
                    <circle cx="250" cy="417.5" r="7.5" />
                    <path d="M190 0 A60 60 0 0 0 310 0" />
                  </g>
                  <text
                    x="250"
                    y="245"
                    textAnchor="middle"
                    fontFamily="sans-serif"
                    fontSize="12"
                    fill="#b3ab9b"
                    letterSpacing="5"
                  >
                    COURTVISION
                  </text>
                  {mode === "scatter"
                    ? visible.map((r, i) => (
                        <g
                          key={`${r.game_id}-${r.event_id}-${i}`}
                          transform={`translate(${r.x + 250},${417.5 - r.y})`}
                          onMouseEnter={() => setTooltip(r)}
                          tabIndex={0}
                          onFocus={() => setTooltip(r)}
                          aria-label={`${r.made ? "Made" : "Missed"} ${r.shot_value}-point shot`}
                        >
                          {r.made ? (
                            <circle r="4.5" fill="#237e88" fillOpacity=".75" />
                          ) : (
                            <path
                              d="M-3-3L3 3M-3 3L3-3"
                              stroke="#ad6792"
                              strokeWidth="1.7"
                            />
                          )}
                          <title>
                            {r.made ? "Made" : "Missed"} ·{" "}
                            {r.zone || "Unknown zone"}
                          </title>
                        </g>
                      ))
                    : rows.map((r, i) => {
                        const radius =
                            mode === "heatmap"
                              ? size * 1.3
                              : Math.max(
                                  4,
                                  size *
                                    0.85 *
                                    Math.sqrt(r.attempts / maxVolume),
                                ),
                          x = r.x + 250,
                          y = 417.5 - r.y;
                        return mode === "heatmap" ? (
                          <circle
                            key={i}
                            cx={x}
                            cy={y}
                            r={radius}
                            fill="url(#density)"
                            opacity={Math.max(0.15, r.attempts / maxVolume)}
                            onMouseEnter={() => setTooltip(r)}
                          />
                        ) : (
                          <polygon
                            key={i}
                            points={Array.from(
                              { length: 6 },
                              (_, a) =>
                                `${x + radius * Math.cos((a * Math.PI) / 3)},${y + radius * Math.sin((a * Math.PI) / 3)}`,
                            ).join(" ")}
                            fill={color(r)}
                            fillOpacity=".8"
                            stroke="#f7f4ee"
                            strokeWidth="1"
                            onMouseEnter={() => setTooltip(r)}
                            tabIndex={0}
                            onFocus={() => setTooltip(r)}
                            aria-label={`${r.attempts} attempts, ${fmt(r.fg_pct, "fg_pct")}`}
                          >
                            <title>
                              {r.attempts} attempts · {r.made} made ·{" "}
                              {fmt(r.fg_pct, "fg_pct")}
                            </title>
                          </polygon>
                        );
                      })}
                </svg>
              )
            ) : (
              <Status query={coverage}>
                {coverage.data?.shots === 0 ? (
                  <Empty title="No shot coordinates imported">
                    This season, season type, and player, team or game selection
                    has no shot coverage.
                  </Empty>
                ) : (
                  <Empty title="No shots match these filters">
                    Adjust the shot filters to see more of the imported
                    attempts.
                  </Empty>
                )}
              </Status>
            )}
          </Status>
          <div className="court-legend">
            {mode === "scatter" ? (
              <>
                <span>
                  <i style={{ background: "#237e88" }} />
                  Made
                </span>
                <span>
                  <i style={{ background: "#ad6792" }} />
                  Missed (×)
                </span>
              </>
            ) : (
              <>
                <span>
                  <i style={{ background: "#9c72aa" }} />
                  &lt;40% FG
                </span>
                <span>
                  <i style={{ background: "#d3a655" }} />
                  40–55%
                </span>
                <span>
                  <i style={{ background: "#278d87" }} />
                  &ge;55%
                </span>
                <span>
                  <i style={{ background: "#a4adba" }} />
                  Small sample
                </span>
              </>
            )}
          </div>
        </section>
        <aside className="shot-inspector">
          <section className="panel prose">
            <span className="eyebrow">CHART CONTROLS</span>
            <h2>Adjust your perspective</h2>
            <Field label={`BIN RADIUS · ${size / 10} FT`}>
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                value={size}
                onChange={(e) => update("bin_size", e.target.value)}
              />
            </Field>
            <Field label="MIN ATTEMPTS FOR EFFICIENCY">
              <input
                type="number"
                min="1"
                max="1000"
                value={minimum}
                onChange={(e) => update("min_attempts", e.target.value)}
              />
            </Field>
            <p className="footnote">
              Hexagon area represents shot volume. Color represents raw field
              goal percentage. All charts use the same court and color
              thresholds.
            </p>
          </section>
          <section className="panel prose section-space">
            <span className="eyebrow">SHOT INSPECTOR</span>
            <h2>{tooltip ? "A closer look" : "Explore a location"}</h2>
            {tooltip ? (
              <div className="metric-list">
                {mode === "scatter" ? (
                  <>
                    <div>
                      <span>Result</span>
                      <strong>{tooltip.made ? "Made" : "Missed"}</strong>
                    </div>
                    <div>
                      <span>Shot value</span>
                      <strong>{tooltip.shot_value}</strong>
                    </div>
                    <div>
                      <span>Distance</span>
                      <strong>{fmt(tooltip.distance)} ft</strong>
                    </div>
                    <div>
                      <span>Zone</span>
                      <strong>{tooltip.zone || "—"}</strong>
                    </div>
                  </>
                ) : (
                  [
                    "attempts",
                    "made",
                    "fg_pct",
                    "points_per_shot",
                    "distance",
                    "league_fg_pct",
                  ].map((k) => (
                    <div key={k}>
                      <span>{k.replaceAll("_", " ")}</span>
                      <strong>{fmt(tooltip[k], k)}</strong>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <p>
                Hover or focus a shot or bin to inspect its observed sample.
              </p>
            )}
          </section>
          <div className="info-note">
            <Info size={17} />
            <p>
              Efficiency is hidden below {minimum} attempts. League-relative
              efficiency and clutch filtering require additional verified data.
            </p>
          </div>
          {mode === "scatter" && total > 2000 && (
            <div className="info-note">
              <Info size={17} />
              <p>
                Showing the first 2,000 of {total} attempts. Use hexbin or
                density mode to analyze all attempts.
              </p>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
