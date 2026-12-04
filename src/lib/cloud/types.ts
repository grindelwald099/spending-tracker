export type TemplateId = "tax" | "monthly" | "category" | "backup" | "raw";
export type OutputFormat = "csv" | "json" | "md" | "html";
export type IntegrationId = "sheets" | "drive" | "dropbox" | "onedrive" | "notion" | "slack" | "email" | "webhook";
/** Where an export ends up. "download" means saved locally by the browser. */
export type Destination = "download" | IntegrationId;

export interface TemplateParams {
  /** Tax report year, e.g. 2026. */
  year?: number;
  /** Monthly summary month, YYYY-MM. */
  month?: string;
}

export interface JobMeta {
  recipients?: string[];
  subject?: string;
  message?: string;
  emailMode?: "attach" | "inline";
  sheetId?: string;
  scheduleId?: string;
}

/** What to run: everything needed to (re)generate an export. */
export interface JobSpec {
  templateId: TemplateId;
  params: TemplateParams;
  format: OutputFormat;
  destination: Destination;
  /** Human label, e.g. "Monthly Summary · Nov 2026". */
  label: string;
  meta?: JobMeta;
}

export type JobStatus = "queued" | "preparing" | "uploading" | "completed" | "failed";

export interface Job extends JobSpec {
  id: string;
  status: JobStatus;
  /** Upload progress 0–100. */
  progress: number;
  attempts: number;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  error?: string;
  records?: number;
  size?: number;
  filename?: string;
}

export type HistoryStatus = "completed" | "delivered" | "failed";

export interface HistoryEntry extends JobSpec {
  id: string;
  at: number;
  status: HistoryStatus;
  records: number;
  size: number;
  durationMs: number;
  filename: string;
  error?: string;
}

export interface Connection {
  id: IntegrationId;
  account: string;
  connectedAt: number;
  lastSyncAt: number | null;
  usedBytes: number;
  error?: string | null;
  webhookUrl?: string;
}

export type Frequency = "daily" | "weekly" | "monthly";

export interface ScheduleRule {
  frequency: Frequency;
  /** HH:MM, 24h local time. */
  time: string;
  /** 0 = Sunday … 6 = Saturday (weekly only). */
  weekday: number;
  /** 1–31 (monthly only). Clamped to the last day in shorter months. */
  dayOfMonth: number;
}

export interface Schedule extends ScheduleRule {
  id: string;
  name: string;
  templateId: TemplateId;
  format: OutputFormat;
  destination: IntegrationId;
  /** Keep the last N runs in history for this schedule. */
  retention: number;
  active: boolean;
  recipients?: string[];
  createdAt: number;
  lastRunAt: number | null;
  nextRunAt: number;
}

export type ShareKind = "monthly" | "category";

export interface ShareLink {
  id: string;
  title: string;
  kind: ShareKind;
  url: string;
  createdAt: number;
  expiresAt: number | null;
  allowDownload: boolean;
  hasPasscode: boolean;
  revoked: boolean;
}

export interface SheetExport {
  id: string;
  spreadsheet: string;
  sheet: string;
  keepInSync: boolean;
  createdAt: number;
  lastSyncedAt: number | null;
  syncing: boolean;
  rows: number;
}
