"use client";

import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { Spinner } from "@/components/ExpenseForm";
import { INTEGRATIONS, sampleWebhookPayload, type IntegrationDef } from "@/lib/cloud/integrations";
import { formatBytes } from "@/lib/cloud/time";
import type { IntegrationId } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";
import { useNow } from "./hooks";
import { ConfirmDialog, Pill, RelTime, Toggle } from "./ui";
import type { HubActions } from "./ExportHub";

export function IntegrationsTab({ actions }: { actions: HubActions }) {
  const now = useNow();
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {INTEGRATIONS.map((def) => (
        <IntegrationCard key={def.id} def={def} now={now} actions={actions} />
      ))}
    </div>
  );
}

function IntegrationCard({ def, now, actions }: { def: IntegrationDef; now: number | null; actions: HubActions }) {
  const { connections, isSyncing, disconnect, connect } = useCloud();
  const [confirm, setConfirm] = useState(false);
  const conn = connections[def.id];
  const syncing = isSyncing(def.id);

  const status = !conn ? (
    <Pill tone="slate">Not connected</Pill>
  ) : syncing ? (
    <Pill tone="blue" pulse>
      Syncing
    </Pill>
  ) : conn.error ? (
    <Pill tone="red">Error</Pill>
  ) : (
    <Pill tone="green">Connected</Pill>
  );

  return (
    <article className="card flex min-w-0 flex-col p-5">
      <div className="flex items-start gap-3">
        <BrandMark id={def.id} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">{def.name}</h3>
            {status}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{def.description}</p>
        </div>
      </div>

      {conn && (
        <dl className="mt-4 space-y-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Account</dt>
            <dd className="truncate font-medium text-slate-700" title={conn.account}>
              {conn.account}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Last sync</dt>
            <dd className="text-slate-700">{conn.lastSyncAt ? <RelTime at={conn.lastSyncAt} now={now} /> : "Never"}</dd>
          </div>
          {def.quota && (
            <div className="pt-1">
              <div className="mb-1 flex justify-between text-slate-500">
                <dt>Storage</dt>
                <dd>
                  {formatBytes(conn.usedBytes)} of {formatBytes(def.quota)}
                </dd>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200" role="meter" aria-valuemin={0} aria-valuemax={def.quota} aria-valuenow={conn.usedBytes} aria-label={`${def.name} storage used`}>
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (conn.usedBytes / def.quota) * 100)}%` }} />
              </div>
            </div>
          )}
          {conn.error && <p className="pt-1 text-rose-600">{conn.error}</p>}
        </dl>
      )}

      {conn && def.id === "sheets" && <SheetList now={now} />}
      {conn && def.id === "webhook" && <WebhookPanel />}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {!conn ? (
          <button className="btn-primary" onClick={() => actions.openConnect(def.id)}>
            Connect
          </button>
        ) : (
          <>
            {def.id === "email" && (
              <button className="btn-primary" onClick={() => actions.sendTo("email", { templateId: "monthly", params: {} })}>
                Compose email
              </button>
            )}
            {def.id === "sheets" && (
              <button className="btn-primary" onClick={() => actions.sendTo("sheets", { templateId: "raw", params: {} })}>
                New sheet export
              </button>
            )}
            {conn.error && (
              <button className="btn-secondary" onClick={() => connect(def.id as IntegrationId, conn.webhookUrl ? { webhookUrl: conn.webhookUrl } : undefined)}>
                Reconnect
              </button>
            )}
            <button className="btn-secondary" onClick={() => setConfirm(true)}>
              Disconnect
            </button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        title={`Disconnect ${def.name}?`}
        body={
          <>
            Ledgerly will stop sending exports to {def.name}. Schedules that use it will fail until you reconnect.
            {def.id === "sheets" && " Synced sheets stop updating."}
          </>
        }
        confirmLabel="Disconnect"
        onConfirm={() => disconnect(def.id)}
        onClose={() => setConfirm(false)}
      />
    </article>
  );
}

function SheetList({ now }: { now: number | null }) {
  const { sheets, setSheetSync, removeSheet } = useCloud();
  if (!sheets.length) return null;
  return (
    <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
      {sheets.map((s) => (
        <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800">
              {s.spreadsheet} <span className="text-slate-400">›</span> {s.sheet}
            </p>
            <p className="text-xs text-slate-500" aria-live="polite">
              {s.syncing ? (
                <span className="inline-flex items-center gap-1 text-sky-700">
                  <Spinner className="h-3 w-3" /> Syncing…
                </span>
              ) : s.lastSyncedAt ? (
                <>
                  Synced <RelTime at={s.lastSyncedAt} now={now} /> · {s.rows} rows
                </>
              ) : (
                "Not synced yet"
              )}
            </p>
          </div>
          <Toggle checked={s.keepInSync} onChange={(v) => setSheetSync(s.id, v)} label={`Keep ${s.spreadsheet} in sync`} />
          <button onClick={() => removeSheet(s.id)} className="text-slate-300 hover:text-rose-500" aria-label={`Remove ${s.spreadsheet}`}>
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}

function WebhookPanel() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [payload] = useState(() => JSON.stringify(sampleWebhookPayload(new Date()), null, 2));

  return (
    <div className="mt-3">
      <button className="text-xs font-medium text-brand-600 hover:text-brand-700" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide" : "Show"} sample payload
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <pre className="max-h-56 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-100">
            <span className="text-slate-400">POST · Content-Type: application/json{"\n"}X-Ledgerly-Signature: sha256=…{"\n\n"}</span>
            {payload}
          </pre>
          <button
            className="btn-secondary w-full"
            disabled={testing}
            onClick={() => {
              setTesting(true);
              setTimeout(() => {
                setTesting(false);
                toast("Test event delivered · 200 OK (simulated, no request was made)");
              }, 900);
            }}
          >
            {testing ? (
              <>
                <Spinner /> Sending test…
              </>
            ) : (
              "Send test event"
            )}
          </button>
        </div>
      )}
    </div>
  );
}
