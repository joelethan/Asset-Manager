import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAttendanceEnabled, useBillingEnabled, useCurrentRole, useTenant } from "@/context/TenantContext";
import { useAttendanceOverview } from "@/hooks/use-attendance";
import { canAccessRoute } from "@/lib/roles";
import { dashboardApi } from "@/lib/api";
import { getDashboardQueryOptions } from "@/lib/dashboard-query";
import { isBillingPath } from "@/lib/features";
import { formatMoney } from "@/lib/money";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, Banknote, Building2, ClipboardCheck, CircleAlert, GraduationCap, Info, Loader2, type LucideIcon, Mail, ShieldCheck, Users, Wallet,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "wouter";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { academicYearOption, fetchJson, FilterSelect, useAcademicYears } from "./Billing/shared";

// ---------------------------------------------------------------------------
// Response types (see DASHBOARD_IMPROVEMENT_IMPLEMENTATION_PLAN.md)
// ---------------------------------------------------------------------------

interface Scope {
  year: { id: string; name: string; status: string; start_date: string; end_date: string } | null;
  term: { id: string; name: string } | null;
  /** Terms of the scoped year, for the term picker (older APIs omit it). */
  terms?: Array<{ id: string; name: string }>;
  has_active_year: boolean;
  has_any_year: boolean;
}
interface Alert {
  type: string;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  link: string;
  count?: number;
  amount?: string;
  currency?: string;
}
interface Summary {
  generated_at: string;
  scope: Scope;
  students: { active_records: number; enrolled_in_year: number | null; classes_with_enrollment: number | null };
  guardians: { total: number };
  school_admins: number;
  messages_last_30_days: { sent: number; failed: number };
  finance: null | {
    currency: string;
    invoice_count: number;
    billed: string;
    waived: string;
    collected: string;
    outstanding: string;
    collection_rate: number | null;
    overdue: { count: number; amount: string };
  };
  alerts: Alert[];
}
interface FinanceCharts {
  currency: string;
  monthly: Array<{ month: string; billed: string; collected: string }>;
  statuses: Array<{ status: string; count: number }>;
}
interface StudentCharts {
  registrations: { months: Array<{ month: string; count: number }> };
  enrollment_by_class: Array<{ classroom_id: string; name: string; students: number }>;
}

const DEFAULT = "__default__";
const NO_TERM = "__all__";
const COLORS = { primary: "hsl(var(--primary))", collected: "#059669", grid: "#e2e8f0", axis: "#64748b" };
const ENROLLMENT_COLORS = ["hsl(var(--primary))", "#0f766e", "#0284c7", "#7c3aed", "#d97706", "#e11d48", "#4f46e5", "#65a30d"];
const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft", ISSUED: "Issued", PARTIALLY_PAID: "Partially paid", PAID: "Paid", CANCELLED: "Cancelled",
};

const monthLabel = (k: string) =>
  new Date(`${k}-01T00:00:00Z`).toLocaleDateString(undefined, { month: "short", year: "2-digit", timeZone: "UTC" });

export default function Dashboard() {
  const { selectedTenant } = useTenant();
  const SHOW_BILLING = useBillingEnabled();
  const schoolId = selectedTenant?.id as string;
  const academicYears = useAcademicYears(schoolId);
  const attendanceOn = useAttendanceEnabled();
  const canSeeAttendance = attendanceOn && canAccessRoute(useCurrentRole(), "/attendance");

  const [yearSel, setYearSel] = useState(DEFAULT);
  const [termSel, setTermSel] = useState(NO_TERM);
  const scope = {
    yearId: yearSel !== DEFAULT ? yearSel : undefined,
    termId: termSel !== NO_TERM ? termSel : undefined,
  };

  const summary = useQuery(getDashboardQueryOptions<Summary>(schoolId, "summary", scope,
    () => fetchJson(dashboardApi.summary(schoolId, scope), "Failed to load dashboard summary")));
  const financeOptions = getDashboardQueryOptions<FinanceCharts>(schoolId, "finance", scope,
    () => fetchJson(dashboardApi.finance(schoolId, scope), "Failed to load fee charts"));
  // With billing hidden, the fee charts are never requested.
  const finance = useQuery({ ...financeOptions, enabled: financeOptions.enabled && SHOW_BILLING });
  const students = useQuery(getDashboardQueryOptions<StudentCharts>(schoolId, "students", scope,
    () => fetchJson(dashboardApi.students(schoolId, scope), "Failed to load student charts")));

  const s = summary.data;
  // The last loaded year and its terms. Picking a year or term changes the query key, so the summary
  // is empty until the new one arrives; this keeps both selects showing what was picked meanwhile.
  const [loaded, setLoaded] = useState<{ yearId: string; terms: Array<{ id: string; name: string }> } | null>(null);
  useEffect(() => {
    if (s?.scope.year) setLoaded({ yearId: s.scope.year.id, terms: s.scope.terms ?? [] });
  }, [s]);
  const shownYearId = scope.yearId ?? s?.scope.year?.id ?? loaded?.yearId ?? "";
  // Terms come with the summary, under the dashboard's access rules (no billing or admin-only lookup).
  // A newly picked year has none until its summary loads (its term is "Whole year" until then anyway).
  const terms = loaded?.yearId === shownYearId ? loaded.terms : [];
  // Both selects are locked while a new selection loads, still showing it.
  const scopeLoading = summary.isFetching && !s;
  // A term from another year (or not loaded yet) shows as "Whole year" instead of a blank select.
  // Nothing chosen yet: show the term the dashboard opened on (the one that's on today)
  const termValue = terms.some((t) => t.id === termSel)
    ? termSel
    : yearSel === DEFAULT && termSel === NO_TERM && s?.scope.term && terms.some((t) => t.id === s.scope.term!.id)
      ? s.scope.term.id
      : NO_TERM;
  const scopeLabel = s?.scope.year ? (s.scope.term ? `${s.scope.term.name} · ${s.scope.year.name}` : s.scope.year.name) : "";
  const refreshing = (summary.isFetching || finance.isFetching || students.isFetching) && !!s;
  // Billing alerts (overdue, due soon, drafts) all link into /billing.
  const alerts = (s?.alerts ?? []).filter((a) => SHOW_BILLING || !isBillingPath(a.link));

  return (
    <AppLayout title="Dashboard" description="School overview for the selected academic year." breadcrumbs={[{ label: "Dashboard" }]}>
      {/* Scope */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-3 sm:w-[28rem] sm:grid-cols-2">
          <FilterSelect label="Academic year" value={shownYearId || DEFAULT} disabled={!academicYears.length || scopeLoading} loading={scopeLoading}
            onChange={(v) => { setYearSel(v); setTermSel(NO_TERM); }}
            items={academicYears.length ? academicYears.map(academicYearOption) : [{ value: DEFAULT, label: "No academic years" }]} />
          <FilterSelect label="Term" value={termValue} disabled={!terms.length || scopeLoading} loading={scopeLoading}
            // Pin the shown year too, so the year stays put if the default year would change meanwhile.
            onChange={(v) => { setYearSel(shownYearId || DEFAULT); setTermSel(v); }}
            items={[{ value: NO_TERM, label: "Whole year" }, ...terms.map((t) => ({ value: t.id, label: t.name }))]} />
        </div>
        <p className="flex items-center gap-1.5 text-xs text-slate-500" aria-live="polite">
          {scopeLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              {/* A new year's terms arrive with its summary */}
              {loaded?.yearId !== shownYearId ? "Loading terms and figures…" : "Loading…"}
            </>
          ) : refreshing ? "Refreshing…" : s ? `Updated ${new Date(s.generated_at).toLocaleTimeString()}` : ""}
        </p>
      </div>

      {/* Summary cards */}
      {summary.isError && !s ? (
        <ErrorBox message={(summary.error as Error).message} />
      ) : !s ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[108px]" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatsCard title="Active student records" value={s.students.active_records} note="All years, excluding removed records" icon={GraduationCap} />
            <StatsCard title="Enrolled this year" value={s.students.enrolled_in_year ?? "—"} note={s.scope.year ? `Active enrollments, ${s.scope.year.name}` : "No academic year"} icon={Users} />
            <StatsCard title="Classes in use" value={s.students.classes_with_enrollment ?? "—"} note={s.scope.year ? `With enrolled students, ${s.scope.year.name}` : "No academic year"} icon={Building2} />
            <StatsCard title="Guardian messages" value={s.messages_last_30_days.sent}
              note={`Sent in the last 30 days${s.messages_last_30_days.failed ? ` · ${s.messages_last_30_days.failed} failed` : ""}`}
              tone={s.messages_last_30_days.failed ? "bad" : "neutral"} icon={Mail} />
          </div>

          {canSeeAttendance && <TodaysAttendance schoolId={schoolId} />}

          {SHOW_BILLING && s.finance && s.finance.invoice_count > 0 && (
            <section className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-medium text-slate-500">Fees · {scopeLabel} · issued invoices</h2>
                <Link href="/billing" className="text-sm text-primary hover:underline">Fees overview</Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatsCard title="Billed" value={formatMoney(s.finance.billed, s.finance.currency)} icon={Wallet}
                  note={`${s.finance.invoice_count} invoices · after ${formatMoney(s.finance.waived, s.finance.currency)} waived`} />
                <StatsCard title="Collected" value={formatMoney(s.finance.collected, s.finance.currency)} icon={Banknote}
                  note={s.finance.collection_rate !== null ? `${s.finance.collection_rate}% of billed` : ""} />
                <StatsCard title="Outstanding" value={formatMoney(s.finance.outstanding, s.finance.currency)} icon={Wallet} note="Billed minus collected" />
                <StatsCard title="Overdue" value={formatMoney(s.finance.overdue.amount, s.finance.currency)} icon={CircleAlert}
                  note={`${s.finance.overdue.count} invoice${s.finance.overdue.count === 1 ? "" : "s"} past due`}
                  tone={s.finance.overdue.count > 0 ? "bad" : "neutral"} />
              </div>
            </section>
          )}
        </>
      )}

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        {SHOW_BILLING && (<>
        <ChartCard title="Billed vs collected by month" query={finance}
          description={`${scopeLabel ? `${scopeLabel}. ` : ""}Billed by issue date; collected = payments received against these invoices (payments on other terms' invoices are excluded). UTC months.`}
          isEmpty={(d) => !d.monthly.some((m) => Number(m.billed) || Number(m.collected))}
          empty="No issued invoices or payments in this scope yet.">
          {(d) => (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.monthly.map((m) => ({ month: monthLabel(m.month), billed: Number(m.billed), collected: Number(m.collected), raw: m }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={COLORS.grid} />
                <XAxis dataKey="month" stroke={COLORS.axis} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke={COLORS.axis} fontSize={12} tickLine={false} axisLine={false} width={64}
                  tickFormatter={(v: number) => new Intl.NumberFormat(undefined, { notation: "compact" }).format(v)} />
                <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={tooltipStyle}
                  formatter={(_v, name, item) => [formatMoney((item.payload.raw as FinanceCharts["monthly"][number])[name as "billed" | "collected"], d.currency), name === "billed" ? "Billed" : "Collected"]} />
                <Legend formatter={(v) => (v === "billed" ? "Billed" : "Collected")} />
                <Bar dataKey="billed" fill={COLORS.primary} radius={[3, 3, 0, 0]} />
                <Bar dataKey="collected" fill={COLORS.collected} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Invoice status" query={finance}
          description={`${scopeLabel ? `${scopeLabel}. ` : ""}Number of invoices by status, including drafts and cancelled.`}
          isEmpty={(d) => !d.statuses.some((x) => x.count)} empty="No invoices in this scope yet.">
          {(d) => (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={d.statuses.map((x) => ({ label: STATUS_LABEL[x.status] ?? x.status, count: x.count }))} margin={{ left: 8, right: 24 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={COLORS.grid} />
                <XAxis type="number" allowDecimals={false} stroke={COLORS.axis} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="label" width={100} stroke={COLORS.axis} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={tooltipStyle} formatter={(v) => [v, "Invoices"]} />
                <Bar dataKey="count" fill={COLORS.primary} radius={[0, 3, 3, 0]} label={{ position: "right", fontSize: 12, fill: COLORS.axis }} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        </>)}

        <ChartCard title="Enrollment by class" query={students}
          description={s?.scope.year ? `Active enrollments, ${s.scope.year.name}. Not affected by the term filter.` : "No academic year."}
          isEmpty={(d) => !d.enrollment_by_class.length} empty="No students are enrolled in this academic year.">
          {(d) => (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={d.enrollment_by_class} dataKey="students" nameKey="name"
                  cx="50%" cy="45%" innerRadius="48%" outerRadius="70%" paddingAngle={2}>
                  {d.enrollment_by_class.map((entry, index) => (
                    <Cell key={entry.classroom_id} fill={ENROLLMENT_COLORS[index % ENROLLMENT_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [v, "Students"]} />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Student registrations by month" query={students}
          description="New student records per month, January through the current month. Not affected by the year or term filter. UTC months."
          isEmpty={(d) => !d.registrations.months.some((m) => m.count)} empty="No students were registered in the last 12 months.">
          {(d) => (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.registrations.months.map((m) => ({ month: monthLabel(m.month), count: m.count }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={COLORS.grid} />
                <XAxis dataKey="month" stroke={COLORS.axis} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} stroke={COLORS.axis} fontSize={12} tickLine={false} axisLine={false} width={40} />
                <Tooltip cursor={{ fill: "#f1f5f9" }} contentStyle={tooltipStyle} formatter={(v) => [v, "Registrations"]} />
                <Bar dataKey="count" fill={COLORS.primary} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Alerts */}
      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle>Needs attention</CardTitle>
          <CardDescription>Generated from current school data.</CardDescription>
        </CardHeader>
        <CardContent>
          {!s ? (
            summary.isError ? <ErrorBox message={(summary.error as Error).message} /> : <Skeleton className="h-16" />
          ) : !alerts.length ? (
            <p className="text-sm text-slate-500">Nothing needs attention right now.</p>
          ) : (
            <ul className="space-y-3">
              {alerts.map((a) => <AlertRow key={a.type} alert={a} />)}
            </ul>
          )}
          {s && (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" />{s.school_admins} school administrator{s.school_admins === 1 ? "" : "s"} · {s.guardians.total} guardians
            </p>
          )}
        </CardContent>
      </Card>
    </AppLayout>
  );
}

/** Today's registers: the attendance rate so far and the classes still to mark. Not tied to the year/term filter. */
function TodaysAttendance({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error } = useAttendanceOverview(schoolId);
  if (error) return null;
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-slate-500">Attendance · today{data?.term ? ` · ${data.term.name}` : ""}</h2>
        <Link href="/attendance" className="text-sm text-primary hover:underline">Take a register</Link>
      </div>
      {isLoading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1].map((i) => <Skeleton key={i} className="h-[108px]" />)}</div>
      ) : !data.term && !data.classesTaken ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatsCard title="Attendance today" value="Holiday" icon={ClipboardCheck} note="Today isn't in a term, so no registers are needed" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatsCard title="Attendance today" value={data.rate === null ? "—" : `${data.rate}%`} icon={ClipboardCheck}
            note={data.days ? `${data.present + data.late} of ${data.days} students in · ${data.absent} absent` : "No registers taken yet today"}
            tone={data.rate !== null && data.rate < 80 ? "bad" : "neutral"} />
          <StatsCard title="Registers taken" value={`${data.classesTaken} / ${data.classesTotal}`} icon={Users}
            note={data.notTaken.length
              ? `Still to take: ${data.notTaken.slice(0, 3).map((c) => c.name).join(", ")}${data.notTaken.length > 3 ? ` and ${data.notTaken.length - 3} more` : ""}`
              : !data.registersExpected ? "No registers expected today" : "Every class is marked"}
            tone={data.notTaken.length ? "bad" : "neutral"} />
        </div>
      )}
    </section>
  );
}

const tooltipStyle = { backgroundColor: "white", borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 12 };

function ChartCard<T>({
  title, description, query, isEmpty, empty, children,
}: {
  title: string;
  description: string;
  query: { data?: T; isError: boolean; error: unknown; isFetching: boolean };
  isEmpty: (d: T) => boolean;
  empty: string;
  children: (d: T) => ReactNode;
}) {
  const d = query.data;
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className={`h-[260px] w-full ${query.isFetching && d ? "opacity-70" : ""}`} role="img" aria-label={title}>
          {query.isError && !d ? (
            <ErrorBox message={(query.error as Error).message} />
          ) : !d ? (
            <Skeleton className="h-full w-full" />
          ) : isEmpty(d) ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">{empty}</div>
          ) : (
            children(d)
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function StatsCard({
  title, value, note, icon: Icon, tone = "neutral",
}: { title: string; value: string | number; note: string; icon: LucideIcon; tone?: "neutral" | "bad" }) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-slate-500">{title}</CardTitle>
        <Icon className="h-4 w-4 text-slate-400" aria-hidden />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold font-display tabular-nums text-slate-900">{value}</div>
        <p className={`mt-1 text-xs ${tone === "bad" ? "text-red-600" : "text-slate-500"}`}>{note}</p>
      </CardContent>
    </Card>
  );
}

function AlertRow({ alert }: { alert: Alert }) {
  const style = {
    critical: { icon: AlertTriangle, cls: "bg-red-100 text-red-600" },
    warning: { icon: CircleAlert, cls: "bg-amber-100 text-amber-700" },
    info: { icon: Info, cls: "bg-sky-100 text-sky-700" },
  }[alert.severity];
  const Icon = style.icon;
  return (
    <li>
      <Link href={alert.link} className="flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-slate-50">
        <span className={`mt-0.5 rounded-full p-1 ${style.cls}`}><Icon className="h-4 w-4" aria-hidden /></span>
        <span className="space-y-0.5">
          <span className="block text-sm font-medium">
            {alert.title}
            {alert.amount && alert.currency && <span className="ml-2 font-normal text-slate-500">{formatMoney(alert.amount, alert.currency)}</span>}
          </span>
          <span className="block text-sm text-muted-foreground">{alert.message}</span>
        </span>
      </Link>
    </li>
  );
}

function ErrorBox({ message }: { message: string }) {
  return <div className="flex h-full min-h-16 items-center justify-center rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{message}</div>;
}
