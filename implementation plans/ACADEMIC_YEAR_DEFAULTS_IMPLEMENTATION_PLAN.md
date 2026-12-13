# Academic year & term dropdowns: one source, sensible defaults

> **Progress: 93%** · 15 of 16 tasks done · auto-updated by `npm run plans:progress`

**Goal:** every academic year dropdown uses the same year list from the store and starts on the school's current year. Term dropdowns start on the current term.

**Status:** built 2026-12-11; waiting on a click-through of each page

## Decisions
- **Source:** the school structure (`StructureContext`, from `GET /schools/:id/structure`) is the one store. It already has every year and every term, and most pages already load it. No new backend calls.
- **The current year** is the year marked **Active**; if none, the year running today; if none, the latest year.
- **The current term** (once a year is chosen) is the term of that year whose dates (month and day) include today; if none, the first term.
  - Why month and day only: terms belong to a term template that is shared across years.
- **Order:** newest year first, with "(Active)" shown the same way everywhere.
- **Student statement** keeps "All years" as its default (a statement is usually wanted in full).
- A year remembered on a page (Results, Subjects, Billing) is kept only if it belongs to the current school; otherwise it falls back to the current year.

## Phase 1: Shared logic
- [x] `client/src/lib/academic-years.ts`: `sortYears`, `currentYearOf`, `termsOfYear`, `currentTermOf`, `validYearId` (pure, no React)
- [x] Tests in `client/src/lib/academic-years.test.ts`
- [x] `client/src/hooks/use-school-years.ts`: `useSchoolYears(schoolId)` → `{ years, currentYear, termsFor, currentTermFor, pickYear, pickTerm, ready }`, loading the structure if needed; plus `useDefaultYearTerm` to fill in / correct a page's choice
- [x] One option label for years (`yearLabel`)

## Phase 2: Use it everywhere
- [x] Billing: overview, fee setup (+ copy dialog), invoices, generate invoices (term defaults to the current term). Statement keeps "All years"
- [x] Dashboard: no change needed (the server picks the current year)
- [x] Report cards (terms now limited to the chosen year)
- [x] Results: by assessment, by class, by student (terms limited to the chosen year)
- [x] Subjects: results filter, create assessment, view assessments tab
- [x] Assessments: unused page (not on any route), deleted
- [x] Classes, Promotions, Students (enrollments, bulk enroll). Placement keeps "next later year" on purpose
- [x] Remove the duplicate `useAcademicYears` in Billing and the duplicate current-year code in Promotions/Students

## Phase 3: Keeping things in step
- [x] Creating a year or changing its status in Academic structure also refreshes the school structure
- [x] "No academic years yet. Add one in Academic structure." where a year dropdown is empty (Results, Subjects)

## Phase 4: Check
- [x] `tsc` clean, tests pass (57)
- [ ] Each page opens on the current year (and term where it has one)
