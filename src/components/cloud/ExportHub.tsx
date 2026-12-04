"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { PageHeader } from "@/components/PageHeader";
import { defaultParams, TEMPLATES, templateLabel } from "@/lib/cloud/templates";
import { INTEGRATION_BY_ID } from "@/lib/cloud/integrations";
import type { IntegrationId, OutputFormat, Schedule, ShareKind, TemplateId, TemplateParams } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { ConnectModal } from "./ConnectModal";
import { EmailComposer, type ComposerPreset } from "./EmailComposer";
import { SheetsExportModal } from "./SheetsExportModal";
import { ScheduleModal } from "./ScheduleModal";
import { ShareModal } from "./ShareModal";
import { TemplatesTab } from "./TemplatesTab";
import { IntegrationsTab } from "./IntegrationsTab";
import { SchedulesTab } from "./SchedulesTab";
import { linkState, SharesTab } from "./SharesTab";
import { HistoryTab } from "./HistoryTab";
import { useNow } from "./hooks";
import { DemoBadge } from "./ui";

const TABS = [
  { id: "templates", label: "Templates" },
  { id: "integrations", label: "Integrations" },
  { id: "schedules", label: "Schedules" },
  { id: "shared", label: "Shared links" },
  { id: "history", label: "History" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export interface SendRequest {
  templateId: TemplateId;
  params: TemplateParams;
  format?: OutputFormat;
}

export interface HubActions {
  sendTo: (dest: IntegrationId, req: SendRequest) => void;
  openConnect: (id: IntegrationId) => void;
  openSchedule: (s: Schedule | null) => void;
  openShare: (kind: ShareKind, month?: string) => void;
}

type ModalState =
  | { kind: "none" }
  | { kind: "connect"; id: IntegrationId; then?: () => void }
  | { kind: "email"; preset: ComposerPreset }
  | { kind: "sheets" }
  | { kind: "schedule"; existing: Schedule | null }
  | { kind: "share"; shareKind: ShareKind; month?: string };

function tabFromHash(): TabId {
  const h = window.location.hash.slice(1);
  return TABS.some((t) => t.id === h) ? (h as TabId) : "templates";
}

export function ExportHub() {
  const { expenses, status } = useExpenses();
  const cloud = useCloud();
  const { toast } = useToast();
  const now = useNow();
  const [tab, setTab] = useState<TabId>("templates");
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const close = useCallback(() => setModal({ kind: "none" }), []);

  // Tabs are deep-linkable (#history etc.) and follow hash changes from links elsewhere.
  useEffect(() => {
    setTab(tabFromHash());
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function selectTab(id: TabId) {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  }

  const { connections, enqueue } = cloud;
  const actions = useMemo<HubActions>(() => {
    const perform = (dest: IntegrationId, req: SendRequest) => {
      const params = TEMPLATES[req.templateId].param ? { ...defaultParams(req.templateId), ...req.params } : {};
      const format = req.format ?? TEMPLATES[req.templateId].formats[0];
      if (dest === "email") return setModal({ kind: "email", preset: { templateId: req.templateId, params, format } });
      if (dest === "sheets") return setModal({ kind: "sheets" });
      enqueue({ templateId: req.templateId, params, format, destination: dest, label: templateLabel(req.templateId, params) });
      toast(`Queued for ${INTEGRATION_BY_ID[dest].name}`, { kind: "info" });
    };
    return {
      sendTo: (dest, req) => {
        if (!connections[dest]) setModal({ kind: "connect", id: dest, then: () => perform(dest, req) });
        else perform(dest, req);
      },
      openConnect: (id) => setModal({ kind: "connect", id }),
      openSchedule: (existing) => setModal({ kind: "schedule", existing }),
      openShare: (shareKind, month) => setModal({ kind: "share", shareKind, month }),
    };
  }, [connections, enqueue, toast]);

  const counts: Partial<Record<TabId, number>> = {
    integrations: Object.keys(cloud.connections).length,
    schedules: cloud.schedules.filter((s) => s.active).length,
    shared: now === null ? 0 : cloud.shares.filter((l) => ["active", "soon"].includes(linkState(l, now))).length,
    history: cloud.history.length,
  };

  const loading = !cloud.ready || status !== "ready";

  return (
    <>
      <PageHeader
        title="Export Hub"
        subtitle="Send, share and schedule your expense reports, wherever your team works."
        actions={
          <DemoBadge />
        }
      />

      {!loading && expenses.length === 0 && (
        <div className="mb-6 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm text-brand-800">
          You don&apos;t have any expenses yet. Add some (or load the sample data from the dashboard) to start exporting.
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Overview label="Connected apps" value={loading ? null : counts.integrations ?? 0} hint="of 8" />
        <Overview label="Active schedules" value={loading ? null : counts.schedules ?? 0} />
        <Overview label="Live share links" value={loading || now === null ? null : counts.shared ?? 0} />
        <Overview label="Exports logged" value={loading ? null : counts.history ?? 0} hint="last 100" />
      </div>

      <div className="-mx-4 mb-6 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Export Hub sections" className="flex min-w-max gap-1">
          {TABS.map((t) => {
            const active = tab === t.id;
            const count = counts[t.id];
            return (
              <button
                key={t.id}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={active}
                aria-controls={`panel-${t.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectTab(t.id)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                  const i = TABS.findIndex((x) => x.id === t.id) + (e.key === "ArrowRight" ? 1 : -1);
                  const next = TABS[(i + TABS.length) % TABS.length];
                  selectTab(next.id);
                  document.getElementById(`tab-${next.id}`)?.focus();
                }}
                className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                  active ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {t.label}
                {!loading && count ? (
                  <span className={`rounded-full px-1.5 text-[11px] font-semibold ${active ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-500"}`}>{count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {loading ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card space-y-3 p-5">
                <div className="skeleton h-5 w-40" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-28 w-full" />
              </div>
            ))}
          </div>
        ) : tab === "templates" ? (
          <TemplatesTab actions={actions} />
        ) : tab === "integrations" ? (
          <IntegrationsTab actions={actions} />
        ) : tab === "schedules" ? (
          <SchedulesTab actions={actions} />
        ) : tab === "shared" ? (
          <SharesTab actions={actions} />
        ) : (
          <HistoryTab />
        )}
      </div>

      {modal.kind === "connect" && <ConnectModal id={modal.id} onClose={close} onConnected={() => modal.then && setTimeout(modal.then, 0)} />}
      {modal.kind === "email" && <EmailComposer preset={modal.preset} onClose={close} />}
      {modal.kind === "sheets" && <SheetsExportModal onClose={close} />}
      {modal.kind === "schedule" && <ScheduleModal existing={modal.existing} onClose={close} />}
      {modal.kind === "share" && <ShareModal initialKind={modal.shareKind} initialMonth={modal.month} onClose={close} />}
    </>
  );
}

function Overview({ label, value, hint }: { label: string; value: number | null; hint?: string }) {
  return (
    <div className="card px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      {value === null ? (
        <div className="skeleton mt-1.5 h-6 w-10" />
      ) : (
        <p className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">
          {value}
          {hint && <span className="ml-1 text-xs font-normal text-slate-400">{hint}</span>}
        </p>
      )}
    </div>
  );
}
