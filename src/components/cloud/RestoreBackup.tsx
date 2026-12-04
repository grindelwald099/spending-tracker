"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { parseBackup } from "@/lib/cloud/backup";
import { formatDate } from "@/lib/format";
import { sumAmounts } from "@/lib/expenses";
import { formatCurrency } from "@/lib/format";
import type { Expense } from "@/lib/types";
import { Segmented } from "./ui";

const MAX_BYTES = 10 * 1024 * 1024;

/** File picker → validation → confirmation (replace or merge) → import. */
export function RestoreBackupButton({ className = "btn-secondary" }: { className?: string }) {
  const { expenses, importExpenses } = useExpenses();
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; expenses: Expense[]; skipped: number; exportedAt: string | null } | null>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) return toast("That file is too large to be a Ledgerly backup.", { kind: "error" });
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) return toast(parsed.error, { kind: "error" });
    setMode("merge");
    setPending({ name: file.name, expenses: parsed.expenses, skipped: parsed.skipped, exportedAt: parsed.exportedAt });
  }

  const existing = new Set(expenses.map((e) => e.id));
  const fresh = pending ? pending.expenses.filter((e) => !existing.has(e.id)).length : 0;
  const dates = pending?.expenses.map((e) => e.date).sort() ?? [];

  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        Restore from backup…
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Choose a backup file"
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {pending && (
        <Modal open size="md" title="Restore this backup?" description={pending.name} onClose={() => setPending(null)}>
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Expenses</dt>
              <dd className="font-semibold text-slate-900">{pending.expenses.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Total</dt>
              <dd className="font-semibold text-slate-900">{formatCurrency(sumAmounts(pending.expenses))}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-slate-500">Covers</dt>
              <dd className="text-slate-800">{dates.length ? `${formatDate(dates[0])} – ${formatDate(dates[dates.length - 1])}` : "No expenses"}</dd>
            </div>
            {pending.exportedAt && (
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Backed up</dt>
                <dd className="text-slate-800">{new Date(pending.exportedAt).toLocaleString("en-US")}</dd>
              </div>
            )}
          </dl>
          {pending.skipped > 0 && <p className="mt-2 text-xs text-amber-700">{pending.skipped} invalid entries will be skipped.</p>}
          <div className="mt-4">
            <Segmented
              label="Restore mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: "merge", label: "Merge" },
                { value: "replace", label: "Replace all" },
              ]}
            />
            <p className="mt-2 text-sm text-slate-600">
              {mode === "merge"
                ? `Adds ${fresh} expense${fresh === 1 ? "" : "s"} you don't already have. Nothing is deleted.`
                : `Deletes your ${expenses.length} current expenses and replaces them with the ${pending.expenses.length} in this backup. This can't be undone.`}
            </p>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setPending(null)}>
              Cancel
            </button>
            <button
              className={mode === "replace" ? "btn-danger" : "btn-primary"}
              onClick={() => {
                importExpenses(pending.expenses, mode);
                toast(mode === "replace" ? `Restored ${pending.expenses.length} expenses` : `Added ${fresh} expenses from the backup`);
                setPending(null);
              }}
            >
              {mode === "replace" ? "Replace my data" : "Merge backup"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
