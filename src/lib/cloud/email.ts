export const MAX_RECIPIENTS = 10;

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export function isValidEmail(value: string): boolean {
  const v = value.trim();
  if (v.length > 254 || v.includes("..")) return false;
  const [local] = v.split("@");
  if (!local || local.length > 64 || local.startsWith(".") || local.endsWith(".")) return false;
  return EMAIL_RE.test(v);
}

export interface RecipientUpdate {
  recipients: string[];
  invalid: string[];
  /** Addresses dropped because the list is full. */
  overflow: string[];
}

/** Adds addresses typed or pasted by the user (comma, semicolon, space or newline separated). */
export function addRecipients(existing: string[], input: string): RecipientUpdate {
  const recipients = [...existing];
  const invalid: string[] = [];
  const overflow: string[] = [];
  const seen = new Set(existing.map((e) => e.toLowerCase()));
  for (const token of input.split(/[\s,;]+/).map((t) => t.trim().replace(/^<|>$/g, "")).filter(Boolean)) {
    if (!isValidEmail(token)) {
      invalid.push(token);
      continue;
    }
    if (seen.has(token.toLowerCase())) continue;
    if (recipients.length >= MAX_RECIPIENTS) {
      overflow.push(token);
      continue;
    }
    seen.add(token.toLowerCase());
    recipients.push(token);
  }
  return { recipients, invalid, overflow };
}
