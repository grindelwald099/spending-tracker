"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import type { Expense } from "@/lib/types";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { isActive, jobsReducer } from "@/lib/cloud/jobs";
import { renderExport, templateLabel, type RenderedFile } from "@/lib/cloud/templates";
import { computeNextRun } from "@/lib/cloud/schedule";
import { destinationName, INTEGRATION_BY_ID } from "@/lib/cloud/integrations";
import { byteLength } from "@/lib/cloud/time";
import { STORAGE_KEYS } from "@/lib/cloud/keys";
import type {
  Connection,
  HistoryEntry,
  IntegrationId,
  Job,
  JobSpec,
  OutputFormat,
  Schedule,
  ShareLink,
  SheetExport,
  TemplateId,
  TemplateParams,
} from "@/lib/cloud/types";
import { newId, saveFile, usePersistentState } from "./hooks";


const MAX_HISTORY = 100;
const CONCURRENCY = 2;
const TRANSIENT_FAILURE_RATE = 0.06;
const SCHEDULER_INTERVAL = 30_000;

type Connections = Partial<Record<IntegrationId, Connection>>;

interface CloudContextValue {
  ready: boolean;
  online: boolean;
  jobs: Job[];
  enqueue: (spec: JobSpec) => string;
  retryJob: (id: string) => void;
  dismissJob: (id: string) => void;
  clearFinished: () => void;
  history: HistoryEntry[];
  deleteHistory: (id: string) => void;
  clearHistory: () => void;
  downloadNow: (templateId: TemplateId, params: TemplateParams, format: OutputFormat) => RenderedFile | null;
  connections: Connections;
  connect: (id: IntegrationId, extra?: { webhookUrl?: string }) => void;
  disconnect: (id: IntegrationId) => void;
  isSyncing: (id: IntegrationId) => boolean;
  schedules: Schedule[];
  saveSchedule: (s: Schedule) => void;
  deleteSchedule: (id: string) => void;
  setScheduleActive: (id: string, active: boolean) => void;
  runScheduleNow: (id: string) => void;
  shares: ShareLink[];
  addShare: (link: ShareLink) => void;
  revokeShare: (id: string) => void;
  deleteShare: (id: string) => void;
  sheets: SheetExport[];
  createSheetExport: (input: { spreadsheet: string; sheet: string; keepInSync: boolean }) => void;
  setSheetSync: (id: string, keepInSync: boolean) => void;
  removeSheet: (id: string) => void;
  /** Running jobs plus sheets waiting to sync. */
  pendingCount: number;
}

const CloudContext = createContext<CloudContextValue | null>(null);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isArray = (v: unknown) => Array.isArray(v);
const isRecord = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);

function scheduleSpec(s: Schedule): JobSpec {
  return {
    templateId: s.templateId,
    params: {},
    format: s.format,
    destination: s.destination,
    label: `${s.name} (scheduled)`,
    meta: {
      scheduleId: s.id,
      recipients: s.destination === "email" ? s.recipients : undefined,
      subject: s.destination === "email" ? s.name : undefined,
      emailMode: "attach",
    },
  };
}

export function CloudProvider({ children }: { children: ReactNode }) {
  const { expenses, status } = useExpenses();
  const { toast } = useToast();
  const [state, dispatch] = useReducer(jobsReducer, { jobs: [], online: true });
  const [history, setHistory, historyLoaded] = usePersistentState<HistoryEntry[]>(STORAGE_KEYS.history, [], isArray);
  const [connections, setConnections, connLoaded] = usePersistentState<Connections>(STORAGE_KEYS.connections, {}, isRecord);
  const [schedules, setSchedules, schedLoaded] = usePersistentState<Schedule[]>(STORAGE_KEYS.schedules, [], isArray);
  const [shares, setShares, sharesLoaded] = usePersistentState<ShareLink[]>(STORAGE_KEYS.shares, [], isArray);
  const [sheets, setSheets, sheetsLoaded] = usePersistentState<SheetExport[]>(STORAGE_KEYS.sheets, [], isArray);
  const ready = historyLoaded && connLoaded && schedLoaded && sharesLoaded && sheetsLoaded && status === "ready";

  // Refs give the async job runner the latest values without restarting it.
  const expensesRef = useRef<Expense[]>(expenses);
  expensesRef.current = expenses;
  const connectionsRef = useRef(connections);
  connectionsRef.current = connections;
  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;
  const running = useRef(new Map<string, { cancelled: boolean }>());

  /* ---------------- online / offline ---------------- */

  useEffect(() => {
    const update = () => {
      const online = navigator.onLine;
      if (!online) {
        // Pause anything in flight; it returns to the queue and resumes when back online.
        running.current.forEach((t) => (t.cancelled = true));
        running.current.clear();
      }
      dispatch({ type: "online", online });
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  /* ---------------- history helpers ---------------- */

  const recordHistory = useCallback(
    (entry: HistoryEntry) => {
      setHistory((list) => {
        let next = [entry, ...list];
        const scheduleId = entry.meta?.scheduleId;
        if (scheduleId) {
          // Retention: keep only the last N runs of this schedule.
          const keep = schedulesRef.current.find((s) => s.id === scheduleId)?.retention ?? Infinity;
          let seen = 0;
          next = next.filter((h) => h.meta?.scheduleId !== scheduleId || ++seen <= keep);
        }
        return next.slice(0, MAX_HISTORY);
      });
    },
    [setHistory],
  );

  /* ---------------- job completion side effects ---------------- */

  const onJobDone = useCallback(
    (job: Job, outcome: { ok: true; file: RenderedFile; size: number; durationMs: number } | { ok: false; error: string; durationMs: number }) => {
      const at = Date.now();
      const dest = job.destination;
      if (outcome.ok) {
        recordHistory({
          ...stripJob(job),
          id: newId("h"),
          at,
          status: dest === "email" ? "delivered" : "completed",
          records: outcome.file.records,
          size: outcome.size,
          durationMs: outcome.durationMs,
          filename: outcome.file.filename,
        });
        if (dest === "download") saveFile(outcome.file.content, outcome.file.mime, outcome.file.filename);
        else
          setConnections((c) => {
            const cur = c[dest];
            if (!cur) return c;
            const stored = INTEGRATION_BY_ID[dest].quota ? outcome.size : 0;
            return { ...c, [dest]: { ...cur, lastSyncAt: at, usedBytes: cur.usedBytes + stored, error: null } };
          });
        if (job.meta?.sheetId) {
          const sheetId = job.meta.sheetId;
          setSheets((list) => list.map((s) => (s.id === sheetId ? { ...s, syncing: false, lastSyncedAt: at, rows: outcome.file.records } : s)));
        }
        const who = job.meta?.recipients?.length;
        toast(
          dest === "email"
            ? `Email delivered to ${who} recipient${who === 1 ? "" : "s"} (simulated)`
            : dest === "download"
              ? `Downloaded ${outcome.file.filename}`
              : `${job.label} sent to ${destinationName(dest)}`,
        );
      } else {
        recordHistory({ ...stripJob(job), id: newId("h"), at, status: "failed", records: 0, size: 0, durationMs: outcome.durationMs, filename: "", error: outcome.error });
        if (dest !== "download")
          setConnections((c) => (c[dest] ? { ...c, [dest]: { ...c[dest]!, error: outcome.error } } : c));
        if (job.meta?.sheetId) {
          const sheetId = job.meta.sheetId;
          setSheets((list) => list.map((s) => (s.id === sheetId ? { ...s, syncing: false } : s)));
        }
        toast(`${job.label}: ${outcome.error}`, { kind: "error", action: { label: "Retry", onClick: () => dispatch({ type: "retry", id: job.id }) } });
      }
    },
    [recordHistory, setConnections, setSheets, toast],
  );

  const onJobDoneRef = useRef(onJobDone);
  onJobDoneRef.current = onJobDone;

  /* ---------------- job runner ---------------- */

  const run = useCallback(async (job: Job, token: { cancelled: boolean }) => {
    const startedAt = Date.now();
    const attempt = job.attempts + 1;
    const finish = () => {
      if (running.current.get(job.id) === token) running.current.delete(job.id);
    };
    const fail = (error: string) => {
      finish();
      dispatch({ type: "fail", id: job.id, error, at: Date.now() });
      onJobDoneRef.current(job, { ok: false, error, durationMs: Date.now() - startedAt });
    };

    dispatch({ type: "start", id: job.id, at: startedAt });
    await sleep(450 + Math.random() * 650);
    if (token.cancelled) return;

    if (job.destination !== "download" && !connectionsRef.current[job.destination]) return fail(`${destinationName(job.destination)} isn't connected.`);
    if (expensesRef.current.length === 0) return fail("There are no expenses to export.");
    if (job.destination === "email" && !job.meta?.recipients?.length) return fail("No recipients.");

    let file: RenderedFile;
    try {
      file = renderExport(job.templateId, expensesRef.current, job.params, job.format, new Date());
    } catch {
      return fail("Couldn't generate the report.");
    }
    const size = byteLength(file.content);
    dispatch({ type: "upload", id: job.id, records: file.records, size, filename: file.filename });

    let progress = 0;
    while (progress < 100) {
      await sleep(140 + Math.random() * 200);
      if (token.cancelled) return;
      progress = Math.min(100, progress + 8 + Math.random() * 20);
      dispatch({ type: "progress", id: job.id, progress });
      if (attempt === 1 && progress > 55 && progress < 100 && Math.random() < TRANSIENT_FAILURE_RATE)
        return fail("Transient network error (simulated). Retrying usually works.");
    }
    finish();
    dispatch({ type: "complete", id: job.id, at: Date.now() });
    onJobDoneRef.current(job, { ok: true, file, size, durationMs: Date.now() - startedAt });
  }, []);

  useEffect(() => {
    if (!state.online || status !== "ready") return;
    const free = CONCURRENCY - running.current.size;
    if (free <= 0) return;
    const next = state.jobs
      .filter((j) => j.status === "queued" && !running.current.has(j.id))
      .reverse() // oldest first
      .slice(0, free);
    for (const job of next) {
      const token = { cancelled: false };
      running.current.set(job.id, token);
      void run(job, token);
    }
  }, [state.jobs, state.online, status, run]);

  const enqueue = useCallback((spec: JobSpec) => {
    const id = newId("job");
    dispatch({ type: "enqueue", id, spec, at: Date.now() });
    return id;
  }, []);

  /* ---------------- scheduler ---------------- */

  useEffect(() => {
    if (!ready) return;
    const tick = () => {
      const now = Date.now();
      const due = schedulesRef.current.filter((s) => s.active && s.nextRunAt <= now);
      if (!due.length) return;
      const dueIds = new Set(due.map((s) => s.id));
      setSchedules((list) =>
        list.map((s) => (dueIds.has(s.id) ? { ...s, lastRunAt: now, nextRunAt: computeNextRun(s, new Date(now)).getTime() } : s)),
      );
      for (const s of due) enqueue(scheduleSpec(s));
    };
    tick();
    const t = setInterval(tick, SCHEDULER_INTERVAL);
    return () => clearInterval(t);
  }, [ready, enqueue, setSchedules]);

  /* ---------------- Google Sheets live sync ---------------- */

  const lastExpenses = useRef<Expense[] | null>(null);
  const [sheetSyncPending, setSheetSyncPending] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (lastExpenses.current === null || lastExpenses.current === expenses) {
      lastExpenses.current = expenses;
      return;
    }
    lastExpenses.current = expenses;
    if (!sheets.some((s) => s.keepInSync)) return;
    setSheets((list) => list.map((s) => (s.keepInSync ? { ...s, syncing: true } : s)));
    setSheetSyncPending(true);
    // sheets is intentionally not a dependency: only expense changes trigger a sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenses, ready]);

  useEffect(() => {
    if (!sheetSyncPending || !state.online) return;
    const t = setTimeout(() => {
      const at = Date.now();
      const connected = !!connectionsRef.current.sheets;
      setSheets((list) =>
        list.map((s) => (s.keepInSync && s.syncing ? { ...s, syncing: false, ...(connected ? { lastSyncedAt: at, rows: expensesRef.current.length } : {}) } : s)),
      );
      if (connected) setConnections((c) => (c.sheets ? { ...c, sheets: { ...c.sheets, lastSyncAt: at, error: null } } : c));
      setSheetSyncPending(false);
    }, 1400);
    return () => clearTimeout(t);
  }, [sheetSyncPending, state.online, setSheets, setConnections]);

  /* ---------------- public actions ---------------- */

  const downloadNow = useCallback(
    (templateId: TemplateId, params: TemplateParams, format: OutputFormat) => {
      const t0 = performance.now();
      if (expensesRef.current.length === 0) {
        toast("There are no expenses to export yet.", { kind: "error" });
        return null;
      }
      const file = renderExport(templateId, expensesRef.current, params, format, new Date());
      saveFile(file.content, file.mime, file.filename);
      recordHistory({
        id: newId("h"),
        at: Date.now(),
        templateId,
        params,
        format,
        destination: "download",
        label: templateLabel(templateId, params),
        status: "completed",
        records: file.records,
        size: byteLength(file.content),
        durationMs: Math.max(1, Math.round(performance.now() - t0)),
        filename: file.filename,
      });
      toast(`Downloaded ${file.filename}`);
      return file;
    },
    [recordHistory, toast],
  );

  const connect = useCallback(
    (id: IntegrationId, extra?: { webhookUrl?: string }) => {
      const def = INTEGRATION_BY_ID[id];
      setConnections((c) => ({
        ...c,
        [id]: { id, account: extra?.webhookUrl ?? def.account, connectedAt: Date.now(), lastSyncAt: null, usedBytes: def.baseUsage, error: null, webhookUrl: extra?.webhookUrl },
      }));
    },
    [setConnections],
  );

  const disconnect = useCallback(
    (id: IntegrationId) =>
      setConnections((c) => {
        const next = { ...c };
        delete next[id];
        return next;
      }),
    [setConnections],
  );

  const activeJobs = useMemo(() => state.jobs.filter(isActive), [state.jobs]);
  const unlinkedSyncingSheets = useMemo(
    () => sheets.filter((s) => s.syncing && !activeJobs.some((j) => j.meta?.sheetId === s.id)),
    [sheets, activeJobs],
  );

  const isSyncing = useCallback(
    (id: IntegrationId) => activeJobs.some((j) => j.destination === id) || (id === "sheets" && sheets.some((s) => s.syncing)),
    [activeJobs, sheets],
  );

  const saveSchedule = useCallback(
    (s: Schedule) => setSchedules((list) => (list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [s, ...list])),
    [setSchedules],
  );
  const deleteSchedule = useCallback((id: string) => setSchedules((list) => list.filter((s) => s.id !== id)), [setSchedules]);
  const setScheduleActive = useCallback(
    (id: string, active: boolean) =>
      setSchedules((list) =>
        list.map((s) => (s.id === id ? { ...s, active, nextRunAt: active ? computeNextRun(s, new Date()).getTime() : s.nextRunAt } : s)),
      ),
    [setSchedules],
  );
  const runScheduleNow = useCallback(
    (id: string) => {
      const s = schedulesRef.current.find((x) => x.id === id);
      if (!s) return;
      setSchedules((list) => list.map((x) => (x.id === id ? { ...x, lastRunAt: Date.now() } : x)));
      enqueue(scheduleSpec(s));
    },
    [enqueue, setSchedules],
  );

  const createSheetExport = useCallback(
    (input: { spreadsheet: string; sheet: string; keepInSync: boolean }) => {
      const id = newId("sheet");
      setSheets((list) => [{ id, ...input, createdAt: Date.now(), lastSyncedAt: null, syncing: true, rows: 0 }, ...list]);
      enqueue({
        templateId: "raw",
        params: {},
        format: "csv",
        destination: "sheets",
        label: `${input.spreadsheet} › ${input.sheet}`,
        meta: { sheetId: id },
      });
    },
    [enqueue, setSheets],
  );

  const value = useMemo<CloudContextValue>(
    () => ({
      ready,
      online: state.online,
      jobs: state.jobs,
      enqueue,
      retryJob: (id) => dispatch({ type: "retry", id }),
      dismissJob: (id) => dispatch({ type: "dismiss", id }),
      clearFinished: () => dispatch({ type: "clearFinished" }),
      history,
      deleteHistory: (id) => setHistory((h) => h.filter((x) => x.id !== id)),
      clearHistory: () => setHistory([]),
      downloadNow,
      connections,
      connect,
      disconnect,
      isSyncing,
      schedules,
      saveSchedule,
      deleteSchedule,
      setScheduleActive,
      runScheduleNow,
      shares,
      addShare: (link) => setShares((l) => [link, ...l]),
      revokeShare: (id) => setShares((l) => l.map((s) => (s.id === id ? { ...s, revoked: true } : s))),
      deleteShare: (id) => setShares((l) => l.filter((s) => s.id !== id)),
      sheets,
      createSheetExport,
      setSheetSync: (id, keepInSync) => setSheets((l) => l.map((s) => (s.id === id ? { ...s, keepInSync } : s))),
      removeSheet: (id) => setSheets((l) => l.filter((s) => s.id !== id)),
      pendingCount: activeJobs.length + unlinkedSyncingSheets.length,
    }),
    [
      ready,
      state.online,
      state.jobs,
      enqueue,
      history,
      setHistory,
      downloadNow,
      connections,
      connect,
      disconnect,
      isSyncing,
      schedules,
      saveSchedule,
      deleteSchedule,
      setScheduleActive,
      runScheduleNow,
      shares,
      setShares,
      sheets,
      createSheetExport,
      setSheets,
      activeJobs.length,
      unlinkedSyncingSheets.length,
    ],
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}

function stripJob(job: Job): JobSpec {
  const { templateId, params, format, destination, label, meta } = job;
  return { templateId, params, format, destination, label, meta };
}

export function useCloud(): CloudContextValue {
  const ctx = useContext(CloudContext);
  if (!ctx) throw new Error("useCloud must be used inside <CloudProvider>");
  return ctx;
}
