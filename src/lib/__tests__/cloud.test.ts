import { describe, expect, it } from "vitest";
import type { Expense } from "../types";
import { categoryAnalysis, monthlySummary, renderExport, taxReport, toCSV, toMarkdown, buildReport } from "../cloud/templates";
import { computeNextRun, describeRule } from "../cloud/schedule";
import { decodeSnapshot, encodeSnapshot, expiryFrom, hashPasscode, isExpired, snapshotData, snapshotDoc, type Snapshot } from "../cloud/share";
import { addRecipients, isValidEmail, MAX_RECIPIENTS } from "../cloud/email";
import { jobsReducer, type JobsState } from "../cloud/jobs";
import { createBackup, parseBackup } from "../cloud/backup";
import type { JobSpec, ScheduleRule } from "../cloud/types";

let n = 0;
const e = (date: string, amount: number, category: Expense["category"], description = "x"): Expense => ({
  id: `id${++n}`,
  date,
  amount,
  category,
  description,
  createdAt: `${date}T00:00:00.000Z`,
  updatedAt: `${date}T00:00:00.000Z`,
});

const data: Expense[] = [
  // October 2026
  e("2026-10-03", 100, "Food", "Groceries"),
  e("2026-10-10", 200, "Bills", "Rent share"),
  e("2026-10-20", 50, "Shopping", "Shoes"),
  // November 2026
  e("2026-11-02", 80, "Food", "Groceries"),
  e("2026-11-15", 43, "Food", "Dinner"),
  e("2026-11-05", 210, "Bills", "Rent share"),
  e("2026-11-21", 30, "Entertainment", "Cinema"),
  e("2026-11-28", 0.1, "Other", "Stamp"),
  e("2026-11-28", 0.2, "Other", "Stamp"),
  // Earlier year
  e("2025-12-31", 99, "Transportation", "Train"),
];

describe("monthly summary", () => {
  const s = monthlySummary(data, "2026-11", new Date(2026, 11, 4));

  it("totals in cents and compares with the previous month", () => {
    expect(s.total).toBe(363.3);
    expect(s.previousTotal).toBe(350);
    expect(s.changePct).toBe(4);
    expect(s.count).toBe(6);
    expect(s.dailyAverage).toBe(12.11); // 363.30 / 30 days
  });

  it("ranks categories and includes ones that only appeared last month", () => {
    expect(s.byCategory.map((c) => c.category)).toEqual(["Bills", "Food", "Entertainment", "Other", "Shopping"]);
    expect(s.byCategory.find((c) => c.category === "Food")).toMatchObject({ total: 123, previous: 100, count: 2 });
    expect(s.biggest[0]).toMatchObject({ description: "Rent share", amount: 210 });
  });

  it("writes plain-English insights", () => {
    expect(s.insights[0]).toBe("You spent $363.30 in November 2026, 4% more than October 2026.");
    expect(s.insights).toContain("Food spending is up 23% on last month.");
    expect(s.insights).toContain("New this month: Entertainment ($30.00).");
    expect(s.insights).toContain("Bills made up 58% of your spending.");
    expect(s.insights.at(-1)).toBe("Your largest expense was Rent share ($210.00) on Nov 5.");
  });

  it("handles an empty month", () => {
    const empty = monthlySummary(data, "2026-06");
    expect(empty.count).toBe(0);
    expect(empty.insights).toEqual(["No expenses were recorded in June 2026."]);
  });
});

describe("tax report", () => {
  it("groups by category and month within the year and flags deductible categories", () => {
    const t = taxReport(data, 2026);
    expect(t.count).toBe(9);
    expect(t.total).toBe(713.3);
    expect(t.deductibleTotal).toBe(410); // Bills only; the Transportation expense is in 2025
    expect(t.byCategory[0]).toEqual({ category: "Bills", total: 410, count: 2, deductible: true });
    expect(t.byCategory.find((c) => c.category === "Food")?.deductible).toBe(false);
    expect(t.byMonth).toHaveLength(12);
    expect(t.byMonth[9]).toEqual({ month: "2026-10", total: 350, count: 3 });
    expect(t.byMonth[10].total).toBe(363.3);
  });

  it("puts the disclaimer in every report format", () => {
    const md = renderExport("tax", data, { year: 2026 }, "md", new Date(2026, 11, 4)).content;
    expect(md).toContain("not tax advice");
    const html = renderExport("tax", data, { year: 2026 }, "html").content;
    expect(html).toContain("not tax advice");
  });
});

describe("category analysis", () => {
  it("covers the last six months with share, average and trend", () => {
    const a = categoryAnalysis(data, new Date(2026, 11, 4));
    expect(a.months).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(a.total).toBe(713.3);
    const bills = a.categories.find((c) => c.category === "Bills")!;
    expect(bills).toMatchObject({ total: 410, count: 2, average: 205, share: 57.5, trend: "new" });
    expect(bills.monthly).toEqual([0, 0, 0, 200, 210, 0]);
  });
});

describe("renderers", () => {
  it("raw CSV reuses the escaping guard and backup is versioned JSON", () => {
    const raw = renderExport("raw", [e("2026-01-01", 5, "Other", "=SUM(A1)")], {}, "csv");
    expect(raw.content).toContain("'=SUM(A1)");
    const backup = JSON.parse(renderExport("backup", data, {}, "json").content);
    expect(backup).toMatchObject({ schema: "ledgerly.backup", schemaVersion: 1, count: data.length });
  });

  it("report CSV keeps negative-looking money values but guards formulas", () => {
    const csv = toCSV({ title: "T", subtitle: "", stats: [], tables: [{ title: "x", columns: ["a", "b"], rows: [["-5%", "@cmd"]] }], records: 1, data: null });
    expect(csv).toContain("-5%,'@cmd");
  });

  it("markdown escapes pipes in table cells", () => {
    const md = toMarkdown(buildReport("monthly", [e("2026-11-01", 1, "Food", "a|b")], { month: "2026-11" }));
    expect(md).toContain("a\\|b");
  });
});

describe("backup restore", () => {
  it("round-trips and rejects foreign files", () => {
    const parsed = parseBackup(JSON.stringify(createBackup(data)));
    expect(parsed.ok && parsed.expenses.length).toBe(data.length);
    expect(parseBackup("not json")).toEqual({ ok: false, error: "This file isn't valid JSON." });
    expect(parseBackup('{"hello":1}').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ ...createBackup([]), schemaVersion: 99 })).ok).toBe(false);
  });

  it("skips invalid rows but keeps valid ones", () => {
    const file = { ...createBackup(data.slice(0, 2)), expenses: [...data.slice(0, 2), { id: 1 }] };
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed).toMatchObject({ ok: true, skipped: 1 });
  });
});

describe("computeNextRun", () => {
  const rule = (r: Partial<ScheduleRule>): ScheduleRule => ({ frequency: "daily", time: "09:00", weekday: 1, dayOfMonth: 1, ...r });
  const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

  it("daily: later today, otherwise tomorrow (strictly after)", () => {
    expect(computeNextRun(rule({}), at(2026, 12, 4, 8, 0))).toEqual(at(2026, 12, 4, 9, 0));
    expect(computeNextRun(rule({}), at(2026, 12, 4, 9, 0))).toEqual(at(2026, 12, 5, 9, 0));
    expect(computeNextRun(rule({}), at(2026, 12, 31, 23, 0))).toEqual(at(2027, 1, 1, 9, 0));
  });

  it("weekly: next matching weekday", () => {
    // 2026-12-04 is a Friday.
    expect(computeNextRun(rule({ frequency: "weekly", weekday: 1 }), at(2026, 12, 4, 12))).toEqual(at(2026, 12, 7, 9));
    expect(computeNextRun(rule({ frequency: "weekly", weekday: 5, time: "18:30" }), at(2026, 12, 4, 12))).toEqual(at(2026, 12, 4, 18, 30));
    expect(computeNextRun(rule({ frequency: "weekly", weekday: 5 }), at(2026, 12, 4, 12))).toEqual(at(2026, 12, 11, 9));
  });

  it("monthly: same month if still ahead, else next month", () => {
    expect(computeNextRun(rule({ frequency: "monthly", dayOfMonth: 15 }), at(2026, 12, 4))).toEqual(at(2026, 12, 15, 9));
    expect(computeNextRun(rule({ frequency: "monthly", dayOfMonth: 1 }), at(2026, 12, 4))).toEqual(at(2027, 1, 1, 9));
  });

  it("monthly on the 31st falls back to the last day of shorter months", () => {
    const r = rule({ frequency: "monthly", dayOfMonth: 31 });
    expect(computeNextRun(r, at(2027, 1, 31, 10))).toEqual(at(2027, 2, 28, 9));
    expect(computeNextRun(r, at(2028, 2, 1))).toEqual(at(2028, 2, 29, 9)); // leap year
    expect(computeNextRun(r, at(2027, 3, 31, 9))).toEqual(at(2027, 4, 30, 9));
    expect(computeNextRun(r, at(2027, 4, 30, 9, 1))).toEqual(at(2027, 5, 31, 9));
  });

  it("describes rules in words", () => {
    expect(describeRule(rule({ frequency: "monthly", dayOfMonth: 31 }))).toBe("Monthly on the 31st (or last day) at 9:00 AM");
    expect(describeRule(rule({ frequency: "weekly", weekday: 1, time: "17:05" }))).toBe("Every Monday at 5:05 PM");
  });
});

describe("share links", () => {
  const summary = monthlySummary(data, "2026-11", new Date(2026, 11, 4));
  const snap: Snapshot = {
    v: 1,
    id: "abc",
    kind: "monthly",
    createdAt: 1000,
    expiresAt: expiryFrom("7d", 1000),
    allowDownload: true,
    passHash: hashPasscode("1234", "abc"),
    data: snapshotData("monthly", summary),
  };

  it("round-trips through a compact URL-safe string", async () => {
    const encoded = await encodeSnapshot(snap);
    expect(encoded).toMatch(/^[zj][A-Za-z0-9_-]+$/);
    const decoded = await decodeSnapshot(encoded);
    expect(decoded).toEqual(snap);
    expect(snapshotDoc(decoded!).bullets?.items).toEqual(summary.insights);
  });

  it("rejects tampered or foreign data", async () => {
    expect(await decodeSnapshot("zgarbage!!")).toBeNull();
    expect(await decodeSnapshot("j" + btoa('{"v":2}'))).toBeNull();
    expect(await decodeSnapshot("")).toBeNull();
  });

  it("expires at the right time and never for 'never'", () => {
    expect(isExpired(snap, 1000 + 7 * 86_400_000 - 1)).toBe(false);
    expect(isExpired(snap, 1000 + 7 * 86_400_000)).toBe(true);
    expect(isExpired({ expiresAt: expiryFrom("never", 0) }, Number.MAX_SAFE_INTEGER)).toBe(false);
  });

  it("hashes passcodes deterministically per link", () => {
    expect(hashPasscode("1234", "abc")).toBe(snap.passHash);
    expect(hashPasscode("1234", "xyz")).not.toBe(snap.passHash);
  });
});

describe("email validation", () => {
  it("accepts normal addresses and rejects malformed ones", () => {
    for (const ok of ["name@example.com", "first.last+tag@sub.example.co.uk"]) expect(isValidEmail(ok)).toBe(true);
    for (const bad of ["", "name", "name@", "@example.com", "a@b", "a..b@example.com", "a b@example.com", ".a@example.com"])
      expect(isValidEmail(bad)).toBe(false);
  });

  it("adds pasted lists, skipping duplicates and invalid entries, capped at 10", () => {
    const r = addRecipients(["a@example.com"], "A@example.com, b@example.com; nope <c@example.com>");
    expect(r.recipients).toEqual(["a@example.com", "b@example.com", "c@example.com"]);
    expect(r.invalid).toEqual(["nope"]);
    const many = Array.from({ length: 12 }, (_, i) => `p${i}@example.com`).join(" ");
    const capped = addRecipients([], many);
    expect(capped.recipients).toHaveLength(MAX_RECIPIENTS);
    expect(capped.overflow).toHaveLength(2);
  });
});

describe("job state machine", () => {
  const spec: JobSpec = { templateId: "monthly", params: {}, format: "md", destination: "drive", label: "Monthly" };
  const start: JobsState = { jobs: [], online: true };

  it("walks queued → preparing → uploading → completed", () => {
    let s = jobsReducer(start, { type: "enqueue", id: "j1", spec, at: 1 });
    expect(s.jobs[0]).toMatchObject({ status: "queued", attempts: 0 });
    s = jobsReducer(s, { type: "start", id: "j1", at: 2 });
    expect(s.jobs[0]).toMatchObject({ status: "preparing", attempts: 1 });
    s = jobsReducer(s, { type: "upload", id: "j1", records: 5, size: 100, filename: "f.md" });
    s = jobsReducer(s, { type: "progress", id: "j1", progress: 40 });
    s = jobsReducer(s, { type: "progress", id: "j1", progress: 30 }); // never goes backwards
    expect(s.jobs[0]).toMatchObject({ status: "uploading", progress: 40, records: 5 });
    s = jobsReducer(s, { type: "complete", id: "j1", at: 3 });
    expect(s.jobs[0]).toMatchObject({ status: "completed", progress: 100, finishedAt: 3 });
  });

  it("ignores invalid transitions", () => {
    const s = jobsReducer(start, { type: "enqueue", id: "j1", spec, at: 1 });
    expect(jobsReducer(s, { type: "complete", id: "j1", at: 2 })).toBe(s);
    expect(jobsReducer(s, { type: "progress", id: "j1", progress: 50 })).toBe(s);
    expect(jobsReducer(s, { type: "retry", id: "j1" })).toBe(s);
  });

  it("retries failures and pauses running jobs while offline", () => {
    let s = jobsReducer(start, { type: "enqueue", id: "j1", spec, at: 1 });
    s = jobsReducer(s, { type: "start", id: "j1", at: 2 });
    s = jobsReducer(s, { type: "fail", id: "j1", error: "boom", at: 3 });
    expect(s.jobs[0]).toMatchObject({ status: "failed", error: "boom" });
    s = jobsReducer(s, { type: "retry", id: "j1" });
    expect(s.jobs[0]).toMatchObject({ status: "queued", error: undefined });
    s = jobsReducer(s, { type: "start", id: "j1", at: 4 });
    s = jobsReducer(s, { type: "online", online: false });
    expect(s.jobs[0].status).toBe("queued");
    expect(jobsReducer(s, { type: "start", id: "j1", at: 5 })).toBe(s); // can't start offline
    s = jobsReducer(s, { type: "online", online: true });
    expect(jobsReducer(s, { type: "start", id: "j1", at: 6 }).jobs[0]).toMatchObject({ status: "preparing", attempts: 3 });
  });

  it("dismissing never removes an active job", () => {
    const s = jobsReducer(start, { type: "enqueue", id: "j1", spec, at: 1 });
    expect(jobsReducer(s, { type: "dismiss", id: "j1" }).jobs).toHaveLength(1);
    expect(jobsReducer(s, { type: "clearFinished" }).jobs).toHaveLength(1);
  });
});
