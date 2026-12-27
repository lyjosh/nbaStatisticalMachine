import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
export type Row = Record<string, any>;
export type Page = {
  items: Row[];
  total: number;
  page: number;
  page_size: number;
  note?: string;
};
export const palette = ["#2973cf", "#d18428", "#209b84", "#a16cc4", "#cc657d"];
export function params(values: Record<string, unknown>) {
  const p = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((v) => p.append(key, String(v)));
    else if (value !== "" && value !== null && value !== undefined)
      p.set(key, String(value));
  });
  return p.toString();
}
export function useAPI<T = Row>(
  path: string,
  values: Record<string, unknown> = {},
  enabled = true,
) {
  const url = `${path}?${params(values)}`;
  return useQuery<T>({
    queryKey: [url],
    queryFn: async ({ signal }) => {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body.error?.message || `Request failed (${response.status})`,
        );
      }
      return response.json();
    },
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
}
export function useStored<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(`cv:${key}`) || "null") ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    value,
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(`cv:${key}`, JSON.stringify(next));
      } catch {
        /* storage may be unavailable */
      }
    },
  ];
}
export const fmt = (value: unknown, key = "") =>
  value == null || !Number.isFinite(Number(value))
    ? "—"
    : key.includes("pct") || key === "frequency"
      ? `${(Number(value) * 100).toFixed(1)}%`
      : ["games", "wins", "losses", "attempts", "made"].includes(key)
        ? Number(value).toLocaleString()
        : Number(value).toFixed(1);
export function csv(rows: Row[], filename = "courtvision.csv") {
  const keys = [...new Set(rows.flatMap(Object.keys))].filter((k) =>
    rows.every((r) => typeof r[k] !== "object" || r[k] === null),
  );
  const escape = (v: unknown) => {
    let text = v == null ? "" : String(v);
    if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const blob = new Blob(
    [
      "\uFEFF" +
        [
          keys.map(escape).join(","),
          ...rows.map((r) => keys.map((k) => escape(r[k])).join(",")),
        ].join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
