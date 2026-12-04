"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Expense } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { dailyTotalsThisMonth, totalsByCategory, totalsByMonth } from "@/lib/expenses";
import { formatCompactCurrency, formatCurrency, formatMonthKey } from "@/lib/format";

const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #e2e8f0",
  boxShadow: "0 4px 12px rgb(15 23 42 / 0.08)",
  fontSize: 13,
};

export function MonthlyBarChart({ expenses }: { expenses: Expense[] }) {
  const data = totalsByMonth(expenses, 6).map((d) => ({ ...d, label: formatMonthKey(d.month) }));
  return (
    <ChartCard title="Monthly spending" subtitle="Last 6 months">
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#f1f5f9" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} tickFormatter={formatCompactCurrency} width={56} />
          <Tooltip cursor={{ fill: "#eef2ff" }} contentStyle={tooltipStyle} formatter={(v: number) => [formatCurrency(v), "Spent"]} />
          <Bar dataKey="total" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function CategoryDonut({ expenses, title, subtitle }: { expenses: Expense[]; title: string; subtitle: string }) {
  const data = totalsByCategory(expenses).filter((d) => d.total > 0);
  const total = data.reduce((a, d) => a + d.total, 0);
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? (
        <p className="flex h-[260px] items-center justify-center text-sm text-slate-400">No spending in this period.</p>
      ) : (
        <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col">
          <div className="relative h-[180px] w-[180px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="total" nameKey="category" innerRadius={58} outerRadius={84} paddingAngle={2} stroke="none">
                  {data.map((d) => (
                    <Cell key={d.category} fill={CATEGORY_META[d.category].color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number, name: string) => [formatCurrency(v), name]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs text-slate-500">Total</span>
              <span className="text-sm font-semibold text-slate-900">{formatCompactCurrency(total)}</span>
            </div>
          </div>
          <ul className="w-full space-y-2.5">
            {data.map((d) => {
              const pct = (d.total / total) * 100;
              return (
                <li key={d.category}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CATEGORY_META[d.category].color }} />
                      {d.category}
                    </span>
                    <span className="font-medium tabular-nums text-slate-900">{formatCurrency(d.total)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: CATEGORY_META[d.category].color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}

export function DailyTrendChart({ expenses }: { expenses: Expense[] }) {
  const data = dailyTotalsThisMonth(expenses);
  const monthName = new Date().toLocaleDateString("en-US", { month: "long" });
  return (
    <ChartCard title="Cumulative spending" subtitle={`${monthName}, day by day`}>
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#f1f5f9" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 12 }} tickFormatter={formatCompactCurrency} width={56} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelFormatter={(d) => `${monthName} ${d}`}
            formatter={(v: number, key: string) => [formatCurrency(v), key === "cumulative" ? "Month to date" : "That day"]}
          />
          <Area type="monotone" dataKey="cumulative" stroke="#4f46e5" strokeWidth={2} fill="url(#trendFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}
