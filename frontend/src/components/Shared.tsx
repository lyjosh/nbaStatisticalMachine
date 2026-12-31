import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  RefreshCw,
} from "lucide-react";
import { Button } from "./ui/button";
import { csv, fmt, params, type Row } from "../lib";

export function Empty({
  title = "Your next insight starts with data",
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Database size={27} />
      <h3>{title}</h3>
      <p>
        {children ||
          "No records match these filters. Try another season or import data using the commands in the README."}
      </p>
    </div>
  );
}
export function Status({
  query,
  children,
}: {
  query: { isPending: boolean; error: Error | null; refetch: () => unknown };
  children: ReactNode;
}) {
  if (query.isPending)
    return (
      <div className="skeleton" role="status" aria-label="Loading statistics">
        <div />
        <div />
        <div />
      </div>
    );
  if (query.error)
    return (
      <div className="error" role="alert">
        <h3>We couldn’t load this analysis</h3>
        <p>{query.error.message}</p>
        <Button onClick={() => query.refetch()}>
          <RefreshCw size={14} />
          Try again
        </Button>
      </div>
    );
  return <>{children}</>;
}
export function PageTitle({
  eyebrow = "THE GAME, IN PERSPECTIVE",
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
export const columnLabels: Record<string, string> = {
  pts: "PTS",
  reb: "REB",
  ast: "AST",
  stl: "STL",
  blk: "BLK",
  tov: "TOV",
  mpg: "MIN",
  fg_pct: "FG%",
  fg3_pct: "3P%",
  ft_pct: "FT%",
  ts_pct: "TS%",
  efg_pct: "eFG%",
  games: "GP",
};
export function StatTable({
  rows,
  columns = ["games", "pts", "reb", "ast", "fg_pct", "ts_pct"],
  sort,
  direction,
  onSort,
  entity = "players",
}: {
  rows: Row[];
  columns?: string[];
  sort?: string;
  direction?: string;
  onSort?: (key: string) => void;
  entity?: string;
}) {
  if (!rows.length) return <Empty />;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th className="rank-cell">#</th>
            <th>
              <button onClick={() => onSort?.("name")}>PLAYER / TEAM</button>
            </th>
            <th>SEASON</th>
            {columns.map((k) => (
              <th className="numeric" key={k}>
                <button
                  className={sort === k ? "sorted" : ""}
                  onClick={() => onSort?.(k)}
                >
                  {columnLabels[k] || k.toUpperCase()}
                  {sort === k &&
                    (direction === "asc" ? (
                      <ArrowUp size={11} />
                    ) : (
                      <ArrowDown size={11} />
                    ))}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.id || r.name}-${r.season}-${i}`}>
              <td className="rank-cell">{i + 1}</td>
              <td>
                <Link
                  className="entity-link"
                  to={{
                    pathname: `/${entity}/${r.id}`,
                    search: /^\d{4}-\d{2}$/.test(r.season)
                      ? params({ season: r.season, season_type: r.season_type })
                      : "",
                  }}
                >
                  <span
                    className="avatar"
                    style={
                      {
                        "--entity-color": ["#2973cf", "#d18428", "#209b84"][
                          i % 3
                        ],
                      } as React.CSSProperties
                    }
                  >
                    {String(r.name || "?")
                      .split(" ")
                      .slice(0, 2)
                      .map((s) => s[0])
                      .join("")}
                  </span>
                  <span>
                    <strong>{r.name || r.id}</strong>
                    <small>
                      {r.team || r.abbreviation || "—"}
                      {r.position ? ` · ${r.position}` : ""}
                    </small>
                  </span>
                  <ArrowUpRight size={13} />
                </Link>
              </td>
              <td className="muted nowrap">{r.season || "—"}</td>
              {columns.map((k) => (
                <td
                  className={`numeric ${k === sort ? "highlight-number" : ""}`}
                  key={k}
                >
                  {fmt(r[k], k)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pager({
  page,
  total,
  size,
  onChange,
}: {
  page: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="pager">
      <span>
        {total
          ? `${(page - 1) * size + 1}–${Math.min(total, page * size)} of ${total.toLocaleString()}`
          : "0 records"}
      </span>
      <div className="row">
        <Button
          disabled={page === 1}
          aria-label="Previous page"
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft size={14} />
        </Button>
        <span>Page {page}</span>
        <Button
          disabled={page * size >= total}
          aria-label="Next page"
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}
export function Export({ rows }: { rows: Row[] }) {
  return (
    <Button disabled={!rows.length} onClick={() => csv(rows)}>
      <Download size={14} />
      Export this page
    </Button>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Normalization({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label="Statistical normalization"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="per_game">Per game</option>
      <option value="per_36">Per 36 minutes</option>
      <option value="per_100">Per 100 possessions</option>
      <option value="totals">Season totals</option>
    </select>
  );
}

export function SeasonTypeFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label="Season type">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option>Regular Season</option>
        <option>Playoffs</option>
      </select>
    </Field>
  );
}
