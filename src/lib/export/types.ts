import type { Category, Expense } from "@/lib/types";

export type ExportFormatId = "csv" | "json" | "pdf";

export interface ExportOptions {
  format: ExportFormatId;
  /** Inclusive YYYY-MM-DD bounds; empty string means unbounded. */
  from: string;
  to: string;
  categories: Category[];
  /** Base filename without extension. */
  filename: string;
}

export interface ExportSummary {
  count: number;
  total: number;
  average: number;
  firstDate: string | null;
  lastDate: string | null;
  byCategory: { category: Category; count: number; total: number }[];
}

/** Everything a formatter needs to render a document. */
export interface ExportPayload {
  rows: Expense[];
  summary: ExportSummary;
  options: ExportOptions;
  generatedAt: Date;
}

export interface ExportFormat {
  id: ExportFormatId;
  label: string;
  description: string;
  extension: string;
  mimeType: string;
  /** Formatters may be async so heavy dependencies (e.g. PDF) can be loaded on demand. */
  render: (payload: ExportPayload) => Promise<Blob>;
}
