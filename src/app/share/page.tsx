"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { WalletIcon } from "@/components/icons";
import { ReportView } from "@/components/cloud/ReportView";
import { saveFile } from "@/components/cloud/hooks";
import { STORAGE_KEYS } from "@/lib/cloud/keys";
import { decodeSnapshot, hashPasscode, isExpired, snapshotDoc, type Snapshot } from "@/lib/cloud/share";
import { toHTML, toMarkdown } from "@/lib/cloud/templates";
import { exactTime } from "@/lib/cloud/time";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "invalid" }
  | { kind: "expired"; snapshot: Snapshot }
  | { kind: "revoked" }
  | { kind: "ok"; snapshot: Snapshot };

/** Only knows about links revoked in this same browser (there is no server). */
function revokedHere(id: string): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.shares);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) && list.some((l) => l && typeof l === "object" && (l as { id?: unknown }).id === id && (l as { revoked?: unknown }).revoked === true);
  } catch {
    return false;
  }
}

export default function SharePage() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const encoded = window.location.hash.slice(1);
      if (!encoded) return setState({ kind: "missing" });
      const snapshot = await decodeSnapshot(encoded);
      if (cancelled) return;
      if (!snapshot) return setState({ kind: "invalid" });
      if (revokedHere(snapshot.id)) return setState({ kind: "revoked" });
      if (isExpired(snapshot, Date.now())) return setState({ kind: "expired", snapshot });
      setUnlocked(!snapshot.passHash);
      setState({ kind: "ok", snapshot });
    };
    void load();
    const onHash = () => void load();
    window.addEventListener("hashchange", onHash);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50/70 to-slate-50">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
            <WalletIcon width={18} height={18} />
          </span>
          <span className="font-semibold text-slate-900">Ledgerly</span>
        </Link>
        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-500">Read-only snapshot</span>
      </header>
      <main className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        {state.kind === "loading" && (
          <div className="card space-y-4 p-8">
            <div className="skeleton h-7 w-56" />
            <div className="skeleton h-4 w-40" />
            <div className="grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-16" />
              ))}
            </div>
            <div className="skeleton h-40" />
          </div>
        )}
        {state.kind === "missing" && <Notice icon="🔗" title="No report in this link" body="This page shows reports shared from Ledgerly. Ask the sender for the full link, including everything after the # sign." />}
        {state.kind === "invalid" && <Notice icon="⚠️" title="This link is damaged" body="The report couldn't be read. The link may have been cut off when it was copied. Ask the sender to share it again." />}
        {state.kind === "revoked" && <Notice icon="⊘" title="This link was revoked" body="The person who shared this report revoked the link." />}
        {state.kind === "expired" && (
          <Notice icon="⏳" title="This link has expired" body={`It stopped working on ${exactTime(state.snapshot.expiresAt!)}. Ask the sender for a new link.`} />
        )}
        {state.kind === "ok" && (unlocked ? <Report snapshot={state.snapshot} /> : <PasscodeGate snapshot={state.snapshot} onUnlock={() => setUnlocked(true)} />)}
        <p className="mt-8 text-center text-xs leading-relaxed text-slate-400">
          This snapshot lives entirely inside the link (after the #), which browsers never send to a server.
          <br />
          <Link href="/" className="font-medium text-brand-600 hover:text-brand-700">
            Track your own expenses with Ledgerly →
          </Link>
        </p>
      </main>
    </div>
  );
}

function Report({ snapshot }: { snapshot: Snapshot }) {
  const doc = useMemo(() => snapshotDoc(snapshot), [snapshot]);
  const slug = doc.title.toLowerCase().replace(/\s+/g, "-");
  return (
    <article className="card overflow-hidden">
      <div className="border-b border-slate-100 bg-white px-6 py-6 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Shared report</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{doc.title}</h1>
        <p className="text-slate-500">{doc.subtitle}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>Snapshot taken {exactTime(snapshot.createdAt)}</span>
          <span>{snapshot.expiresAt ? `Available until ${exactTime(snapshot.expiresAt)}` : "No expiry"}</span>
        </div>
        {snapshot.allowDownload && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => saveFile(toHTML(doc), "text/html;charset=utf-8", `${slug}.html`)}>
              Download HTML
            </button>
            <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => saveFile(toMarkdown(doc), "text/markdown;charset=utf-8", `${slug}.md`)}>
              Download Markdown
            </button>
          </div>
        )}
      </div>
      <div className="px-6 py-6 sm:px-8">
        <ReportView doc={doc} />
      </div>
    </article>
  );
}

function PasscodeGate({ snapshot, onUnlock }: { snapshot: Snapshot; onUnlock: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState(false);
  return (
    <form
      className="card mx-auto max-w-sm p-6 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (hashPasscode(code, snapshot.id) === snapshot.passHash) onUnlock();
        else setError(true);
      }}
    >
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-2xl" aria-hidden>
        🔒
      </span>
      <h1 className="mt-3 text-lg font-semibold text-slate-900">Enter the passcode</h1>
      <p className="mt-1 text-sm text-slate-500">The sender protected this report with a passcode.</p>
      <label htmlFor="passcode" className="sr-only">
        Passcode
      </label>
      <input
        id="passcode"
        autoFocus
        type="password"
        autoComplete="off"
        className="field mt-4 text-center"
        value={code}
        aria-invalid={error}
        aria-describedby={error ? "passcode-error" : undefined}
        onChange={(e) => {
          setCode(e.target.value);
          setError(false);
        }}
      />
      {error && (
        <p id="passcode-error" className="mt-2 text-sm text-rose-600">
          That passcode isn&apos;t right.
        </p>
      )}
      <button className="btn-primary mt-4 w-full" type="submit" disabled={!code}>
        View report
      </button>
    </form>
  );
}

function Notice({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="card mx-auto max-w-md px-6 py-12 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-2xl" aria-hidden>
        {icon}
      </span>
      <h1 className="mt-3 text-lg font-semibold text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{body}</p>
    </div>
  );
}
