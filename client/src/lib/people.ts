/** System Users: one list of the school's people (admins, teachers, bursars), with filters and sorting. */
import { roleLabel } from "./roles";

export interface Person {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  is_active: boolean;
  email_verified?: boolean;
  /** Null: the account was made for them and they haven't chosen a password yet */
  password_set_at?: string | null;
  last_login?: string | null;
  created_at: string;
}

export const PEOPLE_ROLES = ["SCHOOL_ADMIN", "TEACHER", "BURSAR"] as const;

export type AccountStatus = "active" | "invite_pending" | "deactivated";
export const STATUS_LABEL: Record<AccountStatus, string> = {
  active: "Active",
  invite_pending: "Invite pending",
  deactivated: "Deactivated",
};

export function accountStatus(p: Pick<Person, "is_active" | "password_set_at">): AccountStatus {
  if (!p.is_active) return "deactivated";
  // `undefined` means the server didn't say (older backend): don't claim an invite is pending
  if (p.password_set_at === null) return "invite_pending";
  return "active";
}

/** "Today", "Yesterday", "5 days ago", "3 weeks ago", then the date; "Never" when they haven't signed in. */
export function lastSeenLabel(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "Never";
  const then = new Date(iso);
  const day = 24 * 60 * 60 * 1000;
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(then)) / day);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return then.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export type RoleFilter = "all" | (typeof PEOPLE_ROLES)[number];
export type StatusFilter = "all" | AccountStatus;
export type SortKey = "name" | "role" | "last_login" | "created_at";

export interface PeopleQuery {
  search: string;
  role: RoleFilter;
  status: StatusFilter;
  sort: SortKey;
  desc: boolean;
}

const fullName = (p: Person) => `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim();

/** Search matches name, email and role; then role and status filters; then the chosen sort (name breaks ties). */
export function filterPeople(people: Person[], q: PeopleQuery): Person[] {
  const words = q.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = people.filter((p) => {
    if (q.role !== "all" && p.role !== q.role) return false;
    if (q.status !== "all" && accountStatus(p) !== q.status) return false;
    if (!words.length) return true;
    const hay = [fullName(p), p.email, roleLabel(p.role)].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const byName = (a: Person, b: Person) =>
    `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, undefined, { sensitivity: "base" });
  const time = (v?: string | null) => (v ? new Date(v).getTime() : 0);
  const cmp = (a: Person, b: Person): number => {
    switch (q.sort) {
      case "role":
        return roleLabel(a.role).localeCompare(roleLabel(b.role));
      case "last_login":
        return time(a.last_login) - time(b.last_login);
      case "created_at":
        return time(a.created_at) - time(b.created_at);
      default:
        return byName(a, b);
    }
  };
  return rows.sort((a, b) => (q.desc ? -1 : 1) * cmp(a, b) || byName(a, b));
}

/** How many people per role and per status (for the filter chips) */
export function peopleCounts(people: Person[]) {
  const role: Record<string, number> = { all: people.length };
  const status: Record<string, number> = { all: people.length };
  for (const p of people) {
    role[p.role] = (role[p.role] ?? 0) + 1;
    const s = accountStatus(p);
    status[s] = (status[s] ?? 0) + 1;
  }
  return { role, status };
}

/** Admins can't remove or demote themselves, or the school's last active admin. */
export function adminChangeBlocked(p: Person, people: Person[], myId?: string): string | null {
  if (p.id === myId) return "You can't change your own access";
  if (p.role === "SCHOOL_ADMIN" && p.is_active && people.filter((x) => x.role === "SCHOOL_ADMIN" && x.is_active).length <= 1) {
    return "Add another admin first: a school needs at least one";
  }
  return null;
}
