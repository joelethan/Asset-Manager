# Students Improvement Implementation Plan

Tracks the work to close the gaps in the Students area (directory, details, enrolments).
Tick items as they land; add notes and decisions under each phase.

**Started:** 2026-12-08
**Repos:** frontend `Asset-Manager` (client/src/pages/Students*), backend `atom-school-management` (src/students)

---

## Phase 1 — Edit a student ✅ (2026-12-08)

The pencil button in the Student Directory does nothing, and nothing else lets staff correct a
student's details once added.

- [x] Backend: fix date of birth on update (sent as DD-MM-YYYY, was parsed month-first by `new Date`)
- [x] Backend: blank email/phone/religion/address on update are stored as "none", not `""`
      (email and phone are unique, so two blanks clashed)
- [x] Backend: student number / reg number changes go through the existing `PATCH /students/:id/identifiers`
- [x] Frontend: "Edit details" dialog on Student Details (names, gender, date of birth, religion,
      contact, address, student no, reg no), with labels and the backend's real error messages
- [x] Frontend: the directory's pencil button opens that student's details, ready to edit
- [x] Tests for the update rules

Notes: "Edit details" sits under the student's name (School Admins). Only changed fields are sent;
date of birth can't be cleared (every student needs one).

## Phase 2 — Promote / retain one student ✅ (2026-12-08)

The backend has `POST /students/:id/promote` and `/retain`; no screen used them.

- [x] Backend fix: **retain** refused the same class ("Cannot retain into the same classroom
      definition"), which is the whole point of retaining. Retain now means: same class, later year.
- [x] Backend fix: promoted/retained placements were created as `pending`, and nothing ever
      activated them, while results entry, fees and invoices only look at `active` enrolments
      (the student would vanish from their new class). New placements are now `active`.
- [x] Frontend: on Student Details (Current class), School Admins get **Promote** and **Retain**:
      target year defaults to the next academic year; promote defaults to the next class
      (by class order), retain to the same class; optional note
- [x] Clear messages when it can't be done (no later year set up, no next class, already placed)
- [x] Tests for the promote/retain rules
- [x] Backend fix: promotion required the next class's order number to be exactly +1, so schools
      numbering classes with gaps (10, 20, 30) could never promote. Now: the next class by order.

- [x] Migration `20261208120000_activate_pending_placements`: activates promotions/retentions
      left `pending` by the old code (applied to the test DB; production gets it on deploy).
      Found when two students promoted before the fix (Sarah Namusoke, James Kato → Senior 2, 2027)
      didn't appear in the 2027 class list.

Verified on the test DB: James Kato (Senior 1, 2026) promoted to Senior 2 (2027) and shown as his
current class; skipping to Senior 3 and retaining into Senior 2 were refused; data restored after.

## Phase 3 — Year-end class promotion ✅ (2026-12-08)

A new **Promotions** item in the side menu (School Admins). Choose the year that's finishing and a
class → everyone is set to move up (or complete) → mark the few who repeat → review → apply once.

- [x] Backend: `GET /promotions/preview` (the class, what finishing it leads to, later years,
      students with photos, anyone already placed in a later year)
- [x] Backend: `POST /promotions/apply` — each student handled on their own; returns what happened
      to each, so one problem (e.g. already placed) doesn't stop the rest
- [x] Backend: **complete** action closes the placement as `completed`; the student record is kept,
      so they can still be enrolled into a later class (e.g. Senior 5) if they continue
- [x] Frontend: Promotions page (`/promotions`): year defaults to the one running today; per-student
      Promote / Repeat (or Complete / Repeat) switch; "All …" shortcuts; confirmation summary;
      results panel listing anyone who couldn't be moved, with the reason
- [x] Tests: class-step rules (5), apply rules incl. completion (3)

Verified on the test DB (then restored): Senior 1 · 2026 → one repeater retained in Senior 1 · 2027,
one promoted to Senior 2 · 2027 (both active); an invalid "complete" was refused for that student
only; re-running for an already-moved student said "Not in Senior 1 (2026) any more".

**Decision — which classes complete:** the **last class of each level**, from the class's Level
setting: Senior 4 completes O-Level, Senior 6 completes A-Level. No class names are hard-coded, so
primary schools (P7) work the same way. Classes without a level are one sequence: only the last
completes. A class's level must be set correctly for this to work.

## Phase 4 — Later

- [ ] Change a guardian's relation after adding them (needs a small backend endpoint)
- [ ] Student Enrollments loads as soon as year + class are chosen; default to the current year
- [ ] Directory filters: class, status, gender
- [ ] A page per student (`/students/STU003`) instead of the Student Details tab, so it can be linked
- [ ] One date format everywhere (directory and enrolments tables still use the browser's format)
- [ ] Split `Students.tsx` (~1,450 lines) into one file per tab; remove the hidden Assessments code
- [ ] Replace `confirm()` and "Failed to …" toasts with dialogs and the backend's real messages

---

## Decisions

- **Retain = same class, later year.** A different class in a later year is a promotion (or a
  move); retain no longer accepts a different class.
- **New placements are active.** There is no step in the app that activates a pending placement,
  so `pending` only hid students. If an approval step is wanted later, it should come with a screen.
