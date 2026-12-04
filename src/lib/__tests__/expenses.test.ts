import { describe, expect, it } from "vitest";
import { filterExpenses, sortExpenses, sumAmounts, totalsByCategory, totalsByMonth, validateExpense, buildExpense } from "../expenses";
import { expensesToCSV } from "../csv";
import type { Expense } from "../types";

const valid = { date: "2024-03-10", amount: "12.50", category: "Food", description: "Lunch" };

const make = (date: string, amount: number, category: Expense["category"], description: string) =>
  buildExpense({ date, amount, category, description });

describe("validateExpense", () => {
  it("accepts a valid expense", () => {
    expect(validateExpense(valid)).toEqual({});
  });
  it("rejects missing and bad values", () => {
    const errors = validateExpense({ date: "", amount: "-3", category: "Rent", description: "  " });
    expect(Object.keys(errors).sort()).toEqual(["amount", "category", "date", "description"]);
  });
  it("rejects more than two decimals and future dates", () => {
    expect(validateExpense({ ...valid, amount: "1.234" }).amount).toBeDefined();
    expect(validateExpense({ ...valid, date: "2999-01-01" }).date).toBeDefined();
  });
});

describe("filtering, sorting and totals", () => {
  const list = [
    make("2024-01-05", 10.1, "Food", "Coffee beans"),
    make("2024-02-10", 20.2, "Bills", "Electricity"),
    make("2024-02-15", 30.3, "Food", "Groceries"),
  ];

  it("filters by category, date range and search", () => {
    expect(filterExpenses(list, { search: "", category: "Food", from: "", to: "" })).toHaveLength(2);
    expect(filterExpenses(list, { search: "", category: "All", from: "2024-02-01", to: "2024-02-12" })).toHaveLength(1);
    expect(filterExpenses(list, { search: "groc", category: "All", from: "", to: "" })[0].description).toBe("Groceries");
  });

  it("sorts by amount and date", () => {
    expect(sortExpenses(list, "amount-desc")[0].amount).toBe(30.3);
    expect(sortExpenses(list, "date-asc")[0].date).toBe("2024-01-05");
  });

  it("sums without floating point drift", () => {
    expect(sumAmounts(list)).toBe(60.6);
    expect(totalsByCategory(list)[0]).toMatchObject({ category: "Food", total: 40.4, count: 2 });
  });

  it("buckets months including empty ones", () => {
    const months = totalsByMonth(list, 3, new Date(2024, 2, 20));
    expect(months).toEqual([
      { month: "2024-01", total: 10.1 },
      { month: "2024-02", total: 50.5 },
      { month: "2024-03", total: 0 },
    ]);
  });
});

describe("CSV export", () => {
  it("escapes quotes, commas and formula prefixes", () => {
    const csv = expensesToCSV([make("2024-01-01", 5, "Other", 'Say "hi", ok'), make("2024-01-02", 1, "Other", "=SUM(A1)")]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("Date,Category,Amount,Description");
    expect(lines[1]).toBe('2024-01-01,Other,5.00,"Say ""hi"", ok"');
    expect(lines[2]).toBe("2024-01-02,Other,1.00,'=SUM(A1)");
  });
});
