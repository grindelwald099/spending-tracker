import type { ExportFormat } from "../types";

export const jsonFormat: ExportFormat = {
  id: "json",
  label: "JSON",
  description: "Structured data with metadata. Ideal for backups and developers.",
  extension: "json",
  mimeType: "application/json",
  async render({ rows, summary, options, generatedAt }) {
    const doc = {
      meta: {
        app: "Ledgerly",
        schemaVersion: 1,
        generatedAt: generatedAt.toISOString(),
        currency: "USD",
        filters: {
          from: options.from || null,
          to: options.to || null,
          categories: options.categories,
        },
      },
      summary,
      expenses: rows.map((r) => ({
        id: r.id,
        date: r.date,
        category: r.category,
        amount: r.amount,
        description: r.description,
      })),
    };
    return new Blob([JSON.stringify(doc, null, 2)], { type: this.mimeType });
  },
};
