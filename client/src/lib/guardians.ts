/** Guardians page helpers: SMS readiness labels and the "+N more" students cut-off. */

export type SmsStatus = "ready" | "opted_out" | "no_phone" | "not_mobile" | "invalid";

/** How each SMS status reads in the list (the server decides the status) */
export const SMS_STATUS: Record<SmsStatus, { label: string; hint: string; tone: "ok" | "warn" | "muted" }> = {
  ready: { label: "SMS ready", hint: "A Ugandan mobile number that can receive SMS.", tone: "ok" },
  opted_out: { label: "No SMS (opted out)", hint: "Asked not to get SMS from the school. SMS sends skip them.", tone: "muted" },
  no_phone: { label: "No phone", hint: "Add a phone number so SMS can reach them.", tone: "warn" },
  not_mobile: {
    label: "Not a mobile",
    hint: "A landline or a number outside Uganda. SMS only goes to Ugandan mobiles (07…).",
    tone: "warn",
  },
  invalid: { label: "Check phone", hint: "This doesn't look like a phone number. Fix it with Edit.", tone: "warn" },
};

/** Show the first `max` items and how many more there are. */
export function firstFew<T>(items: T[], max = 2, expanded = false): { shown: T[]; more: number } {
  if (expanded || items.length <= max) return { shown: items, more: 0 };
  return { shown: items.slice(0, max), more: items.length - max };
}

/** Guardian list filters */
export type ContactFilter = "all" | "no_email" | "no_sms";
export const CONTACT_FILTER_LABEL: Record<ContactFilter, string> = {
  all: "All contacts",
  no_email: "No email",
  no_sms: "Can't get SMS",
};

export const RELATIONS = ["Mother", "Father", "Guardian", "Other"];
