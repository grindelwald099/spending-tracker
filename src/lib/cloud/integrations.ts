import type { Destination, IntegrationId } from "./types";

export interface IntegrationDef {
  id: IntegrationId;
  name: string;
  vendor: string;
  description: string;
  /** Simulated account shown after connecting. Placeholder only. */
  account: string;
  permissions: string[];
  /** Simulated storage quota in bytes; null if the service has no storage concept. */
  quota: number | null;
  /** Simulated baseline storage already in use. */
  baseUsage: number;
  /** Uploads land as files (vs. messages / rows). */
  kind: "storage" | "sheet" | "message" | "page" | "webhook";
}

const GB = 1024 ** 3;

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: "sheets",
    name: "Google Sheets",
    vendor: "Google",
    description: "Push expenses into a spreadsheet and keep it in sync.",
    account: "you@example.com",
    permissions: ["See, edit, create and delete spreadsheets that Ledgerly creates", "See your primary email address"],
    quota: 15 * GB,
    baseUsage: 3.4 * GB,
    kind: "sheet",
  },
  {
    id: "drive",
    name: "Google Drive",
    vendor: "Google",
    description: "Save reports and backups to a Ledgerly folder.",
    account: "you@example.com",
    permissions: ["See, edit, create and delete only the files Ledgerly creates", "See your primary email address"],
    quota: 15 * GB,
    baseUsage: 3.4 * GB,
    kind: "storage",
  },
  {
    id: "dropbox",
    name: "Dropbox",
    vendor: "Dropbox",
    description: "Drop exports into Apps/Ledgerly.",
    account: "you@example.com",
    permissions: ["Read and write files in Apps/Ledgerly only", "View your basic account information"],
    quota: 2 * GB,
    baseUsage: 1.1 * GB,
    kind: "storage",
  },
  {
    id: "onedrive",
    name: "OneDrive",
    vendor: "Microsoft",
    description: "Sync reports to your OneDrive.",
    account: "you@example.com",
    permissions: ["Have full access to the Ledgerly app folder", "Maintain access to data you have given it access to"],
    quota: 5 * GB,
    baseUsage: 0.8 * GB,
    kind: "storage",
  },
  {
    id: "notion",
    name: "Notion",
    vendor: "Notion",
    description: "Publish summaries as pages in your workspace.",
    account: "Personal workspace",
    permissions: ["Read content in pages you select", "Insert content into pages you select"],
    quota: null,
    baseUsage: 0,
    kind: "page",
  },
  {
    id: "slack",
    name: "Slack",
    vendor: "Slack",
    description: "Post summaries to a channel.",
    account: "Example workspace · #expenses",
    permissions: ["Send messages as Ledgerly", "Upload files to channels Ledgerly is added to"],
    quota: null,
    baseUsage: 0,
    kind: "message",
  },
  {
    id: "email",
    name: "Email",
    vendor: "Ledgerly Mail",
    description: "Send reports to anyone, as an attachment or in the message body.",
    account: "you@example.com",
    permissions: ["Send email on your behalf from the address you verify", "Never read your inbox"],
    quota: null,
    baseUsage: 0,
    kind: "message",
  },
  {
    id: "webhook",
    name: "Webhook",
    vendor: "Custom",
    description: "POST a JSON payload to your own endpoint after each export.",
    account: "https://hooks.example.com/ledgerly",
    permissions: ["Send export metadata and summaries to the URL you enter", "Sign each request with a shared secret"],
    quota: null,
    baseUsage: 0,
    kind: "webhook",
  },
];

export const INTEGRATION_BY_ID = Object.fromEntries(INTEGRATIONS.map((i) => [i.id, i])) as Record<IntegrationId, IntegrationDef>;

export function destinationName(d: Destination): string {
  return d === "download" ? "Download" : INTEGRATION_BY_ID[d].name;
}

export function isValidWebhookUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !!u.hostname.includes(".");
  } catch {
    return false;
  }
}

/** Simulated sample payload shown in the webhook panel. */
export function sampleWebhookPayload(now: Date) {
  return {
    event: "export.completed",
    id: "evt_7f3c2a",
    createdAt: now.toISOString(),
    export: {
      template: "monthly",
      label: "Monthly Summary",
      format: "json",
      records: 42,
      sizeBytes: 5120,
      destination: "webhook",
    },
    summary: { total: 1234.56, currency: "USD", topCategory: "Food" },
  };
}
