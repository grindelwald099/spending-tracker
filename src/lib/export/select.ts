import { CATEGORIES, type Category, type Expense } from "@/lib/types";
import type { ExportOptions, ExportSummary } from "./types";

/** Picks the rows an export will contain, oldest first (the natural order for reports). */
export function selectExportRows(expenses: Expense[], options: Pick<ExportOptions, "from" | "to" | "categories">): Expense[] {
  const allowed = new Set<Category>(options.categories);
  return expenses
    .filter((e) => allowed.has(e.category))
    .filter((e) => (!options.from || e.date >= options.from) && (!options.to || e.date <= options.to))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function summarize(rows: Expense[]): ExportSummary {
  const cents = new Map<Category, { count: number; total: number }>();
  let totalCents = 0;
  for (const r of rows) {
    const c = Math.round(r.amount * 100);
    totalCents += c;
    const entry = cents.get(r.category) ?? { count: 0, total: 0 };
    entry.count += 1;
    entry.total += c;
    cents.set(r.category, entry);
  }
  const byCategory = CATEGORIES.filter((c) => cents.has(c))
    .map((category) => ({ category, count: cents.get(category)!.count, total: cents.get(category)!.total / 100 }))
    .sort((a, b) => b.total - a.total);
  return {
    count: rows.length,
    total: totalCents / 100,
    average: rows.length ? Math.round(totalCents / rows.length) / 100 : 0,
    firstDate: rows.length ? rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0].date) : null,
    lastDate: rows.length ? rows.reduce((m, r) => (r.date > m ? r.date : m), rows[0].date) : null,
    byCategory,
  };
}

const RESERVED = /[<>:"/\\|?*\u0000-\u001f]/g;

/** Makes a user-typed name safe for every desktop OS. Returns "" if nothing usable is left. */
export function sanitizeFilename(name: string): string {
  return name
    .replace(RESERVED, "")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 100);
}

export function validateExportOptions(options: ExportOptions): string[] {
  const problems: string[] = [];
  if (options.categories.length === 0) problems.push("Select at least one category.");
  if (options.from && options.to && options.from > options.to) problems.push("Start date must be on or before the end date.");
  if (!sanitizeFilename(options.filename)) problems.push("Enter a file name.");
  return problems;
}
