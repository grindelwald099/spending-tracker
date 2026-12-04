"use client";

import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { PlusIcon } from "@/components/icons";
import { exactTime, relativeTime } from "@/lib/cloud/time";
import type { ShareLink } from "@/lib/cloud/types";
import { useCloud } from "./CloudProvider";
import { copyText, useNow } from "./hooks";
import { QRCode } from "./QRCode";
import { ConfirmDialog, EmptyBlock, Menu, Pill, RelTime } from "./ui";
import type { HubActions } from "./ExportHub";

export const SOON_MS = 48 * 3600_000;

export function linkState(l: ShareLink, now: number): "revoked" | "expired" | "soon" | "active" {
  if (l.revoked) return "revoked";
  if (l.expiresAt !== null && now >= l.expiresAt) return "expired";
  if (l.expiresAt !== null && l.expiresAt - now < SOON_MS) return "soon";
  return "active";
}

export function SharesTab({ actions }: { actions: HubActions }) {
  const { shares } = useCloud();
  const now = useNow();

  if (!shares.length)
    return (
      <EmptyBlock
        icon="🔗"
        title="No share links yet"
        body="Publish a read-only snapshot of a Monthly Summary or Category Analysis. The data travels inside the link, never through a server."
        action={
          <button className="btn-primary" onClick={() => actions.openShare("monthly")}>
            <PlusIcon width={18} height={18} /> Create share link
          </button>
        }
      />
    );

  const soon = now === null ? [] : shares.filter((l) => linkState(l, now) === "soon");

  return (
    <div className="space-y-4">
      {soon.length > 0 && now !== null && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          <span aria-hidden>⏳</span>
          <p>
            <span className="font-semibold">
              {soon.length} link{soon.length === 1 ? "" : "s"} expiring soon:
            </span>{" "}
            {soon.map((l) => `${l.title} (${relativeTime(l.expiresAt!, now)})`).join(", ")}. Create a new link if people still need access.
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Revoking hides a link here and blocks it in this browser. Copies already shared keep working until they expire.</p>
        <button className="btn-primary" onClick={() => actions.openShare("monthly")}>
          <PlusIcon width={18} height={18} /> Create share link
        </button>
      </div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {shares.map((l) => (
          <ShareRow key={l.id} link={l} now={now} />
        ))}
      </ul>
    </div>
  );
}

function ShareRow({ link, now }: { link: ShareLink; now: number | null }) {
  const { revokeShare, deleteShare } = useCloud();
  const { toast } = useToast();
  const [confirm, setConfirm] = useState<"revoke" | "delete" | null>(null);
  const [bigQr, setBigQr] = useState(false);
  const state = now === null ? "active" : linkState(link, now);
  const live = state === "active" || state === "soon";

  return (
    <li className={`card flex gap-4 p-4 ${live ? "" : "opacity-70"}`}>
      <button
        type="button"
        onClick={() => setBigQr((b) => !b)}
        className="shrink-0 self-start rounded-xl border border-slate-200 p-1.5 hover:border-brand-300"
        aria-label={bigQr ? "Shrink QR code" : "Enlarge QR code"}
        disabled={!live}
      >
        {live ? <QRCode value={link.url} size={bigQr ? 168 : 76} /> : <div className="flex h-[76px] w-[76px] items-center justify-center text-2xl text-slate-300">⊘</div>}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-slate-900">{link.title}</h3>
          {state === "revoked" ? (
            <Pill tone="slate">Revoked</Pill>
          ) : state === "expired" ? (
            <Pill tone="red">Expired</Pill>
          ) : state === "soon" ? (
            <Pill tone="amber">Expires soon</Pill>
          ) : (
            <Pill tone="green">Active</Pill>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Created <RelTime at={link.createdAt} now={now} /> ·{" "}
          {link.expiresAt === null ? (
            "never expires"
          ) : (
            <span title={exactTime(link.expiresAt)}>
              {state === "expired" ? "expired" : "expires"} {now !== null ? relativeTime(link.expiresAt, now) : ""}
            </span>
          )}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          {link.allowDownload ? "Download allowed" : "View only"} · {link.hasPasscode ? "Passcode" : "No passcode"}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {live && (
            <>
              <button
                className="btn-secondary px-3 py-1.5 text-xs"
                onClick={async () => toast((await copyText(link.url)) ? "Link copied" : "Couldn't copy the link.", { kind: "info" })}
              >
                Copy link
              </button>
              <a className="btn-secondary px-3 py-1.5 text-xs" href={link.url} target="_blank" rel="noopener noreferrer">
                Open ↗
              </a>
            </>
          )}
          <Menu
            label={`More actions for ${link.title}`}
            triggerClassName="btn-secondary px-2.5 py-1.5 text-xs"
            trigger={<span aria-hidden>⋯</span>}
            items={[
              ...(live ? [{ label: "Revoke link", danger: true, onSelect: () => setConfirm("revoke") }] : []),
              { label: "Delete from list", danger: true, onSelect: () => setConfirm("delete") },
            ]}
          />
        </div>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === "revoke" ? "Revoke this link?" : "Remove this link?"}
        body={
          confirm === "revoke"
            ? "The link will show as revoked in this browser. Because the snapshot lives inside the link, anyone who already has a copy can still open it until it expires."
            : "The link is removed from this list. It isn't revoked unless you revoke it first."
        }
        confirmLabel={confirm === "revoke" ? "Revoke" : "Remove"}
        onConfirm={() => (confirm === "revoke" ? revokeShare(link.id) : deleteShare(link.id))}
        onClose={() => setConfirm(null)}
      />
    </li>
  );
}
