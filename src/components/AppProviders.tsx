"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";
import { ExpensesProvider } from "./ExpensesProvider";
import { ExpenseDialogProvider } from "./ExpenseDialogProvider";
import { CloudProvider } from "./cloud/CloudProvider";

/**
 * App-wide state. Shared snapshot pages (/share) are opened by people outside the
 * app, so they get none of it: nothing is read from or written to their storage.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/share") return <>{children}</>;
  return (
    <ExpensesProvider>
      {/* Mounted at the root so background export jobs survive page navigation. */}
      <CloudProvider>
        <ExpenseDialogProvider>
          <AppShell>{children}</AppShell>
        </ExpenseDialogProvider>
      </CloudProvider>
    </ExpensesProvider>
  );
}
