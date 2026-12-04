import type { Category, ExpenseInput } from "./types";
import { toISODate } from "./format";

const SAMPLES: { category: Category; description: string; min: number; max: number }[] = [
  { category: "Food", description: "Groceries", min: 40, max: 140 },
  { category: "Food", description: "Lunch with team", min: 12, max: 35 },
  { category: "Food", description: "Coffee", min: 3, max: 7 },
  { category: "Transportation", description: "Gas", min: 30, max: 70 },
  { category: "Transportation", description: "Ride share", min: 9, max: 28 },
  { category: "Entertainment", description: "Movie tickets", min: 18, max: 40 },
  { category: "Entertainment", description: "Streaming subscription", min: 10, max: 18 },
  { category: "Shopping", description: "New shoes", min: 60, max: 150 },
  { category: "Shopping", description: "Household supplies", min: 15, max: 60 },
  { category: "Bills", description: "Electricity bill", min: 70, max: 130 },
  { category: "Bills", description: "Internet", min: 55, max: 80 },
  { category: "Other", description: "Gift for friend", min: 20, max: 80 },
];

/** Generates ~5 months of realistic-looking demo expenses. */
export function generateSampleExpenses(now = new Date()): ExpenseInput[] {
  const out: ExpenseInput[] = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let daysAgo = 150; daysAgo >= 0; daysAgo--) {
    const count = rand() < 0.55 ? 1 : rand() < 0.5 ? 0 : 2;
    for (let i = 0; i < count; i++) {
      const s = SAMPLES[Math.floor(rand() * SAMPLES.length)];
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
      const amount = Math.round((s.min + rand() * (s.max - s.min)) * 100) / 100;
      out.push({ date: toISODate(d), amount, category: s.category, description: s.description });
    }
  }
  return out;
}
