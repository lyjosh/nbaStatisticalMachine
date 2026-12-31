import { useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Plus,
  Shield,
  X,
} from "lucide-react";
import { useSeason } from "../App";
import {
  fmt,
  palette,
  params,
  useAPI,
  useStored,
  type Page,
  type Row,
} from "../lib";
import Chart from "../components/Chart";
import { Button } from "../components/ui/button";
import {
  columnLabels,
  Empty,
  Export,
  Field,
  Normalization,
  PageTitle,
  SeasonTypeFilter,
  StatTable,
  Status,
} from "../components/Shared";

export function Teams() {
  const season = useSeason(),
    [p, setP] = useSearchParams(),
    query = useAPI("/api/teams", { season, q: p.get("q") });
  return (
    <>
      <PageTitle
        eyebrow="EXPLORE / TEAMS"
        title="Thirty teams. Countless perspectives."
        description="Explore the franchises in your database, one season at a time."
      />
      <div className="filter-bar panel">
        <Field label="FIND A TEAM">
          <input
            type="search"
            placeholder="Team name…"
            value={p.get("q") || ""}
            onChange={(e) => setP({ q: e.target.value })}
          />
        </Field>
        <Link to="/compare/teams" className="button button-primary">
          <ArrowLeftRight size={14} />
          Compare teams
        </Link>
      </div>
      <Status query={query}>
        {query.data?.items.length ? (
          <div className="team-grid">
            {query.data.items.map((t: Row) => (
              <Link
                to={`/teams/${t.id}?${params({ season })}`}
                className="panel team-card"
                key={t.id}
              >
                <span className="large-team-icon">
                  <Shield size={28} />
                </span>
                <span className="eyebrow">
                  {t.conference
                    ? `${t.conference}ern conference`
                    : "NBA FRANCHISE"}
                </span>
                <h2>{t.name}</h2>
                <p>
                  {t.abbreviation} · {season}
                </p>
                <div>
                  <span>
                    Record
                    <strong>
                      {t.stats?.wins ?? "—"} – {t.stats?.losses ?? "—"}
                    </strong>
                  </span>
                  <span>
                    Points / game<strong>{fmt(t.stats?.pts)}</strong>
                  </span>
                  <ArrowUpRight size={17} />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Empty title="No teams imported yet" />
        )}
      </Status>
    </>
  );
}
export function TeamProfile() {
  const { id } = useParams(),
    season = useSeason(),
    [search, setSearch] = useSearchParams(),
    season_type = search.get("season_type") || "Regular Season",
    team = useAPI(`/api/teams/${id}`, { season, season_type }),
    stats = useAPI(`/api/teams/${id}/stats`, { season_type });
  const rows: Row[] = stats.data?.items || [],
    selected = rows.find((r) => r.season === season);
  return (
    <>
      <Status query={team}>
        <PageTitle
          eyebrow="TEAM ANALYTICS"
          title={team.data?.name || "Team profile"}
          description={`${season} · ${team.data?.conference || "Conference unavailable"}`}
        >
          <Link
            className="button button-primary"
            to={`/compare/teams?${params({ selection: `${id}:${season}`, season_type })}`}
          >
            <ArrowLeftRight size={14} />
            Compare
          </Link>
          <Link
            className="button button-outline"
            to={`/shots?${params({ team: id, season, season_type })}`}
          >
            Team shot chart
          </Link>
        </PageTitle>
      </Status>
      <div className="profile-summary">
        {["wins", "losses", "pts", "reb", "ast", "ts_pct"].map((k) => (
          <div key={k}>
            <span>{columnLabels[k] || k.toUpperCase()}</span>
            <strong>{fmt(selected?.[k], k)}</strong>
            <small>{season}</small>
          </div>
        ))}
      </div>
      <Chart
        title="Team scoring over time"
        subtitle="Points per game · imported seasons"
        empty={!rows.length}
        option={{
          tooltip: { trigger: "axis" },
          xAxis: { type: "category", data: rows.map((r) => r.season) },
          yAxis: { type: "value", min: 0 },
          series: [{ type: "line", data: rows.map((r) => r.pts) }],
        }}
      />
      <section className="panel section-space">
        <div className="panel-heading">
          <h2>Roster & contributions</h2>
          <SeasonTypeFilter
            value={season_type}
            onChange={(value) => {
              const next = new URLSearchParams(search);
              next.set("season_type", value);
              setSearch(next);
            }}
          />
        </div>
        <Status query={team}>
          {team.data?.roster?.length ? (
            <StatTable rows={team.data.roster} />
          ) : (
            <Empty title="No team contributions imported">
              Import player team splits for this season and season type.
            </Empty>
          )}
        </Status>
      </section>
      <section className="panel section-space">
        <div className="panel-heading">
          <h2>Season history</h2>
        </div>
        <Status query={stats}>
          <StatTable
            rows={rows}
            entity="teams"
            columns={["games", "pts", "reb", "ast", "fg_pct", "ts_pct"]}
          />
        </Status>
      </section>
      {selected?.advanced && (
        <section className="panel prose section-space">
          <h2>Efficiency & pace</h2>
          <div className="metric-list">
            {["off_rating", "def_rating", "pace"].map((k) => (
              <div key={k}>
                <span>{k.replaceAll("_", " ")}</span>
                <strong>{fmt(selected.advanced[k])}</strong>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
export function Comparison() {
  const { kind: rawKind } = useParams(),
    kind = rawKind === "teams" ? "teams" : "players",
    season = useSeason(),
    [p, setP] = useSearchParams(),
    location = useLocation();
  const selections = p.getAll("selection"),
    normalization = p.get("normalization") || "per_game",
    comparison = p.get("comparison") || "season",
    season_type = p.get("season_type") || "Regular Season";
  const [candidate, setCandidate] = useState(""),
    [candidateSeason, setCandidateSeason] = useState(season),
    [q, setQ] = useState("");
  const [saved, setSaved] = useStored<Row[]>("comparisons", []),
    [didSave, setDidSave] = useState(false);
  const options = useAPI<Page>(`/api/${kind}`, {
    season: candidateSeason,
    season_type,
    q,
    page_size: 100,
  });
  const result = useAPI(
    `/api/${kind}/compare`,
    { selections, normalization, comparison, season_type },
    selections.length >= 2,
  );
  const rows: Row[] = result.data?.items || [],
    columns = [
      "pts",
      "reb",
      "ast",
      "stl",
      "blk",
      "fg_pct",
      "fg3_pct",
      "ts_pct",
      "efg_pct",
    ];
  function update(key: string, value: string) {
    const next = new URLSearchParams(p);
    next.set(key, value);
    setP(next);
    setDidSave(false);
  }
  function replace(nextSelections: string[]) {
    const next = new URLSearchParams(p);
    next.delete("selection");
    nextSelections.forEach((s) => next.append("selection", s));
    setP(next);
    setDidSave(false);
  }
  function save() {
    const url = location.pathname + location.search;
    setSaved([
      ...saved.filter((s) => s.url !== url),
      {
        name: rows.map((r) => r.name).join(" vs "),
        url,
        created: new Date().toISOString(),
      },
    ]);
    setDidSave(true);
  }
  return (
    <>
      <PageTitle
        eyebrow={`ANALYZE / ${kind.toUpperCase()} COMPARISON`}
        title="Greatness, side by side."
        description="Compare two to five selections. Different seasons. A consistent statistical basis."
      >
        <Button disabled={rows.length < 2} onClick={save}>
          {didSave ? <Check size={14} /> : <Bookmark size={14} />}{" "}
          {didSave ? "Saved" : "Save comparison"}
        </Button>
        <Export rows={rows} />
      </PageTitle>
      <section className="panel">
        <div className="filter-bar">
          <Field label={`SEARCH ${kind.toUpperCase()}`}>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Narrow the selection…"
            />
          </Field>
          <Field label="SELECTION">
            <select
              aria-label="Comparison candidate"
              value={candidate}
              onChange={(e) => setCandidate(e.target.value)}
            >
              <option value="">
                Choose {kind === "players" ? "a player" : "a team"}
              </option>
              {options.data?.items.map((r) => (
                <option key={`${r.id}-${r.season}`} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="SEASON">
            <input
              aria-label="Comparison season"
              value={candidateSeason}
              pattern="[0-9]{4}-[0-9]{2}"
              onChange={(e) => setCandidateSeason(e.target.value)}
              placeholder="2024-25"
            />
          </Field>
          <Button
            variant="default"
            disabled={
              !candidate ||
              selections.length >= 5 ||
              selections.includes(`${candidate}:${candidateSeason}`)
            }
            onClick={() => {
              replace([...selections, `${candidate}:${candidateSeason}`]);
              setCandidate("");
            }}
          >
            <Plus size={14} />
            Add to comparison
          </Button>
        </div>
        <div className="selected-entities">
          {selections.map((s, i) => (
            <span
              className="chip"
              key={s}
              style={{ borderLeft: `3px solid ${palette[i]}` }}
            >
              {rows[i]?.name ||
                options.data?.items.find((r) => r.id === s.split(":")[0])
                  ?.name ||
                s.split(":")[0]}
              <small>{s.split(":")[1]}</small>
              <button
                onClick={() => replace(selections.filter((v) => v !== s))}
                aria-label={`Remove ${s}`}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
        <div className="filter-bar comparison-basis">
          <Field label="COMPARISON MODE">
            <select
              value={comparison}
              onChange={(e) => update("comparison", e.target.value)}
            >
              <option value="season">Single season</option>
              <option value="career">Imported career</option>
            </select>
          </Field>
          <Field label="NORMALIZATION">
            <Normalization
              value={normalization}
              onChange={(v) => update("normalization", v)}
            />
          </Field>
          <p>
            Rates use observed denominators.
            <br />
            Unavailable values remain —.
          </p>
        </div>
      </section>
      {selections.length < 2 ? (
        <Empty title="A good comparison starts with two">
          Add at least two players or teams. Each selection can use a different
          imported season.
        </Empty>
      ) : (
        <Status query={result}>
          <section className="panel section-space">
            <div className="panel-heading">
              <h2>By the numbers</h2>
              <span className="badge">
                {normalization.replaceAll("_", " ")}
              </span>
            </div>
            <StatTable rows={rows} columns={columns} entity={kind} />
          </section>
          <div className="two-col section-space">
            <Chart
              title="Scoring, rebounding & playmaking"
              subtitle={normalization.replaceAll("_", " ")}
              empty={!rows.length}
              option={{
                tooltip: { trigger: "axis" },
                legend: { bottom: 0, textStyle: { color: "#8993a2" } },
                xAxis: {
                  type: "category",
                  data: ["Points", "Rebounds", "Assists"],
                },
                yAxis: { type: "value", min: 0 },
                series: rows.map((r) => ({
                  name: `${r.name} · ${r.season}`,
                  type: "bar",
                  data: [r.pts, r.reb, r.ast],
                  barMaxWidth: 35,
                })),
              }}
            />
            <Chart
              title="Shooting efficiency"
              subtitle="Raw percentages · shared 0–100% scale"
              empty={!rows.length}
              option={{
                tooltip: {},
                legend: { bottom: 0, textStyle: { color: "#8993a2" } },
                radar: {
                  indicator: ["FG%", "3P%", "FT%", "TS%", "eFG%"].map(
                    (name) => ({ name, max: 100 }),
                  ),
                  radius: "61%",
                  axisName: { color: "#8993a2" },
                },
                series: [
                  {
                    type: "radar",
                    data: rows
                      .filter((r) =>
                        [
                          "fg_pct",
                          "fg3_pct",
                          "ft_pct",
                          "ts_pct",
                          "efg_pct",
                        ].every((k) => r[k] != null),
                      )
                      .map((r) => ({
                        name: `${r.name} · ${r.season}`,
                        value: [
                          "fg_pct",
                          "fg3_pct",
                          "ft_pct",
                          "ts_pct",
                          "efg_pct",
                        ].map((k) => r[k] * 100),
                      })),
                  },
                ],
              }}
            />
          </div>
          {comparison === "season" && (
            <Chart
              title="Imported cohort percentiles"
              subtitle="Qualified peers in each selected season · minimum 10 games · percentile 0–100"
              empty={!rows.some((r) => r.percentiles)}
              option={{
                tooltip: {},
                legend: { bottom: 0, textStyle: { color: "#8993a2" } },
                radar: {
                  indicator: ["pts", "reb", "ast", "stl", "blk", "ts_pct"].map(
                    (key) => ({ name: columnLabels[key], max: 100 }),
                  ),
                  radius: "60%",
                  axisName: { color: "#8993a2" },
                },
                series: [
                  {
                    type: "radar",
                    data: rows
                      .filter(
                        (r) =>
                          r.percentiles &&
                          Object.values(r.percentiles).every((v) => v != null),
                      )
                      .map((r) => ({
                        name: `${r.name} · ${r.season}`,
                        value: [
                          "pts",
                          "reb",
                          "ast",
                          "stl",
                          "blk",
                          "ts_pct",
                        ].map((k) => r.percentiles[k]),
                      })),
                  },
                ],
              }}
            />
          )}
          {comparison === "career" && (
            <Chart
              title="Career progression overlay"
              subtitle={`${normalization.replaceAll("_", " ")} · points · imported seasons only`}
              empty={!rows.some((r) => r.progression.length)}
              option={{
                tooltip: { trigger: "axis" },
                legend: { bottom: 0, textStyle: { color: "#8993a2" } },
                grid: { left: 50, right: 30, top: 25, bottom: 70 },
                xAxis: {
                  type: "category",
                  data: [
                    ...new Set(
                      rows.flatMap((r) =>
                        r.progression.map((s: Row) => s.season),
                      ),
                    ),
                  ].sort(),
                },
                yAxis: { type: "value", min: 0, name: "PTS" },
                series: rows.map((r) => ({
                  name: r.name,
                  type: "line",
                  connectNulls: false,
                  data: [
                    ...new Set(
                      rows.flatMap((r) =>
                        r.progression.map((s: Row) => s.season),
                      ),
                    ),
                  ]
                    .sort()
                    .map(
                      (season) =>
                        r.progression.find((s: Row) => s.season === season)
                          ?.pts ?? null,
                    ),
                })),
              }}
            />
          )}
          <p className="footnote">
            {result.data?.note} Radar omits a selection if any shooting
            denominator is missing. Peak, age-aligned, league-relative and
            custom-date comparisons require additional coverage and are not yet
            supported.
          </p>
        </Status>
      )}
    </>
  );
}
