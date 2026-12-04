import type { ExportFormat } from "../types";

const COLUMNS = ["Date", "Category", "Amount", "Description"] as const;

export function csvCell(value: string): string {
  let s = value;
  // Neutralise spreadsheet formulas (CSV injection).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvFormat: ExportFormat = {
  id: "csv",
  label: "CSV",
  description: "Spreadsheet-ready. Opens in Excel, Numbers and Google Sheets.",
  extension: "csv",
  mimeType: "text/csv;charset=utf-8",
  async render({ rows }) {
    const lines = [COLUMNS.join(",")];
    for (const r of rows) lines.push([r.date, r.category, r.amount.toFixed(2), csvCell(r.description)].join(","));
    // BOM so Excel detects UTF-8.
    return new Blob(["\uFEFF" + lines.join("\r\n")], { type: this.mimeType });
  },
};
