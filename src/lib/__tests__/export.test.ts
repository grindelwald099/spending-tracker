import { describe, expect, it } from "vitest";
import { buildExpense } from "../expenses";
import { CATEGORIES, type Expense } from "../types";
import { EXPORT_FORMATS, buildExport, sanitizeFilename, selectExportRows, summarize, validateExportOptions, type ExportOptions } from "../export";

const make = (date: string, amount: number, category: Expense["category"], description: string) =>
  buildExpense({ date, amount, category, description });

const data = [
  make("2024-03-02", 12.1, "Food", "Lunch"),
  make("2024-01-15", 80, "Bills", "Electricity"),
  make("2024-02-20", 30.2, "Food", 'Dinner, "fancy"'),
  make("2024-02-25", 5, "Other", "=HYPERLINK(evil)"),
];

const opts = (o: Partial<ExportOptions> = {}): ExportOptions => ({
  format: "csv",
  from: "",
  to: "",
  categories: [...CATEGORIES],
  filename: "report",
  ...o,
});

const text = (b: Blob) => b.text();

describe("selectExportRows", () => {
  it("filters by category and inclusive date range, oldest first", () => {
    const rows = selectExportRows(data, opts({ categories: ["Food", "Other"], from: "2024-02-20", to: "2024-02-25" }));
    expect(rows.map((r) => r.description)).toEqual(['Dinner, "fancy"', "=HYPERLINK(evil)"]);
  });
  it("returns nothing when no categories are selected", () => {
    expect(selectExportRows(data, opts({ categories: [] }))).toEqual([]);
  });
});

describe("summarize", () => {
  it("computes totals, averages, span and per-category breakdown in cents", () => {
    const s = summarize(selectExportRows(data, opts()));
    expect(s).toMatchObject({ count: 4, total: 127.3, average: 31.83, firstDate: "2024-01-15", lastDate: "2024-03-02" });
    expect(s.byCategory[0]).toEqual({ category: "Bills", count: 1, total: 80 });
    expect(s.byCategory.find((c) => c.category === "Food")).toEqual({ category: "Food", count: 2, total: 42.3 });
  });
});

describe("validation and filenames", () => {
  it("strips characters that are illegal in filenames", () => {
    expect(sanitizeFilename('  my/report:"Q1"?  ')).toBe("myreportQ1");
    expect(sanitizeFilename("...")).toBe("");
  });
  it("reports problems with options", () => {
    expect(validateExportOptions(opts())).toEqual([]);
    expect(validateExportOptions(opts({ categories: [], from: "2024-02-01", to: "2024-01-01", filename: "///" }))).toHaveLength(3);
  });
});

describe("formats", () => {
  it("CSV has the right columns, escaping and formula guard", async () => {
    const { blob, filename, count } = await buildExport(data, opts());
    const lines = (await text(blob)).replace(/^\uFEFF/, "").split("\r\n");
    expect(filename).toBe("report.csv");
    expect(count).toBe(4);
    expect(lines[0]).toBe("Date,Category,Amount,Description");
    expect(lines[1]).toBe("2024-01-15,Bills,80.00,Electricity");
    expect(lines[2]).toBe('2024-02-20,Food,30.20,"Dinner, ""fancy"""');
    expect(lines[3]).toBe("2024-02-25,Other,5.00,'=HYPERLINK(evil)");
  });

  it("JSON includes metadata, filters, summary and rows", async () => {
    const { blob, filename } = await buildExport(data, opts({ format: "json", categories: ["Food"], from: "2024-02-01" }));
    const doc = JSON.parse(await text(blob));
    expect(filename).toBe("report.json");
    expect(doc.meta.filters).toEqual({ from: "2024-02-01", to: null, categories: ["Food"] });
    expect(doc.summary.count).toBe(2);
    expect(doc.expenses.map((e: { amount: number }) => e.amount)).toEqual([30.2, 12.1]);
  });

  it("PDF produces a valid PDF document", async () => {
    const { blob, filename } = await buildExport(data, opts({ format: "pdf" }));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(filename).toBe("report.pdf");
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(blob.size).toBeGreaterThan(2000);
  });

  it("refuses to export an empty selection", async () => {
    await expect(buildExport(data, opts({ categories: [] }))).rejects.toThrow(/no expenses/i);
  });

  it("every registered format has a unique extension", () => {
    const exts = Object.values(EXPORT_FORMATS).map((f) => f.extension);
    expect(new Set(exts).size).toBe(exts.length);
  });
});
