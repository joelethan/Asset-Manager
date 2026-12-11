# Activity and Audit Trail Implementation Plan

> **Progress: 100%** · 20 of 20 tasks done · auto-updated by `npm run plans:progress`

Who uses Atom and when (sign-ins and time on the system), and a record of every task each user performs.

**Started:** 2026-12-08
**Repos:** backend `atom-school-management`, frontend `Asset-Manager`

---

## What exists today (2026-12-08)

- Each login creates a `Session` (time, IP, browser, approximate location, expiry). Logins last **7 days**.
- **No "last active" time**, so the length of a visit can't be measured (people close the tab
  instead of signing out).
- `User.last_login` is effectively never set (only in an unrelated edge case).
- Separate history tables exist for specific areas: `SubscriptionAuditLog`, `AccountLifecycleEvent`,
  `PlacementEvent`. There is no general audit trail.

## Decisions (2026-12-08)

- **Purpose first: support** ("when was this bursar last on?"). Security and usage views come later.
- **Active time** = sign-in to last activity, where activity is any signed-in request; a gap of more
  than 30 minutes is a break (not counted). "Last active" is written at most every 2 minutes.
- **Audit trail records:** every create / update / delete automatically, plus sensitive views
  (exports, report card downloads, viewing a student's full details). Not every page view.
- **Detail:** before and after values for changes. The log therefore holds personal data and gets
  the same protection as the data itself.
- **Who sees what:** everyone sees their own trail; School Admins see every user in their school;
  super admins see all schools. School Admins see support staff's actions in their school as
  **"Atom support"** (not the person's name).
- **Retention:** audit entries **2 years**; sign-in records (IP, location) **90 days**.
- Location is shown to city level only; the activity views are super-admin only.
- **School Admins don't get an activity view for now** (2026-12-09). Considered: their own staff's
  last seen / time on, failed sign-ins on staff accounts (no IPs), and signing staff out. Left out
  for now; School Admins have the Audit trail for their school.

---

## Phase 1 — Support view: who's on and for how long (super admins) ✅ (2026-12-08)

- [x] Backend: record `last_active_at` and active time on each session (throttled, 30-minute gap
      rule); set `User.last_login` on every sign-in; remember which school was in use
- [x] Backend: `GET /platform/activity/users` — each user: role, schools, last seen, on now,
      sessions and active time in the last 30 days
- [x] Backend: `GET /platform/activity/sessions` — one user's sessions: signed in, last active,
      active time, device, approximate location, how it ended (signed out / timed out / revoked /
      still on)
- [x] Frontend: "User activity" page (super admins): "On now" at the top, users table with search
      and school filter, a user's sessions
- [x] Retention: daily job deletes sign-in records older than 90 days
- [x] Tests

Notes (2026-12-08):
- Migration `20261208190000_session_activity` (Session: `kind`, `last_active_at`, `active_seconds`,
  `last_school_id`, `ended_reason`); existing refresh-token sessions marked by their 30-day length.
  Applied to the test DB and to production (2026-12-08).
- Each sign-in creates two sessions (access + refresh); only access sessions are shown.
- `User.last_login` was already set at sign-in (via an empty user update), no change needed.
- Tracking runs inside sign-in checks but is best-effort: any error is ignored (tested).
- Sessions closed before 8 Dec 2026 show "Ended" (no reason recorded then); active time starts
  from 8 Dec 2026.
- Endpoint paths: `GET /platform/activity/users`, `GET /platform/activity/users/:userId/sessions`.

## Phase 2 — Security ✅ (2026-12-08)

- [x] Record failed sign-ins (per account and IP); show them per user
- [x] Revoke a session (sign someone out) from the activity page
- [x] Flag unusual sign-ins (new country, many failures)

Notes (2026-12-08):
- New `LoginAttempt` table (migration `20261208230000_login_attempts`, test DB only so far): email
  tried, account if any, reason (wrong password / unknown email / inactive), IP, device, location.
  Kept 90 days. Recording never changes what the person is told.
- **Location was never captured before** (0 of 102 sign-ins): the code read a header nothing sends.
  Now read from Vercel's visitor headers (`x-vercel-ip-city` / `x-vercel-ip-country`), city level.
  Locally there is no location.
- Flags: 5+ failed sign-ins in 24 h; latest sign-in from a country not seen in the person's last
  90 days of sign-ins; an IP with 10+ failures in a day. Shown in User activity.
- Sign out one session, or everywhere (`POST /platform/activity/sessions/:id/revoke`,
  `POST /platform/activity/users/:id/revoke-all`); recorded in the audit trail.
- Verified end to end on the test DB: 5 wrong passwords + 1 unknown email recorded with
  "Gulu, UG"; both flags shown; sign-outs worked and were audited. Test failures and sessions
  removed afterwards; the 2 audit entries stay (append-only).

## Phase 3 — Audit trail: record every task ✅ (2026-12-08)

- [x] Backend: `AuditEvent` table (who, role, "support" flag, school, action, what, readable
      description, before/after changes, method, path, status, IP); **append-only** enforced by a
      database trigger: edits refused, deletes refused until an entry is 2 years old
- [x] Backend: every create / update / delete recorded automatically in one place: a Prisma
      client extension notes each change (reading the "before" value first) during a signed-in
      request; a global interceptor writes **one entry per task** after a successful request
- [x] Backend: readable descriptions ("Updated student James Kato (phone)", "Added guardian Ann
      Kato and 1 related change"); named wording for promotions, promote/retain, leaving
- [x] Backend: sensitive views recorded: a student's details, a student's invoices/payments,
      report card downloads, exports. Ordinary reads leave no entry
- [x] Backend: secrets never stored (passwords, tokens, keys masked); request bodies not stored;
      only changed fields kept for updates; signing in, Ask Atom chat and scheduled jobs not recorded
- [x] Decision: the existing history tables (subscription, account lifecycle, placements, credit
      ledger) stay as they are and aren't duplicated into the trail; the task that wrote them is
      still recorded (e.g. "Year-end promotion: moved 18 student(s)")

Notes (2026-12-08):
- Migration `20261208210000_audit_events`: applied to the test DB and to production (2026-12-08).
- `PrismaService` now returns an extended client (Prisma 6.19 removed `$use` middleware), so every
  service and transaction is covered without changes. Capture and writing are best-effort: an audit
  problem never fails or slows the user's request.
- Known limit: if a transaction is rolled back but the request still succeeds (e.g. one student
  failing inside a class promotion), that student's attempted change can still be listed.
- Verified end to end on the test DB through the real backend: two phone changes (before/after
  recorded, school and role right) and a "Viewed details" entry; an ordinary read left none.
  Those 3 entries stay on the test DB (append-only).
- Retention: the daily job deletes entries older than 2 years (done early, from Phase 4).

## Phase 4 — Audit trail: viewing it ✅ (2026-12-08)

- [x] Backend: `GET /audit` with the access rules above (own / school / all), filters (user, date,
      kind of action, student or record), paging
- [x] Frontend: "My activity" for everyone; "Audit trail" for School Admins and super admins, with
      filters and a before/after view of each change
- [x] Support staff shown as "Atom support" to School Admins
- [x] Retention: daily job deletes audit entries older than 2 years (done with Phase 3)
- [x] Tests, including the access rules (a teacher can't see another teacher's trail; a School Admin
      can't see another school's)

Notes (2026-12-08):
- `GET /audit?scope=mine|school|all` (+ person, kind, dates, search; pages of 50) and
  `GET /audit/people`. Access rules in `src/audit/audit-access.ts`, enforced on the server.
- Pages: **My activity** (`/my-activity`, all staff) and **Audit trail** (`/audit-trail`, School
  Admins: their school; Atom support: every school with a school filter). Each entry expands to
  show before → after for every changed field; IP addresses shown to Atom support only.
- Verified end to end on the test DB with four real accounts: a teacher sees only their own entries
  and is refused the school and all-schools trails; Ntare's School Admin sees Ntare only and is
  refused Prayer Warriors; Prayer Warriors' admin sees none of Ntare's entries; Ntare's admin sees
  Atom support's change to the school as "Atom support" (no name, id or IP) with before/after.
- Fix found while testing: a change to a School record (made by support, who isn't working in a
  school) is now filed under that school, so its School Admin sees it.
- Known: support can't open student records today (student endpoints require the school's own
  School Admin), so support's entries in a school are limited to what support can do there.
- Test DB keeps the entries these checks made (append-only): two support address edits, plus two
  earlier support entries with no school (from before the fix) that only support can see.

