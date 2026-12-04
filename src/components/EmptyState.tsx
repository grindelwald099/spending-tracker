"use client";

import { generateSampleExpenses } from "@/lib/sample-data";
import { PlusIcon, SparkIcon, WalletIcon } from "./icons";
import { useExpenseDialogs } from "./ExpenseDialogProvider";
import { useExpenses } from "./ExpensesProvider";
import { useToast } from "./ToastProvider";

export function EmptyState() {
  const { openAdd } = useExpenseDialogs();
  const { addMany } = useExpenses();
  const { toast } = useToast();

  return (
    <div className="card flex flex-col items-center px-6 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <WalletIcon width={28} height={28} />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">No expenses yet</h2>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        Add your first expense to start seeing where your money goes, or load sample data to explore the app.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <button onClick={openAdd} className="btn-primary">
          <PlusIcon width={18} height={18} /> Add your first expense
        </button>
        <button
          onClick={() => {
            const samples = generateSampleExpenses();
            addMany(samples);
            toast(`Loaded ${samples.length} sample expenses`);
          }}
          className="btn-secondary"
        >
          <SparkIcon width={18} height={18} /> Load sample data
        </button>
      </div>
    </div>
  );
}
