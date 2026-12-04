import type { Expense } from "@/lib/types";
import { csvFormat } from "./formats/csv";
import { jsonFormat } from "./formats/json";
import { pdfFormat } from "./formats/pdf";
import { sanitizeFilename, selectExportRows, summarize } from "./select";
import type { ExportFormat, ExportFormatId, ExportOptions } from "./types";

export * from "./types";
export { sanitizeFilename, selectExportRows, summarize, validateExportOptions } from "./select";

/** Registry of available formats. Add a new format by adding an entry here. */
export const EXPORT_FORMATS: Record<ExportFormatId, ExportFormat> = {
  csv: csvFormat,
  json: jsonFormat,
  pdf: pdfFormat,
};

export interface ExportResult {
  filename: string;
  blob: Blob;
  count: number;
}

export async function buildExport(expenses: Expense[], options: ExportOptions, now = new Date()): Promise<ExportResult> {
  const format = EXPORT_FORMATS[options.format];
  const rows = selectExportRows(expenses, options);
  if (rows.length === 0) throw new Error("There are no expenses that match these options.");
  const blob = await format.render({ rows, summary: summarize(rows), options, generatedAt: now });
  const base = sanitizeFilename(options.filename) || "expenses";
  return { filename: `${base}.${format.extension}`, blob, count: rows.length };
}

/** Triggers a browser download for a blob using a temporary object URL. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
