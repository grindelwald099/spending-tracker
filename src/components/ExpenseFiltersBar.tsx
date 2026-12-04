"use client";

import { CATEGORIES, type ExpenseFilters, type SortKey } from "@/lib/types";
import { toISODate } from "@/lib/format";
import { SearchIcon, XIcon } from "./icons";

export const EMPTY_FILTERS: ExpenseFilters = { search: "", category: "All", from: "", to: "" };

const PRESETS: { label: string; range: () => [string, string] }[] = [
  {
    label: "This month",
    range: () => {
      const n = new Date();
      return [toISODate(new Date(n.getFullYear(), n.getMonth(), 1)), toISODate(n)];
    },
  },
  {
    label: "Last month",
    range: () => {
      const n = new Date();
      return [toISODate(new Date(n.getFullYear(), n.getMonth() - 1, 1)), toISODate(new Date(n.getFullYear(), n.getMonth(), 0))];
    },
  },
  {
    label: "Last 30 days",
    range: () => {
      const n = new Date();
      return [toISODate(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29)), toISODate(n)];
    },
  },
  {
    label: "This year",
    range: () => {
      const n = new Date();
      return [toISODate(new Date(n.getFullYear(), 0, 1)), toISODate(n)];
    },
  },
];

interface Props {
  filters: ExpenseFilters;
  onChange: (f: ExpenseFilters) => void;
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
}

export function ExpenseFiltersBar({ filters, onChange, sort, onSortChange }: Props) {
  const set = <K extends keyof ExpenseFilters>(k: K, v: ExpenseFilters[K]) => onChange({ ...filters, [k]: v });
  const active = filters.search || filters.category !== "All" || filters.from || filters.to;
  const rangeError = filters.from && filters.to && filters.from > filters.to;

  return (
    <div className="card space-y-4 p-4 sm:p-5">
      <div className="grid gap-3 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={18} height={18} />
          <input
            type="search"
            placeholder="Search descriptions…"
            value={filters.search}
            onChange={(e) => set("search", e.target.value)}
            className="field pl-9"
            aria-label="Search expenses"
          />
        </div>
        <select
          value={filters.category}
          onChange={(e) => set("category", e.target.value as ExpenseFilters["category"])}
          className="field md:col-span-3"
          aria-label="Filter by category"
        >
          <option value="All">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => onSortChange(e.target.value as SortKey)} className="field md:col-span-4" aria-label="Sort expenses">
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="amount-desc">Highest amount</option>
          <option value="amount-asc">Lowest amount</option>
        </select>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="grid flex-1 grid-cols-2 gap-3 sm:max-w-md">
          <label className="text-xs font-medium text-slate-500">
            From
            <input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set("from", e.target.value)} className="field mt-1" />
          </label>
          <label className="text-xs font-medium text-slate-500">
            To
            <input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set("to", e.target.value)} className="field mt-1" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const [from, to] = p.range();
            const on = filters.from === from && filters.to === to;
            return (
              <button
                key={p.label}
                onClick={() => onChange({ ...filters, from, to })}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {p.label}
              </button>
            );
          })}
          {active && (
            <button onClick={() => onChange(EMPTY_FILTERS)} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700">
              <XIcon width={14} height={14} /> Clear filters
            </button>
          )}
        </div>
      </div>
      {rangeError && <p className="text-xs text-rose-600">The start date is after the end date, so nothing matches.</p>}
    </div>
  );
}
