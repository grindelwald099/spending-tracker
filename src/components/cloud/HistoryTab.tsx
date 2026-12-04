"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { destinationName } from "@/lib/cloud/integrations";
import { FORMAT_LABEL, monthKeyOf, TEMPLATES } from "@/lib/cloud/templates";
import { formatBytes, formatDuration } from "@/lib/cloud/time";
import type { Destination, HistoryEntry, HistoryStatus } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";
import { copyText, useNow } from "./hooks";
import { useCreateShare } from "./ShareModal";
import { ConfirmDialog, EmptyBlock, Menu, Pill, RelTime } from "./ui";

const STATUS: Record<HistoryStatus, { label: string; tone: "green" | "violet" | "red" }> = {
  completed: { label: "Completed", tone: "green" },
  delivered: { label: "Delivered (simulated)", tone: "violet" },
  failed: { label: "Failed", tone: "red" },
};

export function HistoryTab() {
  const { history, clearHistory } = useCloud();
  const now = useNow();
  const [dest, setDest] = useState<Destination | "all">("all");
  const [status, setStatus] = useState<HistoryStatus | "all">("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const destinations = useMemo(() => Array.from(new Set(history.map((h) => h.destination))), [history]);
  const rows = history.filter((h) => (dest === "all" || h.destination === dest) && (status === "all" || h.status === status));

  if (!history.length)
    return <EmptyBlock icon="🕘" title="No exports yet" body="Downloads, uploads, emails and scheduled runs will appear here, with their size, duration and status." />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Filter by destination" className="field w-auto" value={dest} onChange={(e) => setDest(e.target.value as Destination | "all")}>
          <option value="all">All destinations</option>
          {destinations.map((d) => (
            <option key={d} value={d}>
              {destinationName(d)}
            </option>
          ))}
        </select>
        <select aria-label="Filter by status" className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value as HistoryStatus | "all")}>
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="delivered">Delivered</option>
          <option value="failed">Failed</option>
        </select>
        <span className="text-sm text-slate-500">
          {rows.length} of {history.length}
        </span>
        <button className="ml-auto text-sm font-medium text-slate-500 hover:text-rose-600" onClick={() => setConfirmClear(true)}>
          Clear history
        </button>
      </div>

      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">No exports match these filters.</p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {rows.map((h) => (
              <HistoryRow key={h.id} h={h} now={now} />
            ))}
          </ol>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear export history?"
        body={`All ${history.length} entries are removed from this browser. Files you already downloaded or sent aren't affected.`}
        confirmLabel="Clear history"
        onConfirm={clearHistory}
        onClose={() => setConfirmClear(false)}
      />
    </div>
  );
}

function HistoryRow({ h, now }: { h: HistoryEntry; now: number | null }) {
  const { downloadNow, enqueue, deleteHistory } = useCloud();
  const { toast } = useToast();
  const createShare = useCreateShare();
  const s = STATUS[h.status];
  const shareable = TEMPLATES[h.templateId].shareable;

  async function copyShare() {
    const link = await createShare({
      kind: h.templateId === "monthly" ? "monthly" : "category",
      month: h.params.month ?? monthKeyOf(new Date()),
      expiry: "7d",
      allowDownload: false,
      passcode: "",
    });
    toast((await copyText(link.url)) ? "7-day view-only link copied" : "Link created in Shared links (copy failed)", { kind: "info" });
  }

  return (
    <li className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_90px_90px_auto]">
      <BrandMark id={h.destination} size={34} />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">{h.label}</p>
        <p className="truncate text-xs text-slate-500">
          <RelTime at={h.at} now={now} /> · {destinationName(h.destination)}
          {h.meta?.recipients?.length ? ` · ${h.meta.recipients.length} recipient${h.meta.recipients.length === 1 ? "" : "s"}` : ""}
          {h.filename ? ` · ${h.filename}` : ""}
        </p>
        {h.error && <p className="truncate text-xs text-rose-600">{h.error}</p>}
      </div>
      <div className="col-start-2 md:col-start-auto">
        <Pill tone={s.tone}>{s.label}</Pill>
      </div>
      <p className="col-start-2 text-xs text-slate-500 md:col-start-auto md:text-right">
        {h.status === "failed" ? "—" : `${h.records} records`}
        <span className="block text-slate-400">{FORMAT_LABEL[h.format]}</span>
      </p>
      <p className="col-start-2 text-xs text-slate-500 md:col-start-auto md:text-right">
        {h.size ? formatBytes(h.size) : "—"}
        <span className="block text-slate-400">{formatDuration(h.durationMs)}</span>
      </p>
      <div className="col-start-3 row-start-1 md:col-start-auto md:row-start-auto">
        <Menu
          label={`Actions for ${h.label}`}
          triggerClassName="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          trigger={<span aria-hidden>⋯</span>}
          items={[
            { label: "Download again", hint: "regenerates", onSelect: () => downloadNow(h.templateId, h.params, h.format) },
            {
              label: "Run again",
              hint: h.destination === "download" ? undefined : destinationName(h.destination),
              onSelect: () => {
                enqueue({ templateId: h.templateId, params: h.params, format: h.format, destination: h.destination, label: h.label, meta: h.meta });
                toast("Queued again", { kind: "info" });
              },
            },
            { label: "Copy share link", disabled: !shareable, hint: shareable ? "7 days" : "n/a", onSelect: () => void copyShare() },
            { label: "Delete entry", danger: true, onSelect: () => deleteHistory(h.id) },
          ]}
        />
      </div>
    </li>
  );
}
