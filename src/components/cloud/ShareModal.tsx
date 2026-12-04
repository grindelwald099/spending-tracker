"use client";

import { useCallback, useState } from "react";
import { Modal } from "@/components/Modal";
import { Spinner } from "@/components/ExpenseForm";
import { useExpenses } from "@/components/ExpensesProvider";
import { useToast } from "@/components/ToastProvider";
import { addMonths, categoryAnalysis, monthKeyOf, monthLabel, monthlySummary } from "@/lib/cloud/templates";
import { encodeSnapshot, EXPIRY_OPTIONS, expiryFrom, hashPasscode, shareUrl, snapshotData, type ExpiryId, type Snapshot } from "@/lib/cloud/share";
import { exactTime } from "@/lib/cloud/time";
import type { ShareKind, ShareLink } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { copyText, newId } from "./hooks";
import { QRCode } from "./QRCode";
import { PeriodPicker } from "./TemplateFields";
import { Field, Segmented } from "./ui";

export interface ShareOptions {
  kind: ShareKind;
  month: string;
  expiry: ExpiryId;
  allowDownload: boolean;
  passcode: string;
}

/** Builds a snapshot link from current data and stores it in the share list. */
export function useCreateShare() {
  const { expenses } = useExpenses();
  const { addShare } = useCloud();
  return useCallback(
    async (o: ShareOptions): Promise<ShareLink> => {
      const now = Date.now();
      const id = newId("s").slice(2);
      const data = o.kind === "monthly" ? monthlySummary(expenses, o.month) : categoryAnalysis(expenses);
      const snapshot: Snapshot = {
        v: 1,
        id,
        kind: o.kind,
        createdAt: now,
        expiresAt: expiryFrom(o.expiry, now),
        allowDownload: o.allowDownload,
        passHash: o.passcode ? hashPasscode(o.passcode, id) : undefined,
        data: snapshotData(o.kind, data),
      };
      const url = shareUrl(window.location.origin, await encodeSnapshot(snapshot));
      const link: ShareLink = {
        id,
        title: o.kind === "monthly" ? `Monthly Summary · ${monthLabel(o.month)}` : "Category Analysis · last 6 months",
        kind: o.kind,
        url,
        createdAt: now,
        expiresAt: snapshot.expiresAt,
        allowDownload: o.allowDownload,
        hasPasscode: !!o.passcode,
        revoked: false,
      };
      addShare(link);
      return link;
    },
    [expenses, addShare],
  );
}

export function ShareModal({ initialKind = "monthly", initialMonth, onClose }: { initialKind?: ShareKind; initialMonth?: string; onClose: () => void }) {
  const { expenses } = useExpenses();
  const { toast } = useToast();
  const create = useCreateShare();
  const [opts, setOpts] = useState<ShareOptions>({
    kind: initialKind,
    month: initialMonth ?? addMonths(monthKeyOf(new Date()), -1),
    expiry: "7d",
    allowDownload: false,
    passcode: "",
  });
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<ShareLink | null>(null);
  const passError = opts.passcode && !/^\S{4,20}$/.test(opts.passcode) ? "Use 4–20 characters with no spaces." : null;

  async function submit() {
    if (passError) return;
    setBusy(true);
    try {
      setLink(await create(opts));
    } catch {
      toast("Couldn't create the link. Please try again.", { kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (link) {
    return (
      <Modal open size="lg" title="Your link is ready" description="Anyone with this link can view the snapshot. The data lives in the link itself, never on a server." onClose={onClose}>
        <div className="flex flex-col gap-5 sm:flex-row">
          <div className="flex shrink-0 flex-col items-center gap-2">
            <div className="rounded-2xl border border-slate-200 p-2">
              <QRCode value={link.url} size={176} />
            </div>
            <p className="text-xs text-slate-500">Scan to open on a phone</p>
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm font-semibold text-slate-900">{link.title}</p>
            <div className="flex gap-2">
              <input readOnly value={link.url} aria-label="Share link" className="field font-mono text-xs" onFocus={(e) => e.target.select()} />
              <button
                className="btn-primary shrink-0"
                data-autofocus
                onClick={async () => toast((await copyText(link.url)) ? "Link copied" : "Couldn't copy. Select the link and copy it manually.", { kind: "info" })}
              >
                Copy
              </button>
            </div>
            <ul className="space-y-1 text-sm text-slate-600">
              <li>⏱ {link.expiresAt ? `Expires ${exactTime(link.expiresAt)}` : "Never expires"}</li>
              <li>{link.allowDownload ? "⬇ Viewers can download the report" : "👁 View only"}</li>
              <li>{link.hasPasscode ? "🔒 Passcode required (simulated)" : "🔓 No passcode"}</li>
              <li className="text-xs text-slate-400">{link.url.length.toLocaleString("en-US")} characters · compressed snapshot</li>
            </ul>
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex text-sm font-medium text-brand-600 hover:text-brand-700">
              Open in a new tab ↗
            </a>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <button className="btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open size="lg" title="Create a share link" description="Publish a read-only snapshot of a report." onClose={onClose}>
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Report</p>
          <Segmented
            label="Report"
            value={opts.kind}
            onChange={(kind) => setOpts((o) => ({ ...o, kind }))}
            options={[
              { value: "monthly", label: "Monthly Summary" },
              { value: "category", label: "Category Analysis" },
            ]}
          />
        </div>
        {opts.kind === "monthly" && (
          <Field label="Month" htmlFor="share-month">
            <PeriodPicker id="share-month" templateId="monthly" params={{ month: opts.month }} onChange={(p) => setOpts((o) => ({ ...o, month: p.month! }))} expenses={expenses} />
          </Field>
        )}
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Expires after</p>
          <Segmented label="Expiry" value={opts.expiry} onChange={(expiry) => setOpts((o) => ({ ...o, expiry }))} options={EXPIRY_OPTIONS.map((e) => ({ value: e.id, label: e.label }))} />
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700">Access</p>
          <Segmented
            label="Access"
            value={opts.allowDownload ? "download" : "view"}
            onChange={(v) => setOpts((o) => ({ ...o, allowDownload: v === "download" }))}
            options={[
              { value: "view", label: "View only" },
              { value: "download", label: "Allow download" },
            ]}
          />
        </div>
        <Field
          label="Passcode (optional)"
          htmlFor="share-pass"
          error={passError}
          hint="Simulated protection: viewers are asked for it, but the data is still inside the link."
        >
          <input
            id="share-pass"
            className="field"
            autoComplete="off"
            value={opts.passcode}
            maxLength={20}
            onChange={(e) => setOpts((o) => ({ ...o, passcode: e.target.value }))}
          />
        </Field>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn-primary min-w-[140px]" onClick={submit} disabled={busy || !!passError || expenses.length === 0}>
          {busy ? (
            <>
              <Spinner /> Creating…
            </>
          ) : (
            "Create link"
          )}
        </button>
      </div>
    </Modal>
  );
}
