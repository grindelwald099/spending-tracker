"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, type Expense } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { formatCurrency, formatDate, toISODate } from "@/lib/format";
import {
  EXPORT_FORMATS,
  buildExport,
  sanitizeFilename,
  saveBlob,
  selectExportRows,
  summarize,
  validateExportOptions,
  type ExportFormatId,
  type ExportOptions,
} from "@/lib/export";
import { Spinner } from "@/components/ExpenseForm";
import { DownloadIcon, XIcon } from "@/components/icons";
import { useExportOptions } from "./useExportOptions";

const PREVIEW_LIMIT = 100;

type Phase =
  | { kind: "idle" }
  | { kind: "working"; step: "preparing" | "rendering" }
  | { kind: "done"; filename: string; count: number; size: number }
  | { kind: "error"; message: string };

const FORMAT_ICONS: Record<ExportFormatId, string> = { csv: "📊", json: "{ }", pdf: "📄" };

const PRESETS: { label: string; range: () => [string, string] }[] = [
  { label: "All time", range: () => ["", ""] },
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
    label: "Last 90 days",
    range: () => {
      const n = new Date();
      return [toISODate(new Date(n.getFullYear(), n.getMonth(), n.getDate() - 89)), toISODate(n)];
    },
  },
  {
    label: "Year to date",
    range: () => {
      const n = new Date();
      return [toISODate(new Date(n.getFullYear(), 0, 1)), toISODate(n)];
    },
  },
];

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

interface ExportDrawerProps {
  open: boolean;
  onClose: () => void;
  expenses: Expense[];
  initialOptions: ExportOptions;
}

/** Mounts the drawer only while open so every opening starts from fresh options. */
export function ExportDrawer(props: ExportDrawerProps) {
  if (!props.open) return null;
  return <ExportDrawerPanel {...props} />;
}

function ExportDrawerPanel({ onClose, expenses, initialOptions }: ExportDrawerProps) {
  const [options, dispatch] = useExportOptions(initialOptions);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [entered, setEntered] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => selectExportRows(expenses, options), [expenses, options]);
  const summary = useMemo(() => summarize(rows), [rows]);
  const problems = validateExportOptions(options);
  const format = EXPORT_FORMATS[options.format];
  const busy = phase.kind === "working";
  const safeName = sanitizeFilename(options.filename);
  const nameChanged = options.filename.trim() !== "" && safeName !== options.filename.trim();

  // Escape to close, lock page scroll, slide-in animation, restore focus on close.
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => setEntered(true));
    panelRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  // Any change to the options returns a finished/failed export to the editable state.
  useEffect(() => {
    setPhase((p) => (p.kind === "done" || p.kind === "error" ? { kind: "idle" } : p));
  }, [options]);

  async function handleExport() {
    if (problems.length || rows.length === 0 || busy) return;
    try {
      setPhase({ kind: "working", step: "preparing" });
      // Brief pause so the progress state is perceivable even for tiny exports.
      await new Promise((r) => setTimeout(r, 350));
      setPhase({ kind: "working", step: "rendering" });
      const result = await buildExport(expenses, options);
      saveBlob(result.blob, result.filename);
      setPhase({ kind: "done", filename: result.filename, count: result.count, size: result.blob.size });
    } catch (err) {
      setPhase({ kind: "error", message: err instanceof Error ? err.message : "Export failed. Please try again." });
    }
  }

  const activePreset = PRESETS.find((p) => {
    const [f, t] = p.range();
    return f === options.from && t === options.to;
  })?.label;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <div
        className={`absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity duration-200 ${entered ? "opacity-100" : "opacity-0"}`}
        onClick={() => !busy && onClose()}
      />
      <div
        ref={panelRef}
        className={`absolute inset-y-0 right-0 flex w-full max-w-5xl flex-col bg-slate-50 shadow-2xl transition-transform duration-300 ease-out ${
          entered ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 id="export-title" className="text-lg font-semibold text-slate-900">Export data</h2>
            <p className="text-sm text-slate-500">Choose a format, narrow the data and preview it before you download.</p>
          </div>
          <button
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
            aria-label="Close export"
          >
            <XIcon />
          </button>
        </header>

        {/* Body: options on the left, live preview on the right */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
          <fieldset disabled={busy} className="space-y-6 border-slate-200 p-5 sm:p-6 lg:w-[380px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:bg-white">
            {/* Format */}
            <Section title="Format" step={1}>
              <div role="radiogroup" aria-label="Export format" className="grid gap-2">
                {Object.values(EXPORT_FORMATS).map((f, i) => {
                  const selected = f.id === options.format;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      data-autofocus={i === 0 ? true : undefined}
                      onClick={() => dispatch({ type: "format", format: f.id })}
                      className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                        selected ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                          selected ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                        aria-hidden
                      >
                        {FORMAT_ICONS[f.id]}
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">
                          {f.label} <span className="font-normal text-slate-400">.{f.extension}</span>
                        </span>
                        <span className="block text-xs text-slate-500">{f.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Section>

            {/* Date range */}
            <Section title="Date range" step={2}>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      const [from, to] = p.range();
                      dispatch({ type: "range", from, to });
                    }}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      activePreset === p.label ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-500">
                  Start date
                  <input
                    type="date"
                    value={options.from}
                    max={options.to || undefined}
                    onChange={(e) => dispatch({ type: "from", value: e.target.value })}
                    className="field mt-1"
                  />
                </label>
                <label className="text-xs font-medium text-slate-500">
                  End date
                  <input
                    type="date"
                    value={options.to}
                    min={options.from || undefined}
                    onChange={(e) => dispatch({ type: "to", value: e.target.value })}
                    className="field mt-1"
                  />
                </label>
              </div>
            </Section>

            {/* Categories */}
            <Section
              title="Categories"
              step={3}
              aside={
                <span className="flex gap-2 text-xs font-medium">
                  <button type="button" className="text-brand-600 hover:text-brand-700" onClick={() => dispatch({ type: "categories", categories: [...CATEGORIES] })}>
                    All
                  </button>
                  <span className="text-slate-300">|</span>
                  <button type="button" className="text-slate-500 hover:text-slate-700" onClick={() => dispatch({ type: "categories", categories: [] })}>
                    None
                  </button>
                </span>
              }
            >
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((c) => {
                  const checked = options.categories.includes(c);
                  return (
                    <label
                      key={c}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                        checked ? "border-slate-300 bg-white text-slate-900" : "border-dashed border-slate-200 bg-transparent text-slate-400"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => dispatch({ type: "toggleCategory", category: c })}
                        className="h-4 w-4 rounded border-slate-300 accent-brand-600"
                      />
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_META[c].color }} aria-hidden />
                      {c}
                    </label>
                  );
                })}
              </div>
            </Section>

            {/* Filename */}
            <Section title="File name" step={4}>
              <div className="flex rounded-lg shadow-sm">
                <input
                  value={options.filename}
                  onChange={(e) => dispatch({ type: "filename", value: e.target.value })}
                  aria-label="File name"
                  spellCheck={false}
                  className="block w-full min-w-0 rounded-l-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:z-10 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
                <span className="inline-flex items-center rounded-r-lg border border-l-0 border-slate-200 bg-slate-100 px-3 text-sm text-slate-500">
                  .{format.extension}
                </span>
              </div>
              {nameChanged && safeName && (
                <p className="mt-1 text-xs text-slate-500">
                  Will be saved as <span className="font-medium text-slate-700">{safeName}.{format.extension}</span>
                </p>
              )}
            </Section>
          </fieldset>

          {/* Summary + preview */}
          <div className="flex min-h-0 flex-1 flex-col gap-4 p-5 sm:p-6">
            <SummaryPanel summary={summary} />
            <section className="card flex min-h-[260px] flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">Preview</h3>
                <span className="text-xs text-slate-500">
                  {rows.length > PREVIEW_LIMIT ? `First ${PREVIEW_LIMIT} of ${rows.length} rows` : `${rows.length} row${rows.length === 1 ? "" : "s"}`}
                </span>
              </div>
              {rows.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-700">Nothing to export</p>
                  <p className="mt-1 text-xs text-slate-500">No expenses match the selected dates and categories.</p>
                </div>
              ) : (
                <div className="min-h-0 flex-1 overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-2 font-medium">Date</th>
                        <th className="px-4 py-2 font-medium">Category</th>
                        <th className="px-4 py-2 text-right font-medium">Amount</th>
                        <th className="px-4 py-2 font-medium">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rows.slice(0, PREVIEW_LIMIT).map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-4 py-2 text-slate-600">{formatDate(r.date)}</td>
                          <td className="whitespace-nowrap px-4 py-2">
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_META[r.category].color }} aria-hidden />
                              {r.category}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2 text-right font-medium tabular-nums text-slate-900">{formatCurrency(r.amount)}</td>
                          <td className="max-w-[260px] truncate px-4 py-2 text-slate-600">{r.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-col gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <StatusLine phase={phase} problems={problems} count={rows.length} formatLabel={format.label} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button onClick={onClose} disabled={busy} className="btn-secondary">
              {phase.kind === "done" ? "Close" : "Cancel"}
            </button>
            <button onClick={handleExport} disabled={busy || problems.length > 0 || rows.length === 0} className="btn-primary min-w-[190px]">
              {busy ? (
                <>
                  <Spinner /> {phase.step === "preparing" ? "Preparing…" : `Generating ${format.label}…`}
                </>
              ) : (
                <>
                  <DownloadIcon width={18} height={18} />
                  {phase.kind === "done" ? "Download again" : `Export ${rows.length} record${rows.length === 1 ? "" : "s"}`}
                </>
              )}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function StatusLine({ phase, problems, count, formatLabel }: { phase: Phase; problems: string[]; count: number; formatLabel: string }) {
  if (phase.kind === "done")
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-700" role="status">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-xs">✓</span>
        Downloaded {phase.filename} · {phase.count} records · {formatBytes(phase.size)}
      </p>
    );
  if (phase.kind === "error") return <p className="text-sm text-rose-600" role="alert">{phase.message}</p>;
  if (problems.length) return <p className="text-sm text-amber-700">{problems[0]}</p>;
  if (count === 0) return <p className="text-sm text-slate-500">Adjust the filters to include some expenses.</p>;
  return (
    <p className="text-sm text-slate-500">
      Ready to export <span className="font-semibold text-slate-900">{count}</span> records as <span className="font-semibold text-slate-900">{formatLabel}</span>
    </p>
  );
}

function Section({ title, step, aside, children }: { title: string; step: number; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">{step}</span>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </div>
  );
}

function SummaryPanel({ summary }: { summary: ReturnType<typeof summarize> }) {
  const span =
    summary.firstDate && summary.lastDate
      ? summary.firstDate === summary.lastDate
        ? formatDate(summary.firstDate)
        : `${formatDate(summary.firstDate)} – ${formatDate(summary.lastDate)}`
      : "—";
  return (
    <section className="card p-4" aria-label="Export summary">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat label="Records" value={summary.count.toLocaleString("en-US")} />
        <Stat label="Total" value={formatCurrency(summary.total)} />
        <Stat label="Average" value={formatCurrency(summary.average)} />
        <Stat label="Date span" value={span} small />
      </div>
      {summary.total > 0 && (
        <div className="mt-4">
          <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
            {summary.byCategory.map((c) => (
              <div key={c.category} style={{ width: `${(c.total / summary.total) * 100}%`, backgroundColor: CATEGORY_META[c.category].color }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {summary.byCategory.map((c) => (
              <li key={c.category} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: CATEGORY_META[c.category].color }} />
                {c.category} <span className="font-medium text-slate-700">{formatCurrency(c.total)}</span>
                <span className="text-slate-400">({c.count})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 font-semibold tabular-nums text-slate-900 ${small ? "text-sm leading-snug" : "truncate text-lg"}`}>{value}</p>
    </div>
  );
}
