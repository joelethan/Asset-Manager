# SaaS Subscription and School Messaging Implementation Plan

> **Progress: 21%** · 9 of 41 tasks done · auto-updated by `npm run plans:progress`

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

- [ ] Implement a centralized subscription access policy in the authenticated request path; avoid ad hoc expiry checks across business services.
- [ ] Define the behavior for trial expiry, unpaid renewal, grace-period expiry, cancellation, and restored payment.
- [ ] Keep login, subscription status, payment/retry, and support/recovery paths available while a school is restricted.
- [ ] Decide whether school users retain read-only access during grace or after suspension; preserve school data and never treat suspension as deletion.
- [ ] Add a scheduled, repeat-safe process to advance expired subscriptions and trigger reminders. A late successful payment must restore access safely.
- [ ] Return a clear restriction response and show the reason and recovery action in the frontend.
- [ ] Test access policy for each role and confirm a suspended school cannot use protected app features while recovery remains possible.

**Exit criteria:** trial expiry and nonpayment reliably trigger the agreed restriction, and confirmed payment restores service without manual database changes.

## Phase 5: Per-School Messaging Accounts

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
4. SMS/email/WhatsApp providers and school credential ownership model.
5. Teacher account/role representation and message permissions.
