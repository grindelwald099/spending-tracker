"use client";

import { useReducer } from "react";
import { CATEGORIES, type Category } from "@/lib/types";
import { todayISO } from "@/lib/format";
import type { ExportFormatId, ExportOptions } from "@/lib/export";

type Action =
  | { type: "format"; format: ExportFormatId }
  | { type: "range"; from: string; to: string }
  | { type: "from"; value: string }
  | { type: "to"; value: string }
  | { type: "toggleCategory"; category: Category }
  | { type: "categories"; categories: Category[] }
  | { type: "filename"; value: string }
  | { type: "reset"; options: ExportOptions };

function reducer(state: ExportOptions, action: Action): ExportOptions {
  switch (action.type) {
    case "format":
      return { ...state, format: action.format };
    case "range":
      return { ...state, from: action.from, to: action.to };
    case "from":
      return { ...state, from: action.value };
    case "to":
      return { ...state, to: action.value };
    case "toggleCategory": {
      const has = state.categories.includes(action.category);
      const next = has ? state.categories.filter((c) => c !== action.category) : [...state.categories, action.category];
      // Keep canonical order so filenames, JSON and PDF list categories consistently.
      return { ...state, categories: CATEGORIES.filter((c) => next.includes(c)) };
    }
    case "categories":
      return { ...state, categories: CATEGORIES.filter((c) => action.categories.includes(c)) };
    case "filename":
      return { ...state, filename: action.value };
    case "reset":
      return action.options;
  }
}

export function defaultExportOptions(overrides: Partial<ExportOptions> = {}): ExportOptions {
  return {
    format: "csv",
    from: "",
    to: "",
    categories: [...CATEGORIES],
    filename: `ledgerly-expenses-${todayISO()}`,
    ...overrides,
  };
}

export function useExportOptions(initial: ExportOptions) {
  return useReducer(reducer, initial);
}
