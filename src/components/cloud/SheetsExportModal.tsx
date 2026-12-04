"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";
import { Field, Segmented, Toggle } from "./ui";

/** Mock list of spreadsheets in the demo account. */
const EXISTING = ["Household budget 2026", "Shared expenses (demo)", "Finance dashboard"];
const COLUMNS = ["Date", "Category", "Description", "Amount"];
const PREVIEW_ROWS = 40;

export function SheetsExportModal({ onClose }: { onClose: () => void }) {
  const { expenses } = useExpenses();
  const { createSheetExport } = useCloud();
  const { toast } = useToast();
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [newName, setNewName] = useState("Ledgerly expenses");
  const [existing, setExisting] = useState(EXISTING[0]);
  const [sheet, setSheet] = useState("Expenses");
  const [keepInSync, setKeepInSync] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const rows = useMemo(
    () => [...expenses].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
    [expenses],
  );
  const spreadsheet = mode === "new" ? newName.trim() : existing;
  const nameError = submitted && !spreadsheet ? "Name the spreadsheet." : null;
  const sheetError = submitted && !sheet.trim() ? "Name the sheet tab." : null;

  function create() {
    setSubmitted(true);
    if (!spreadsheet || !sheet.trim()) return;
    createSheetExport({ spreadsheet, sheet: sheet.trim(), keepInSync });
    toast(`Exporting ${rows.length} rows to Google Sheets… (simulated)`, { kind: "info" });
    onClose();
  }

  return (
    <Modal open size="xl" title="Export to Google Sheets" description="Simulated: no spreadsheet is created. The export runs as a background job." onClose={onClose}>
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Destination</p>
            <Segmented
              label="Spreadsheet"
              value={mode}
              onChange={setMode}
              options={[
                { value: "new", label: "New spreadsheet" },
                { value: "existing", label: "Existing" },
              ]}
            />
          </div>
          {mode === "new" ? (
            <Field label="Spreadsheet name" htmlFor="sheet-file" error={nameError}>
              <input id="sheet-file" className="field" value={newName} maxLength={100} onChange={(e) => setNewName(e.target.value)} />
            </Field>
          ) : (
            <Field label="Spreadsheet" htmlFor="sheet-existing" hint="Spreadsheets in your demo account">
              <select id="sheet-existing" className="field" value={existing} onChange={(e) => setExisting(e.target.value)}>
                {EXISTING.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Sheet (tab) name" htmlFor="sheet-tab" error={sheetError}>
            <input id="sheet-tab" className="field" value={sheet} maxLength={60} onChange={(e) => setSheet(e.target.value)} />
          </Field>
          <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3">
            <div>
              <p className="text-sm font-medium text-slate-800">Keep in sync</p>
              <p className="text-xs text-slate-500">Update the sheet whenever you add, edit or delete an expense.</p>
            </div>
            <Toggle checked={keepInSync} onChange={setKeepInSync} label="Keep in sync" />
          </div>
        </div>

        {/* Spreadsheet-style preview */}
        <div className="min-w-0">
          <div className="mb-1.5 flex items-center gap-2">
            <BrandMark id="sheets" size={22} />
            <p className="min-w-0 truncate text-sm font-medium text-slate-700">
              {spreadsheet || "Untitled spreadsheet"} <span className="text-slate-400">›</span> {sheet || "Sheet1"}
            </p>
          </div>
          <div className="max-h-[380px] overflow-auto rounded-xl border border-slate-300 bg-white" tabIndex={0} aria-label="Spreadsheet preview">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-100 text-slate-500">
                  <th className="sticky left-0 w-10 border-b border-r border-slate-300 bg-slate-100 font-normal" />
                  {COLUMNS.map((_, i) => (
                    <th key={i} className="min-w-[90px] border-b border-r border-slate-300 px-2 py-1 text-center font-normal">
                      {String.fromCharCode(65 + i)}
                    </th>
                  ))}
                </tr>
                <tr className="bg-emerald-50 text-slate-800 shadow-[0_2px_0_0_#94a3b8]">
                  <th className="sticky left-0 border-r border-slate-300 bg-slate-100 px-2 py-1 text-right font-normal text-slate-500">1</th>
                  {COLUMNS.map((c) => (
                    <th key={c} className="border-r border-slate-200 px-2 py-1 text-left font-semibold">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, PREVIEW_ROWS).map((e, i) => (
                  <tr key={e.id} className="hover:bg-sky-50/60">
                    <td className="sticky left-0 border-b border-r border-slate-200 bg-slate-50 px-2 py-1 text-right text-slate-400">{i + 2}</td>
                    <td className="whitespace-nowrap border-b border-r border-slate-100 px-2 py-1 tabular-nums">{e.date}</td>
                    <td className="whitespace-nowrap border-b border-r border-slate-100 px-2 py-1">{e.category}</td>
                    <td className="max-w-[220px] truncate border-b border-r border-slate-100 px-2 py-1">{e.description}</td>
                    <td className="border-b border-r border-slate-100 px-2 py-1 text-right tabular-nums">{e.amount.toFixed(2)}</td>
                  </tr>
                ))}
                {rows.length > PREVIEW_ROWS && (
                  <tr>
                    <td className="sticky left-0 border-r border-slate-200 bg-slate-50 px-2 py-1 text-right text-slate-300">…</td>
                    <td colSpan={4} className="px-2 py-2 text-slate-500">
                      + {rows.length - PREVIEW_ROWS} more rows ({rows.length} in total)
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={create} disabled={rows.length === 0}>
          {mode === "new" ? "Create spreadsheet" : "Add to spreadsheet"}
        </button>
      </div>
    </Modal>
  );
}
