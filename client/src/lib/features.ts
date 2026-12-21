/**
 * Billing (school fees, invoices, payments) is switched on or off per school by Atom support
 * (School.billing_enabled). It reaches the app on each profile membership as `billingEnabled`.
 * A school whose setting hasn't loaded yet (undefined) counts as off, matching the server default.
 */
export function billingEnabledFor(school: { billingEnabled?: boolean } | null | undefined): boolean {
  return school?.billingEnabled === true;
}

/** True for any route that belongs to the billing module. */
export const isBillingPath = (href: string) => href === "/billing" || href.startsWith("/billing/");

/**
 * Staff chat ("My Chats") is switched on or off per school by its School Admin in School profile
 * (School.chats_enabled). Off means no menu item, no /chat page and no unread-count polling.
 * A school whose setting hasn't loaded yet (undefined) counts as off, matching the server default.
 */
export function chatsEnabledFor(school: { chatsEnabled?: boolean } | null | undefined): boolean {
  return school?.chatsEnabled === true;
}

/**
 * Attendance (daily class registers) is switched on or off per school by its School Admin in School
 * profile (School.attendance_enabled). Off means no menu item, no /attendance page and no attendance
 * panels on the dashboard or student page. Unknown (not loaded yet) counts as off, the server default.
 */
export function attendanceEnabledFor(school: { attendanceEnabled?: boolean } | null | undefined): boolean {
  return school?.attendanceEnabled === true;
}
