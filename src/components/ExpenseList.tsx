"use client";

import type { Expense } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { formatCurrency, formatDate } from "@/lib/format";
import { EditIcon, TrashIcon } from "./icons";
import { useExpenseDialogs } from "./ExpenseDialogProvider";

export function CategoryBadge({ category }: { category: Expense["category"] }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${CATEGORY_META[category].badge}`}>
      {category}
    </span>
  );
}

export function ExpenseList({ expenses, compact = false }: { expenses: Expense[]; compact?: boolean }) {
  const { openEdit, confirmDelete } = useExpenseDialogs();

  return (
    <ul className="divide-y divide-slate-100">
      {expenses.map((e) => (
        <li key={e.id} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-slate-50/80 sm:gap-4 sm:px-5">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
            style={{ backgroundColor: `${CATEGORY_META[e.category].color}1a` }}
            aria-hidden
          >
            {CATEGORY_META[e.category].icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{e.description}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span>{formatDate(e.date)}</span>
              {!compact && <CategoryBadge category={e.category} />}
              {compact && <span className="whitespace-nowrap">· {e.category}</span>}
            </div>
          </div>
          <p className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{formatCurrency(e.amount)}</p>
          {!compact && (
            <div className="flex shrink-0 gap-1">
              <button
                onClick={() => openEdit(e)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-600"
                aria-label={`Edit ${e.description}`}
              >
                <EditIcon width={18} height={18} />
              </button>
              <button
                onClick={() => confirmDelete(e)}
                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Delete ${e.description}`}
              >
                <TrashIcon width={18} height={18} />
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
