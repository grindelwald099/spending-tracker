"use client";

import { useState } from "react";
import { PlusIcon } from "@/components/icons";
import { describeRule } from "@/lib/cloud/schedule";
import { FORMAT_LABEL, TEMPLATES } from "@/lib/cloud/templates";
import { destinationName } from "@/lib/cloud/integrations";
import type { Schedule } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";
import { useNow } from "./hooks";
import { ConfirmDialog, EmptyBlock, Menu, Pill, RelTime, Toggle } from "./ui";
import type { HubActions } from "./ExportHub";

export function SchedulesTab({ actions }: { actions: HubActions }) {
  const { schedules } = useCloud();
  const now = useNow(15_000);

  if (!schedules.length)
    return (
      <EmptyBlock
        icon="⏰"
        title="No scheduled exports yet"
        body="Back up your data or send a summary automatically, every day, week or month."
        action={
          <button className="btn-primary" onClick={() => actions.openSchedule(null)}>
            <PlusIcon width={18} height={18} /> New schedule
          </button>
        }
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Schedules run while Ledgerly is open. Missed runs catch up the next time you open it.</p>
        <button className="btn-primary" onClick={() => actions.openSchedule(null)}>
          <PlusIcon width={18} height={18} /> New schedule
        </button>
      </div>
      <ul className="space-y-3">
        {schedules.map((s) => (
          <ScheduleRow key={s.id} s={s} now={now} actions={actions} />
        ))}
      </ul>
    </div>
  );
}

function ScheduleRow({ s, now, actions }: { s: Schedule; now: number | null; actions: HubActions }) {
  const { setScheduleActive, deleteSchedule, runScheduleNow, connections } = useCloud();
  const [confirm, setConfirm] = useState(false);
  const connected = !!connections[s.destination];

  return (
    <li className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <BrandMark id={s.destination} size={40} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-semibold text-slate-900">{s.name}</h3>
            {s.active ? <Pill tone="green">Active</Pill> : <Pill tone="slate">Paused</Pill>}
            {!connected && <Pill tone="amber">{destinationName(s.destination)} not connected</Pill>}
          </div>
          <p className="text-sm text-slate-600">{describeRule(s)}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {TEMPLATES[s.templateId].name} · {FORMAT_LABEL[s.format]} → {destinationName(s.destination)}
            {s.recipients?.length ? ` (${s.recipients.length} recipient${s.recipients.length === 1 ? "" : "s"})` : ""} · keeps last {s.retention}
          </p>
        </div>
      </div>
      <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-0.5 text-xs sm:text-right">
        <dt className="text-slate-400">Next run</dt>
        <dt className="text-slate-400">Last run</dt>
        <dd className="font-medium text-slate-700">{s.active ? <RelTime at={s.nextRunAt} now={now} /> : "Paused"}</dd>
        <dd className="font-medium text-slate-700">{s.lastRunAt ? <RelTime at={s.lastRunAt} now={now} /> : "Never"}</dd>
      </dl>
      <div className="flex shrink-0 items-center gap-2">
        <Toggle checked={s.active} onChange={(v) => setScheduleActive(s.id, v)} label={`${s.active ? "Pause" : "Resume"} ${s.name}`} />
        <button className="btn-secondary px-3 py-2" onClick={() => runScheduleNow(s.id)}>
          Run now
        </button>
        <Menu
          label={`More actions for ${s.name}`}
          triggerClassName="btn-secondary px-2.5 py-2"
          trigger={<span aria-hidden>⋯</span>}
          items={[
            { label: "Edit", onSelect: () => actions.openSchedule(s) },
            { label: "Delete", danger: true, onSelect: () => setConfirm(true) },
          ]}
        />
      </div>
      <ConfirmDialog
        open={confirm}
        title="Delete this schedule?"
        body={`"${s.name}" will stop running. Past exports stay in History.`}
        confirmLabel="Delete schedule"
        onConfirm={() => deleteSchedule(s.id)}
        onClose={() => setConfirm(false)}
      />
    </li>
  );
}
