import { AppLayout } from "@/components/layout/AppLayout";
import { RefreshButton } from "@/components/common/RefreshButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { schoolsApi, subscriptionApi } from "@/lib/api";
import { useProfile } from "@/context/ProfileContext";
import { errorMessage } from "@/lib/chat-stream";
import { fetchJson } from "@/lib/fetch-json";
import {
  formatMoney,
  MANUAL_PAYMENT_METHODS,
  STATUS_LABEL,
  type PlanChangeQuote,
  type PlatformSubscriptionRow,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from "@/lib/subscription";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

const LIST_KEY = ["platform", "subscriptions"];

const STATUS_STYLE: Record<SubscriptionStatus, string> = {
  TRIALING: "bg-sky-50 text-sky-700 border-sky-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PAST_DUE: "bg-amber-50 text-amber-800 border-amber-200",
  SUSPENDED: "bg-red-50 text-red-700 border-red-200",
  CANCELED: "bg-slate-100 text-slate-600 border-slate-200",
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Support: every school's subscription, and recording payments received outside the app. */
export default function PlatformSubscriptions() {
  const [status, setStatus] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [paying, setPaying] = useState<PlatformSubscriptionRow | null>(null);
  const [changing, setChanging] = useState<PlatformSubscriptionRow | null>(null);

  const list = useQuery({
    queryKey: [...LIST_KEY, status, search.trim()],
    queryFn: () =>
      fetchJson<{ items: PlatformSubscriptionRow[]; total: number; counts: Record<string, number> }>(
        subscriptionApi.list({ status: status === "ALL" ? undefined : status, search: search.trim(), pageSize: 100 }),
      ),
  });

  return (
    <AppLayout title="Subscriptions" description="Each school's Atom subscription (not school fees).">
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>School subscriptions</CardTitle>
          <CardDescription>
            Schools become read-only once their trial or paid period and the grace period have ended. Record a payment
            received outside the app to reactivate or extend one.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input className="pl-8" placeholder="Search schools" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All statuses</SelectItem>
                {(Object.keys(STATUS_LABEL) as SubscriptionStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                    {list.data?.counts?.[s] ? ` (${list.data.counts[s]})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <RefreshButton onRefresh={() => list.refetch()} refreshing={list.isRefetching} />
          </div>

          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2">School</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2">Ends</th>
                  <th className="px-3 py-2">Read-only from</th>
                  <th className="px-3 py-2">Billing</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {list.isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : list.isError ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-red-600">
                      Couldn't load subscriptions. {(list.error as Error).message}
                    </td>
                  </tr>
                ) : !list.data?.items.length ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                      No schools match.
                    </td>
                  </tr>
                ) : (
                  list.data.items.map((r) => (
                    <tr key={r.school.id} className="border-t">
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{r.school.name}</div>
                        {r.school.code && <div className="text-xs text-slate-500">{r.school.code}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="outline" className={STATUS_STYLE[r.effective_status]}>
                          {STATUS_LABEL[r.effective_status]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2">{r.plan_name ?? (r.current_period_end ? "—" : "Trial")}</td>
                      <td className="px-3 py-2">
                        {fmtDate(r.entitlement_ends_at)}
                        {r.days_left > 0 && <span className="text-xs text-slate-500"> ({r.days_left} days)</span>}
                      </td>
                      <td className="px-3 py-2">{fmtDate(r.grace_ends_at)}</td>
                      <td className="px-3 py-2">
                        <BillingToggle school={r.school} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={r.effective_status === "CANCELED"}
                          onClick={() => setPaying(r)}
                        >
                          Record payment
                        </Button>
                        {r.current_period_end && new Date(r.current_period_end) > new Date() && (
                          <Button size="sm" variant="outline" className="ml-2" onClick={() => setChanging(r)}>
                            Change plan
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <RecordPaymentDialog row={paying} onClose={() => setPaying(null)} />
      <ChangePlanDialog row={changing} onClose={() => setChanging(null)} />
    </AppLayout>
  );
}

/** Support switches a school's billing (fees, invoices, payments) on or off. */
function BillingToggle({ school }: { school: PlatformSubscriptionRow["school"] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { refreshProfile } = useProfile();
  const [saving, setSaving] = useState(false);
  const enabled = school.billing_enabled === true;

  const toggle = async (next: boolean) => {
    setSaving(true);
    try {
      const res = await schoolsApi.setBillingEnabled(school.id, next);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't change billing."));
      toast({ title: `Billing ${next ? "switched on" : "switched off"} for ${school.name}` });
      await queryClient.invalidateQueries({ queryKey: LIST_KEY });
      // Support's own school switcher carries each school's billing setting
      await refreshProfile();
    } catch (e) {
      toast({ variant: "destructive", title: "Couldn't change billing", description: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Switch checked={enabled} disabled={saving} onCheckedChange={toggle} aria-label={`Billing for ${school.name}`} />
      <span className="text-xs text-slate-500">{enabled ? "On" : "Off"}</span>
    </div>
  );
}

const emptyForm = { planId: "", periods: "1", method: "BANK_TRANSFER", reference: "", amount: "", note: "" };

function RecordPaymentDialog({ row, onClose }: { row: PlatformSubscriptionRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plans = useQuery({
    queryKey: ["platform", "subscription-plans"],
    queryFn: () => fetchJson<SubscriptionPlan[]>(subscriptionApi.plans()),
    enabled: !!row,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (row) {
      setForm({ ...emptyForm, planId: row.plan?.id ?? "" });
      setError(null);
    }
  }, [row]);

  const plan = plans.data?.find((p) => p.id === form.planId);
  const periods = Math.max(1, Number(form.periods) || 1);
  const expected = plan ? Number(plan.price) * periods : null;
  const months = plan ? plan.interval_months * periods : 0;
  const set = (k: keyof typeof emptyForm) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const startsAt = useMemo(() => {
    if (!row) return null;
    const end = new Date(row.entitlement_ends_at);
    return end > new Date() ? end : new Date();
  }, [row]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!row) return;
    setSaving(true);
    setError(null);
    try {
      const res = await subscriptionApi.recordManualPayment(row.school.id, {
        planId: form.planId,
        periods,
        method: form.method,
        reference: form.reference.trim(),
        ...(form.amount.trim() ? { amount: form.amount.trim().replace(/,/g, "") } : {}),
        note: form.note.trim(),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't record the payment."));
      const out = await res.json();
      await qc.invalidateQueries({ queryKey: LIST_KEY });
      qc.invalidateQueries({ queryKey: ["subscription"] });
      toast({
        title: "Payment recorded",
        description: `${row.school.name} is active until ${fmtDate(out.entitlement_ends_at)}.`,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't record the payment.");
    } finally {
      setSaving(false);
    }
  };

  const valid = form.planId && form.reference.trim() && form.note.trim() && (!form.amount.trim() || /^[\d,]+(\.\d{1,2})?$/.test(form.amount.trim()));

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
            <DialogDescription>
              {row?.school.name}: a payment received outside the app. It makes the subscription active straight away and is
              kept in the audit log.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label>Plan</Label>
              <Select value={form.planId} onValueChange={set("planId")} disabled={plans.isLoading}>
                <SelectTrigger loading={plans.isLoading}>
                  <SelectValue placeholder={plans.isLoading ? "Loading plans…" : "Choose a plan"} />
                </SelectTrigger>
                <SelectContent>
                  {(plans.data ?? []).filter((p) => p.is_active || p.id === row?.plan?.id).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}: {formatMoney(p.price, p.currency)} / {p.interval_months === 1 ? "month" : `${p.interval_months} months`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {plans.data && plans.data.length === 0 && (
                <p className="text-xs text-red-600">No plans yet. Create one first (platform subscription plans).</p>
              )}
            </div>
            <div className="space-y-1">
              <Label htmlFor="pay-periods">Periods</Label>
              <Input id="pay-periods" type="number" min={1} max={12} value={form.periods} onChange={(e) => set("periods")(e.target.value)} />
            </div>
          </div>

          {plan && startsAt && (
            <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
              Covers {months} {months === 1 ? "month" : "months"} from {fmtDate(startsAt.toISOString())}. Expected amount:{" "}
              <span className="font-medium">{formatMoney(expected!, plan.currency)}</span>.
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Paid by</Label>
              <Select value={form.method} onValueChange={set("method")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MANUAL_PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pay-ref">Reference</Label>
              <Input
                id="pay-ref"
                placeholder="Receipt, slip or transaction ID"
                maxLength={120}
                value={form.reference}
                onChange={(e) => set("reference")(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="pay-amount">Amount received (optional)</Label>
            <Input
              id="pay-amount"
              inputMode="decimal"
              placeholder={expected !== null ? String(expected) : "Defaults to the plan price"}
              value={form.amount}
              onChange={(e) => set("amount")(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="pay-note">Note</Label>
            <Textarea
              id="pay-note"
              placeholder="Who paid, how it was confirmed"
              maxLength={500}
              value={form.note}
              onChange={(e) => set("note")(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !valid}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Record payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const emptyChange = { planId: "", method: "BANK_TRANSFER", reference: "", amount: "", note: "" };

/** Support: upgrade now (the pro-rated difference is recorded as a payment), downgrade at renewal, or cancel a waiting change. */
function ChangePlanDialog({ row, onClose }: { row: PlatformSubscriptionRow | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState(emptyChange);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof emptyChange) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const plans = useQuery({
    queryKey: ["platform", "subscription-plans"],
    queryFn: () => fetchJson<SubscriptionPlan[]>(subscriptionApi.plans()),
    enabled: !!row,
    staleTime: 5 * 60 * 1000,
  });
  const quote = useQuery({
    queryKey: ["platform", "plan-change-quote", row?.school.id, form.planId],
    queryFn: () => fetchJson<PlanChangeQuote>(subscriptionApi.quotePlanChange(row!.school.id, form.planId)),
    enabled: !!row && !!form.planId,
    staleTime: 0,
    retry: false,
  });

  useEffect(() => {
    if (row) {
      setForm(emptyChange);
      setError(null);
    }
  }, [row]);

  const q = quote.data;
  const needsPayment = q?.type === "UPGRADE" && (form.amount.trim() ? Number(form.amount.replace(/,/g, "")) > 0 : q.amount > 0);
  const canSubmit =
    !!q &&
    form.note.trim() &&
    (q.type === "UPGRADE" || q.type === "DOWNGRADE" || (q.type === "SAME" && !!q.scheduled_plan_id)) &&
    (!needsPayment || form.reference.trim()) &&
    (!form.amount.trim() || /^[\d,]+(\.\d{1,2})?$/.test(form.amount.trim()));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!row || !q) return;
    setSaving(true);
    setError(null);
    try {
      const res = await subscriptionApi.changePlan(row.school.id, {
        planId: form.planId,
        note: form.note.trim(),
        ...(needsPayment ? { method: form.method, reference: form.reference.trim() } : {}),
        ...(q.type === "UPGRADE" && form.amount.trim() ? { amount: form.amount.trim().replace(/,/g, "") } : {}),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't change the plan."));
      const out = await res.json();
      await qc.invalidateQueries({ queryKey: LIST_KEY });
      qc.invalidateQueries({ queryKey: ["subscription"] });
      toast({
        title: out.action === "UPGRADED" ? "Plan upgraded" : out.action === "SCHEDULED" ? "Plan change scheduled" : "Waiting change canceled",
        description:
          out.action === "UPGRADED"
            ? `${row.school.name} is now on ${q.to}.`
            : out.action === "SCHEDULED"
              ? `${row.school.name} moves to ${q.to} on ${fmtDate((q as { effective_from: string }).effective_from)}.`
              : `${row.school.name} stays on ${q.to}.`,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change the plan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Change plan</DialogTitle>
            <DialogDescription>
              {row?.school.name} is on {row?.plan_name ?? "—"} until {row ? fmtDate(row.entitlement_ends_at) : ""}. An upgrade
              starts now; a downgrade starts when the paid period ends.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label>New plan</Label>
            <Select value={form.planId} onValueChange={set("planId")}>
              <SelectTrigger loading={plans.isLoading}>
                <SelectValue placeholder={plans.isLoading ? "Loading plans…" : "Choose a plan"} />
              </SelectTrigger>
              <SelectContent>
                {(plans.data ?? [])
                  .filter((p) => p.is_active)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {formatMoney(p.price, p.currency)}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {form.planId && (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {quote.isLoading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Working out the change…
                </span>
              ) : quote.isError || !q ? (
                "Couldn't work out this change."
              ) : q.type === "UPGRADE" ? (
                <>
                  <strong>Upgrade, starts now.</strong> The difference for the {q.days_left} days left is{" "}
                  <strong>{formatMoney(q.amount, q.currency)}</strong>. This month's message credits go up by{" "}
                  {q.credit_difference.toLocaleString()}.
                </>
              ) : q.type === "DOWNGRADE" ? (
                <>
                  <strong>Downgrade, starts {fmtDate(q.effective_from)}</strong> when the paid period ends. Nothing to pay now;
                  renewals from then are on {q.to}.
                </>
              ) : q.type === "SAME" ? (
                q.scheduled_plan_id ? (
                  <>This is the current plan. Saving cancels the change that's waiting.</>
                ) : (
                  <>This is already the school's plan.</>
                )
              ) : (
                <>No paid period is running. Use Record payment to start a plan.</>
              )}
            </div>
          )}

          {q?.type === "UPGRADE" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>How it was paid</Label>
                  <Select value={form.method} onValueChange={set("method")}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MANUAL_PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="chg-ref">Reference</Label>
                  <Input id="chg-ref" maxLength={120} value={form.reference} onChange={(e) => set("reference")(e.target.value)} placeholder="Receipt or transaction reference" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="chg-amount">Amount received (leave empty for {formatMoney(q.amount, q.currency)})</Label>
                <Input id="chg-amount" inputMode="decimal" value={form.amount} onChange={(e) => set("amount")(e.target.value)} />
              </div>
            </>
          )}

          <div className="space-y-2">
            <Label htmlFor="chg-note">Note</Label>
            <Textarea id="chg-note" maxLength={500} value={form.note} onChange={(e) => set("note")(e.target.value)} placeholder="Who asked, and how it was confirmed" />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !canSubmit}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {q?.type === "UPGRADE" ? "Upgrade now" : q?.type === "DOWNGRADE" ? "Schedule change" : q?.type === "SAME" ? "Cancel waiting change" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
