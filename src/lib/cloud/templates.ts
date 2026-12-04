import { CATEGORIES, type Category, type Expense } from "@/lib/types";
import { formatCurrency, formatDate, toISODate } from "@/lib/format";
import { expensesToCSV } from "@/lib/csv";
import { CATEGORY_META } from "@/lib/categories";
import { createBackup } from "./backup";
import type { OutputFormat, TemplateId, TemplateParams } from "./types";

/* ------------------------------------------------------------------ */
/* Month helpers                                                        */
/* ------------------------------------------------------------------ */

export function monthKeyOf(date: Date): string {
  return toISODate(date).slice(0, 7);
}

export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKeyOf(new Date(y, m - 1 + n, 1));
}

export function monthLabel(key: string, style: "long" | "short" = "long"): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: style, year: "numeric" });
}

function daysInMonth(key: string): number {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

const cents = (n: number) => Math.round(n * 100);
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
const changePct = (now: number, before: number): number | null => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/* ------------------------------------------------------------------ */
/* Monthly summary                                                      */
/* ------------------------------------------------------------------ */

export interface MonthlySummaryData {
  month: string;
  total: number;
  previousTotal: number;
  changePct: number | null;
  count: number;
  dailyAverage: number;
  byCategory: { category: Category; total: number; previous: number; count: number; share: number }[];
  biggest: { date: string; description: string; category: Category; amount: number }[];
  insights: string[];
}

export function monthlySummary(expenses: Expense[], month: string, now = new Date()): MonthlySummaryData {
  const prevKey = addMonths(month, -1);
  const cur = new Map<Category, { t: number; c: number }>();
  const prev = new Map<Category, number>();
  let total = 0;
  let previousTotal = 0;
  const rows: Expense[] = [];
  for (const e of expenses) {
    if (e.date.startsWith(month)) {
      rows.push(e);
      total += cents(e.amount);
      const entry = cur.get(e.category) ?? { t: 0, c: 0 };
      entry.t += cents(e.amount);
      entry.c += 1;
      cur.set(e.category, entry);
    } else if (e.date.startsWith(prevKey)) {
      previousTotal += cents(e.amount);
      prev.set(e.category, (prev.get(e.category) ?? 0) + cents(e.amount));
    }
  }
  const byCategory = CATEGORIES.filter((c) => cur.has(c) || prev.has(c))
    .map((category) => ({
      category,
      total: (cur.get(category)?.t ?? 0) / 100,
      previous: (prev.get(category) ?? 0) / 100,
      count: cur.get(category)?.c ?? 0,
      share: pct(cur.get(category)?.t ?? 0, total),
    }))
    .sort((a, b) => b.total - a.total || b.previous - a.previous);
  const biggest = [...rows]
    .sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date))
    .slice(0, 5)
    .map(({ date, description, category, amount }) => ({ date, description, category, amount }));
  const isCurrent = month === monthKeyOf(now);
  const days = isCurrent ? now.getDate() : daysInMonth(month);
  const data: MonthlySummaryData = {
    month,
    total: total / 100,
    previousTotal: previousTotal / 100,
    changePct: changePct(total, previousTotal),
    count: rows.length,
    dailyAverage: Math.round(total / Math.max(days, 1)) / 100,
    byCategory,
    biggest,
    insights: [],
  };
  data.insights = monthlyInsights(data);
  return data;
}

/** Plain-English observations, most useful first. Pure and deterministic. */
export function monthlyInsights(d: Omit<MonthlySummaryData, "insights">): string[] {
  const month = monthLabel(d.month);
  const prevMonth = monthLabel(addMonths(d.month, -1));
  if (d.count === 0) return [`No expenses were recorded in ${month}.`];
  const out: string[] = [];

  if (d.changePct === null) {
    out.push(`You spent ${formatCurrency(d.total)} across ${d.count} expense${d.count === 1 ? "" : "s"} in ${month}.`);
  } else if (Math.abs(d.changePct) < 1) {
    out.push(`You spent ${formatCurrency(d.total)} in ${month}, about the same as ${prevMonth}.`);
  } else {
    out.push(
      `You spent ${formatCurrency(d.total)} in ${month}, ${Math.abs(d.changePct)}% ${d.changePct > 0 ? "more" : "less"} than ${prevMonth}.`,
    );
  }

  const movers = d.byCategory
    // Ignore tiny bases, where percentages are noise (e.g. $5 → $45 is "+800%").
    .filter((c) => c.previous >= 20 && c.total > 0)
    .map((c) => ({ ...c, change: changePct(cents(c.total), cents(c.previous))! }))
    .filter((c) => Math.abs(c.change) >= 10)
    .sort((a, b) => Math.abs(b.total - b.previous) - Math.abs(a.total - a.previous))
    .slice(0, 2);
  for (const m of movers) out.push(`${m.category} spending is ${m.change > 0 ? "up" : "down"} ${Math.abs(m.change)}% on last month.`);

  if (d.previousTotal > 0) {
    const fresh = d.byCategory.find((c) => c.previous === 0 && c.total > 0);
    if (fresh) out.push(`New this month: ${fresh.category} (${formatCurrency(fresh.total)}).`);
  }

  const top = d.byCategory[0];
  if (top && top.total > 0 && top.share >= 30) out.push(`${top.category} made up ${Math.round(top.share)}% of your spending.`);

  const big = d.biggest[0];
  if (big) out.push(`Your largest expense was ${big.description} (${formatCurrency(big.amount)}) on ${formatDate(big.date).replace(/, \d{4}$/, "")}.`);

  return out;
}

/* ------------------------------------------------------------------ */
/* Tax report                                                           */
/* ------------------------------------------------------------------ */

/** Categories that are commonly (not always) deductible for self-employed people. */
export const POTENTIALLY_DEDUCTIBLE: readonly Category[] = ["Bills", "Transportation"];

export const TAX_DISCLAIMER =
  "This report is for record-keeping only and is not tax advice. Whether an expense is deductible depends on your circumstances and local rules; check with a qualified tax professional.";

export interface TaxReportData {
  year: number;
  total: number;
  count: number;
  deductibleTotal: number;
  byCategory: { category: Category; total: number; count: number; deductible: boolean }[];
  byMonth: { month: string; total: number; count: number }[];
}

export function taxReport(expenses: Expense[], year: number): TaxReportData {
  const prefix = `${year}-`;
  const cat = new Map<Category, { t: number; c: number }>();
  const months = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, t: 0, c: 0 }));
  let total = 0;
  let count = 0;
  let deductible = 0;
  for (const e of expenses) {
    if (!e.date.startsWith(prefix)) continue;
    const v = cents(e.amount);
    total += v;
    count += 1;
    if (POTENTIALLY_DEDUCTIBLE.includes(e.category)) deductible += v;
    const entry = cat.get(e.category) ?? { t: 0, c: 0 };
    entry.t += v;
    entry.c += 1;
    cat.set(e.category, entry);
    const m = months[Number(e.date.slice(5, 7)) - 1];
    if (m) {
      m.t += v;
      m.c += 1;
    }
  }
  return {
    year,
    total: total / 100,
    count,
    deductibleTotal: deductible / 100,
    byCategory: CATEGORIES.filter((c) => cat.has(c))
      .map((category) => ({
        category,
        total: cat.get(category)!.t / 100,
        count: cat.get(category)!.c,
        deductible: POTENTIALLY_DEDUCTIBLE.includes(category),
      }))
      .sort((a, b) => b.total - a.total),
    byMonth: months.map((m) => ({ month: m.month, total: m.t / 100, count: m.c })),
  };
}

/* ------------------------------------------------------------------ */
/* Category analysis                                                    */
/* ------------------------------------------------------------------ */

export interface CategoryAnalysisData {
  months: string[];
  total: number;
  categories: {
    category: Category;
    total: number;
    share: number;
    count: number;
    average: number;
    monthly: number[];
    trendPct: number | null;
    trend: "up" | "down" | "flat" | "new";
  }[];
}

/** Each category over the last 6 calendar months (including the current one). */
export function categoryAnalysis(expenses: Expense[], now = new Date()): CategoryAnalysisData {
  const last = monthKeyOf(now);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(last, i - 5));
  const index = new Map(months.map((m, i) => [m, i]));
  const map = new Map<Category, { monthly: number[]; c: number }>();
  let total = 0;
  for (const e of expenses) {
    const i = index.get(e.date.slice(0, 7));
    if (i === undefined) continue;
    const entry = map.get(e.category) ?? { monthly: [0, 0, 0, 0, 0, 0], c: 0 };
    entry.monthly[i] += cents(e.amount);
    entry.c += 1;
    map.set(e.category, entry);
    total += cents(e.amount);
  }
  const categories = CATEGORIES.filter((c) => map.has(c))
    .map((category) => {
      const { monthly, c } = map.get(category)!;
      const t = monthly.reduce((a, b) => a + b, 0);
      const early = monthly[0] + monthly[1] + monthly[2];
      const late = monthly[3] + monthly[4] + monthly[5];
      const trendPct = changePct(late, early);
      const trend: "up" | "down" | "flat" | "new" =
        trendPct === null ? "new" : Math.abs(trendPct) < 5 ? "flat" : trendPct > 0 ? "up" : "down";
      return {
        category,
        total: t / 100,
        share: pct(t, total),
        count: c,
        average: Math.round(t / c) / 100,
        monthly: monthly.map((v) => v / 100),
        trendPct,
        trend,
      };
    })
    .sort((a, b) => b.total - a.total);
  return { months, total: total / 100, categories };
}

/* ------------------------------------------------------------------ */
/* Report document: one shape every renderer understands                */
/* ------------------------------------------------------------------ */

export interface ReportTable {
  title: string;
  columns: string[];
  rows: string[][];
  /** Column indexes to right-align (numbers). */
  numeric?: number[];
}

export interface ReportDoc {
  title: string;
  subtitle: string;
  stats: { label: string; value: string; hint?: string; tone?: "up" | "down" }[];
  bars?: { label: string; value: number; color: string; display: string }[];
  bullets?: { title: string; items: string[] };
  tables: ReportTable[];
  notes?: string[];
  records: number;
  /** Structured data for JSON output. */
  data: unknown;
}

const signed = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : ""}${n}%`);

export function monthlyDoc(d: MonthlySummaryData): ReportDoc {
  return {
    title: "Monthly Summary",
    subtitle: monthLabel(d.month),
    stats: [
      { label: "Total spent", value: formatCurrency(d.total) },
      {
        label: "vs last month",
        value: signed(d.changePct),
        hint: `${formatCurrency(d.previousTotal)} in ${monthLabel(addMonths(d.month, -1), "short")}`,
        tone: d.changePct === null ? undefined : d.changePct > 0 ? "up" : "down",
      },
      { label: "Expenses", value: String(d.count) },
      { label: "Daily average", value: formatCurrency(d.dailyAverage) },
    ],
    bars: d.byCategory
      .filter((c) => c.total > 0)
      .map((c) => ({ label: c.category, value: c.total, color: CATEGORY_META[c.category].color, display: formatCurrency(c.total) })),
    bullets: { title: "Insights", items: d.insights },
    tables: [
      {
        title: "Top categories",
        columns: ["Category", "Total", "Share", "Count", "Last month"],
        rows: d.byCategory.filter((c) => c.total > 0).map((c) => [c.category, formatCurrency(c.total), `${c.share}%`, String(c.count), formatCurrency(c.previous)]),
        numeric: [1, 2, 3, 4],
      },
      {
        title: "Biggest expenses",
        columns: ["Date", "Description", "Category", "Amount"],
        rows: d.biggest.map((b) => [formatDate(b.date), b.description, b.category, formatCurrency(b.amount)]),
        numeric: [3],
      },
    ],
    records: d.count,
    data: d,
  };
}

export function taxDoc(d: TaxReportData): ReportDoc {
  return {
    title: "Tax Report",
    subtitle: `Calendar year ${d.year}`,
    stats: [
      { label: "Total spent", value: formatCurrency(d.total) },
      { label: "Expenses", value: String(d.count) },
      { label: "Potentially deductible", value: formatCurrency(d.deductibleTotal), hint: POTENTIALLY_DEDUCTIBLE.join(" & ") },
      { label: "Busiest month", value: d.count ? monthLabel(d.byMonth.reduce((m, x) => (x.total > m.total ? x : m)).month, "short") : "—" },
    ],
    bars: d.byCategory.map((c) => ({ label: c.category, value: c.total, color: CATEGORY_META[c.category].color, display: formatCurrency(c.total) })),
    tables: [
      {
        title: "Totals by category",
        columns: ["Category", "Expenses", "Total", "Potentially deductible"],
        rows: d.byCategory.map((c) => [c.category, String(c.count), formatCurrency(c.total), c.deductible ? "Yes" : "No"]),
        numeric: [1, 2],
      },
      {
        title: "Totals by month",
        columns: ["Month", "Expenses", "Total"],
        rows: d.byMonth.map((m) => [monthLabel(m.month), String(m.count), formatCurrency(m.total)]),
        numeric: [1, 2],
      },
    ],
    notes: [TAX_DISCLAIMER],
    records: d.count,
    data: { ...d, potentiallyDeductibleCategories: POTENTIALLY_DEDUCTIBLE, disclaimer: TAX_DISCLAIMER },
  };
}

const TREND_LABEL = { up: "▲ Rising", down: "▼ Falling", flat: "● Steady", new: "★ New" } as const;

export function categoryDoc(d: CategoryAnalysisData): ReportDoc {
  return {
    title: "Category Analysis",
    subtitle: `${monthLabel(d.months[0], "short")} – ${monthLabel(d.months[5], "short")}`,
    stats: [
      { label: "Total (6 months)", value: formatCurrency(d.total) },
      { label: "Categories", value: String(d.categories.length) },
      { label: "Top category", value: d.categories[0]?.category ?? "—" },
      { label: "Monthly average", value: formatCurrency(Math.round((d.total * 100) / 6) / 100) },
    ],
    bars: d.categories.map((c) => ({ label: c.category, value: c.total, color: CATEGORY_META[c.category].color, display: `${c.share}%` })),
    tables: [
      {
        title: "Categories",
        columns: ["Category", "Total", "Share", "Count", "Average", "Trend"],
        rows: d.categories.map((c) => [
          c.category,
          formatCurrency(c.total),
          `${c.share}%`,
          String(c.count),
          formatCurrency(c.average),
          `${TREND_LABEL[c.trend]}${c.trendPct === null ? "" : ` ${signed(c.trendPct)}`}`,
        ]),
        numeric: [1, 2, 3, 4],
      },
      {
        title: "Monthly totals",
        columns: ["Category", ...d.months.map((m) => monthLabel(m, "short"))],
        rows: d.categories.map((c) => [c.category, ...c.monthly.map((v) => formatCurrency(v))]),
        numeric: [1, 2, 3, 4, 5, 6],
      },
    ],
    notes: ["Trend compares the most recent three months with the three months before them."],
    records: d.categories.reduce((a, c) => a + c.count, 0),
    data: d,
  };
}

function sortedAsc(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

function listDoc(title: string, subtitle: string, expenses: Expense[]): ReportDoc {
  const rows = sortedAsc(expenses);
  const total = rows.reduce((a, e) => a + cents(e.amount), 0) / 100;
  return {
    title,
    subtitle,
    stats: [
      { label: "Records", value: String(rows.length) },
      { label: "Total", value: formatCurrency(total) },
      { label: "First", value: rows[0] ? formatDate(rows[0].date) : "—" },
      { label: "Latest", value: rows.length ? formatDate(rows[rows.length - 1].date) : "—" },
    ],
    tables: [
      {
        title: "Most recent rows",
        columns: ["Date", "Category", "Description", "Amount"],
        rows: rows.slice(-5).reverse().map((e) => [e.date, e.category, e.description, e.amount.toFixed(2)]),
        numeric: [3],
      },
    ],
    records: rows.length,
    data: rows,
  };
}

/* ------------------------------------------------------------------ */
/* Template registry                                                    */
/* ------------------------------------------------------------------ */

export interface TemplateDef {
  id: TemplateId;
  name: string;
  description: string;
  icon: string;
  formats: OutputFormat[];
  param: "year" | "month" | null;
  /** Can be published as a read-only snapshot link. */
  shareable: boolean;
}

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  monthly: {
    id: "monthly",
    name: "Monthly Summary",
    description: "Totals, month-over-month change, top categories, biggest expenses and auto-generated insights.",
    icon: "🗓️",
    formats: ["html", "md", "json", "csv"],
    param: "month",
    shareable: true,
  },
  category: {
    id: "category",
    name: "Category Analysis",
    description: "Each category's total, share, count, average and six-month trend.",
    icon: "📊",
    formats: ["html", "md", "csv", "json"],
    param: null,
    shareable: true,
  },
  tax: {
    id: "tax",
    name: "Tax Report",
    description: "A year of spending by category and month, with potentially deductible categories flagged.",
    icon: "🧾",
    formats: ["html", "md", "csv", "json"],
    param: "year",
    shareable: false,
  },
  backup: {
    id: "backup",
    name: "Full Backup",
    description: "Every expense as versioned JSON. Restore it here or in another browser.",
    icon: "🗄️",
    formats: ["json"],
    param: null,
    shareable: false,
  },
  raw: {
    id: "raw",
    name: "Raw CSV",
    description: "All expenses as plain rows, ready for any spreadsheet.",
    icon: "🧮",
    formats: ["csv"],
    param: null,
    shareable: false,
  },
};

export const TEMPLATE_ORDER: TemplateId[] = ["monthly", "category", "tax", "backup", "raw"];

export const FORMAT_LABEL: Record<OutputFormat, string> = { html: "HTML report", md: "Markdown", csv: "CSV", json: "JSON" };
const FORMAT_MIME: Record<OutputFormat, string> = {
  html: "text/html;charset=utf-8",
  md: "text/markdown;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  json: "application/json",
};

export function defaultParams(id: TemplateId, now = new Date()): TemplateParams {
  if (id === "tax") return { year: now.getFullYear() };
  // Reports usually look back at the last complete month.
  if (id === "monthly") return { month: addMonths(monthKeyOf(now), -1) };
  return {};
}

export function templateLabel(id: TemplateId, params: TemplateParams): string {
  const t = TEMPLATES[id];
  if (t.param === "year" && params.year) return `${t.name} · ${params.year}`;
  if (t.param === "month" && params.month) return `${t.name} · ${monthLabel(params.month)}`;
  return t.name;
}

export function buildReport(id: TemplateId, expenses: Expense[], params: TemplateParams, now = new Date()): ReportDoc {
  switch (id) {
    case "monthly":
      return monthlyDoc(monthlySummary(expenses, params.month ?? monthKeyOf(now), now));
    case "category":
      return categoryDoc(categoryAnalysis(expenses, now));
    case "tax":
      return taxDoc(taxReport(expenses, params.year ?? now.getFullYear()));
    case "backup":
      return listDoc("Full Backup", "Every expense, versioned JSON", expenses);
    case "raw":
      return listDoc("Raw CSV", "All expenses as rows", expenses);
  }
}

export function filenameFor(id: TemplateId, params: TemplateParams, format: OutputFormat, now = new Date()): string {
  const ext = format;
  const day = toISODate(now);
  switch (id) {
    case "monthly":
      return `monthly-summary-${params.month ?? monthKeyOf(now)}.${ext}`;
    case "tax":
      return `tax-report-${params.year ?? now.getFullYear()}.${ext}`;
    case "category":
      return `category-analysis-${day}.${ext}`;
    case "backup":
      return `ledgerly-backup-${day}.json`;
    case "raw":
      return `expenses-${day}.csv`;
  }
}

export interface RenderedFile {
  filename: string;
  mime: string;
  content: string;
  records: number;
}

/** Produces the actual file for a template, from current data. */
export function renderExport(id: TemplateId, expenses: Expense[], params: TemplateParams, format: OutputFormat, now = new Date()): RenderedFile {
  const filename = filenameFor(id, params, format, now);
  if (id === "raw") return { filename, mime: FORMAT_MIME.csv, content: "\uFEFF" + expensesToCSV(sortedAsc(expenses)), records: expenses.length };
  if (id === "backup") return { filename, mime: FORMAT_MIME.json, content: JSON.stringify(createBackup(expenses, now), null, 2), records: expenses.length };
  const doc = buildReport(id, expenses, params, now);
  const content =
    format === "html" ? toHTML(doc, now) : format === "md" ? toMarkdown(doc, now) : format === "csv" ? toCSV(doc) : toJSON(doc, id, params, now);
  return { filename, mime: FORMAT_MIME[format], content, records: doc.records };
}

/* ------------------------------------------------------------------ */
/* Renderers                                                            */
/* ------------------------------------------------------------------ */

function csvCell(value: string): string {
  let s = value;
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\$?[\d,.]+%?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(doc: ReportDoc): string {
  const blocks = doc.tables.map((t) => [csvCell(t.title), t.columns.map(csvCell).join(","), ...t.rows.map((r) => r.map(csvCell).join(","))].join("\r\n"));
  return "\uFEFF" + blocks.join("\r\n\r\n");
}

export function toJSON(doc: ReportDoc, id: TemplateId, params: TemplateParams, now = new Date()): string {
  return JSON.stringify(
    { meta: { app: "Ledgerly", template: id, params, generatedAt: now.toISOString(), currency: "USD" }, report: doc.data },
    null,
    2,
  );
}

const mdCell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function toMarkdown(doc: ReportDoc, now = new Date()): string {
  const out: string[] = [`# ${doc.title}`, `_${doc.subtitle} · generated ${now.toLocaleDateString("en-US", { dateStyle: "medium" })}_`, ""];
  for (const s of doc.stats) out.push(`- **${s.label}:** ${s.value}${s.hint ? ` (${s.hint})` : ""}`);
  if (doc.bullets?.items.length) {
    out.push("", `## ${doc.bullets.title}`, "");
    for (const i of doc.bullets.items) out.push(`- ${i}`);
  }
  for (const t of doc.tables) {
    if (!t.rows.length) continue;
    out.push("", `## ${t.title}`, "", `| ${t.columns.map(mdCell).join(" | ")} |`, `| ${t.columns.map((_, i) => (t.numeric?.includes(i) ? "---:" : "---")).join(" | ")} |`);
    for (const r of t.rows) out.push(`| ${r.map(mdCell).join(" | ")} |`);
  }
  if (doc.notes?.length) out.push("", ...doc.notes.map((n) => `> ${n}`));
  return out.join("\n") + "\n";
}

/** Slack mrkdwn flavour: *bold*, bullets, no tables. */
export function toSlack(doc: ReportDoc): string {
  const out = [`*${doc.title}* · ${doc.subtitle}`];
  out.push(doc.stats.map((s) => `${s.label}: *${s.value}*`).join("  |  "));
  if (doc.bullets?.items.length) out.push("", ...doc.bullets.items.map((i) => `• ${i}`));
  else if (doc.bars?.length) out.push("", ...doc.bars.slice(0, 5).map((b) => `• ${b.label}: ${b.display}`));
  return out.join("\n");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function toHTML(doc: ReportDoc, now = new Date()): string {
  const max = Math.max(1, ...(doc.bars ?? []).map((b) => b.value));
  const stats = doc.stats
    .map((s) => `<div class="stat"><div class="l">${esc(s.label)}</div><div class="v">${esc(s.value)}</div>${s.hint ? `<div class="h">${esc(s.hint)}</div>` : ""}</div>`)
    .join("");
  const bars = (doc.bars ?? [])
    .map(
      (b) =>
        `<div class="bar"><span>${esc(b.label)}</span><div class="track"><div style="width:${((b.value / max) * 100).toFixed(1)}%;background:${b.color}"></div></div><b>${esc(b.display)}</b></div>`,
    )
    .join("");
  const bullets = doc.bullets?.items.length ? `<h2>${esc(doc.bullets.title)}</h2><ul>${doc.bullets.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "";
  const tables = doc.tables
    .filter((t) => t.rows.length)
    .map(
      (t) =>
        `<h2>${esc(t.title)}</h2><table><thead><tr>${t.columns.map((c, i) => `<th${t.numeric?.includes(i) ? ' class="n"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows
          .map((r) => `<tr>${r.map((c, i) => `<td${t.numeric?.includes(i) ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
    )
    .join("");
  const notes = (doc.notes ?? []).map((n) => `<p class="note">${esc(n)}</p>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.title)} · ${esc(doc.subtitle)}</title>
<style>
body{font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;background:#f8fafc;margin:0;padding:32px}
main{max-width:860px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px}
header{border-bottom:1px solid #e2e8f0;margin-bottom:24px;padding-bottom:16px}
.brand{color:#4f46e5;font-weight:700;font-size:13px;letter-spacing:.04em;text-transform:uppercase}
h1{margin:6px 0 2px;font-size:26px}h2{font-size:15px;margin:28px 0 10px}.sub{color:#64748b}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.stat{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px}.l{font-size:12px;color:#64748b}.v{font-size:20px;font-weight:700;margin-top:2px}.h{font-size:11px;color:#94a3b8}
.bar{display:grid;grid-template-columns:120px 1fr 90px;gap:10px;align-items:center;font-size:13px;margin:6px 0}.track{background:#f1f5f9;border-radius:99px;height:8px;overflow:hidden}.track div{height:100%;border-radius:99px}.bar b{text-align:right}
ul{padding-left:18px;line-height:1.7}table{width:100%;border-collapse:collapse;font-size:13px}th{background:#f1f5f9;text-align:left;font-weight:600;color:#334155}th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0}.n{text-align:right;font-variant-numeric:tabular-nums}
.note{font-size:12px;color:#64748b;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;margin-top:24px}
footer{margin-top:28px;font-size:11px;color:#94a3b8}
</style></head><body><main>
<header><div class="brand">Ledgerly</div><h1>${esc(doc.title)}</h1><div class="sub">${esc(doc.subtitle)}</div></header>
<section class="stats">${stats}</section>
${bars ? `<h2>By category</h2>${bars}` : ""}
${bullets}${tables}${notes}
<footer>Generated ${esc(now.toLocaleString("en-US"))} · Ledgerly Expense Tracker</footer>
</main></body></html>
`;
}
