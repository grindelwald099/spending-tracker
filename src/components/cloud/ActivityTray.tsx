"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { isActive, jobStatusLabel } from "@/lib/cloud/jobs";
import { destinationName } from "@/lib/cloud/integrations";
import { formatBytes } from "@/lib/cloud/time";
import { Spinner } from "@/components/ExpenseForm";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";

/** Floating, collapsible list of background jobs. Lives in the root layout so it survives navigation. */
export function ActivityTray() {
  const { jobs, online, retryJob, dismissJob, clearFinished } = useCloud();
  const [open, setOpen] = useState(false);
  const active = jobs.filter(isActive);
  const failed = jobs.filter((j) => j.status === "failed");
  const prevActive = useRef(0);

  const autoOpened = useRef(false);

  // Pop open when new work starts so people see that something is happening,
  // then tuck away again shortly after everything has finished.
  useEffect(() => {
    if (active.length > prevActive.current && !open) {
      setOpen(true);
      autoOpened.current = true;
    }
    prevActive.current = active.length;
    if (active.length === 0 && open && autoOpened.current) {
      const t = setTimeout(() => {
        setOpen(false);
        autoOpened.current = false;
      }, 4000);
      return () => clearTimeout(t);
    }
  }, [active.length, open]);

  if (jobs.length === 0) return null;

  const summary = !online && active.length
    ? `${active.length} waiting for connection`
    : active.length
      ? `${active.length} running`
      : failed.length
        ? `${failed.length} failed`
        : "All done";

  return (
    <section
      aria-label="Export activity"
      className="fixed bottom-20 right-3 z-40 w-[calc(100vw-1.5rem)] max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl lg:bottom-6 lg:right-6"
    >
      <button
        type="button"
        onClick={() => {
          autoOpened.current = false;
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50"
      >
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full ${
            active.length ? (online ? "bg-brand-50 text-brand-600" : "bg-amber-50 text-amber-600") : failed.length ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"
          }`}
        >
          {active.length && online ? <Spinner /> : active.length ? "⏸" : failed.length ? "!" : "✓"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Activity</span>
          <span className="block text-xs text-slate-500">{summary}</span>
        </span>
        <span className={`text-slate-400 transition ${open ? "rotate-180" : ""}`} aria-hidden>
          ▾
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100">
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {jobs.slice(0, 12).map((j) => (
              <li key={j.id} className="flex items-start gap-3 px-4 py-3">
                <BrandMark id={j.destination} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">{j.label}</p>
                  <p className={`text-xs ${j.status === "failed" ? "text-rose-600" : j.status === "completed" ? "text-emerald-700" : "text-slate-500"}`}>
                    {jobStatusLabel(j, online)} · {destinationName(j.destination)}
                    {j.status === "completed" && j.size ? ` · ${formatBytes(j.size)}` : ""}
                  </p>
                  {j.status === "failed" && j.error && <p className="mt-0.5 text-xs text-slate-500">{j.error}</p>}
                  {(j.status === "uploading" || j.status === "preparing") && (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={j.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${j.label} progress`}>
                      <div
                        className={`h-full rounded-full bg-brand-500 transition-all duration-300 ${j.status === "preparing" ? "w-1/4 animate-pulse" : ""}`}
                        style={j.status === "uploading" ? { width: `${j.progress}%` } : undefined}
                      />
                    </div>
                  )}
                </div>
                {j.status === "failed" ? (
                  <button onClick={() => retryJob(j.id)} className="text-xs font-semibold text-brand-600 hover:text-brand-700">
                    Retry
                  </button>
                ) : !isActive(j) ? (
                  <button onClick={() => dismissJob(j.id)} className="text-slate-300 hover:text-slate-500" aria-label={`Dismiss ${j.label}`}>
                    ×
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs">
            <Link href="/exports#history" className="font-medium text-brand-600 hover:text-brand-700">
              View history
            </Link>
            <button onClick={clearFinished} className="text-slate-500 hover:text-slate-700">
              Clear finished
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
