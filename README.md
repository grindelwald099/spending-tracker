# Ledgerly · Expense Tracker

A modern personal expense tracker built with **Next.js 14 (App Router)**, **TypeScript**, **Tailwind CSS** and **Recharts**.
All data is stored in your browser's `localStorage`, so there is no backend or account to set up.

## Features

- **Add, edit and delete expenses** with date, amount, category and description
- **Form validation** (required fields, positive amounts, max 2 decimals, no future dates, length limit) with inline errors
- **Native date picker** and **USD currency formatting**
- **Expense list** with search, category filter, date-range filter (plus quick presets), sorting and a running filtered total
- **Dashboard** with summary cards (total, this month vs last month, daily average, top category) and charts
  (6-month bar chart, category donut, month-to-date cumulative trend) plus recent expenses
- **CSV export** of whatever is currently filtered (Excel-friendly, formula-injection safe)
- **Undo** after delete, toast notifications, loading skeletons, empty states and storage error banners
- **Responsive**: sidebar on desktop, top bar + bottom tab bar and bottom-sheet forms on mobile
- **Sample data** button to explore the app instantly
- Multi-tab sync (changes in one tab appear in others)

## Getting started

Requires **Node.js 18.17+** (Node 20 or 22 recommended).

```bash
npm install
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build
npm start          # http://localhost:3000
```

Quality checks:

```bash
npm run typecheck  # TypeScript
npm run lint       # ESLint (next/core-web-vitals)
npm test           # Vitest unit tests for validation, filtering, totals and CSV
```

## Manual test walkthrough

1. Open the app. The dashboard shows an empty state. Click **Load sample data** (about 150 expenses over 5 months).
2. **Dashboard**: check the four summary cards, the monthly bar chart, the category donut and the cumulative chart. Hover the charts for tooltips.
3. **Add**: click **Add expense**. Submit the empty form to see validation errors. Try `-5`, `1.234` and a future date. Then enter a valid expense and save; a toast confirms it and the dashboard updates.
4. **Expenses page**: search (e.g. `coffee`), pick a category, set a date range or click a preset like **Last month**. The count and filtered total update. Change the sort order.
5. **Edit**: click the pencil icon on a row, change it, and save.
6. **Delete**: click the trash icon, confirm, then click **Undo** in the toast to restore it.
7. **Export**: click **Export CSV**. The downloaded file contains only the currently filtered rows.
8. **Persistence**: refresh the page; everything is still there.
9. **Mobile**: open browser dev tools and switch to a phone viewport. Navigation moves to the bottom bar and the form opens as a bottom sheet.

To reset all data, run `localStorage.removeItem("expense-tracker:v1")` in the browser console and refresh.

## Project structure

```
src/
  app/
    layout.tsx            Root layout and providers
    page.tsx              Dashboard
    expenses/page.tsx     Expense list, filters, export
    globals.css           Tailwind layers and shared component classes
  components/
    ExpensesProvider.tsx  State (useReducer) + localStorage persistence
    ExpenseDialogProvider Add/Edit/Delete modals
    ExpenseForm.tsx       Validated form
    ExpenseFiltersBar.tsx Search, category, date range, sort
    ExpenseList.tsx       List rows with edit/delete
    SummaryCards.tsx      Dashboard stat cards
    Charts.tsx            Recharts visualizations
    ToastProvider.tsx     Notifications with undo actions
  lib/
    types.ts              Expense types and categories
    expenses.ts           Validation, filtering, sorting, aggregation
    csv.ts                CSV generation and download
    format.ts             Currency and date helpers
    sample-data.ts        Demo data generator
```

## Notes

- Amounts are summed in cents to avoid floating-point rounding errors.
- Dates are stored as `YYYY-MM-DD` and parsed as local dates to avoid time-zone shifts.
- Currency is USD; change `src/lib/format.ts` to use another currency or locale.
