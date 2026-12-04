import { CATEGORIES } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ExportFormat } from "../types";

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const pdfFormat: ExportFormat = {
  id: "pdf",
  label: "PDF",
  description: "A formatted report with summary and table. Best for sharing and printing.",
  extension: "pdf",
  mimeType: "application/pdf",
  async render({ rows, summary, options, generatedAt }) {
    // Loaded on demand so the PDF library never weighs down the main bundle.
    const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 40;
    const brand: [number, number, number] = [79, 70, 229];

    // Header band
    doc.setFillColor(...brand);
    doc.rect(0, 0, pageWidth, 70, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Expense Report", margin, 42);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Generated ${generatedAt.toLocaleString("en-US")}`, pageWidth - margin, 42, { align: "right" });

    // Filter description
    const range =
      options.from || options.to
        ? `${options.from ? formatDate(options.from) : "Beginning"} to ${options.to ? formatDate(options.to) : "today"}`
        : "All dates";
    const cats = options.categories.length === CATEGORIES.length ? "All categories" : options.categories.join(", ");
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(10);
    doc.text(`Period: ${range}`, margin, 96);
    doc.text(doc.splitTextToSize(`Categories: ${cats}`, pageWidth - margin * 2), margin, 110);

    // KPI boxes
    const kpis = [
      ["Records", String(summary.count)],
      ["Total spent", formatCurrency(summary.total)],
      ["Average", formatCurrency(summary.average)],
    ];
    const boxW = (pageWidth - margin * 2 - 20) / 3;
    kpis.forEach(([label, value], i) => {
      const x = margin + i * (boxW + 10);
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(x, 128, boxW, 52, 6, 6, "FD");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(label, x + 12, 146);
      doc.setFontSize(15);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(value, x + 12, 168);
      doc.setFont("helvetica", "normal");
    });

    // Category breakdown
    autoTable(doc, {
      startY: 200,
      margin: { left: margin, right: margin },
      head: [["Category", "Records", "Total", "Share"]],
      body: summary.byCategory.map((c) => [
        c.category,
        String(c.count),
        formatCurrency(c.total),
        summary.total ? `${((c.total / summary.total) * 100).toFixed(1)}%` : "0%",
      ]),
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 5, lineColor: [226, 232, 240] },
      headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: "bold" },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 0) {
          const cat = summary.byCategory[data.row.index]?.category;
          if (cat) {
            doc.setFillColor(...hexToRgb(CATEGORY_META[cat].color));
            doc.rect(data.cell.x, data.cell.y, 3, data.cell.height, "F");
          }
        }
      },
    });

    // Detail table
    const afterSummary = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
    autoTable(doc, {
      startY: afterSummary + 24,
      margin: { left: margin, right: margin, bottom: 50 },
      head: [["Date", "Category", "Amount", "Description"]],
      body: rows.map((r) => [formatDate(r.date), r.category, formatCurrency(r.amount), r.description]),
      foot: [["", "Total", formatCurrency(summary.total), `${summary.count} records`]],
      showFoot: "lastPage",
      theme: "striped",
      styles: { fontSize: 9, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: brand, textColor: 255, fontStyle: "bold" },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 90 }, 2: { halign: "right", cellWidth: 75 } },
    });

    // Page footers
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      const y = doc.internal.pageSize.getHeight() - 24;
      doc.text("Ledgerly · Expense Tracker", margin, y);
      doc.text(`Page ${i} of ${pages}`, pageWidth - margin, y, { align: "right" });
    }

    return doc.output("blob");
  },
};
