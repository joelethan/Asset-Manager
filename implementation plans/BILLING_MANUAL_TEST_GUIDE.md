# Billing: manual test guide

Follow this from top to bottom. Each step says what to do and what you should see. Tick the box when it behaves as described. If it doesn't, write what happened under **Notes** at the end of the section.

**Before you start**
- Use the **test** setup (test database), not production. Billing creates real invoice and receipt numbers.
- Sign in as a **School admin** of a school that has an **active academic year**, with at least **two classes** that each have **2 or more enrolled students**.
- Have a second account ready for the checks in section 9: a **Teacher** in the same school, plus an admin of **another school** if you have one.
- Billing is under **Fees** in the side menu (only shown when billing is switched on).

**Example figures used below** (any amounts work, but these make the sums easy):

| Fee | Applies to | Amount | Kind |
|---|---|---|---|
| Tuition | Class A | 450,000 | Required, per term |
| Tuition | Class B | 520,000 | Required, per term |
| Exam fee | All classes | 30,000 | Required, per term |
| Transport | Students you choose | 150,000 | Optional, per term |

---

## 1. How billing works (read once)

1. **Fee categories** are the kinds of fees (Tuition, Boarding, Meals, Transport, Exams…).
2. **Fee structures** are the actual prices: which category, which class (or all classes), which term, how much, and the due date.
   - **Required** fees apply to every student in that class.
   - **Optional** fees (e.g. transport) apply only to students you add to them.
3. Per student you can **override** a fee amount or **waive** part of it (a waiver needs a reason).
4. **Generate invoices** builds one invoice per student for a term from the fee structures. They start as **drafts**, and you **issue** them when you're happy.
5. You **record payments** against an invoice. Each payment gets a **receipt** number. A payment entered by mistake is **reversed** (with a reason), never deleted.
6. The **overview**, **by class** view, **student statement** and **CSV downloads** report on all of this.

---

## 2. Fee categories

- [ ] Open **Fees → Fee setup → Categories**. If the list is empty, click **Add defaults**. You should see the standard categories.
- [ ] Click **New category**, add "Uniform". It appears in the list as **Active**.
- [ ] Deactivate "Uniform". It's marked inactive and no longer offered when creating a fee structure. Activate it again.

Notes:

## 3. Fee structures

- [ ] **Fee structures** tab: create **Tuition** for Class A, the current term, **450,000**, due date in the future, Required.
- [ ] Create **Tuition** for Class B, **520,000**.
- [ ] Create **Exam fee** for **All classes**, **30,000**.
- [ ] Create **Transport** for All classes, **150,000**, and untick **Mandatory** (optional).
- [ ] Try each of these. Each should be refused with a clear message:
  - [ ] amount `-5`
  - [ ] amount `100.005` (more than 2 decimals)
  - [ ] a per-term fee with no term chosen ("Per-term fees need a term.")
- [ ] **Edit** a structure's amount and save. The list shows the new amount. Put it back.
- [ ] (Optional) **Copy fees** from a previous year/term into this one. Copies appear and can be edited.

Notes:

## 4. Optional fees and waivers

- [ ] On the **Transport** structure, open **Students** / assign students and add **2 students from Class A**.
- [ ] Open one of those students' fees and set **Waived amount 50,000**, **Waiver reason** "Sibling discount". Save.
- [ ] Try a waiver with **no reason**. It's refused.
- [ ] Try a waiver of **200,000** (more than the 150,000 fee). It's refused ("can't be more than the fee").

Notes:

## 5. Generating invoices

Work out the expected total first:
`(Class A students × 450,000) + (Class B students × 520,000) + (all enrolled students × 30,000) + 150,000 + 100,000`

- [ ] **Invoices → Generate invoices**, choose this year and term. The **preview** lists every enrolled student with their lines, and the total matches your sum.
- [ ] A student who's on transport shows 3 lines. The one with the waiver shows **Waived 50,000**.
- [ ] Confirm with **Keep as drafts**. Invoices appear with status **Draft**.
- [ ] Open a draft, click **Edit draft invoice**, change a note, save.
- [ ] Run **Generate invoices** again for the same term. Nobody gets a second invoice (the preview shows them as skipped).
- [ ] **Review drafts** → issue them. Status becomes **Issued** and each has an invoice number.

Notes:

## 6. Payments and receipts

Pick an issued invoice (ideally the student with transport and waiver: 450,000 + 30,000 + 150,000 − 50,000 = **580,000**).

- [ ] **Record payment**: 200,000, Cash, today. You see **Payment recorded**. The invoice becomes **Partially paid**, and **Balance due** = 380,000.
- [ ] Try a date **tomorrow**. It's refused ("Cannot be in the future.").
- [ ] Try paying **400,000** (more than the balance). It's refused ("More than the outstanding balance.").
- [ ] Pay the remaining **380,000** (try Mobile money with a reference). Status becomes **Paid**, balance 0.
- [ ] **View receipt** for a payment. It has a receipt number, school name and logo, amount and balance after payment. **Print** gives a clean page.
- [ ] **Payments** page lists both payments with the right totals.

Notes:

## 7. Reversals and cancelling

- [ ] On the first payment, click **Reverse**. With no reason it won't go through. Enter "Entered twice" and confirm. The payment shows **Reversed**, and the invoice goes back to **Partially paid** with balance 200,000.
- [ ] The reversed payment has no Reverse button any more (it can't be reversed twice).
- [ ] Try to **cancel** that invoice. It's refused, because it has payments.
- [ ] Pick an **unpaid** invoice and cancel it with reason "Left the school". Status **Cancelled**.
- [ ] Try to record a payment on the cancelled invoice. Not allowed.

Notes:

## 8. Reports

- [ ] **Billing overview** for this term: **Billed**, **Waived** (should include the 50,000), **Collected**, **Outstanding** and collection % agree with what you entered. Cancelled invoices aren't counted.
- [ ] **By class**: each class's billed, collected and outstanding add up to the overview.
- [ ] Open the student's **fee statement**: it lists the invoice, the payments and the reversal, with the right balance at the end.
  - Known quirk: a payment dated before the invoice was created is listed first, so the running balance briefly goes negative. The final balance is still right.
- [ ] Download the **invoices CSV** and **payments CSV**. They open in Excel and the figures match the screen.

Notes:

## 9. Who can see billing

- [ ] Sign in as a **Teacher**. **Fees** isn't in the menu, and typing `/billing` in the address bar doesn't show the data.
- [ ] Sign in as a **Bursar** (if you have one). Everything above works.
- [ ] Sign in as an admin of **another school**. None of this school's invoices, payments or students appear anywhere.

Notes:

## 10. Clean up

Test invoices can't be deleted from the app, only cancelled. If you used the shared test school, tell the developer so the test data can be removed from the database.

---

**Tester:** ____________ **Date:** ____________ **Result:** All passed / Issues found (see notes)
