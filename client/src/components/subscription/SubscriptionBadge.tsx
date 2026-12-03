import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { subscriptionApi } from "@/lib/api";
import { fetchJson } from "@/lib/fetch-json";
import { formatMoney, STATUS_LABEL, type SchoolSubscription, type SchoolCredits, type SchoolUsage } from "@/lib/subscription";
import { useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { SUBSCRIPTION_KEY } from "./SubscriptionBanner";

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

const TONE: Record<SchoolSubscription["effective_status"], string> = {
  TRIALING: "border-sky-200 bg-sky-50 text-sky-800",
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PAST_DUE: "border-amber-200 bg-amber-50 text-amber-800",
  SUSPENDED: "border-red-200 bg-red-50 text-red-800",
  CANCELED: "border-red-200 bg-red-50 text-red-800",
};

/** Header chip for School Admins: which plan the school is on, with details on click. */
export function SubscriptionBadge() {
  const { selectedTenant } = useTenant();
  const isAdmin = useCurrentRole() === "SCHOOL_ADMIN";
  const schoolId = selectedTenant?.id;

  // Same query as SubscriptionBanner, so it's fetched once
  const { data: s } = useQuery({
    queryKey: [...SUBSCRIPTION_KEY, schoolId],
    queryFn: () => fetchJson<SchoolSubscription>(subscriptionApi.forSchool(schoolId!)),
    enabled: !!schoolId && isAdmin,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  // Plan limits and this month's use; fetched only when the panel is opened
  const [open, setOpen] = useState(false);
  const usage = useQuery({
    queryKey: ["subscription", "usage", schoolId],
    queryFn: () => fetchJson<SchoolUsage>(subscriptionApi.usage(schoolId!)),
    enabled: open && !!schoolId && isAdmin,
    staleTime: 60 * 1000,
    retry: false,
  });
  const credits = useQuery({
    queryKey: ["subscription", "credits", schoolId],
    queryFn: () => fetchJson<SchoolCredits>(subscriptionApi.credits(schoolId!)),
    enabled: open && !!schoolId && isAdmin,
    staleTime: 60 * 1000,
    retry: false,
  });
  if (!isAdmin || !s) return null;
  const u = usage.data;
  const c = credits.data;
  const num = (n: number) => n.toLocaleString();

  const label = s.effective_status === "TRIALING" ? "Free trial" : (s.plan?.name ?? STATUS_LABEL[s.effective_status]);
  const ends = s.effective_status === "PAST_DUE" ? s.grace_ends_at : s.entitlement_ends_at;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 ${TONE[s.effective_status]}`}
      >
        <CreditCard className="size-3.5" />
        <span className="hidden sm:inline">{label}</span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 text-sm">
        <p className="font-semibold text-slate-900">Subscription</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          <dt className="text-slate-500">Plan</dt>
          <dd className="text-slate-900">{s.plan?.name ?? (s.effective_status === "TRIALING" ? "Free trial" : "—")}</dd>
          {s.plan && (
            <>
              <dt className="text-slate-500">Price</dt>
              <dd className="text-slate-900">
                {formatMoney(s.plan.price, s.plan.currency)} / {s.plan.interval_months === 1 ? "month" : `${s.plan.interval_months} months`}
              </dd>
            </>
          )}
          <dt className="text-slate-500">Status</dt>
          <dd className="text-slate-900">{STATUS_LABEL[s.effective_status]}</dd>
          <dt className="text-slate-500">{s.effective_status === "PAST_DUE" ? "Grace ends" : "Ends"}</dt>
          <dd className="text-slate-900">
            {fmt(ends)}
            {s.effective_status !== "SUSPENDED" && s.effective_status !== "CANCELED" && s.days_left > 0 && (
              <span className="text-slate-500"> ({s.days_left} {s.days_left === 1 ? "day" : "days"} left)</span>
            )}
          </dd>
        </dl>
        {u && (
          <>
            <p className="mt-4 font-semibold text-slate-900">This month</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
              <dt className="text-slate-500">Ask Atom</dt>
              <dd className="text-slate-900">
                {u.chat_questions.limit == null
                  ? `${num(u.chat_questions.used)} questions`
                  : `${num(u.chat_questions.used)} of ${num(u.chat_questions.limit)} questions`}
              </dd>
              <dt className="text-slate-500">Message credits</dt>
              <dd className="text-slate-900">
                {c ? (
                  <>
                    {num(c.balance.total)} left
                    <span className="block text-xs text-slate-500">
                      {num(c.balance.allowance)} from this month's {num(c.this_month.allowance)}
                      {c.balance.topup > 0 ? ` + ${num(c.balance.topup)} bought` : ""} · {num(c.this_month.used)} used
                    </span>
                  </>
                ) : (
                  `${num(u.entitlements.monthly_message_credits)} a month`
                )}
              </dd>
              <dt className="text-slate-500">WhatsApp</dt>
              <dd className="text-slate-900">{u.entitlements.features.whatsapp ? "Included" : "Not on this plan"}</dd>
              <dt className="text-slate-500">Resets</dt>
              <dd className="text-slate-900">{fmt(u.period.resets_at)}</dd>
            </dl>
          </>
        )}
        <Link href="/plan" onClick={() => setOpen(false)} className="mt-4 block text-sm font-medium text-primary hover:underline">
          See plan & usage
        </Link>
      </PopoverContent>
    </Popover>
  );
}
