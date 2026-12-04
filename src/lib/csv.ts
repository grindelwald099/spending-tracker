import type { Expense } from "./types";

function escapeCell(value: string | number): string {
  let s = String(value);
  // Guard against CSV/formula injection when opened in spreadsheet apps.
  if (/^[=+\-@\t\r]/.test(s) && typeof value === "string") s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function expensesToCSV(expenses: Expense[]): string {
  const header = ["Date", "Category", "Description", "Amount"];
  const rows = expenses.map((e) => [e.date, e.category, e.description, e.amount.toFixed(2)]);
  return [header, ...rows].map((r) => r.map(escapeCell).join(",")).join("\r\n");
}

export function downloadCSV(expenses: Expense[], filename: string): void {
  const csv = expensesToCSV(expenses);
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
