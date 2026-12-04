"use client";

import { useMemo, useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { addRecipients, MAX_RECIPIENTS } from "@/lib/cloud/email";
import { INTEGRATIONS } from "@/lib/cloud/integrations";
import { computeNextRun, describeRule, WEEKDAYS } from "@/lib/cloud/schedule";
import { FORMAT_LABEL, TEMPLATE_ORDER, TEMPLATES } from "@/lib/cloud/templates";
import { exactTime } from "@/lib/cloud/time";
import type { Frequency, IntegrationId, OutputFormat, Schedule, TemplateId } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { newId } from "./hooks";
import { Field, Segmented } from "./ui";

const DESTINATIONS = INTEGRATIONS.filter((i) => i.id !== "sheets");

export function ScheduleModal({ existing, onClose }: { existing: Schedule | null; onClose: () => void }) {
  const { saveSchedule, connections } = useCloud();
  const [name, setName] = useState(existing?.name ?? "Weekly backup");
  const [frequency, setFrequency] = useState<Frequency>(existing?.frequency ?? "weekly");
  const [time, setTime] = useState(existing?.time ?? "09:00");
  const [weekday, setWeekday] = useState(existing?.weekday ?? 1);
  const [dayOfMonth, setDayOfMonth] = useState(existing?.dayOfMonth ?? 1);
  const [templateId, setTemplateId] = useState<TemplateId>(existing?.templateId ?? "backup");
  const [format, setFormat] = useState<OutputFormat>(existing?.format ?? "json");
  const [destination, setDestination] = useState<IntegrationId>(existing?.destination ?? "drive");
  const [retention, setRetention] = useState(existing?.retention ?? 10);
  const [recipientText, setRecipientText] = useState(existing?.recipients?.join(", ") ?? "");
  const [submitted, setSubmitted] = useState(false);
  // Captured once so the "next run" preview is stable while the form is open.
  const openedAt = useRef(new Date());

  const rule = { frequency, time, weekday, dayOfMonth };
  const next = useMemo(() => computeNextRun({ frequency, time, weekday, dayOfMonth }, openedAt.current), [frequency, time, weekday, dayOfMonth]);
  const parsedRecipients = addRecipients([], recipientText);
  const errors = {
    name: !name.trim() ? "Give the schedule a name." : null,
    time: !/^\d{2}:\d{2}$/.test(time) ? "Choose a time." : null,
    retention: !Number.isInteger(retention) || retention < 1 || retention > 50 ? "Keep between 1 and 50 runs." : null,
    recipients:
      destination !== "email"
        ? null
        : parsedRecipients.invalid.length
          ? `Not a valid address: ${parsedRecipients.invalid[0]}`
          : parsedRecipients.overflow.length
            ? `At most ${MAX_RECIPIENTS} recipients.`
            : parsedRecipients.recipients.length === 0
              ? "Add at least one recipient."
              : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  function changeTemplate(id: TemplateId) {
    setTemplateId(id);
    setFormat(TEMPLATES[id].formats[0]);
  }

  function save() {
    setSubmitted(true);
    if (hasErrors) return;
    saveSchedule({
      id: existing?.id ?? newId("sch"),
      name: name.trim(),
      ...rule,
      templateId,
      format,
      destination,
      retention,
      recipients: destination === "email" ? parsedRecipients.recipients : undefined,
      active: existing?.active ?? true,
      createdAt: existing?.createdAt ?? Date.now(),
      lastRunAt: existing?.lastRunAt ?? null,
      nextRunAt: computeNextRun(rule, new Date()).getTime(),
    });
    onClose();
  }

  const show = (k: keyof typeof errors) => (submitted ? errors[k] : null);

  return (
    <Modal open size="lg" title={existing ? "Edit schedule" : "New scheduled export"} description="Runs automatically while Ledgerly is open in this browser." onClose={onClose}>
      <div className="space-y-4">
        <Field label="Name" htmlFor="sch-name" error={show("name")}>
          <input id="sch-name" className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </Field>

        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Frequency</p>
          <Segmented
            label="Frequency"
            value={frequency}
            onChange={setFrequency}
            options={[
              { value: "daily", label: "Daily" },
              { value: "weekly", label: "Weekly" },
              { value: "monthly", label: "Monthly" },
            ]}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {frequency === "weekly" && (
            <Field label="Day" htmlFor="sch-weekday">
              <select id="sch-weekday" className="field" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
                {WEEKDAYS.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {frequency === "monthly" && (
            <Field label="Day of month" htmlFor="sch-dom" hint={dayOfMonth >= 29 ? "Shorter months use their last day." : undefined}>
              <select id="sch-dom" className="field" value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Time" htmlFor="sch-time" error={show("time")}>
            <input id="sch-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Template" htmlFor="sch-template">
            <select id="sch-template" className="field" value={templateId} onChange={(e) => changeTemplate(e.target.value as TemplateId)}>
              {TEMPLATE_ORDER.map((t) => (
                <option key={t} value={t}>
                  {TEMPLATES[t].name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Format" htmlFor="sch-format">
            <select id="sch-format" className="field" value={format} onChange={(e) => setFormat(e.target.value as OutputFormat)}>
              {TEMPLATES[templateId].formats.map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABEL[f]}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Destination"
            htmlFor="sch-dest"
            hint={connections[destination] ? `Connected as ${connections[destination]!.account}` : "Not connected yet: runs will fail until you connect it."}
          >
            <select id="sch-dest" className="field" value={destination} onChange={(e) => setDestination(e.target.value as IntegrationId)}>
              {DESTINATIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {connections[d.id] ? "" : " (not connected)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Retention" htmlFor="sch-ret" error={show("retention")} hint="Keep the last N runs in history">
            <input
              id="sch-ret"
              type="number"
              min={1}
              max={50}
              className="field"
              value={Number.isNaN(retention) ? "" : retention}
              onChange={(e) => setRetention(e.target.valueAsNumber)}
            />
          </Field>
        </div>

        {destination === "email" && (
          <Field label="Recipients" htmlFor="sch-to" error={show("recipients")} hint="Separate addresses with commas">
            <input id="sch-to" className="field" placeholder="name@example.com" value={recipientText} onChange={(e) => setRecipientText(e.target.value)} />
          </Field>
        )}

        <div className="rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm">
          <p className="font-medium text-brand-800">{describeRule(rule)}</p>
          <p className="text-brand-700/80">
            Next run: <span className="font-medium">{exactTime(next.getTime())}</span>
          </p>
        </div>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={save}>
          {existing ? "Save changes" : "Create schedule"}
        </button>
      </div>
    </Modal>
  );
}
