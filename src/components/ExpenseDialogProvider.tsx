"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { Expense, ExpenseInput } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { Modal } from "./Modal";
import { ExpenseForm } from "./ExpenseForm";
import { useExpenses } from "./ExpensesProvider";
import { useToast } from "./ToastProvider";

interface DialogContextValue {
  openAdd: () => void;
  openEdit: (expense: Expense) => void;
  confirmDelete: (expense: Expense) => void;
}

const DialogContext = createContext<DialogContextValue | null>(null);

type DialogState = { mode: "closed" } | { mode: "add" } | { mode: "edit"; expense: Expense } | { mode: "delete"; expense: Expense };

export function ExpenseDialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DialogState>({ mode: "closed" });
  const { addExpense, updateExpense, deleteExpense, restoreExpense } = useExpenses();
  const { toast } = useToast();

  const close = useCallback(() => setState({ mode: "closed" }), []);
  const openAdd = useCallback(() => setState({ mode: "add" }), []);
  const openEdit = useCallback((expense: Expense) => setState({ mode: "edit", expense }), []);
  const confirmDelete = useCallback((expense: Expense) => setState({ mode: "delete", expense }), []);

  // Small delay so the user sees the saving state; storage itself is synchronous.
  const pause = () => new Promise((r) => setTimeout(r, 250));

  async function handleAdd(input: ExpenseInput) {
    await pause();
    addExpense(input);
    close();
    toast(`Added ${formatCurrency(input.amount)} for ${input.description}`);
  }

  async function handleEdit(id: string, input: ExpenseInput) {
    await pause();
    updateExpense(id, input);
    close();
    toast("Expense updated");
  }

  function handleDelete(expense: Expense) {
    const removed = deleteExpense(expense.id);
    close();
    if (removed) {
      toast(`Deleted "${removed.description}"`, {
        kind: "info",
        action: { label: "Undo", onClick: () => restoreExpense(removed) },
      });
    }
  }

  return (
    <DialogContext.Provider value={{ openAdd, openEdit, confirmDelete }}>
      {children}
      <Modal open={state.mode === "add"} title="Add expense" description="Record a new purchase or bill." onClose={close}>
        {state.mode === "add" && <ExpenseForm onSubmit={handleAdd} onCancel={close} />}
      </Modal>
      <Modal open={state.mode === "edit"} title="Edit expense" onClose={close}>
        {state.mode === "edit" && (
          <ExpenseForm key={state.expense.id} initial={state.expense} onSubmit={(i) => handleEdit(state.expense.id, i)} onCancel={close} />
        )}
      </Modal>
      <Modal open={state.mode === "delete"} title="Delete this expense?" size="sm" onClose={close}>
        {state.mode === "delete" && (
          <div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">{state.expense.description}</span> ({formatCurrency(state.expense.amount)}) will be
              removed. You can undo right after.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button onClick={close} className="btn-secondary">Cancel</button>
              <button data-autofocus onClick={() => handleDelete(state.expense)} className="btn-danger">Delete</button>
            </div>
          </div>
        )}
      </Modal>
    </DialogContext.Provider>
  );
}

export function useExpenseDialogs(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useExpenseDialogs must be used inside <ExpenseDialogProvider>");
  return ctx;
}
