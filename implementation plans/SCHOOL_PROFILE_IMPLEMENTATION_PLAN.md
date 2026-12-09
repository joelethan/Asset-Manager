# School Profile Implementation Plan

> **Progress: 33%** · 3 of 9 tasks done · auto-updated by `npm run plans:progress`

## Progress tracker
_Started 2026-12-09. Tick items here as work lands._

### Phase 1: Details already stored (no migration)
- [x] 1. School Admins can edit name, motto, address, phone and email on School profile
  - _Done 2026-12-09: "School details" card, checks each field before saving, Save only when something changed, "Undo changes"; a new name updates the school switcher._
- [x] 2. Read-only facts: school code, type, currency, time zone (with "ask Atom support to change")
  - _Done: "Account" card. The backend now refuses currency / time zone / type changes from School Admins (`supportOnlyChange`)._
- [x] 3. Motto and address can be cleared (empty is allowed, not refused by the 3-character rule)
  - _Done: empty is saved as no value; tests in `src/schools/schools.rules.spec.ts`._

### Phase 2: Signatures and stamp (migration)
- [ ] 4. Head teacher's name and signature image (new upload kind `HEAD_SIGNATURE`)
- [ ] 5. School stamp image (new upload kind `SCHOOL_STAMP`)
- [ ] 6. Print the head teacher's name, signature and stamp on report cards (when set)

### Phase 3: More details (migration)
- [ ] 7. Postal address, website, second phone
- [ ] 8. Registration numbers: EMIS number, UNEB centre number (shown on report cards)
- [ ] 9. Payment details (bank / mobile money) printed on fee statements

### Later (not counted)
- [~] Subscription summary linking to Billing; "Last changed by …" from the audit trail

## Objective
School Admins can keep their school's own details right without calling support, and documents (receipts, report cards, statements) print them.

## Rules
- Only Atom support can activate/deactivate a school (already enforced).
- Currency, time zone and school type stay with support: they change how fees and dates are read.
- Images are Cloudinary uploads in the school's own folder, checked like the logo.
- Every change goes through `PATCH /schools/:id`, so the audit trail records before and after.

## Suggested files
- `atom-school-management/src/schools/dto/update-school.dto.ts`, `schools.service.ts`, `schools.controller.ts`
- `atom-school-management/src/uploads/cloudinary.logic.ts`
- `client/src/pages/SchoolProfile.tsx`, `client/src/components/ReportCard*.tsx`, `client/src/pages/Billing/*`
