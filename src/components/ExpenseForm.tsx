"use client";

import { useState, type FormEvent } from "react";
import { CATEGORIES, type Category, type Expense, type ExpenseInput } from "@/lib/types";
import { CATEGORY_META } from "@/lib/categories";
import { MAX_DESCRIPTION, validateExpense, type ValidationErrors } from "@/lib/expenses";
import { todayISO } from "@/lib/format";

interface ExpenseFormProps {
  initial?: Expense;
  onSubmit: (input: ExpenseInput) => void | Promise<void>;
  onCancel: () => void;
}

type Fields = { date: string; amount: string; category: string; description: string };

export function ExpenseForm({ initial, onSubmit, onCancel }: ExpenseFormProps) {
  const [fields, setFields] = useState<Fields>({
    date: initial?.date ?? todayISO(),
    amount: initial ? initial.amount.toFixed(2) : "",
    category: initial?.category ?? "",
    description: initial?.description ?? "",
  });
  const [touched, setTouched] = useState<Partial<Record<keyof Fields, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const errors: ValidationErrors = validateExpense(fields);
  const showError = (k: keyof Fields) => (touched[k] ? errors[k] : undefined);

  const set = (k: keyof Fields, v: string) => setFields((f) => ({ ...f, [k]: v }));
  const blur = (k: keyof Fields) => setTouched((t) => ({ ...t, [k]: true }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched({ date: true, amount: true, category: true, description: true });
    if (Object.keys(errors).length > 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit({
        date: fields.date,
        amount: Math.round(Number(fields.amount) * 100) / 100,
        category: fields.category as Category,
        description: fields.description.trim(),
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  const inputClass = (err?: string) =>
    `block w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      err ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100" : "border-slate-200 focus:border-brand-500 focus:ring-brand-100"
    }`;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="amount" className="mb-1.5 block text-sm font-medium text-slate-700">Amount</label>
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-slate-400">$</span>
            <input
              id="amount"
              inputMode="decimal"
              placeholder="0.00"
              value={fields.amount}
              onChange={(e) => set("amount", e.target.value.replace(/[^0-9.]/g, ""))}
              onBlur={() => blur("amount")}
              aria-invalid={!!showError("amount")}
              aria-describedby="amount-error"
              className={`${inputClass(showError("amount"))} pl-7`}
            />
          </div>
          <FieldError id="amount-error" message={showError("amount")} />
        </div>
        <div>
          <label htmlFor="date" className="mb-1.5 block text-sm font-medium text-slate-700">Date</label>
          <input
            id="date"
            type="date"
            value={fields.date}
            max={todayISO()}
            onChange={(e) => set("date", e.target.value)}
            onBlur={() => blur("date")}
            aria-invalid={!!showError("date")}
            aria-describedby="date-error"
            className={inputClass(showError("date"))}
          />
          <FieldError id="date-error" message={showError("date")} />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1.5 block text-sm font-medium text-slate-700">Category</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATEGORIES.map((c) => {
            const selected = fields.category === c;
            return (
              <button
                type="button"
                key={c}
                onClick={() => {
                  set("category", c);
                  blur("category");
                }}
                aria-pressed={selected}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${
                  selected
                    ? "border-brand-500 bg-brand-50 font-medium text-brand-700 ring-2 ring-brand-100"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span aria-hidden>{CATEGORY_META[c].icon}</span>
                {c}
              </button>
            );
          })}
        </div>
        <FieldError id="category-error" message={showError("category")} />
      </fieldset>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="description" className="block text-sm font-medium text-slate-700">Description</label>
          <span className={`text-xs ${fields.description.length > MAX_DESCRIPTION ? "text-rose-600" : "text-slate-400"}`}>
            {fields.description.length}/{MAX_DESCRIPTION}
          </span>
        </div>
        <input
          id="description"
          placeholder="e.g. Groceries at Trader Joe's"
          value={fields.description}
          onChange={(e) => set("description", e.target.value)}
          onBlur={() => blur("description")}
          aria-invalid={!!showError("description")}
          aria-describedby="description-error"
          className={inputClass(showError("description"))}
        />
        <FieldError id="description-error" message={showError("description")} />
      </div>

      {submitError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{submitError}</p>}

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        <button type="submit" disabled={submitting} className="btn-primary min-w-[130px]">
          {submitting ? <Spinner /> : initial ? "Save changes" : "Add expense"}
        </button>
      </div>
    </form>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <p id={id} className={`mt-1 text-xs text-rose-600 ${message ? "" : "hidden"}`} role={message ? "alert" : undefined}>
      {message}
    </p>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-label="Loading">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
