import { AppLayout } from "@/components/layout/AppLayout";
import { RefreshButton } from "@/components/common/RefreshButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { subscriptionApi } from "@/lib/api";
import { fetchJson } from "@/lib/fetch-json";
import {
  formatMoney,
  STATUS_LABEL,
  SUPPORT_EMAIL,
  type SchoolCredits,
  type SchoolSubscription,
  type SchoolUsage,
  type SubscriptionPlan,
} from "@/lib/subscription";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2, Mail, Minus } from "lucide-react";

const n = (x: number) => x.toLocaleString();
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const fmtShort = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** "STANDARD_MONTHLY" -> "STANDARD": plans of one tier differ only in how often they're paid. */
const tierOf = (code: string) => code.replace(/_(MONTHLY|TERM|YEARLY|ANNUAL)$/, "");
const tierName = (p: SubscriptionPlan) => p.name.replace(/\s*\((monthly|per term|yearly)\)\s*$/i, "");

const KIND_LABEL: Record<string, string> = {
  MONTHLY_ALLOWANCE: "Monthly allowance",
  ALLOWANCE_EXPIRED: "Unused allowance expired",
  TOPUP: "Credits bought",
  RESERVE: "Held for a send",
  RELEASE: "Returned from a send",
  SPEND: "Used by a send",
  ADJUSTMENT: "Adjustment",
};

function UsageBar({ used, limit }: { used: number; limit: number | null }) {
  if (limit == null) return <p className="text-sm text-slate-600">{n(used)} this month · no monthly limit</p>;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const tone = pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-primary";
  return (
    <div className="space-y-1.5">
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm text-slate-600">
        {n(used)} of {n(limit)} used ({pct}%)
      </p>
    </div>
  );
}

const Yes = ({ on }: { on?: boolean }) =>
  on ? <Check className="mx-auto h-4 w-4 text-emerald-600" aria-label="Included" /> : <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label="Not included" />;

/** School Admins and Bursars: the school's plan, this month's usage, plans to compare, and credit history. */
export default function PlanUsage() {
  const { selectedTenant } = useTenant();
  const role = useCurrentRole();
  const isAdmin = role === "SCHOOL_ADMIN";
  const schoolId = selectedTenant?.id;
  const school = selectedTenant?.name ?? "your school";

  const sub = useQuery({
    queryKey: ["subscription", "school", schoolId],
    queryFn: () => fetchJson<SchoolSubscription>(subscriptionApi.forSchool(schoolId!)),
    enabled: !!schoolId,
  });
  const usage = useQuery({
    queryKey: ["subscription", "usage", schoolId],
    queryFn: () => fetchJson<SchoolUsage>(subscriptionApi.usage(schoolId!)),
    enabled: !!schoolId,
  });
  const credits = useQuery({
    queryKey: ["subscription", "credits", schoolId],
    queryFn: () => fetchJson<SchoolCredits>(subscriptionApi.credits(schoolId!)),
    enabled: !!schoolId,
  });

  const s = sub.data;
  const u = usage.data;
  const c = credits.data;
  const loading = sub.isLoading || usage.isLoading || credits.isLoading;
  const failed = sub.isError || usage.isError || credits.isError;

  const mailto = (subject: string) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

  // One column per tier, cheapest first; each shows its monthly and per-term price
  const tiers = (() => {
    const by = new Map<string, SubscriptionPlan[]>();
    for (const p of s?.available_plans ?? []) by.set(tierOf(p.code), [...(by.get(tierOf(p.code)) ?? []), p]);
    return Array.from(by.entries())
      .map(([tier, plans]) => ({
        tier,
        name: tierName(plans[0]),
        monthly: plans.find((p) => p.interval_months === 1),
        term: plans.find((p) => p.interval_months === 4),
        limits: plans[0],
      }))
      .sort((a, b) => Number(a.monthly?.price ?? a.limits.price) - Number(b.monthly?.price ?? b.limits.price));
  })();
  const currentTier = s?.plan ? tierOf(s.plan.code) : null;

  return (
    <AppLayout title="Plan & usage" description={`${school}'s Atom plan, this month's usage and message credits.`}>
      {!loading && (
        <div className="mb-2 flex justify-end">
          <RefreshButton
            onRefresh={() => Promise.all([sub.refetch(), usage.refetch(), credits.refetch()])}
            refreshing={sub.isRefetching || usage.isRefetching || credits.isRefetching}
          />
        </div>
      )}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : failed || !s || !u || !c ? (
        <Card className="border-slate-200">
          <CardContent className="py-10 text-center text-sm text-slate-600">
            Couldn't load your plan. Please refresh the page, or contact{" "}
            <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            .
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {s.plan?.name ?? (s.current_period_end ? "No plan" : "Free trial")}
                  <Badge variant="outline">{STATUS_LABEL[s.effective_status]}</Badge>
                </CardTitle>
                <CardDescription>
                  {s.plan
                    ? `${formatMoney(s.plan.price, s.plan.currency)} ${s.plan.interval_months === 1 ? "a month" : `every ${s.plan.interval_months} months`}`
                    : "Standard features, with 200 message credits for the trial."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>
                  {s.effective_status === "PAST_DUE" ? "Ended" : "Paid until"} <strong>{fmtDate(s.entitlement_ends_at)}</strong>
                  {s.days_left > 0 && <span className="text-slate-500"> ({n(s.days_left)} days left)</span>}
                </p>
                {s.scheduled_plan && s.scheduled_from && (
                  <p className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sky-900">
                    Changes to <strong>{s.scheduled_plan.name}</strong> on {fmtDate(s.scheduled_from)}.
                  </p>
                )}
                {isAdmin && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button asChild size="sm">
                      <a href={mailto(`${s.current_period_end ? "Renew" : "Start a plan for"} ${school}`)}>
                        <Mail className="mr-2 h-4 w-4" />
                        {s.current_period_end ? "Renew" : "Choose a plan"}
                      </a>
                    </Button>
                    {s.current_period_end && (
                      <Button asChild size="sm" variant="outline">
                        <a href={mailto(`Change the Atom plan for ${school}`)}>Change plan</a>
                      </Button>
                    )}
                  </div>
                )}
                <p className="text-xs text-slate-500">
                  Payments and plan changes are handled by Atom support at {SUPPORT_EMAIL} for now. An upgrade starts
                  straight away (you pay the difference for the days left); a downgrade starts at your next renewal.
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle>This month</CardTitle>
                <CardDescription>Resets on {fmtDate(u.period.resets_at)}.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-900">Message credits</p>
                  <UsageBar used={c.this_month.used} limit={c.this_month.allowance} />
                  <p className="text-xs text-slate-500">
                    {n(c.balance.total)} left: {n(c.balance.allowance)} from this month's allowance
                    {c.balance.topup > 0 ? `, ${n(c.balance.topup)} bought (they don't expire)` : ""}.
                    {c.held > 0 ? ` ${n(c.held)} held for messages being sent.` : ""} SMS uses 1 credit per 160 characters,
                    WhatsApp 2 per message; email is free.
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-900">Ask Atom questions (whole school)</p>
                  <UsageBar used={u.chat_questions.used} limit={u.chat_questions.limit} />
                </div>
              </CardContent>
            </Card>
          </div>

          {tiers.length > 0 && (
            <Card className="border-slate-200">
              <CardHeader>
                <CardTitle>Compare plans</CardTitle>
                <CardDescription>Students are unlimited on every plan. A term is 4 months, priced at about 3.5 months.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="py-2 pr-3 text-left font-medium text-slate-500" />
                      {tiers.map((t) => (
                        <th key={t.tier} className={`px-3 py-2 text-center ${t.tier === currentTier ? "bg-primary/5" : ""}`}>
                          <div className="font-semibold text-slate-900">{t.name}</div>
                          {t.tier === currentTier && <div className="text-xs font-normal text-primary">Your plan</div>}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(
                      [
                        ["Per month", (t) => (t.monthly ? formatMoney(t.monthly.price, t.monthly.currency) : "—")],
                        ["Per term", (t) => (t.term ? formatMoney(t.term.price, t.term.currency) : "—")],
                        ["Message credits a month", (t) => n(t.limits.monthly_message_credits ?? 0)],
                        ["Ask Atom questions a month", (t) => (t.limits.monthly_chat_questions == null ? "No limit" : n(t.limits.monthly_chat_questions))],
                        ["WhatsApp messages", (t) => <Yes on={t.limits.feature_whatsapp} />],
                        ["Ask Atom answers from your school's data", (t) => <Yes on={t.limits.feature_assistant_data} />],
                        ["Priority support", (t) => <Yes on={t.limits.priority_support} />],
                      ] as [string, (t: (typeof tiers)[number]) => React.ReactNode][]
                    ).map(([label, cell]) => (
                      <tr key={label}>
                        <td className="py-2 pr-3 text-slate-600">{label}</td>
                        {tiers.map((t) => (
                          <td key={t.tier} className={`px-3 py-2 text-center text-slate-900 ${t.tier === currentTier ? "bg-primary/5" : ""}`}>
                            {cell(t)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          <Card className="border-slate-200">
            <CardHeader>
              <CardTitle>Credit history</CardTitle>
              <CardDescription>The latest 50 changes to your message credits.</CardDescription>
            </CardHeader>
            <CardContent>
              {c.history.length === 0 ? (
                <p className="text-sm text-slate-500">No credit changes yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 pr-3 font-medium">What</th>
                      <th className="py-2 pr-3 text-right font-medium">Credits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {c.history.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 pr-3 text-slate-600">{fmtShort(h.created_at)}</td>
                        <td className="py-2 pr-3 text-slate-900">
                          {KIND_LABEL[h.kind] ?? h.kind}
                          {h.reason && <span className="text-slate-500"> · {h.reason}</span>}
                        </td>
                        <td className={`py-2 pr-3 text-right font-medium ${h.amount < 0 ? "text-slate-700" : "text-emerald-700"}`}>
                          {h.amount > 0 ? "+" : ""}
                          {n(h.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </AppLayout>
  );
}
