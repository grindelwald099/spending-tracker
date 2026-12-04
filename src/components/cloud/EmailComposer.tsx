"use client";

import { useMemo, useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { addRecipients, MAX_RECIPIENTS } from "@/lib/cloud/email";
import { buildReport, defaultParams, FORMAT_LABEL, renderExport, TEMPLATE_ORDER, TEMPLATES, templateLabel } from "@/lib/cloud/templates";
import { byteLength, formatBytes } from "@/lib/cloud/time";
import type { OutputFormat, TemplateId, TemplateParams } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { ReportView } from "./ReportView";
import { PeriodPicker } from "./TemplateFields";
import { Field, Segmented } from "./ui";

export interface ComposerPreset {
  templateId: TemplateId;
  params: TemplateParams;
  format?: OutputFormat;
}

export function EmailComposer({ preset, onClose }: { preset: ComposerPreset; onClose: () => void }) {
  const { expenses } = useExpenses();
  const { enqueue, connections } = useCloud();
  const { toast } = useToast();
  const [templateId, setTemplateId] = useState<TemplateId>(preset.templateId);
  const [params, setParams] = useState<TemplateParams>(preset.params);
  const [format, setFormat] = useState<OutputFormat>(preset.format ?? TEMPLATES[preset.templateId].formats[0]);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [recipientError, setRecipientError] = useState<string | null>(null);
  const [subject, setSubject] = useState(`${templateLabel(preset.templateId, preset.params)} from Ledgerly`);
  const [subjectEdited, setSubjectEdited] = useState(false);
  const [message, setMessage] = useState("Hi,\n\nHere's my latest expense report from Ledgerly.\n\nThanks!");
  const [mode, setMode] = useState<"attach" | "inline">("attach");
  const [submitted, setSubmitted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const doc = useMemo(() => buildReport(templateId, expenses, params), [templateId, expenses, params]);
  const file = useMemo(() => renderExport(templateId, expenses, params, format), [templateId, expenses, params, format]);
  const sender = connections.email?.account ?? "you@example.com";

  function changeTemplate(id: TemplateId) {
    const p = defaultParams(id);
    setTemplateId(id);
    setParams(p);
    setFormat(TEMPLATES[id].formats[0]);
    if (!subjectEdited) setSubject(`${templateLabel(id, p)} from Ledgerly`);
  }

  function changeParams(p: TemplateParams) {
    setParams(p);
    if (!subjectEdited) setSubject(`${templateLabel(templateId, p)} from Ledgerly`);
  }

  function commitDraft(): { list: string[]; ok: boolean } {
    if (!draft.trim()) return { list: recipients, ok: true };
    const r = addRecipients(recipients, draft);
    setRecipients(r.recipients);
    setDraft(r.invalid.join(" "));
    setRecipientError(
      r.invalid.length
        ? `${r.invalid.length === 1 ? `"${r.invalid[0]}" isn't` : `${r.invalid.length} entries aren't`} a valid email address.`
        : r.overflow.length
          ? `You can send to at most ${MAX_RECIPIENTS} people.`
          : null,
    );
    return { list: r.recipients, ok: r.invalid.length === 0 && r.overflow.length === 0 };
  }

  const subjectError = submitted && !subject.trim() ? "Add a subject." : null;
  const toError = submitted && recipients.length === 0 && !recipientError ? "Add at least one recipient." : recipientError;

  function send() {
    setSubmitted(true);
    const { list, ok } = commitDraft();
    if (!ok || !list.length || !subject.trim()) return;
    enqueue({
      templateId,
      params,
      format,
      destination: "email",
      label: `Email · ${templateLabel(templateId, params)}`,
      meta: { recipients: list, subject: subject.trim(), message, emailMode: mode },
    });
    toast(`Sending to ${list.length} recipient${list.length === 1 ? "" : "s"}… (simulated)`, { kind: "info" });
    onClose();
  }

  return (
    <Modal open size="xl" title="Email a report" description="Simulated: no email is actually sent. Delivery is recorded in History." onClose={onClose}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <Field label={`To (up to ${MAX_RECIPIENTS})`} htmlFor="email-to" error={toError}>
            <div
              className={`flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border bg-white px-2 py-1.5 shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100 ${
                toError ? "border-rose-300" : "border-slate-200"
              }`}
              onClick={() => inputRef.current?.focus()}
            >
              {recipients.map((r) => (
                <span key={r} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-brand-700">
                  {r}
                  <button
                    type="button"
                    onClick={() => setRecipients((list) => list.filter((x) => x !== r))}
                    className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-brand-100"
                    aria-label={`Remove ${r}`}
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                ref={inputRef}
                id="email-to"
                type="email"
                multiple
                autoComplete="off"
                value={draft}
                placeholder={recipients.length ? "" : "name@example.com"}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setRecipientError(null);
                }}
                onKeyDown={(e) => {
                  if (["Enter", ",", ";", " "].includes(e.key) || (e.key === "Tab" && draft.trim())) {
                    if (draft.trim()) {
                      e.preventDefault();
                      commitDraft();
                    } else if (e.key === "Enter") e.preventDefault();
                  } else if (e.key === "Backspace" && !draft && recipients.length) {
                    setRecipients((list) => list.slice(0, -1));
                  }
                }}
                onBlur={() => commitDraft()}
                onPaste={(e) => {
                  e.preventDefault();
                  setDraft((d) => `${d} ${e.clipboardData.getData("text")}`);
                  setTimeout(() => inputRef.current?.blur(), 0);
                }}
                disabled={recipients.length >= MAX_RECIPIENTS}
                className="min-w-[140px] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
              />
            </div>
          </Field>

          <Field label="Subject" htmlFor="email-subject" error={subjectError}>
            <input
              id="email-subject"
              className="field"
              value={subject}
              maxLength={150}
              onChange={(e) => {
                setSubject(e.target.value);
                setSubjectEdited(true);
              }}
            />
          </Field>

          <Field label="Message" htmlFor="email-message">
            <textarea id="email-message" className="field min-h-[96px] resize-y" maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Report" htmlFor="email-template">
              <select id="email-template" className="field" value={templateId} onChange={(e) => changeTemplate(e.target.value as TemplateId)}>
                {TEMPLATE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {TEMPLATES[t].name}
                  </option>
                ))}
              </select>
            </Field>
            {TEMPLATES[templateId].param ? (
              <Field label={TEMPLATES[templateId].param === "year" ? "Year" : "Month"} htmlFor="email-period">
                <PeriodPicker id="email-period" templateId={templateId} params={params} onChange={changeParams} expenses={expenses} />
              </Field>
            ) : (
              <Field label="Format" htmlFor="email-format">
                <FormatSelect id="email-format" templateId={templateId} value={format} onChange={setFormat} />
              </Field>
            )}
          </div>
          {TEMPLATES[templateId].param && (
            <Field label="Format" htmlFor="email-format">
              <FormatSelect id="email-format" templateId={templateId} value={format} onChange={setFormat} />
            </Field>
          )}

          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Delivery</p>
            <Segmented
              label="Delivery"
              value={mode}
              onChange={setMode}
              options={[
                { value: "attach", label: "Attach as file" },
                { value: "inline", label: "Summary in body" },
              ]}
            />
          </div>
        </div>

        {/* Live preview */}
        <div className="min-w-0">
          <p className="mb-1.5 text-sm font-medium text-slate-700">Preview</p>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            <dl className="space-y-1 border-b border-slate-200 bg-white px-4 py-3 text-xs">
              <div className="flex gap-2">
                <dt className="w-14 shrink-0 text-slate-400">From</dt>
                <dd className="truncate text-slate-700">Ledgerly on behalf of {sender}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-14 shrink-0 text-slate-400">To</dt>
                <dd className="truncate text-slate-700">{recipients.length ? recipients.join(", ") : <span className="text-slate-400">No recipients yet</span>}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-14 shrink-0 text-slate-400">Subject</dt>
                <dd className="truncate font-semibold text-slate-900">{subject || <span className="font-normal text-slate-400">(no subject)</span>}</dd>
              </div>
            </dl>
            <div className="max-h-[420px] space-y-4 overflow-y-auto bg-white px-5 py-4">
              <p className="whitespace-pre-line text-sm text-slate-700">{message}</p>
              {mode === "inline" ? (
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Ledgerly</p>
                  <p className="text-base font-semibold text-slate-900">{doc.title}</p>
                  <p className="mb-3 text-xs text-slate-500">{doc.subtitle}</p>
                  <ReportView doc={{ ...doc, tables: [] }} compact />
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[10px] font-bold uppercase text-brand-700 ring-1 ring-slate-200">
                    {format}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-slate-800">{file.filename}</p>
                    <p className="text-xs text-slate-500">
                      {FORMAT_LABEL[format]} · {formatBytes(byteLength(file.content))}
                    </p>
                  </div>
                </div>
              )}
              <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">Sent with Ledgerly · You received this because {sender} shared a report with you.</p>
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
            <span aria-hidden>●</span> Demo mode: no email is actually sent.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary" onClick={send}>
          Send (simulated)
        </button>
      </div>
    </Modal>
  );
}

export function FormatSelect({ templateId, value, onChange, id }: { templateId: TemplateId; value: OutputFormat; onChange: (f: OutputFormat) => void; id?: string }) {
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value as OutputFormat)}>
      {TEMPLATES[templateId].formats.map((f) => (
        <option key={f} value={f}>
          {FORMAT_LABEL[f]}
        </option>
      ))}
    </select>
  );
}
