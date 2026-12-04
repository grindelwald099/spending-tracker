"use client";

import { useMemo, useState } from "react";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { DownloadIcon } from "@/components/icons";
import { buildReport, defaultParams, FORMAT_LABEL, TEMPLATE_ORDER, TEMPLATES, toMarkdown, toSlack } from "@/lib/cloud/templates";
import { INTEGRATIONS } from "@/lib/cloud/integrations";
import type { IntegrationId, OutputFormat, TemplateId, TemplateParams } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";
import { ReportView } from "./ReportView";
import { PeriodPicker } from "./TemplateFields";
import { RestoreBackupButton } from "./RestoreBackup";
import { copyText } from "./hooks";
import { Menu } from "./ui";
import type { HubActions } from "./ExportHub";

export function TemplatesTab({ actions }: { actions: HubActions }) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {TEMPLATE_ORDER.map((id) => (
        <TemplateCard key={id} id={id} actions={actions} />
      ))}
    </div>
  );
}

function TemplateCard({ id, actions }: { id: TemplateId; actions: HubActions }) {
  const t = TEMPLATES[id];
  const { expenses } = useExpenses();
  const { downloadNow, connections } = useCloud();
  const { toast } = useToast();
  const [params, setParams] = useState<TemplateParams>(() => defaultParams(id));
  const [format, setFormat] = useState<OutputFormat>(t.formats[0]);
  const doc = useMemo(() => buildReport(id, expenses, params), [id, expenses, params]);
  const empty = expenses.length === 0;
  const isReport = id !== "backup" && id !== "raw";

  const sendItems = INTEGRATIONS.map((i) => ({
    label: i.id === "sheets" ? "Google Sheets (rows)" : i.name,
    icon: <BrandMark id={i.id} size={20} />,
    hint: connections[i.id] ? undefined : "Connect",
    disabled: empty,
    onSelect: () => actions.sendTo(i.id as IntegrationId, { templateId: id, params, format }),
  }));

  async function copy(kind: "md" | "slack") {
    const ok = await copyText(kind === "md" ? toMarkdown(doc) : toSlack(doc));
    toast(ok ? `Copied ${kind === "md" ? "as Markdown" : "for Slack"}` : "Couldn't copy to the clipboard.", { kind: ok ? "success" : "error" });
  }

  return (
    <article className="card flex min-w-0 flex-col p-5">
      <header className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl" aria-hidden>
          {t.icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-slate-900">{t.name}</h3>
          <p className="text-sm text-slate-500">{t.description}</p>
        </div>
      </header>

      <div className="mt-4 flex-1 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3" aria-label={`${t.name} preview`}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Live preview</span>
          {t.param ? (
            <PeriodPicker
              templateId={id}
              params={params}
              onChange={setParams}
              expenses={expenses}
              className="rounded-md border border-slate-200 bg-white py-1 pl-2 pr-7 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          ) : (
            <span className="text-[11px] text-slate-400">{doc.subtitle}</span>
          )}
        </div>
        {empty ? <p className="py-6 text-center text-xs text-slate-400">Add expenses to see a preview.</p> : <ReportView doc={doc} compact />}
      </div>

      <footer className="mt-4 flex flex-wrap items-center gap-2">
        {t.formats.length > 1 ? (
          <select
            aria-label={`${t.name} format`}
            value={format}
            onChange={(e) => setFormat(e.target.value as OutputFormat)}
            className="rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-8 text-sm text-slate-700 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            {t.formats.map((f) => (
              <option key={f} value={f}>
                {FORMAT_LABEL[f]}
              </option>
            ))}
          </select>
        ) : (
          <span className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">{FORMAT_LABEL[format]}</span>
        )}
        <button className="btn-primary" disabled={empty} onClick={() => downloadNow(id, params, format)}>
          <DownloadIcon width={16} height={16} /> Download
        </button>
        <Menu label={`Send ${t.name} to…`} items={sendItems} trigger={<>Send to… <span aria-hidden>▾</span></>} />
        {t.shareable && (
          <button className="btn-secondary" disabled={empty} onClick={() => actions.openShare(id === "monthly" ? "monthly" : "category", params.month)}>
            Share link
          </button>
        )}
        {isReport && (
          <Menu
            label={`Copy ${t.name}`}
            align="right"
            triggerClassName="btn-secondary px-3"
            trigger={<span aria-label="Copy as text">⧉</span>}
            items={[
              { label: "Copy as Markdown", onSelect: () => copy("md"), disabled: empty },
              { label: "Copy for Slack", onSelect: () => copy("slack"), disabled: empty },
            ]}
          />
        )}
        {id === "backup" && <RestoreBackupButton />}
      </footer>
    </article>
  );
}
