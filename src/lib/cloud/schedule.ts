import type { ScheduleRule } from "./types";

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

function parseTime(time: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return [9, 0];
  return [Math.min(23, Number(m[1])), Math.min(59, Number(m[2]))];
}

function lastDayOf(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/**
 * The first run strictly after `after`, in local time.
 * Monthly runs on day 29–31 fall back to the last day of shorter months.
 */
export function computeNextRun(rule: ScheduleRule, after: Date): Date {
  const [h, min] = parseTime(rule.time);
  const y = after.getFullYear();
  const mo = after.getMonth();
  const d = after.getDate();

  if (rule.frequency === "daily") {
    const today = new Date(y, mo, d, h, min);
    return today > after ? today : new Date(y, mo, d + 1, h, min);
  }

  if (rule.frequency === "weekly") {
    const wd = ((Math.trunc(rule.weekday) % 7) + 7) % 7;
    const delta = (wd - after.getDay() + 7) % 7;
    const candidate = new Date(y, mo, d + delta, h, min);
    return candidate > after ? candidate : new Date(y, mo, d + delta + 7, h, min);
  }

  const dom = Math.min(31, Math.max(1, Math.trunc(rule.dayOfMonth)));
  for (let i = 0; i < 3; i++) {
    const day = Math.min(dom, lastDayOf(y, mo + i));
    // new Date normalises month overflow (e.g. month 12 → January next year).
    const candidate = new Date(y, mo + i, day, h, min);
    if (candidate > after) return candidate;
  }
  /* istanbul ignore next — unreachable: one of three consecutive months always qualifies */
  return new Date(y, mo + 1, 1, h, min);
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

export function formatTime12(time: string): string {
  const [h, m] = parseTime(time);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function describeRule(rule: ScheduleRule): string {
  const at = formatTime12(rule.time);
  if (rule.frequency === "daily") return `Every day at ${at}`;
  if (rule.frequency === "weekly") return `Every ${WEEKDAYS[rule.weekday] ?? "week"} at ${at}`;
  return `Monthly on the ${ordinal(rule.dayOfMonth)}${rule.dayOfMonth >= 29 ? " (or last day)" : ""} at ${at}`;
}
