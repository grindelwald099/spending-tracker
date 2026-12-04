import { categoryDoc, monthlyDoc, monthlyInsights, type CategoryAnalysisData, type MonthlySummaryData, type ReportDoc } from "./templates";
import type { ShareKind } from "./types";

/**
 * Share links carry a self-contained snapshot in the URL fragment (after "#").
 * Browsers never send the fragment to a server, so the data stays between the
 * person who shares the link and the person who opens it.
 */
export interface Snapshot {
  v: 1;
  id: string;
  kind: ShareKind;
  createdAt: number;
  expiresAt: number | null;
  allowDownload: boolean;
  /** Simulated passcode check (FNV-1a hash). Not real security: the data is in the link. */
  passHash?: string;
  data: Omit<MonthlySummaryData, "insights"> | CategoryAnalysisData;
}

export const EXPIRY_OPTIONS = [
  { id: "1d", label: "1 day", ms: 86_400_000 },
  { id: "7d", label: "7 days", ms: 7 * 86_400_000 },
  { id: "30d", label: "30 days", ms: 30 * 86_400_000 },
  { id: "never", label: "Never", ms: null },
] as const;

export type ExpiryId = (typeof EXPIRY_OPTIONS)[number]["id"];

export function expiryFrom(id: ExpiryId, now: number): number | null {
  const opt = EXPIRY_OPTIONS.find((o) => o.id === id);
  return opt?.ms == null ? null : now + opt.ms;
}

export function isExpired(s: Pick<Snapshot, "expiresAt">, now: number): boolean {
  return s.expiresAt !== null && now >= s.expiresAt;
}

export function hashPasscode(code: string, salt: string): string {
  let h = 0x811c9dc5;
  for (const ch of `${salt}:${code}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/* ---------- base64url + optional deflate ---------- */

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const canCompress = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

async function transform(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const piped = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(piped).arrayBuffer());
}

/** Snapshot → compact URL-safe string ("z" = deflated, "j" = plain JSON). */
export async function encodeSnapshot(s: Snapshot): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(s));
  if (canCompress()) {
    try {
      return "z" + toBase64Url(await transform(json, new CompressionStream("deflate-raw")));
    } catch {
      /* fall through to plain encoding */
    }
  }
  return "j" + toBase64Url(json);
}

export async function decodeSnapshot(encoded: string): Promise<Snapshot | null> {
  try {
    const kind = encoded[0];
    let bytes = fromBase64Url(encoded.slice(1));
    if (kind === "z") {
      if (!canCompress()) return null;
      bytes = await transform(bytes, new DecompressionStream("deflate-raw"));
    } else if (kind !== "j") return null;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isSnapshot(v: unknown): v is Snapshot {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  if (s.v !== 1 || typeof s.id !== "string" || typeof s.createdAt !== "number") return false;
  if (!(s.expiresAt === null || typeof s.expiresAt === "number")) return false;
  if (!s.data || typeof s.data !== "object") return false;
  const d = s.data as Record<string, unknown>;
  if (s.kind === "monthly") return typeof d.month === "string" && Array.isArray(d.byCategory) && Array.isArray(d.biggest);
  if (s.kind === "category") return Array.isArray(d.months) && Array.isArray(d.categories);
  return false;
}

/** Strips derived fields so links stay short; insights are regenerated when opened. */
export function snapshotData(kind: ShareKind, data: MonthlySummaryData | CategoryAnalysisData): Snapshot["data"] {
  if (kind === "monthly") {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { insights, ...rest } = data as MonthlySummaryData;
    return rest;
  }
  return data;
}

export function snapshotDoc(s: Snapshot): ReportDoc {
  if (s.kind === "monthly") {
    const d = s.data as Omit<MonthlySummaryData, "insights">;
    return monthlyDoc({ ...d, insights: monthlyInsights(d) });
  }
  return categoryDoc(s.data as CategoryAnalysisData);
}

export function shareUrl(origin: string, encoded: string): string {
  return `${origin}/share#${encoded}`;
}
