"use client";

import Link from "next/link";
import { useState } from "react";
import { useExpenses } from "@/components/ExpensesProvider";
import { useExpenseDialogs } from "@/components/ExpenseDialogProvider";
import { PageHeader } from "@/components/PageHeader";
import { SummaryCards } from "@/components/SummaryCards";
import { CategoryDonut, DailyTrendChart, MonthlyBarChart } from "@/components/Charts";
import { ExpenseList } from "@/components/ExpenseList";
import { EmptyState } from "@/components/EmptyState";
import { DashboardSkeleton } from "@/components/Skeletons";
import { DownloadIcon, PlusIcon } from "@/components/icons";
import { ExportDrawer } from "@/components/export/ExportDrawer";
import { defaultExportOptions } from "@/components/export/useExportOptions";
import { sortExpenses } from "@/lib/expenses";
import { toISODate } from "@/lib/format";

export default function DashboardPage() {
  const { expenses, status } = useExpenses();
  const { openAdd } = useExpenseDialogs();
  const [exportOpen, setExportOpen] = useState(false);

  const thisMonth = toISODate(new Date()).slice(0, 7);
  const monthExpenses = expenses.filter((e) => e.date.startsWith(thisMonth));
  const recent = sortExpenses(expenses, "date-desc").slice(0, 6);
  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  })();

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={status === "ready" ? `${greeting}. Here's how your spending looks.` : "Loading your data…"}
        actions={
          <>
            <button onClick={() => setExportOpen(true)} className="btn-secondary" disabled={status !== "ready" || expenses.length === 0}>
              <DownloadIcon width={18} height={18} /> Export data
            </button>
            <button onClick={openAdd} className="btn-primary hidden lg:inline-flex">
              <PlusIcon width={18} height={18} /> Add expense
            </button>
          </>
        }
      />
      <ExportDrawer open={exportOpen} onClose={() => setExportOpen(false)} expenses={expenses} initialOptions={defaultExportOptions()} />

      {status === "loading" ? (
        <DashboardSkeleton />
      ) : expenses.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-6">
          <SummaryCards expenses={expenses} />
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <MonthlyBarChart expenses={expenses} />
            </div>
            <CategoryDonut
              expenses={monthExpenses.length ? monthExpenses : expenses}
              title="By category"
              subtitle={monthExpenses.length ? "This month" : "All time"}
            />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <DailyTrendChart expenses={expenses} />
            </div>
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between px-5 pt-5">
                <h2 className="text-base font-semibold text-slate-900">Recent expenses</h2>
                <Link href="/expenses" className="text-sm font-medium text-brand-600 hover:text-brand-700">View all</Link>
              </div>
              <div className="mt-2">
                <ExpenseList expenses={recent} compact />
              </div>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
