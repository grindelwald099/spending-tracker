"use client";

import { useMemo } from "react";
import type { Expense } from "@/lib/types";
import { addMonths, monthKeyOf, monthLabel, TEMPLATES } from "@/lib/cloud/templates";
import type { TemplateId, TemplateParams } from "@/lib/cloud/types";

/** Months (newest first) from the latest expense back to the earliest, plus the current month. */
export function useMonthOptions(expenses: Expense[]): string[] {
  return useMemo(() => {
    const now = monthKeyOf(new Date());
    const earliest = expenses.reduce((m, e) => (e.date.slice(0, 7) < m ? e.date.slice(0, 7) : m), now);
    const out: string[] = [];
    for (let k = now; k >= earliest && out.length < 36; k = addMonths(k, -1)) out.push(k);
    return out;
  }, [expenses]);
}

export function useYearOptions(expenses: Expense[]): number[] {
  return useMemo(() => {
    const y = new Date().getFullYear();
    const years = new Set([y, ...expenses.map((e) => Number(e.date.slice(0, 4)))]);
    return Array.from(years).sort((a, b) => b - a);
  }, [expenses]);
}

/** Year or month picker for templates that take a period. */
export function PeriodPicker({
  templateId,
  params,
  onChange,
  expenses,
  id,
  className = "field",
}: {
  templateId: TemplateId;
  params: TemplateParams;
  onChange: (p: TemplateParams) => void;
  expenses: Expense[];
  id?: string;
  className?: string;
}) {
  const months = useMonthOptions(expenses);
  const years = useYearOptions(expenses);
  const kind = TEMPLATES[templateId].param;
  if (kind === "month")
    return (
      <select id={id} aria-label="Month" className={className} value={params.month} onChange={(e) => onChange({ month: e.target.value })}>
        {months.map((m) => (
          <option key={m} value={m}>
            {monthLabel(m)}
          </option>
        ))}
      </select>
    );
  if (kind === "year")
    return (
      <select id={id} aria-label="Year" className={className} value={params.year} onChange={(e) => onChange({ year: Number(e.target.value) })}>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    );
  return null;
}
