import type { ReactNode } from "react";
import type { Expense } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { sumAmounts, totalsByCategory } from "@/lib/expenses";
import { formatCurrency, toISODate } from "@/lib/format";
import { CalendarIcon, TagIcon, TrendIcon, WalletIcon } from "./icons";

export function SummaryCards({ expenses }: { expenses: Expense[] }) {
  const now = new Date();
  const thisMonth = toISODate(now).slice(0, 7);
  const lastMonth = toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7);

  const total = sumAmounts(expenses);
  const thisMonthExpenses = expenses.filter((e) => e.date.startsWith(thisMonth));
  const monthTotal = sumAmounts(thisMonthExpenses);
  const lastMonthTotal = sumAmounts(expenses.filter((e) => e.date.startsWith(lastMonth)));
  const change = lastMonthTotal > 0 ? ((monthTotal - lastMonthTotal) / lastMonthTotal) * 100 : null;
  const dailyAvg = monthTotal / now.getDate();
  const top = totalsByCategory(thisMonthExpenses.length ? thisMonthExpenses : expenses)[0];
  const topLabel = thisMonthExpenses.length ? "this month" : "all time";

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card
        label="Total spending"
        value={formatCurrency(total)}
        icon={<WalletIcon />}
        tone="bg-brand-50 text-brand-600"
        footer={`${expenses.length} expense${expenses.length === 1 ? "" : "s"} recorded`}
      />
      <Card
        label="This month"
        value={formatCurrency(monthTotal)}
        icon={<CalendarIcon />}
        tone="bg-sky-50 text-sky-600"
        footer={
          change === null ? (
            "No spending last month to compare"
          ) : (
            <span>
              <span className={change > 0 ? "font-medium text-rose-600" : "font-medium text-emerald-600"}>
                {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%
              </span>{" "}
              vs last month ({formatCurrency(lastMonthTotal)})
            </span>
          )
        }
      />
      <Card
        label="Daily average"
        value={formatCurrency(dailyAvg)}
        icon={<TrendIcon />}
        tone="bg-emerald-50 text-emerald-600"
        footer={`Across ${now.getDate()} day${now.getDate() === 1 ? "" : "s"} this month`}
      />
      <Card
        label="Top category"
        value={top && top.total > 0 ? `${CATEGORY_META[top.category].icon} ${top.category}` : "—"}
        icon={<TagIcon />}
        tone="bg-amber-50 text-amber-600"
        footer={top && top.total > 0 ? `${formatCurrency(top.total)} ${topLabel}` : "No spending yet"}
      />
    </div>
  );
}

function Card({ label, value, icon, tone, footer }: { label: string; value: string; icon: ReactNode; tone: string; footer: ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
      </div>
      <p className="mt-3 truncate text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{footer}</p>
    </div>
  );
}
