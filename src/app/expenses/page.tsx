"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useExpenses } from "@/components/ExpensesProvider";
import { useExpenseDialogs } from "@/components/ExpenseDialogProvider";
import { useToast } from "@/components/ToastProvider";
import { PageHeader } from "@/components/PageHeader";
import { ExpenseList } from "@/components/ExpenseList";
import { EMPTY_FILTERS, ExpenseFiltersBar } from "@/components/ExpenseFiltersBar";
import { EmptyState } from "@/components/EmptyState";
import { ListSkeleton } from "@/components/Skeletons";
import { DownloadIcon, PlusIcon } from "@/components/icons";
import { filterExpenses, sortExpenses, sumAmounts } from "@/lib/expenses";
import { downloadCSV } from "@/lib/csv";
import { formatCurrency, todayISO } from "@/lib/format";
import type { ExpenseFilters, SortKey } from "@/lib/types";

const PAGE_SIZE = 25;

export default function ExpensesPage() {
  const { expenses, status } = useExpenses();
  const { openAdd } = useExpenseDialogs();
  const { toast } = useToast();
  const [filters, setFilters] = useState<ExpenseFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortKey>("date-desc");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const deferredFilters = useDeferredValue(filters);

  const results = useMemo(
    () => sortExpenses(filterExpenses(expenses, deferredFilters), sort),
    [expenses, deferredFilters, sort],
  );
  const total = sumAmounts(results);

  function updateFilters(f: ExpenseFilters) {
    setFilters(f);
    setVisible(PAGE_SIZE);
  }

  function handleExport() {
    if (results.length === 0) {
      toast("Nothing to export with the current filters.", { kind: "error" });
      return;
    }
    try {
      downloadCSV(results, `expenses-${todayISO()}.csv`);
      toast(`Exported ${results.length} expense${results.length === 1 ? "" : "s"} to CSV`);
    } catch {
      toast("Export failed. Please try again.", { kind: "error" });
    }
  }

  return (
    <>
      <PageHeader
        title="Expenses"
        subtitle="Search, filter, edit and export your spending."
        actions={
          <>
            <button onClick={handleExport} className="btn-secondary" disabled={status !== "ready" || expenses.length === 0}>
              <DownloadIcon width={18} height={18} /> Export CSV
            </button>
            <button onClick={openAdd} className="btn-primary hidden lg:inline-flex">
              <PlusIcon width={18} height={18} /> Add expense
            </button>
          </>
        }
      />

      {status === "loading" ? (
        <ListSkeleton />
      ) : expenses.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-4">
          <ExpenseFiltersBar filters={filters} onChange={updateFilters} sort={sort} onSortChange={setSort} />

          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1 text-sm">
            <p className="text-slate-500">
              Showing <span className="font-medium text-slate-900">{results.length}</span> of {expenses.length} expenses
            </p>
            <p className="text-slate-500">
              Filtered total <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(total)}</span>
            </p>
          </div>

          <section className="card overflow-hidden">
            {results.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-slate-900">No expenses match these filters</p>
                <p className="mt-1 text-sm text-slate-500">Try a different search term, category or date range.</p>
                <button onClick={() => updateFilters(EMPTY_FILTERS)} className="btn-secondary mt-4">Clear filters</button>
              </div>
            ) : (
              <>
                <ExpenseList expenses={results.slice(0, visible)} />
                {visible < results.length && (
                  <div className="border-t border-slate-100 p-3 text-center">
                    <button onClick={() => setVisible((v) => v + PAGE_SIZE)} className="text-sm font-medium text-brand-600 hover:text-brand-700">
                      Show more ({results.length - visible} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
