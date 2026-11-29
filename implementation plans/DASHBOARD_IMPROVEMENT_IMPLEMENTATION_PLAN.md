# Dashboard Improvement Implementation Plan

> **Progress: 80%** · 4 of 5 tasks done · auto-updated by `npm run plans:progress`


## Progress tracker
_Statuses checked against the code on 2026-11-29. Tick items here as work lands._

- [x] Phase 0: Close the tenant check
- [x] Phase 1: Metric definitions and API contract
- [x] Phase 2: School-scoped aggregates
- [x] Phase 3: Replace placeholders and build the UI
- [ ] Phase 4: Reconciliation, accessibility and performance QA

## Objective

Turn the school dashboard into a professional, decision-oriented overview with useful real-data indicators and charts. Every displayed figure must come from school-scoped records or an explicitly defined aggregate; remove mock chart series and static operational alerts.

## Current state

- `client/src/pages/Dashboard.tsx` loads `GET /dashboard/school/:schoolId` through React Query.
- The backend endpoint is implemented by `atom-school-management/src/dashboard/dashboard.service.ts`.
- The backend already returns student, guardian, academic, and current-term/current-year finance summaries. The finance summary is delegated to `BillingReportsService`.
- The enrollment chart uses a hard-coded `chartData` array. Its labels say “past 6 months” but contain seven sample months; an attendance series is present in the sample data even though attendance is not modeled or displayed.
- The alerts include a hard-coded maintenance notice. Sent-message counts are also shown as alerts rather than actionable notifications.
- The “Active Teachers” card currently counts `SCHOOL_ADMIN` users; there is no Teacher model in the current Prisma schema, so this is not a valid teacher count.
- The Prisma schema has real data for students, academic years, enrollments, classes, grades, assessments, report cards, invoices, payments, guardians and guardian messages.
- Recharts is already installed. No chart dependency is required.
- **Security gap (exists today):** `DashboardController.getSchoolDashboard` only checks the `SCHOOL_ADMIN` role. It does not check that the admin belongs to `:schoolId` (see the "Optionally, validate…" comment). Any school admin can read any other school's dashboard, including its finance summary. This is fixed in Phase 0, separately from the rest of the plan.

## Product and data rules

1. **Never display sample or success-shaped fallback data.** Empty datasets get a clear empty state; loading, refresh and error states remain distinct.
2. **Scope every query to the selected school.** Also validate that the requested academic year and term belong to that school and to each other.
3. **Use one explicit reporting scope.** Default the year selector to the active academic year from `useStructure`; allow another year and an optional term. Show the selected scope and data period on the dashboard.
4. **Keep financial calculations exact.** Reuse `BillingReportsService.summary` for headline finance figures. Serialize money as decimal strings and format with the school currency. Do not recalculate totals in the browser.
5. **Use precise labels.** Distinguish active student records from students enrolled in the selected year. Rename “Active Teachers” to “School Administrators” or remove it until a real staff/teacher source exists.
6. **Do not invent unsupported metrics.** There is no Attendance model. Do not show attendance data until a real attendance source and definition are designed.
7. **Use consistent date boundaries and time zone rules.** There is no school time zone field, so all bucketing uses **UTC calendar dates**. This is the same rule billing already uses for due and overdue dates. Months are half-open: `[first day of month 00:00 UTC, first day of next month)`. Every series covers exactly the range named in its caption. If a per-school time zone is added later, it must be applied to billing and the dashboard together.
8. **Billed means after waivers.** "Billed" uses the same definition as `BillingReportsService.summary`: the sum of `total_amount` on issued, partially paid and paid invoices, which is net of waivers. "Waived" is shown separately. Drafts and cancelled invoices are excluded from all money figures.
9. **No active year.** If the school has no active academic year, the selector defaults to the most recent year by start date. A "No active academic year" alert links to academic structure setup. If the school has no years at all, show only the student cards and a setup prompt.

## Proposed dashboard

### Filters

- Academic year, defaulting to the active year; source options from `useStructure`.
- Optional term, populated from the selected year.
- Keep the requested year and term in the React Query key so changing scope cannot show cached data from another selection.

### Summary cards

Show a compact first row of the most actionable measures:

- Active student records (exclude soft-deleted records).
- Students enrolled in the selected year (active, non-deleted enrollments).
- Active classes with enrollment in the selected year.
- Fees billed and collected in the selected scope, including collection rate.
- Outstanding balance and overdue invoice count/amount.
- Guardian messages sent and failed in the **last 30 days** (by `created_at`, labeled "last 30 days"). This window does not follow the year/term selector.

Use explicit comparison periods only when the backend can calculate the same measure for both periods. Do not imply that an absolute count is a trend.

### Charts

1. **Student registrations by month** — real `Student.created_at` counts from January through the current UTC month, school-scoped, active and non-deleted. Label this as registrations, not attendance. The chart **does not follow the year/term selector**, and its caption must say "January through the current month" so this is clear.
2. **Enrollment by class** — active, non-deleted `StudentEnrollment` records for the selected academic year, grouped by classroom. Because enrollment has no `school_id`, scope through its academic year and verify that the year belongs to the selected school.
3. **Billed vs collected by month** — monthly totals for the invoices in the selected academic year/term. The two series are:
   - **Billed:** invoices in scope (issued, partially paid, paid), bucketed by `issued_at`.
   - **Collected:** completed, non-reversed payments **against those same in-scope invoices**, bucketed by `received_at`.

   With these definitions, the chart's totals equal the summary cards' billed and collected figures. Payments received in the period but made against invoices from another term or year are left out on purpose, and the caption says so. A separate "cash received in period" view is out of scope; the Payments page already covers it. Use exact decimal aggregation and the school currency.
4. **Invoice status distribution** — counts by actual status for the selected scope. Define whether drafts and cancelled invoices are included in the chart and show that choice in its caption/legend.
5. **Average recorded assessment result by term (follow-on, not in the first delivery).** Before building it, decide:
   - The formula: total marks divided by total possible marks across all grades, rather than an average of per-student percentages. This means a small assessment can't skew the result.
   - How to handle grades with no numeric score or no maximum score: exclude them and report how many were excluded.
   - The minimum sample size before a term is shown.

   Show the graded-student count. Omit terms with no results.

The first delivery is charts 1–4. Do not add attendance or teacher charts without corresponding real data models.

### Alerts and activity

- Remove the hard-coded maintenance alert.
- Generate alerts only from real conditions, for example overdue invoices, upcoming due dates from the billing report, failed guardian messages, or a missing active academic year.
- Include a count, relevant period, and a link to the page where the user can resolve the issue.
- “Messages sent” is a KPI, not an alert. A recent-payment list may be added after the chart/data contract is established; do not imply a general activity feed unless an audit/activity source exists.

### Presentation

- Use a responsive page-level 12-column grid: summary cards across the top, then two-column chart rows on desktop and a single column on mobile.
- Use consistent palette, restrained grid lines, readable axis labels, currency-aware tooltips, legends for multi-series charts, and accessible text labels.
- Add chart-specific skeletons, empty states, and error states. Keep an existing dashboard visible during background refresh.
- Avoid duplicate headline metrics and chart colors that imply favorable/unfavorable results without a defined comparison.

## Implementation phases

### Phase 0 — Close the tenant check (ship immediately)

1. In `DashboardController`, check that the user can access `schoolId` before calling the service. Use the same check billing uses (`BillingAccessService.assertCanRead`: super admin, or an admin of that school), or a shared helper extracted from it. Do not write a third version.
2. Add a controller test: an admin of school A requesting school B gets 403, and an admin of school A requesting school A gets 200.

**Exit criteria:** cross-school dashboard reads are rejected. This phase does not depend on the rest of the plan.

**Status (2026-11-13): done.** `DashboardController` calls `BillingAccessService.assertCanRead` before loading any data. `dashboard.controller.spec.ts` covers three cases: an admin of the school is allowed, an admin of another school gets 403 and no data is loaded, and a request with no user is rejected.

### Phase 1 — Agree on metric definitions and API contract

1. Confirm the KPI definitions and selected-year/term behavior above.
2. Define a typed response contract with:
   - selected scope and `generated_at`;
   - summary metrics (counts and money strings);
   - fixed-length/date-labeled time-series buckets;
   - class distribution, invoice statuses, and academic results where available;
   - actionable alerts.
3. Record each series' month range, date field, included statuses and rounding in a definitions table in this document. The UTC rule above applies to all of them.
4. **Endpoint split.** Return the data from three endpoints so that one slow aggregate can't hold up the whole page:
   - `GET /dashboard/school/:id/summary`: cards and alerts.
   - `GET /dashboard/school/:id/finance`: charts 3 and 4.
   - `GET /dashboard/school/:id/students`: charts 1 and 2.

   Each section of the page loads and fails on its own.
5. **Compatibility.** The existing `GET /dashboard/school/:id` (including its current `finance` block) keeps working until the new UI ships. It is removed in the same release that switches `Dashboard.tsx` over. No other client uses it; confirm this with a grep before removing it.

**Exit criteria:** frontend and backend use the same definitions; each metric maps to an existing source field or is explicitly deferred.

### Phase 2 — Build school-scoped aggregates

Target `atom-school-management/src/dashboard/dashboard.controller.ts` and `dashboard.service.ts`.

1. **First, add a baseline `dashboard.service.spec.ts`** that covers the current response, so changes can't silently break it. Expand the tests alongside each new aggregate, not at the end.
2. Add optional academic-year and term query parameters; validate them against the school (Phase 0 already handles authorization).
3. Keep aggregate reads server-side and bounded. Use database aggregates/grouping or parameterized date-bucket queries rather than loading unbounded invoice, payment or grade rows into memory.
4. Reuse `BillingReportsService.summary` for current billed, collected, outstanding, overdue and status figures. Extend it only where the dashboard needs a clearly defined additional aggregate.
5. Build student, enrollment, class and academic aggregates from the existing Prisma models. Filter soft-deleted records and inactive enrollments consistently.
6. Return money as decimal strings and dates/month keys in a stable format. Return explicit empty arrays or `null` values for genuinely absent datasets, not fabricated points.
7. Review query plans with realistic school data before adding indexes; add indexes only for demonstrated hot filters/groupings.

**Exit criteria:** endpoint results are school-scoped, date-bounded, reconcile with existing billing reports, and remain correct when a year or term has no data.

### Phase 3 — Replace dashboard placeholders and build the UI

Target `client/src/pages/Dashboard.tsx`, `client/src/lib/api.ts`, and `client/src/lib/dashboard-query.ts`.

1. Remove the hard-coded `chartData` and unused attendance data.
2. Add the year/term controls backed by `useStructure` and pass their values to the dashboard endpoint.
3. Include school, year and term in the query key; preserve stale data only while refreshing the same scope.
4. Add explicit response types and render the KPI cards and charts from API data only.
5. Replace the static alert with backend-provided actionable alerts. Correct or remove the teacher card.
6. Use Recharts already in the project; implement the agreed responsive chart grid, tooltips, legends, skeletons and no-data/error states.
7. Keep chart and card currency/period labels visible so values are interpretable without guessing.

**Exit criteria:** no mock series or hard-coded operational alerts remain, and each card/chart reports the selected scope.

**Status (2026-11-13): Phases 1–3 code complete.**
- **Endpoints:** `summary`, `finance` and `students` are in [dashboard.service.ts](../../atom-school-management/src/dashboard/dashboard.service.ts). Month helpers are in `dashboard.logic.ts`.
- **Legacy endpoint:** `GET /dashboard/school/:id` and its service method have been removed. The client no longer uses them.
- **UTC change in billing:** overdue status now uses the UTC start of day. This applies to `isOverdue`, the billing summary and the invoice-list overdue filter, so billing and the dashboard agree.
- **Default term:** "Whole year". The old dashboard defaulted to the current term.
- **Verification:** read-only run against Neon. The figures in this database are not representative: it has no invoices, 10 students and 2 classes in use.

### Phase 4 — Reconciliation, accessibility and performance QA

1. Complete the dashboard service tests (started in Phase 2) for school/year/term scoping, date boundaries, soft deletes, enrollment status, invoice statuses, reversals, empty data and decimal totals.
2. Add controller tests for authorization, invalid year/term combinations and the response contract.
3. Add focused frontend tests for scope changes, real series rendering, empty/error states and stale-data refresh behavior using the existing test setup where feasible.
4. Reconcile dashboard finance cards against `/billing` for the same school/year/term using seeded or staging records.
5. Verify month buckets across year boundaries, current and planned years, no active year, no invoices, no grades, failed messages, and mixed mobile/desktop widths.
6. Measure endpoint latency and database query count against realistic school volumes; optimize only measured bottlenecks.

**Exit criteria:** no sample values appear in any state, finance totals reconcile, school data cannot cross tenants, and the dashboard remains usable on mobile and desktop.

## Out of scope

- Creating Attendance or Teacher/Staff data models.
- Payment gateway metrics or reconciliation not present in the current data.
- Predictive analytics, forecasts or targets without agreed formulas and source data.
- A general audit/event feed without an existing durable activity source.

## Known risks and follow-up decisions

- `StudentEnrollment` lacks a direct `school_id`; every enrollment aggregate must traverse a school-owned academic year or student relation.
- `GuardianMessage` has `created_at`, `updated_at` and `sent_at`, but no dedicated failure timestamp. A “failed this month” metric based on current status and `created_at` is an approximation; label it accordingly or add a failure event/timestamp in a separate schema change.
- A teacher count cannot be made truthful from the current `SCHOOL_ADMIN` user relation. Keep the card renamed/removed until a teacher/staff source is confirmed.
- `DashboardService` currently has no dedicated spec file. A baseline spec is the first step of Phase 2.
- A per-school time zone is a cross-cutting decision (it affects billing overdue status as well). Until it is made, everything uses UTC.
- **Correction (2026-11-14):** `School.time_zone` *does* exist (default `Africa/Kampala`, UTC+3). The UTC rule above was based on a wrong assumption. Switching month buckets and overdue cut-offs to the school's time zone is now a small, contained follow-up. At present, boundaries can be off by 3 hours around midnight local time.
- `BILLING_FOUNDATION_IMPLEMENTATION_PLAN.md` already documents the billing summary and dashboard finance integration; this plan should reuse that contract rather than fork billing calculations.
