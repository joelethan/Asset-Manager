# Students Improvement Implementation Plan

> **Progress: 100%** · 33 of 33 tasks done · auto-updated by `npm run plans:progress`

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

## Phase 3b — Promotions: safety and year-end workflow

Review of the Promotions page (2026-12-08). 1–3 are about data safety and come first.

- [x] 1. **Large classes may time out.** Students are processed one after another (several database
      round-trips each); a class of 60 can exceed Vercel's request limit and stop half-way.
      → process in small parallel batches.
- [x] 2. **A wrong date fails the whole class.** Promote/retain need a date inside the new year; a
      wrong one gave every student the same error after confirming. → the date picker only allows
      valid dates, and the backend checks the date once, before changing anything.
- [x] 3. **No undo.** → "Undo" on the results panel reverses that batch (removes the new placements,
      reopens the old ones), for 24 hours and only if nothing has changed since.
      Done (2026-12-08): students are moved 6 at a time; each student once even if listed twice.
      The date is checked before anything changes, and the date picker only offers valid dates.
      Undo button on the results panel; refused after 24 hours, if the student has moved on, or twice.
      Verified on the test DB (Senior 5 · 2026, 3 students): wrong date refused with nothing changed;
      apply → undo restored the exact original state; a second undo was refused.
      Timing note: 11 s for 3 students locally, because each database round trip from here takes
      ~226 ms (~20 per student). In production the backend and database are both in us-east-1
      (a few ms per round trip), so a class of 60 should take about 1–2 s.
- [~] ~~4. **Senior 4 → Senior 5 continuers.** Today: complete, then enrol by hand. → a third choice on
      the last class of a level: "Continue to Senior 5".~~
      Won't do (2026-12-08): Senior 5 is a new admission, not a continuation, so students are
      admitted into it like any new class; completing Senior 4 stays as it is.
- [x] 5. **No year-end overview.** → a summary of every class: done / students still to move.
      Done (2026-12-08): after choosing a year, Promotions shows every class (next class or
      "Completes", to move / promoted / repeat / completed, Open or Done). "All classes" goes back.
- [x] 6. **Past class lists empty out.** After promotion the old placement isn't "active", so last
      year's class list in Student Enrollments shows nobody. → past years list who was in the class.
      Done (2026-12-08). Two questions now have two rules (`src/academics/enrollment-scope.ts`):
      "in the class **now**" = open active placements; "in the class **that year**" = active,
      promoted, retained or completed (never withdrawn/deleted). "That year" is now used by:
      Student Enrollments, results by classroom, class report cards, fee eligibility, invoices.
      So promoting a class after exams no longer hides its students from that year's results,
      report cards or fees. Repeaters appear in both years (decision, 2026-12-08).
      Student Enrollments: current year → "In Senior 1 now" + "Show students who've left";
      past year → "In Senior 1 during 2026" with each student's outcome (Promoted to Senior 2
      (2027) / Repeats in 2027 / Completed). Moves made before the history table use the
      student's next placement for the "to" class.
      Verified on the test DB (read-only): 2026 Senior 1 lists all 5 who attended; Deniso shows
      in 2026 (repeats) and 2027 Senior 1; 2026 Senior 1 results include James Kato again.
      Decision: one Student Enrollments screen, not two. The year picked decides the question
      (current = now, past = that year); the heading says which.
- [x] 7. **No record of who promoted whom, and when** (for "why is my child repeating?").
      Done (2026-12-08): new table `PlacementEvent` (migration `20261208150000_placement_events`,
      test DB only), written in the same transaction as each promote / repeat / complete; undo marks
      the entry undone instead of deleting it. Student Details shows a "Class history" timeline
      ("Promoted from Senior 1 (2026) to Senior 2 (2027) · by Ethan Arinaitwe").
- [x] 8. **Suggest repeaters from results** (below a pass mark), for the admin to confirm.
      Done (2026-12-08): each student's average mark for the year (every grade as % of its
      assessment's maximum) beside their name; a pass mark (default 50%) flags anyone below it;
      "Set them to repeat" applies the suggestion. Nothing is ticked automatically.
- [x] 9. **Completed students still show as active** in the directory → a completed/left view.
      Done (2026-12-08), reframed: the Student Directory only lists never-enrolled students, so
      completed students don't appear there. Where they looked wrong was Student Details ("Active",
      and "Not enrolled in a class yet"). It now shows "Completed O-Level" and "Completed Senior 4
      (end of O-Level)", with no Promote/Retain buttons.

## Phase 4 — Everyday gaps in Students (review 2026-12-08)

Replaces the earlier Phase 4 list (its items are merged in here).

- [x] 1. **A list of all students.** The Student Directory only lists students who have never been
      enrolled; once in a class they only appear under Student Enrollments, one class at a time.
      → Directory lists everyone with their current class, filtered: In a class / Not enrolled yet /
      Completed / Left (Bulk Enroll works from "Not enrolled yet").
      Done (2026-12-08): new `GET /students/directory` returns every student with where they stand
      now (`src/students/student-standing.ts`): In a class (class · year) / Not enrolled yet /
      Completed / Left. The Student Directory uses it, with filter chips and counts, and a Class
      column instead of the raw status. Classes keeps the "never enrolled" list for enrolling.
- [x] 2. **Record a student leaving mid-year** (transfer, drop-out, expulsion). → "Mark as left" with a
      date and reason: ends their class placement (`withdrawn`), keeps their history, takes them off
      current class lists and new invoices.
      Done (2026-12-08): "Mark as left" on Student Details (reason: transferred / dropped out /
      expelled / other, date, note). Ends the current placement as `withdrawn`, removes later
      placements not yet started, sets the student inactive, and records it in Class history
      (migration `20261208170000_placement_event_leave` adds LEAVE; test DB only).
      Leaving in the holidays before a class starts (already promoted/repeated for next year) is
      allowed: that class is closed as left from its start ("before starting Senior 1").
      Verified on the test DB (restored after): Ruth left Senior 5 · 2026; Deniso left before
      starting Senior 1 · 2027; both show as Left in the directory, details and history.
      Decision: a student who left is excluded from "in the class that year" lists (results,
      report cards, invoices for that year). Revisit if schools need report cards for leavers.
- [x] 3. **Student Enrollments in one step:** load as soon as year + class are chosen; current year
      pre-selected (as on Promotions).
      Done (2026-12-09): loads as soon as year + class are chosen (no Load button); current year
      pre-selected and labelled (Active).
- [x] 4. **Change a guardian's relation** after adding them (needs a small backend endpoint).
      Done (2026-12-09): `PATCH /guardians/:studentId/guardians/:guardianId/relation`; the Relation
      field now shows when editing a guardian too.
- [x] 5. **One date format** ("3 Apr 2012") in the directory and enrolments tables.
      Done (2026-12-09): "3 Apr 2012" in the directory, enrolments and the student's fee statement
      (`fmtDay` in `pages/Students/shared.tsx`).
- [x] 6. **Old-style messages:** replace "Failed to …" toasts and `confirm()` with dialogs and the
      backend's real messages.
      Done (2026-12-09): the student screens show the backend's real reason; `confirm()` went with the
      removed Assessments code. Fixed on the way: Bulk Enroll said "Success" even when refused;
      creating a student showed only "Failed to create student" (wrong error field).
- [~] ~~7. **A page per student** (`/students/STU003`) instead of the Student Details tab, so it can be
      linked to, bookmarked and reached with Back.~~
      Built, then undone (2026-12-09): kept the Student Details tab. The directory's view/edit
      buttons open the tab; it keeps the clearer "Couldn't find …" message and reloads by the new
      Student No after one is changed.
- [x] 8. **Split `Students.tsx`** (~1,450 lines) into one file per tab; remove the hidden Assessments
      code.
      Done (2026-12-09): 1,538 lines → a 56-line shell + one file per tab in `pages/Students/`
      (DirectoryTab, UploadsTab, EnrollmentsTab, AddStudentDialog, BulkEnrollDialog, shared);
      hidden Assessments code removed.
      **Found: there was no way to add a single student** — the form's tab was commented out, and the
      form itself sent the date of birth as YYYY-MM-DD (the backend wants DD-MM-YYYY) and offered
      gender "Other" (refused). Now an "Add student" button on the directory opens a fixed form.

---

## Decisions

- **Retain = same class, later year.** A different class in a later year is a promotion (or a
  move); retain no longer accepts a different class.
- **New placements are active.** There is no step in the app that activates a pending placement,
  so `pending` only hid students. If an approval step is wanted later, it should come with a screen.
