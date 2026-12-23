/**
 * Which staff role can open which part of the app.
 * Mirrors the backend @Roles rules (atom-school-management, Phase 0 of SYSTEM_CHAT_PLAN.md).
 * The backend is the real gate; this only hides what a role can't use.
 */
export type AppRole = "SUPER_ADMIN" | "SCHOOL_ADMIN" | "TEACHER" | "BURSAR" | "PARENT" | "STUDENT";

export type RoleOption = { value: AppRole; label: string; description: string };

/** Roles added from System Users → Staff. School admins are added from their own tab. */
export const STAFF_ROLE_OPTIONS: RoleOption[] = [
  { value: "TEACHER", label: "Teacher", description: "Subjects, assessments, marks, results and report cards" },
  { value: "BURSAR", label: "Bursar", description: "Fees, invoices, payments and billing reports" },
];

export const SCHOOL_ADMIN_OPTION: RoleOption = {
  value: "SCHOOL_ADMIN",
  label: "School Admin",
  description: "Full access to the school",
};

export const roleLabel = (role?: string | null) =>
  ({
    SUPER_ADMIN: "Super Admin",
    SCHOOL_ADMIN: "School Admin",
    TEACHER: "Teacher",
    BURSAR: "Bursar",
    PARENT: "Parent",
    STUDENT: "Student",
  })[role ?? ""] ?? role ?? "";

const ALL_STAFF: AppRole[] = ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER", "BURSAR"];
const ACADEMIC: AppRole[] = ["SUPER_ADMIN", "SCHOOL_ADMIN", "TEACHER"];
const FINANCE: AppRole[] = ["SUPER_ADMIN", "SCHOOL_ADMIN", "BURSAR"];
const ADMIN: AppRole[] = ["SUPER_ADMIN", "SCHOOL_ADMIN"];

/** Route prefix → roles allowed. Longest matching prefix wins; unlisted routes are open. */
const ROUTE_ROLES: [string, AppRole[]][] = [
  ["/dashboard", ALL_STAFF],
  ["/academic-structure", ALL_STAFF],
  ["/classes", ALL_STAFF],
  ["/students", ALL_STAFF],
  ["/guardians", ALL_STAFF],
  ["/subjects", ACADEMIC],
  ["/assessments", ACADEMIC],
  ["/attendance", ["SCHOOL_ADMIN", "TEACHER"]],
  ["/results", ACADEMIC],
  ["/report-cards", ACADEMIC],
  ["/billing", FINANCE],
  ["/system-users", ADMIN],
  ["/deleted-accounts", ["SUPER_ADMIN"]],
  ["/platform/subscriptions", ["SUPER_ADMIN"]],
  ["/platform/activity", ["SUPER_ADMIN"]],
  ["/support/signups", ["SUPER_ADMIN"]],
  ["/plan", FINANCE],
  ["/school-profile", ADMIN],
  ["/promotions", ADMIN],
  ["/my-activity", ALL_STAFF],
  // Staff of a school only (support has no school to chat in)
  ["/chat", ["SCHOOL_ADMIN", "TEACHER", "BURSAR"]],
  ["/audit-trail", ADMIN],
  ["/settings", ADMIN],
  ["/schools-create", ADMIN],
];

const matches = (path: string, prefix: string) => path === prefix || path.startsWith(prefix + "/");

/** True when `role` may open `path`. Unknown/missing role → only unrestricted routes. */
export function canAccessRoute(role: string | null | undefined, path: string): boolean {
  const rule = ROUTE_ROLES.filter(([prefix]) => matches(path, prefix)).sort((a, b) => b[0].length - a[0].length)[0];
  if (!rule) return true;
  return !!role && rule[1].includes(role as AppRole);
}

/** Actions that create or change data on all-staff pages (students, guardians, classes, structure). */
export const canManageSchoolSetup = (role?: string | null) => role === "SUPER_ADMIN" || role === "SCHOOL_ADMIN";
