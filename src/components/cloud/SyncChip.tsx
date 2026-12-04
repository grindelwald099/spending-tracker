"use client";

import Link from "next/link";
import { useCloud } from "./CloudProvider";

/** Global cloud status: Offline, Syncing N items…, Sync issue or All synced. */
export function SyncChip({ className = "" }: { className?: string }) {
  const { ready, online, pendingCount, connections } = useCloud();
  const hasError = Object.values(connections).some((c) => c?.error);

  let label = "All synced";
  let dot = "bg-emerald-500";
  let tone = "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (!ready) {
    label = "Checking…";
    dot = "bg-slate-300";
    tone = "border-slate-200 bg-white text-slate-500";
  } else if (!online) {
    label = pendingCount ? `Offline · ${pendingCount} queued` : "Offline";
    dot = "bg-amber-500";
    tone = "border-amber-200 bg-amber-50 text-amber-800";
  } else if (pendingCount) {
    label = `Syncing ${pendingCount} item${pendingCount === 1 ? "" : "s"}…`;
    dot = "bg-brand-500 animate-pulse";
    tone = "border-brand-100 bg-brand-50 text-brand-700";
  } else if (hasError) {
    label = "Sync issue";
    dot = "bg-rose-500";
    tone = "border-rose-200 bg-rose-50 text-rose-700";
  }

  return (
    <Link
      href="/exports"
      aria-live="polite"
      title="Cloud export status (simulated)"
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:brightness-95 ${tone} ${className}`}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M7 18a5 5 0 0 1-.6-9.96A7 7 0 0 1 19.5 9.5 4.25 4.25 0 0 1 18 18z" />
      </svg>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {label}
    </Link>
  );
}
