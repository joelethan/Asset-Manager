# SaaS Subscription and School Messaging Implementation Plan

> **Progress: 43%** · 25 of 58 tasks done · auto-updated by `npm run plans:progress`

## Objective

Enable schools to subscribe to the platform, pay through MTN Mobile Money or Airtel Money after a trial, and configure their own SMS, email, and WhatsApp accounts to message students and teachers.

## Non-negotiable billing boundary

There are two different billing relationships:

- **SaaS subscription:** the school pays the platform operator for use of the app.
- **School fees:** students or guardians pay their school for education-related charges.

These are separate products and financial ledgers. This plan does not change or extend the school-fee `Payment`, `Invoice`, fee structures, or student billing services described in `BILLING_FOUNDATION_IMPLEMENTATION_PLAN.md`.

- Implement SaaS billing in a dedicated module (for example, `PlatformSubscriptionsModule`) with dedicated models, APIs, provider callbacks, reports, and payment references.
- Prefer a dedicated Prisma schema such as `subscription_mgt` for subscription plans, school subscriptions, and subscription-payment records. Add the schema and migrations explicitly; do not repurpose school-fee tables.
- Keep any shared mobile-money transport code provider-agnostic and free of school-fee business rules. It must not merge transaction records or reconciliation.
- Identify the payer, payee, and purpose clearly in the checkout, payment confirmation, support tools, and receipts: school → platform, for app access.

## Current Codebase Considerations

- The backend is NestJS with Prisma and PostgreSQL. The existing billing module and `payment_mgt` models concern school fees.
- School records can have custom settings, but provider credentials must not be stored as plain values in a JSON settings field.
- Guardian messaging has a message record and email delivery path; SMS and WhatsApp require provider adapters and delivery handling.
- The current user roles do not include a teacher role. Decide the teacher/staff identity and authorization model before adding teacher message recipients.

## Phase 1: Product and Provider Decisions

- [x] Decide trial duration, available plans, prices, billing interval, currency, and whether starting a trial requires a payment method.
- [ ] Confirm who pays (school or designated school representative), which phone number receives the MTN/Airtel payment prompt, and the platform-owned merchant account that collects subscription payments.
- [ ] ~~Choose direct MTN and Airtel integrations or an aggregator~~ *Direct chosen.* Still to do: confirm supported country, collection API, settlement, callback authentication, and sandbox access.
- [x] Define payment-due grace period, reminders, renewal behavior, and the service restriction policy.
- [ ] Choose SMS and WhatsApp Business API providers and specify whether schools bring their own accounts, sender identities, or both.
- [x] Decide how teachers are represented and which school roles can send messages. *(Deferred: no teacher recipients for now.)*

**Exit criteria:** commercial rules, provider ownership, tenant responsibilities, and staff identity are agreed before the data model and API contracts are finalized.

### Decisions (2026-11-14)

| Topic | Decision |
|---|---|
| Trial | **30 days**, starting when the school is created. No payment method is needed. Existing schools get a 30-day trial starting when the migration is applied. Trial length is configurable by a platform admin. |
| Plans and prices | Configured by a platform admin in the app. Each plan has a price, a currency (default UGX) and a billing interval in months (for example 1, 4 for a term, or 12). |
| Payment provider | **Direct MTN MoMo Collection API and Airtel Money Collection API**: two adapters behind one gateway interface. Still open: merchant accounts, sandbox credentials and the callback authentication for each provider (needed before Phase 3). |
| Grace and restriction | **7-day grace period** after a trial or paid period ends, with full access and reminders. After that the school is **read-only**: users can view data and pay, but can't create or edit. Data is never deleted. The grace length is configurable. |
| Teachers | **Deferred.** Messaging covers students and guardians only. Teacher/staff identity will be planned separately. |
| Plans and credits (2026-11-29) | Three plans: **Starter UGX 450K, Standard UGX 750K, Premium UGX 1M per month**, with message credits and Ask Atom limits per plan. Atom's own SMS and WhatsApp accounts send messages; schools pay with credits. See Phase 4b. |
| Still open | Who receives the payment prompt (any school admin can enter a number at checkout; confirm). SMS and WhatsApp providers, and the credential ownership model (needed before Phase 5). |

## Phase 2: Subscription Model and Trial

- [x] Add dedicated plan, school-subscription, payment-attempt, and provider-event models. Include lifecycle dates, amount/currency snapshots, idempotency references, and audit timestamps.
- [x] Define and validate state transitions, for example: `TRIALING` → `ACTIVE` → `PAST_DUE` → `SUSPENDED`, with `CANCELED` where applicable.
- [x] Start one trial subscription as part of school onboarding. Define whether trial begins at school creation or first activation and prevent duplicate trial creation.
- [x] Make trial length and plans configurable by an authorized platform administrator.
- [x] Add tenant-scoped endpoints for school admins to view their plan, trial end date, status, and payment history; add platform-admin controls for plans and subscription support.
- [x] Add Prisma migrations, indexes for status/expiry lookups, and tests for trial setup, date boundaries, and duplicate creation. *(Applied to Neon on 2026-11-14. The first attempt failed with no changes made: the generated SQL contained Prisma CLI banner text, so Postgres rolled back the whole script. I removed the banner, marked the failed attempt as rolled back, and redeployed. Verified: settings row present (30/7). The 1 non-deleted school has 1 `TRIALING` subscription, 2026-11-14 → 2026-12-14, plus 1 audit row.)*

**Exit criteria:** each eligible school gets one correctly dated trial, and subscription records are queryable without exposing another school's account.

**Status (2026-11-14): done. The migration is applied to Neon.** Restart the backend so it loads the regenerated Prisma client.
- **Models:** the `subscription_mgt` schema holds `SubscriptionSettings`, `SubscriptionPlan`, `SchoolSubscription` (one row per school), `SubscriptionPayment`, `SubscriptionProviderEvent` and `SubscriptionAuditLog`.
- **Migration:** `20261114120000_subscription_foundation` adds tables only. It also inserts the default settings row (30-day trial, 7-day grace) and gives every existing school a 30-day trial starting when the migration runs.
- **Trial start:** `SchoolsService.create` creates the school and its trial in one transaction. `startTrial` is idempotent, guarded by the unique `school_id` and handling of the duplicate-key race.
- **Status:** the stored status records decisions. The effective status (`TRIALING`/`ACTIVE` → `PAST_DUE` during grace → `SUSPENDED`, or `CANCELED`) is derived from dates on every read, so it is correct before the Phase 4 job exists. Access is full until `SUSPENDED`/`CANCELED`, then read-only. Enforcement is Phase 4.
- **School endpoint:** `GET /schools/:id/subscription` returns status, days left, plan, available plans and payment history. Payer phone numbers are masked.
- **Platform admin endpoints (SUPER_ADMIN):** `GET/PUT /platform/subscription-settings`, `GET/POST/PATCH /platform/subscription-plans`, `GET /platform/subscriptions`, `GET /platform/subscriptions/:schoolId/audit`, and `POST /platform/subscriptions/:schoolId/trial` plus `/trial/extend` (which requires a reason and is audited).
- **Shared tenant check:** extracted to `common/school-access.service.ts`. `BillingAccessService` now extends it, with no change in behavior.

## Phase 3: Subscription Payments via MTN/Airtel

- [ ] Implement a subscription payment service and gateway interface, with an adapter per selected provider.
- [ ] Add a checkout flow: select plan, enter/confirm the paying mobile-money number, request collection, and show pending/success/failure states.
- [ ] Keep platform merchant credentials in deployment secrets or a secrets manager. Do not commit credentials or return them through APIs.
- [ ] Verify provider callbacks with the provider's supported authentication mechanism; never activate a subscription based solely on client-reported success.
- [ ] Make payment initiation and callback handling idempotent. Persist provider references and handle duplicates, delays, timeouts, and out-of-order events.
- [ ] Activate or extend a subscription only after confirmed collection. Add a reconciliation path for transactions left pending.
- [ ] Test provider sandbox flows, invalid callbacks, duplicate callbacks, failed collections, and successful renewals.

**Exit criteria:** a confirmed payment activates or renews only the intended school's subscription once and remains separate from school-fee reconciliation.

## Phase 4: Expiry, Nonpayment, and Service Restriction

**Status (2026-12-02): built and tested, switched off.** Backend branch `ft-subscription-enforcement` (atom-school-management), frontend branch `ft-subscription-enforcement` (Asset-Manager, on top of `ft-staff-roles`). Checked end to end on the test database: read-only refuses changes, a manual payment reactivates at once, a duplicate reference is refused.

- **Switch:** `SUBSCRIPTION_ENFORCEMENT` (default off). Status, banners, reminders and manual payments work either way; only the read-only block waits for the switch. Turn it on once schools can pay.
- **Where:** `SubscriptionsService.assertWritable`, called from `JwtStrategy` next to the terms check, with a 60-second per-school cache (cleared on payment or trial extension in the same instance).
- **Read-only:** `GET`/`HEAD`/`OPTIONS` always pass. Writes are refused with 403 `SUBSCRIPTION_READ_ONLY`, except `/auth`, `/legal`, `/assistant`, `/support`, `/schools/:id/subscription` and `/internal`. Support (`SUPER_ADMIN`) is never blocked.
- **Daily job** (in `GET /internal/jobs/daily-cleanup`): updates stored statuses and emails School Admins 7 days and 1 day before the end, on the end day, and on the day the school turns read-only. Each reminder is recorded in the audit log (`REMINDER_SENT` with a key per end date) and never sent twice.
- **Manual payment (added, not in the original plan):** `POST /platform/subscriptions/:schoolId/manual-payment` (support only): plan, periods, method (bank transfer, cash, mobile money, cheque, other), reference, optional amount, note. The period starts when the current trial or paid period ends (no days lost by paying early), or now if that has passed. The same reference can't be recorded twice. Audited as `MANUAL_PAYMENT_RECORDED`. Frontend: **Subscriptions** page for support with **Record payment**.
- **Plans seeded** (migration `20261202130000_seed_subscription_plans`): Starter, Standard and Premium, monthly and per term, at the Phase 4b prices. Limits and credits are still Phase 4b.
- **Plan chip (2026-12-02):** School Admins see a chip in the header with the school's plan (or "Free trial"), coloured by status; clicking it shows the plan, price, status and end date (`SubscriptionBadge.tsx`).
- **Migrations:** `20261202120000_manual_subscription_payments` (provider `MANUAL`, optional `payer_phone`, `payment_method`, `note`) and the plan seed. Applied to the test database only.

- [x] Implement a centralized subscription access policy in the authenticated request path; avoid ad hoc expiry checks across business services.
- [x] Define the behavior for trial expiry, unpaid renewal, grace-period expiry, cancellation, and restored payment.
- [x] Keep login, subscription status, payment/retry, and support/recovery paths available while a school is restricted.
- [x] Decide whether school users retain read-only access during grace or after suspension; preserve school data and never treat suspension as deletion. *(Full access during grace; read-only after; nothing deleted.)*
- [x] Add a scheduled, repeat-safe process to advance expired subscriptions and trigger reminders. A late successful payment must restore access safely.
- [x] Return a clear restriction response and show the reason and recovery action in the frontend. *(Banner for School Admins; a message for anyone whose change is refused. Renewal is "contact support" until in-app payment exists.)*
- [x] Test access policy for each role and confirm a suspended school cannot use protected app features while recovery remains possible.
- [x] Support can record a payment received outside the app (manual payment), so a school can renew before mobile money exists.
- [ ] Check in the browser: banner states, the refusal message, Record payment
- [ ] Turn on `SUBSCRIPTION_ENFORCEMENT` in production once schools have a way to pay (manual payments are enough)

## Phase 4b: Plans, Limits and Message Credits

Decided 2026-11-29. Each plan comes with limits (message credits, Ask Atom questions) and features. Messages are sent through **Atom's own SMS and WhatsApp accounts** by default, and schools pay for them with credits.

### Plans

| | Starter | Standard | Premium |
|---|---|---|---|
| Price per month | UGX 450,000 | UGX 750,000 | UGX 1,000,000 |
| Price per term (4 months, ≈3.5 months' price) | UGX 1,575,000 | UGX 2,625,000 | UGX 3,500,000 |
| Students | unlimited | unlimited | unlimited |
| Message credits per month | 1,500 | 3,000 | 6,000 |
| WhatsApp messages | no | yes | yes |
| Ask Atom questions per month (whole school) | 300 | 1,500 | 5,000 (fair use) |
| Ask Atom answers from school data (chat plan Phase 3b) | no | yes | yes |
| Support | email | email + chat tickets | priority |

- **Trial:** 30 days with Standard features and **200 message credits**.
- **Students:** unlimited on every plan for now. Keep a `max_students` setting (null = unlimited) so a cap can be added later without a code change.
- Prices and limits are stored on the plan and edited by a platform admin, not hard-coded.

### How credits work

| Send | Credits |
|---|---|
| SMS | 1 per 160-character part (a 300-character SMS uses 2) |
| WhatsApp | 2 per message |
| Email | free |

- **Monthly allowance:** the plan's credits are added at the start of each month of the subscription (also on term and yearly plans). Unused allowance **does not roll over**.
- **Top-up packs:** never expire, used only after the month's allowance runs out. Bought with MTN/Airtel through the Phase 3 checkout (separate purpose: `CREDIT_TOPUP`).

| Pack | Price | Per credit |
|---|---|---|
| 500 credits | UGX 25,000 | UGX 50 |
| 1,500 credits | UGX 70,000 | ≈UGX 47 |
| 5,000 credits | UGX 200,000 | UGX 40 |

- **Warnings:** school admins are emailed and shown a banner at **80% and 100%** of the month's allowance, and when top-up credits run low.
- **Out of credits:** sending SMS/WhatsApp stops with a clear message and a "Buy credits" link; the rest of the app keeps working. Email still sends.
- **Failed sends cost nothing:** credits are **reserved** when a send starts, and **released** if the provider confirms a failure. A bulk send checks the total cost first and refuses (before sending anything) if the school can't cover it.

### Ask Atom limits

- The monthly question cap is **per school**, shared by all its staff. The existing limit of 30 questions per person per hour stays, so one person can't use up the school's month.
- When the cap is reached, the chat says so, says when it resets, and offers to open a support ticket (tickets are never blocked).
- Answers from school data (Phase 3b) are only available on Standard and Premium.

### Changing plan

- **Upgrade:** starts straight away. The school pays the difference for the days left in the period, and gets the difference in that month's credits.
- **Downgrade:** starts at the next renewal. No refunds.
- Bought top-up credits are kept when the plan changes.

### Who can do what

| | School Admin | Bursar | Teacher |
|---|---|---|---|
| See plan, credits and usage | yes | yes | no |
| Buy top-ups, change plan | yes | no | no |

### Tasks

- [x] Add plan entitlements to `SubscriptionPlan`: `monthly_message_credits`, `monthly_chat_questions`, `max_students` (nullable), and feature flags (`feature_whatsapp`, `feature_assistant_data`, `priority_support`). *(2026-12-03: migration `20261203100000_plan_entitlements` sets the decided values on the six plans; editable through the platform plan endpoints. Applied to the test DB; not yet to prod.)*
- [x] `EntitlementsService.forSchool(schoolId)`: the school's plan limits and features (trial = Standard features); one place every feature check uses *(2026-12-03: a school that has never paid gets `STANDARD_MONTHLY`'s limits with 200 credits; a paid school keeps its plan while past due or read-only, since access already handles that.)*
- [x] **Credit ledger** (`subscription_mgt.CreditLedgerEntry`): school, amount (+/-), kind (`MONTHLY_ALLOWANCE`, `ALLOWANCE_EXPIRED`, `TOPUP`, `RESERVE`, `RELEASE`, `SPEND`, `ADJUSTMENT`), bucket (`ALLOWANCE` or `TOPUP`), message/payment reference, actor, reason. Balance = sum; never update rows in place. `ADJUSTMENT` needs a reason (support only)
- [x] Monthly job (in the daily cleanup cron): expire last month's unused allowance and add the new month's, once per school per month (idempotent) *(2026-12-03: months are Kampala calendar months, the same as the Ask Atom cap. The grant also happens the first time a school's credits are touched in a month, so a missed cron run loses nothing. A unique key makes it once only. The trial gets its 200 credits once, not per month.)*
- [x] `CreditsService.reserve/commit/release` in one transaction with a row lock, using allowance before top-ups; a bulk send reserves its whole cost up front or fails *(2026-12-03: `reserve` and `settle(reference, spent)`: settle charges what was sent and gives back the rest; 0 = failed. Per-school Postgres advisory lock plus an in-app queue. Live check on the test DB: 20 racing holds of 15 from two service instances against 200 credits → exactly 13 held, 7 refused with 402, never negative. Rows can't be edited (trigger). Support can add or remove never-expiring credits with a reason: `POST /platform/subscriptions/:schoolId/credits/adjust`.)*
- [ ] Top-up packs (platform-admin editable) and checkout with `purpose: CREDIT_TOPUP`; credits added only after a confirmed collection (same rules as Phase 3)
- [x] Upgrade with pro-rated charge and credit difference; downgrade scheduled for renewal *(2026-12-03, through support until in-app payment exists: `GET .../plan-change-quote`, `POST .../change-plan`. Plans are compared by price per month, so monthly → per-term on the same tier counts as a downgrade. Upgrade: (difference per month) × paid days left ÷ 30.4, rounded up to UGX 100, recorded as a manual payment, then this month's credits are raised to the new plan's. Downgrade: `scheduled_plan_id`/`scheduled_from` on the subscription; the daily job switches on the date, and the app treats it as switched from that moment. One change waits at a time: while one waits, renewals must be on that plan, and choosing the current plan cancels it. Record payment no longer switches plan mid-period: a dearer plan must go through Change plan, a cheaper one is scheduled. Checked end to end on the test DB.)*
- [ ] Ask Atom: count questions per school per calendar month; block at the plan cap with the friendly message; hide data tools unless the plan has them *(2026-12-03: monthly cap done: months follow Kampala time; 429 `CHAT_MONTHLY_LIMIT` says when it resets. Hiding data tools waits for chat Phase 3b, which adds them.)*
- [x] Usage warnings at 80% / 100% (email + banner), sent once per threshold per month *(2026-12-03: for this month's message credits and Ask Atom questions. Checked by the daily job and straight after each Ask Atom question; the message sender will call `notifySoon` after a send. Each warning is claimed in the audit log under a unique index before emailing, so two checks can't both send it, and 80% isn't sent after 100%. Banner for School Admins. The "top-up credits running low" warning waits for top-ups to be buyable.)*
- [ ] School endpoints: `GET /schools/:id/credits` (balance by bucket, this month's usage, history), `GET /schools/:id/usage` (messages and Ask Atom questions this month) *(2026-12-03: `/credits` done: balance by bucket, held, this month's allowance and use, last 50 entries; shown in the header plan chip. `/usage` done for plan limits and Ask Atom questions; School Admin, Bursar, Super Admin. Shown in the header plan chip. Message usage and `/credits` come with the ledger.)*
- [ ] Frontend: plan comparison and upgrade, credits and usage page, "Buy credits", banners; credits hidden from teachers *(2026-12-03: "Plan & usage" page at `/plan` for School Admins and Bursars: plan and paid-until date, a waiting change, this month's credits and Ask Atom use, plan comparison, credit history. Renew/change go to support by email for now. Support's Subscriptions page has Change plan with a live quote. Banners done. "Buy credits" waits for top-up checkout.)*
- [ ] Tests: allowance reset and no rollover, top-ups used last and never expire, reserve/release on failure, bulk send refused when short, concurrent sends can't overspend, plan feature checks (WhatsApp, data tools), chat cap per school, upgrade pro-rating, repeat-safe monthly job

- [x] Paying mid-month (trial → paid, or an upgrade) adds the plan's allowance straight away: this month's allowance is raised to the plan's (only the difference is added; it never goes down).

**Exit criteria:** each school's sends and Ask Atom questions are limited by its plan; credits can't go negative or be double-spent; failed sends are refunded; top-ups only appear after a confirmed payment.

## Phase 5: Per-School Messaging Accounts

- [ ] **Default (decided 2026-11-29):** messages go through Atom's own SMS and WhatsApp accounts and use the school's credits (Phase 4b). A school's own account is optional, for later; messages sent through it don't use credits.
- [ ] Define a per-school channel configuration for SMS, email, and WhatsApp: provider, account/sender identifiers, connection status, and encrypted credentials.
- [ ] Keep secrets out of `School.settings` and API responses. Support credential masking, verification, disablement, and rotation.
- [ ] Build a shared messaging interface with separate provider adapters for SMS, email, and the official WhatsApp Business API.
- [ ] Extend delivery records to capture school, recipient, channel, provider reference, status, timestamps, and safe failure details.
- [ ] Support student, guardian, and teacher recipients. Scope recipient lookup and delivery configuration to the requesting school.
- [ ] Connect existing guardian email messages to the shared delivery flow; add SMS and WhatsApp delivery and teacher/staff messages after the identity decision in Phase 1.
- [ ] Add bounded retries for transient delivery errors and usage/status visibility for school admins. Avoid claiming delivery succeeded until the provider confirms it.
- [ ] Respect applicable consent, opt-out, WhatsApp template, and provider sending requirements.
- [ ] Test credential isolation, missing/invalid credentials, provider failures, retry behavior, and cross-school access attempts.

**Exit criteria:** an authorized school admin can configure its own accounts and send to supported school recipients; another school cannot view or use those configurations.

## Phase 6: Frontend, Operations, and Rollout

- [ ] Add school-admin views for trial/subscription status, checkout, payment history, recovery, and messaging account setup.
- [ ] Add platform-admin views for plans, school subscription status, and payment reconciliation.
- [ ] Add clear separation in navigation, labels, and receipts between platform subscription charges and student school fees.
- [ ] Document platform environment variables in `.env.example`; use placeholders only and keep per-school provider credentials encrypted outside source control.
- [ ] Add monitoring/alerts for callback failures, stuck payments, expiry processing, and message delivery failures.
- [ ] Roll out with provider sandboxes and a small set of test schools before enabling production collection and messaging.

## Testing and Acceptance

- A new eligible school receives the agreed trial without creating a school-fee invoice or payment.
- A confirmed MTN/Airtel collection changes only the platform subscription ledger; duplicate callbacks do not double-charge or double-extend.
- Trial expiry and nonpayment apply the agreed grace/restriction policy, and subscription recovery routes remain usable.
- School-fee invoice, payment, receipt, and reporting flows continue to work unchanged.
- Each school's SMS, email, and WhatsApp configuration is isolated; credentials are never exposed in plaintext through logs or API responses.
- Message delivery status reflects provider outcomes, and failures are surfaced rather than recorded as successful sends.

## Open Decisions Before Implementation

1. Trial length, pricing, billing interval, and currency.
2. Payment provider strategy and platform collection account.
3. Grace period and read-only/blocking behavior after expiry.
4. SMS/email/WhatsApp providers for Atom's own accounts. *(Ownership decided: Atom's accounts with credits by default; see Phase 4b.)*
5. Teacher account/role representation and message permissions.
