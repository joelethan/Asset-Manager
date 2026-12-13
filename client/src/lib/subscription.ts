/** Shapes from the backend's subscription endpoints (atom-school-management, subscriptions plan). */
export type SubscriptionStatus = "TRIALING" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELED";

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  price: string;
  currency: string;
  interval_months: number;
  is_active: boolean;
  monthly_message_credits?: number;
  monthly_chat_questions?: number | null;
  max_students?: number | null;
  feature_whatsapp?: boolean;
  feature_assistant_data?: boolean;
  priority_support?: boolean;
}

export interface SchoolSubscription {
  effective_status: SubscriptionStatus;
  access: "FULL" | "READ_ONLY";
  entitlement_ends_at: string;
  grace_ends_at: string;
  days_left: number;
  grace_days_left: number | null;
  trial_ends_at: string;
  current_period_end: string | null;
  plan: SubscriptionPlan | null;
  /** A downgrade or cheaper renewal waiting for the paid period to end */
  scheduled_plan?: SubscriptionPlan | null;
  scheduled_from?: string | null;
  available_plans?: SubscriptionPlan[];
  /** Whether read-only is actually applied (SUBSCRIPTION_ENFORCEMENT on the backend) */
  enforced?: boolean;
}

/** GET /schools/:id/usage: what the plan allows and this month's use. */
export interface SchoolUsage {
  entitlements: {
    source: "TRIAL" | "PLAN" | "NONE";
    plan_name: string | null;
    monthly_message_credits: number;
    monthly_chat_questions: number | null;
    max_students: number | null;
    features: { whatsapp: boolean; assistant_data: boolean; priority_support: boolean };
  };
  period: { start: string; resets_at: string };
  chat_questions: { used: number; limit: number | null };
  /** 80% / 100% of this month's message credits or Ask Atom questions */
  warnings: { kind: "CREDITS" | "CHAT"; level: 80 | 100; used: number; limit: number }[];
  has_topup: boolean;
}

/** GET /schools/:id/credits: message credits (allowance is used first and expires monthly; top-ups never expire). */
export interface SchoolCredits {
  balance: { allowance: number; topup: number; total: number };
  held: number;
  this_month: { allowance: number; used: number; resets_at: string };
  history: { id: string; amount: number; kind: string; bucket: "ALLOWANCE" | "TOPUP"; reference: string | null; reason: string | null; created_at: string }[];
}

/** GET /platform/subscriptions/:id/plan-change-quote */
export type PlanChangeQuote = { from: string | null; to: string; currency: string; scheduled_plan_id: string | null } & (
  | { type: "NEW_PERIOD" }
  | { type: "SAME" }
  | { type: "UPGRADE"; amount: number; days_left: number; credit_difference: number; effective_from: string }
  | { type: "DOWNGRADE"; effective_from: string }
);

/** Until in-app payment exists, plan changes and renewals go through support. */
export const SUPPORT_EMAIL = "info.atomsoftware@gmail.com";

export interface PlatformSubscriptionRow extends SchoolSubscription {
  school: { id: string; name: string; code: string | null; billing_enabled?: boolean };
  plan_name: string | null;
}

export const MANUAL_PAYMENT_METHODS = [
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "MOBILE_MONEY", label: "Mobile money (outside the app)" },
  { value: "CASH", label: "Cash" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
] as const;

export const STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIALING: "Free trial",
  ACTIVE: "Active",
  PAST_DUE: "Past due (grace)",
  SUSPENDED: "Read-only",
  CANCELED: "Canceled",
};

/** "UGX 750,000" */
export const formatMoney = (amount: string | number, currency: string) =>
  `${currency} ${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

/** True when a backend error body is a read-only refusal. */
export const isReadOnlyError = (payload: unknown) =>
  (payload as { error?: { reason?: string } })?.error?.reason === "SUBSCRIPTION_READ_ONLY";
