import { CATEGORIES, type Category, type Expense, type ExpenseFilters, type ExpenseInput, type SortKey } from "./types";
import { monthKey, toISODate } from "./format";

export interface ValidationErrors {
  date?: string;
  amount?: string;
  category?: string;
  description?: string;
}

export const MAX_AMOUNT = 1_000_000;
export const MAX_DESCRIPTION = 120;

export function validateExpense(input: {
  date: string;
  amount: string;
  category: string;
  description: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};

  if (!input.date) {
    errors.date = "Please choose a date.";
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) {
    errors.date = "Enter a valid date.";
  } else {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (input.date > toISODate(tomorrow)) errors.date = "Date can't be in the future.";
    else if (input.date < "1900-01-01") errors.date = "Date is too far in the past.";
  }

  const trimmedAmount = input.amount.trim();
  const amount = Number(trimmedAmount);
  if (!trimmedAmount) {
    errors.amount = "Amount is required.";
  } else if (!Number.isFinite(amount)) {
    errors.amount = "Amount must be a number.";
  } else if (amount <= 0) {
    errors.amount = "Amount must be greater than zero.";
  } else if (amount > MAX_AMOUNT) {
    errors.amount = "Amount is too large.";
  } else if (!/^\d+(\.\d{1,2})?$/.test(trimmedAmount)) {
    errors.amount = "Use at most two decimal places.";
  }

  if (!CATEGORIES.includes(input.category as Category)) {
    errors.category = "Please choose a category.";
  }

  const description = input.description.trim();
  if (!description) {
    errors.description = "Add a short description.";
  } else if (description.length > MAX_DESCRIPTION) {
    errors.description = `Keep it under ${MAX_DESCRIPTION} characters.`;
  }

  return errors;
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function buildExpense(input: ExpenseInput): Expense {
  const now = new Date().toISOString();
  return { id: createId(), ...input, description: input.description.trim(), createdAt: now, updatedAt: now };
}

export function isExpense(value: unknown): value is Expense {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.date === "string" &&
    typeof v.amount === "number" &&
    Number.isFinite(v.amount) &&
    typeof v.category === "string" &&
    CATEGORIES.includes(v.category as Category) &&
    typeof v.description === "string"
  );
}

export function filterExpenses(expenses: Expense[], filters: ExpenseFilters): Expense[] {
  const q = filters.search.trim().toLowerCase();
  return expenses.filter((e) => {
    if (filters.category !== "All" && e.category !== filters.category) return false;
    if (filters.from && e.date < filters.from) return false;
    if (filters.to && e.date > filters.to) return false;
    if (q && !e.description.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function sortExpenses(expenses: Expense[], sort: SortKey): Expense[] {
  const copy = [...expenses];
  copy.sort((a, b) => {
    switch (sort) {
      case "date-asc":
        return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
      case "amount-desc":
        return b.amount - a.amount;
      case "amount-asc":
        return a.amount - b.amount;
      case "date-desc":
      default:
        return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
    }
  });
  return copy;
}

export function sumAmounts(expenses: Expense[]): number {
  // Sum in cents to avoid floating point drift.
  return expenses.reduce((acc, e) => acc + Math.round(e.amount * 100), 0) / 100;
}

export function totalsByCategory(expenses: Expense[]): { category: Category; total: number; count: number }[] {
  const map = new Map<Category, { total: number; count: number }>();
  for (const c of CATEGORIES) map.set(c, { total: 0, count: 0 });
  for (const e of expenses) {
    const entry = map.get(e.category)!;
    entry.total += Math.round(e.amount * 100);
    entry.count += 1;
  }
  return CATEGORIES.map((category) => {
    const { total, count } = map.get(category)!;
    return { category, total: total / 100, count };
  }).sort((a, b) => b.total - a.total);
}

/** Totals for the last `months` calendar months, oldest first, including empty months. */
export function totalsByMonth(expenses: Expense[], months = 6, now = new Date()): { month: string; total: number }[] {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(toISODate(d).slice(0, 7));
  }
  const map = new Map(keys.map((k) => [k, 0]));
  for (const e of expenses) {
    const k = monthKey(e.date);
    if (map.has(k)) map.set(k, map.get(k)! + Math.round(e.amount * 100));
  }
  return keys.map((month) => ({ month, total: map.get(month)! / 100 }));
}

/** Daily totals for the current month, for a trend line. */
export function dailyTotalsThisMonth(expenses: Expense[], now = new Date()): { day: number; total: number; cumulative: number }[] {
  const prefix = toISODate(now).slice(0, 7);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const today = now.getDate();
  const perDay = new Array<number>(daysInMonth + 1).fill(0);
  for (const e of expenses) {
    if (e.date.startsWith(prefix)) perDay[Number(e.date.slice(8, 10))] += Math.round(e.amount * 100);
  }
  const result: { day: number; total: number; cumulative: number }[] = [];
  let running = 0;
  for (let d = 1; d <= today; d++) {
    running += perDay[d];
    result.push({ day: d, total: perDay[d] / 100, cumulative: running / 100 });
  }
  return result;
}
