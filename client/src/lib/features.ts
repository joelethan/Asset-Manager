/**
 * Billing (school fees, invoices, payments) is switched on or off per school by Atom support
 * (School.billing_enabled). It reaches the app on each profile membership as `billingEnabled`.
 * A school whose setting hasn't loaded yet (undefined) counts as on, matching the server default.
 */
export function billingEnabledFor(school: { billingEnabled?: boolean } | null | undefined): boolean {
  return school?.billingEnabled !== false;
}

/** True for any route that belongs to the billing module. */
export const isBillingPath = (href: string) => href === "/billing" || href.startsWith("/billing/");

/**
 * Staff chat ("My Chats") is switched on or off per school by its School Admin in School profile
 * (School.chats_enabled). Off means no menu item, no /chat page and no unread-count polling.
 * A school whose setting hasn't loaded yet (undefined) counts as on, matching the server default.
 */
export function chatsEnabledFor(school: { chatsEnabled?: boolean } | null | undefined): boolean {
  return school?.chatsEnabled !== false;
}
