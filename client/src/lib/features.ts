/**
 * Build-time feature flags (Vite inlines import.meta.env at build time, so a
 * change needs a rebuild / dev-server restart).
 *
 * Billing is on unless VITE_SHOW_BILLING is explicitly "false" (or "0"/"no"/"off").
 */
export function parseFlag(value: unknown, defaultValue: boolean): boolean {
  if (typeof value !== "string" || !value.trim()) return defaultValue;
  return !["false", "0", "no", "off"].includes(value.trim().toLowerCase());
}

export const SHOW_BILLING = parseFlag(import.meta.env?.VITE_SHOW_BILLING, true);

/** True for any route that belongs to the billing module. */
export const isBillingPath = (href: string) => href === "/billing" || href.startsWith("/billing/");
