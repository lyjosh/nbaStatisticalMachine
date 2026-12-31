import { createContext, useContext, useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  Crosshair,
  Database,
  LayoutDashboard,
  Menu,
  Moon,
  Search,
  Settings2,
  Shield,
  Star,
  Sun,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { useAPI, useStored, type Page, type Row } from "./lib";
import { Empty, PageTitle, Status } from "./components/Shared";
import Dashboard from "./pages/Dashboard";
import { Explorer, Profile } from "./pages/Players";
import { Teams, TeamProfile, Comparison } from "./pages/Teams";
import Shots from "./pages/Shots";
import { Games, Game, League } from "./pages/Analytics";

const SeasonContext = createContext("2024-25");
export const useSeason = () => useContext(SeasonContext);
const navigation = [
  {
    group: "EXPLORE",
    links: [
      ["/", "Dashboard", LayoutDashboard],
      ["/players", "Players", Users],
      ["/teams", "Teams", Shield],
      ["/games", "Games", CalendarDays],
    ],
  },
  {
    group: "ANALYZE",
    links: [
      ["/compare/players", "Player comparison", ArrowLeftRight],
      ["/compare/teams", "Team comparison", ArrowLeftRight],
      ["/shots", "Shot charts", Crosshair],
      ["/league", "League analytics", ChartNoAxesCombined],
      ["/leaderboards", "Leaderboards", Trophy],
    ],
  },
  {
    group: "WORKSPACE",
    links: [
      ["/saved", "Saved comparisons", Bookmark],
      ["/settings", "Settings & data", Settings2],
    ],
  },
];
function Navigation({ close }: { close?: () => void }) {
  return (
    <>
      <Link className="brand" to="/" onClick={close}>
        <span className="brand-ball">
          <span />
        </span>
        <span>
          court<span className="brand-light">vision</span>
          <small>BASKETBALL INTELLIGENCE</small>
        </span>
      </Link>
      <div className="nav-content">
        {navigation.map((group) => (
          <div className="nav-group" key={group.group}>
            <p>{group.group}</p>
            {group.links.map(([path, label, Icon]) => (
              <NavLink
                end={path === "/"}
                to={path as string}
                key={path as string}
                onClick={close}
              >
                {/* types are heterogeneous in the static nav */}
                {typeof Icon !== "string" && <Icon size={17} />}
                <span>{label as string}</span>
                {label === "Shot charts" && <span className="nav-dot" />}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
      <div className="sidebar-bottom">
        <div className="data-mark">
          <span className="status-dot" />
          LOCAL DATA WORKSPACE
        </div>
        <p>A clearer view of the game.</p>
        <Link to="/settings">
          <CircleHelp size={15} />
          Data & methodology
          <ArrowUpRight size={13} />
        </Link>
      </div>
    </>
  );
}
function SearchBox() {
  const [q, setQ] = useState(""),
    [open, setOpen] = useState(false);
  const season = useSeason(),
    navigate = useNavigate();
  const result = useAPI<Page>(
    "/api/players",
    { q, season, page_size: 5 },
    q.length >= 2,
  );
  const teams = useAPI<Row>("/api/teams", { q, season }, q.length >= 2);
  return (
    <div className="global-search">
      <Search size={17} />
      <input
        aria-label="Search players and teams"
        placeholder="Search players, teams, and more…"
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter") {
            navigate(`/players?q=${encodeURIComponent(q)}`);
            setOpen(false);
          }
        }}
      />
      <kbd>↵</kbd>
      {open && q.length >= 2 && (
        <div className="search-results">
          <button
            className="close-search"
            onClick={() => setOpen(false)}
            aria-label="Close search"
          >
            <X size={14} />
          </button>
          {result.isPending && <p>Searching…</p>}
          {result.error && <p>{result.error.message}</p>}
          {result.data?.items.map((r) => (
            <Link
              key={`${r.id}-${r.season}`}
              to={`/players/${r.id}`}
              onClick={() => {
                setQ("");
                setOpen(false);
              }}
            >
              <Users size={14} />
              <span>
                {r.name}
                <small>
                  {r.team} · {r.season}
                </small>
              </span>
              <ArrowUpRight size={14} />
            </Link>
          ))}
          {teams.data?.items.slice(0, 3).map((t: Row) => (
            <Link
              key={t.id}
              to={`/teams/${t.id}`}
              onClick={() => {
                setQ("");
                setOpen(false);
              }}
            >
              <Shield size={14} />
              {t.name}
            </Link>
          ))}
          {result.data &&
            !result.data.items.length &&
            !teams.data?.items.length && <p>No imported records found.</p>}
        </div>
      )}
    </div>
  );
}
export default function App() {
  const [storedSeason, setStoredSeason] = useStored<string | null>(
      "season",
      null,
    ),
    [theme, setTheme] = useStored("theme", "light");
  const [collapsed, setCollapsed] = useStored("sidebar-collapsed", false),
    [mobile, setMobile] = useState(false);
  const [search, setSearch] = useSearchParams();
  const coverage = useAPI<{ seasons: string[] } & Row>(
    "/api/metadata/data-coverage",
  );
  const season =
    search.get("season") ||
    storedSeason ||
    coverage.data?.seasons[0] ||
    "2024-25";
  const location = useLocation();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    window.scrollTo(0, 0);
    setMobile(false);
  }, [location.pathname]);
  function changeSeason(next: string) {
    setStoredSeason(next);
    const p = new URLSearchParams(search);
    p.set("season", next);
    p.delete("page");
    setSearch(p);
  }
  return (
    <SeasonContext.Provider value={season}>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className={`app ${collapsed ? "sidebar-collapsed" : ""}`}>
        <aside className="sidebar">
          <Navigation />
        </aside>
        <Dialog.Root open={mobile} onOpenChange={setMobile}>
          <Dialog.Portal>
            <Dialog.Overlay className="dialog-overlay" />
            <Dialog.Content className="mobile-drawer">
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              <Dialog.Description className="sr-only">
                Explore basketball analytics pages.
              </Dialog.Description>
              <Dialog.Close
                className="drawer-close"
                aria-label="Close navigation"
              >
                <X />
              </Dialog.Close>
              <Navigation close={() => setMobile(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <div className="workspace">
          <header className="topbar">
            <Button
              variant="ghost"
              aria-label="Toggle navigation"
              onClick={() =>
                window.innerWidth < 850
                  ? setMobile(true)
                  : setCollapsed(!collapsed)
              }
            >
              <Menu size={20} />
            </Button>
            <SearchBox />
            <div className="topbar-right">
              <span className="season-label">SEASON</span>
              <label className="season-select">
                <select
                  aria-label="Season"
                  value={season}
                  onChange={(e) => changeSeason(e.target.value)}
                >
                  {[
                    ...new Set([
                      season,
                      ...(coverage.data?.seasons || []),
                      "2024-25",
                      "2023-24",
                      "2022-23",
                    ]),
                  ]
                    .sort()
                    .reverse()
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
                <ChevronDown size={13} />
              </label>
              <div className="header-divider" />
              <Button
                variant="ghost"
                aria-label="Toggle color theme"
                onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              >
                {theme === "light" ? <Moon size={17} /> : <Sun size={17} />}
              </Button>
              <span className="workspace-avatar" title="Local workspace">
                CV
              </span>
            </div>
          </header>
          {coverage.data?.synthetic && (
            <div className="fixture-banner">
              <Database size={13} />
              <strong>Synthetic development data</strong>
              <span>
                These observations are test fixtures, not NBA statistics.
              </span>
              <Link to="/settings">
                Data coverage <ArrowUpRight size={12} />
              </Link>
            </div>
          )}
          <main id="main">
            <Routes>
              <Route
                path="/"
                element={<Dashboard coverage={coverage.data} />}
              />
              <Route path="/players" element={<Explorer />} />
              <Route path="/players/:id" element={<Profile />} />
              <Route path="/teams" element={<Teams />} />
              <Route path="/teams/:id" element={<TeamProfile />} />
              <Route path="/compare/:kind" element={<Comparison />} />
              <Route path="/shots" element={<Shots />} />
              <Route path="/league" element={<League />} />
              <Route path="/leaderboards" element={<Explorer leaderboard />} />
              <Route path="/games" element={<Games />} />
              <Route path="/games/:id" element={<Game />} />
              <Route path="/saved" element={<Saved />} />
              <Route path="/settings" element={<Settings />} />
              <Route
                path="*"
                element={
                  <>
                    <PageTitle
                      title="Page not found"
                      description="This analysis doesn’t exist."
                    />
                    <Link to="/">Return to dashboard</Link>
                  </>
                }
              />
            </Routes>
          </main>
          <footer>
            <span>
              <Activity size={13} />
              Built for a deeper understanding.
            </span>
            <Link to="/settings">
              Data coverage & methodology <ArrowUpRight size={12} />
            </Link>
          </footer>
        </div>
      </div>
    </SeasonContext.Provider>
  );
}
function Saved() {
  const [saved, setSaved] = useStored<Row[]>("comparisons", []);
  return (
    <>
      <PageTitle
        title="Your research, kept close."
        eyebrow="WORKSPACE / SAVED COMPARISONS"
        description="Revisit a question. Pick up where you left off."
      />
      {!saved.length ? (
        <Empty title="Make your first comparison">
          Choose players or teams, then save the comparison to this browser.
        </Empty>
      ) : (
        <div className="saved-grid">
          {saved.map((s, i) => (
            <section className="panel saved-card" key={s.url}>
              <Bookmark />
              <h2>
                <Link to={s.url}>{s.name}</Link>
              </h2>
              <p>{new Date(s.created).toLocaleDateString()}</p>
              <Button onClick={() => setSaved(saved.filter((_, j) => i !== j))}>
                Remove
              </Button>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
function Settings() {
  const coverage = useAPI("/api/metadata/data-coverage", {
    include_observation_coverage: true,
  });
  const [favorites] = useStored<string[]>("favorites", []),
    [recent] = useStored<Row[]>("recent", []);
  return (
    <>
      <PageTitle
        title="Know your data."
        eyebrow="WORKSPACE / SETTINGS & DATA"
        description="Coverage, freshness, and the assumptions behind the numbers."
      />
      <Status query={coverage}>
        <section className="panel prose">
          <h2>Imported coverage</h2>
          <div className="coverage-grid">
            {["players", "teams", "games", "shots"].map((k) => (
              <div key={k}>
                <span>{k}</span>
                <strong>{(coverage.data?.[k] || 0).toLocaleString()}</strong>
              </div>
            ))}
          </div>
          <p>{coverage.data?.note}</p>
          {!!coverage.data?.observation_coverage?.length && (
            <div className="table-scroll">
              <table>
                <caption>Shot and player game-log coverage</caption>
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>Season type</th>
                    <th>Shots</th>
                    <th>Players with shots</th>
                    <th>Game logs</th>
                    <th>Players with game logs</th>
                  </tr>
                </thead>
                <tbody>
                  {coverage.data.observation_coverage.map((r: Row) => (
                    <tr key={`${r.season}-${r.season_type}`}>
                      <td>{r.season}</td>
                      <td>{r.season_type}</td>
                      {[
                        "shots",
                        "shots_players",
                        "game_logs",
                        "game_logs_players",
                      ].map((key) => (
                        <td key={key}>{(r[key] ?? 0).toLocaleString()}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Import your first season</h3>
          <p>
            From the backend directory, after installing dependencies and
            running migrations:
          </p>
          <pre>python -m app.ingest nba --season 2024-25</pre>
          <p>For a canonical CSV directory or SQLite file:</p>
          <pre>
            python -m app.ingest import ../data/my-export --provider my-source
          </pre>
          <p>
            See README.md and DATA_SOURCES.md in the project for mapping, access
            limitations and local setup. No credentials are required to browse
            imported data.
          </p>
          <h3>Recent synchronization</h3>
          {!coverage.data?.syncs?.length ? (
            <p>No synchronization has run yet.</p>
          ) : (
            <div className="sync-list">
              {coverage.data?.syncs.map((r: Row) => (
                <div key={r.id}>
                  <span
                    className={`badge ${r.status === "failed" ? "badge-error" : ""}`}
                  >
                    {r.status}
                  </span>
                  <strong>{r.provider}</strong>
                  <span>{r.scope}</span>
                  <small>
                    {r.finished_at
                      ? new Date(r.finished_at).toLocaleString()
                      : "Running"}{" "}
                    · {r.row_count} rows
                  </small>
                  {r.error && <p className="error-text">{r.error}</p>}
                </div>
              ))}
            </div>
          )}
          <h3>Statistical definitions</h3>
          <p>
            TS% = PTS ÷ [2 × (FGA + 0.44 × FTA)]. eFG% = (FGM + 0.5 × 3PM) ÷
            FGA. Percentages use total makes and attempts. Per 36 uses total
            minutes; per 100 uses observed possessions. Missing denominators
            display as —. Career analysis covers imported seasons only.
          </p>
          <p>
            Shot efficiency is suppressed below the selected attempt threshold.
            Court coordinates preserve the source convention. A partial dataset
            cannot establish a league-wide baseline.
          </p>
          <h3>Local preferences</h3>
          <p>
            Theme, season, {favorites.length} favorite players, {recent.length}{" "}
            recent profiles, and saved comparisons are stored in this browser.
            No account or cloud synchronization is used.
          </p>
          <h3>Recently viewed</h3>
          <div className="row wrap">
            {recent.map((r) => (
              <Link className="chip" key={r.id} to={`/players/${r.id}`}>
                <Star size={12} />
                {r.name}
              </Link>
            ))}
          </div>
        </section>
      </Status>
    </>
  );
}
