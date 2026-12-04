import type { Expense } from "@/lib/types";
import { isExpense } from "@/lib/expenses";

export const BACKUP_SCHEMA = "ledgerly.backup";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  schema: typeof BACKUP_SCHEMA;
  schemaVersion: number;
  exportedAt: string;
  count: number;
  expenses: Expense[];
}

export function createBackup(expenses: Expense[], now = new Date()): BackupFile {
  return { schema: BACKUP_SCHEMA, schemaVersion: BACKUP_VERSION, exportedAt: now.toISOString(), count: expenses.length, expenses };
}

export type ParsedBackup =
  | { ok: true; expenses: Expense[]; exportedAt: string | null; skipped: number }
  | { ok: false; error: string };

/** Validates an uploaded backup. Never throws. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file isn't valid JSON." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "This doesn't look like a Ledgerly backup." };
  const b = raw as Record<string, unknown>;
  if (b.schema !== BACKUP_SCHEMA) return { ok: false, error: "This doesn't look like a Ledgerly backup." };
  if (typeof b.schemaVersion !== "number" || b.schemaVersion > BACKUP_VERSION)
    return { ok: false, error: "This backup was made by a newer version of Ledgerly." };
  if (!Array.isArray(b.expenses)) return { ok: false, error: "The backup has no expenses list." };
  const now = new Date().toISOString();
  const expenses = b.expenses.filter(isExpense).map((e) => ({
    ...e,
    createdAt: typeof e.createdAt === "string" ? e.createdAt : now,
    updatedAt: typeof e.updatedAt === "string" ? e.updatedAt : now,
  }));
  if (b.expenses.length > 0 && expenses.length === 0) return { ok: false, error: "None of the expenses in this backup are valid." };
  return {
    ok: true,
    expenses,
    exportedAt: typeof b.exportedAt === "string" ? b.exportedAt : null,
    skipped: b.expenses.length - expenses.length,
  };
}
