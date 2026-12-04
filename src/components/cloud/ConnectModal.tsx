"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { Spinner } from "@/components/ExpenseForm";
import { INTEGRATION_BY_ID, isValidWebhookUrl } from "@/lib/cloud/integrations";
import type { IntegrationId } from "@/lib/cloud/types";
import { useToast } from "@/components/ToastProvider";
import { useCloud } from "./CloudProvider";
import { BrandMark } from "./BrandMark";

/** A realistic-looking but entirely simulated OAuth consent screen. */
export function ConnectModal({ id, onClose, onConnected }: { id: IntegrationId | null; onClose: () => void; onConnected?: (id: IntegrationId) => void }) {
  const { connect } = useCloud();
  const { toast } = useToast();
  const [phase, setPhase] = useState<"consent" | "authorizing">("consent");
  const [url, setUrl] = useState("https://hooks.example.com/ledgerly");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    setPhase("consent");
    setTouched(false);
  }, [id]);

  if (!id) return null;
  const def = INTEGRATION_BY_ID[id];
  const urlError = id === "webhook" && !isValidWebhookUrl(url) ? "Enter an https:// URL." : null;

  function authorize() {
    setTouched(true);
    if (urlError || !id) return;
    setPhase("authorizing");
    setTimeout(() => {
      connect(id, id === "webhook" ? { webhookUrl: url.trim() } : undefined);
      toast(`${def.name} connected (simulated)`);
      onConnected?.(id);
      onClose();
    }, 1300);
  }

  return (
    <Modal open title={`Connect ${def.name}`} description="Simulated sign-in. Nothing is sent to any service." onClose={phase === "authorizing" ? () => {} : onClose}>
      <div className="overflow-hidden rounded-2xl border border-slate-200">
        <div className="flex items-center justify-center gap-4 bg-slate-50 px-6 py-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-lg font-bold text-white shadow-sm">L</span>
          <span className="flex items-center gap-1 text-slate-300" aria-hidden>
            <span className="h-1 w-1 rounded-full bg-current" />
            <span className="h-1 w-1 rounded-full bg-current" />
            <span className="h-1 w-1 rounded-full bg-current" />
          </span>
          <BrandMark id={id} size={48} />
        </div>
        <div className="space-y-4 px-5 py-5">
          <div className="text-center">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{def.vendor} · sign in</p>
            <h3 className="mt-1 text-base font-semibold text-slate-900">Ledgerly wants to access your {def.name} account</h3>
          </div>

          {id === "webhook" ? (
            <div>
              <label htmlFor="webhook-url" className="mb-1 block text-sm font-medium text-slate-700">
                Endpoint URL
              </label>
              <input
                id="webhook-url"
                className="field font-mono text-xs"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={() => setTouched(true)}
                aria-invalid={!!(touched && urlError)}
                disabled={phase === "authorizing"}
              />
              {touched && urlError ? (
                <p className="mt-1 text-xs text-rose-600">{urlError}</p>
              ) : (
                <p className="mt-1 text-xs text-slate-500">Demo only: no request is ever made to this URL.</p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-600" aria-hidden>
                Y
              </span>
              <div className="min-w-0 text-sm">
                <p className="font-medium text-slate-800">Demo account</p>
                <p className="truncate text-slate-500">{def.account}</p>
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">This will allow Ledgerly to:</p>
            <ul className="space-y-2">
              {def.permissions.map((p) => (
                <li key={p} className="flex gap-2 text-sm text-slate-600">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-emerald-700" aria-hidden>
                    ✓
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            You can disconnect at any time from the Export Hub. In this demo the connection is stored only in this browser.
          </p>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-secondary" onClick={onClose} disabled={phase === "authorizing"}>
          Cancel
        </button>
        <button className="btn-primary min-w-[130px]" onClick={authorize} disabled={phase === "authorizing"} data-autofocus>
          {phase === "authorizing" ? (
            <>
              <Spinner /> Authorizing…
            </>
          ) : (
            "Authorize"
          )}
        </button>
      </div>
    </Modal>
  );
}
