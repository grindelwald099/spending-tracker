"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CloudIcon, HomeIcon, ListIcon, PlusIcon, WalletIcon } from "./icons";
import { useExpenseDialogs } from "./ExpenseDialogProvider";
import { useExpenses } from "./ExpensesProvider";
import { SyncChip } from "./cloud/SyncChip";
import { ActivityTray } from "./cloud/ActivityTray";

const NAV = [
  { href: "/", label: "Dashboard", icon: HomeIcon },
  { href: "/expenses", label: "Expenses", icon: ListIcon },
  { href: "/exports", label: "Export Hub", short: "Exports", icon: CloudIcon },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { openAdd } = useExpenseDialogs();
  const { storageError } = useExpenses();

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white px-4 py-6 lg:flex">
        <Brand />
        <nav className="mt-8 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className={active ? "text-brand-600" : "text-slate-400"} />
                {label}
              </Link>
            );
          })}
        </nav>
        <button onClick={openAdd} className="btn-primary mt-6 w-full">
          <PlusIcon width={18} height={18} /> Add expense
        </button>
        <div className="mt-auto space-y-3">
          <SyncChip />
          <p className="px-3 text-xs leading-relaxed text-slate-400">
            Your data stays in this browser (localStorage). Export, share and back it up from the Export Hub.
          </p>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
          <SyncChip />
          <button onClick={openAdd} className="btn-primary px-3 py-2" aria-label="Add expense">
            <PlusIcon width={18} height={18} /> <span className="hidden sm:inline">Add</span>
          </button>
        </div>
      </header>

      <main className="pb-24 lg:pb-10 lg:pl-64">
        {storageError && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-800 sm:px-8">{storageError}</div>
        )}
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <ActivityTray />

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden">
        {NAV.map(({ href, label, short, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${active ? "text-brand-600" : "text-slate-500"}`}
            >
              <Icon />
              {short ?? label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-1">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        <WalletIcon width={20} height={20} />
      </span>
      <span className="text-lg font-semibold tracking-tight text-slate-900">Ledgerly</span>
    </Link>
  );
}
