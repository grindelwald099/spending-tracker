"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import type { Expense, ExpenseInput } from "@/lib/types";
import { buildExpense, isExpense } from "@/lib/expenses";

const STORAGE_KEY = "expense-tracker:v1";

type State = {
  expenses: Expense[];
  status: "loading" | "ready";
  storageError: string | null;
};

type Action =
  | { type: "hydrate"; expenses: Expense[]; error: string | null }
  | { type: "add"; expense: Expense }
  | { type: "addMany"; expenses: Expense[] }
  | { type: "update"; id: string; input: ExpenseInput }
  | { type: "delete"; id: string }
  | { type: "restore"; expense: Expense }
  | { type: "clear" }
  | { type: "import"; expenses: Expense[]; mode: "replace" | "merge" }
  | { type: "storageError"; error: string | null };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "hydrate":
      return { expenses: action.expenses, status: "ready", storageError: action.error };
    case "add":
      return { ...state, expenses: [action.expense, ...state.expenses] };
    case "addMany":
      return { ...state, expenses: [...action.expenses, ...state.expenses] };
    case "update":
      return {
        ...state,
        expenses: state.expenses.map((e) =>
          e.id === action.id
            ? { ...e, ...action.input, description: action.input.description.trim(), updatedAt: new Date().toISOString() }
            : e,
        ),
      };
    case "delete":
      return { ...state, expenses: state.expenses.filter((e) => e.id !== action.id) };
    case "restore":
      if (state.expenses.some((e) => e.id === action.expense.id)) return state;
      return { ...state, expenses: [action.expense, ...state.expenses] };
    case "clear":
      return { ...state, expenses: [] };
    case "import": {
      if (action.mode === "replace") return { ...state, expenses: action.expenses };
      const ids = new Set(state.expenses.map((e) => e.id));
      return { ...state, expenses: [...action.expenses.filter((e) => !ids.has(e.id)), ...state.expenses] };
    }
    case "storageError":
      return state.storageError === action.error ? state : { ...state, storageError: action.error };
  }
}

interface ExpensesContextValue extends State {
  addExpense: (input: ExpenseInput) => Expense;
  addMany: (inputs: ExpenseInput[]) => void;
  updateExpense: (id: string, input: ExpenseInput) => void;
  deleteExpense: (id: string) => Expense | undefined;
  restoreExpense: (expense: Expense) => void;
  clearAll: () => void;
  importExpenses: (expenses: Expense[], mode: "replace" | "merge") => void;
}

const ExpensesContext = createContext<ExpensesContextValue | null>(null);

export function ExpensesProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { expenses: [], status: "loading", storageError: null });
  const stateRef = useRef(state);
  stateRef.current = state;

  // Load once on mount (localStorage is only available in the browser).
  useEffect(() => {
    let expenses: Expense[] = [];
    let error: string | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          expenses = parsed.filter(isExpense);
          if (expenses.length !== parsed.length) error = "Some saved expenses were invalid and were skipped.";
        } else {
          error = "Saved data was unreadable, so the app started fresh.";
        }
      }
    } catch {
      error = "Couldn't read saved data from this browser. Changes may not be saved.";
    }
    dispatch({ type: "hydrate", expenses, error });
  }, []);

  // Persist on every change after hydration.
  useEffect(() => {
    if (state.status !== "ready") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.expenses));
      if (state.storageError?.startsWith("Couldn't save")) dispatch({ type: "storageError", error: null });
    } catch {
      dispatch({ type: "storageError", error: "Couldn't save to this browser's storage (it may be full or disabled)." });
    }
  }, [state.expenses, state.status, state.storageError]);

  // Keep multiple open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || e.newValue == null) return;
      try {
        const parsed: unknown = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) dispatch({ type: "hydrate", expenses: parsed.filter(isExpense), error: null });
      } catch {
        /* ignore malformed updates from other tabs */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const addExpense = useCallback((input: ExpenseInput) => {
    const expense = buildExpense(input);
    dispatch({ type: "add", expense });
    return expense;
  }, []);

  const addMany = useCallback((inputs: ExpenseInput[]) => {
    dispatch({ type: "addMany", expenses: inputs.map(buildExpense) });
  }, []);

  const updateExpense = useCallback((id: string, input: ExpenseInput) => {
    dispatch({ type: "update", id, input });
  }, []);

  const deleteExpense = useCallback((id: string) => {
    const expense = stateRef.current.expenses.find((e) => e.id === id);
    dispatch({ type: "delete", id });
    return expense;
  }, []);

  const restoreExpense = useCallback((expense: Expense) => dispatch({ type: "restore", expense }), []);
  const clearAll = useCallback(() => dispatch({ type: "clear" }), []);
  const importExpenses = useCallback(
    (expenses: Expense[], mode: "replace" | "merge") => dispatch({ type: "import", expenses, mode }),
    [],
  );

  const value = useMemo(
    () => ({ ...state, addExpense, addMany, updateExpense, deleteExpense, restoreExpense, clearAll, importExpenses }),
    [state, addExpense, addMany, updateExpense, deleteExpense, restoreExpense, clearAll, importExpenses],
  );

  return <ExpensesContext.Provider value={value}>{children}</ExpensesContext.Provider>;
}

export function useExpenses(): ExpensesContextValue {
  const ctx = useContext(ExpensesContext);
  if (!ctx) throw new Error("useExpenses must be used inside <ExpensesProvider>");
  return ctx;
}
