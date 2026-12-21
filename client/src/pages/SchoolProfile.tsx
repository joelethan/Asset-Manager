import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { ImageUpload } from "@/components/common/ImageUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenant } from "@/context/TenantContext";
import { schoolsApi } from "@/lib/api";
import { Switch } from "@/components/ui/switch";
import { useProfile } from "@/context/ProfileContext";
import { errorMessage } from "@/lib/chat-stream";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ReportCard, { exampleConfig, exampleData } from "@/components/ReportCard";
import ReportCard2, { exampleConfig2, exampleData2 } from "@/components/ReportCard2";

interface SchoolDetails {
  id: string;
  name: string;
  logo_url: string | null;
  motto?: string | null;
  email: string;
  phone: string;
  address: string | null;
  code: string;
  currency: string;
  time_zone: string;
  institution_type: string;
  /** Classes are split into streams (S1 East, S1 West) */
  uses_streams?: boolean;
  chats_enabled?: boolean;
  attendance_enabled?: boolean;
  created_at: string;
}

const SCHOOL_TYPES: Record<string, string> = {
  PRIMARY_SCHOOL: "Primary school",
  SECONDARY_SCHOOL: "Secondary school",
  UNIVERSITY: "University",
};

type Form = { name: string; motto: string; address: string; phone: string; email: string };
const formOf = (s: SchoolDetails): Form => ({
  name: s.name ?? "",
  motto: s.motto ?? "",
  address: s.address ?? "",
  phone: s.phone ?? "",
  email: s.email ?? "",
});

/** What's wrong with the form, field by field (the backend checks the same) */
function problems(f: Form): Partial<Record<keyof Form, string>> {
  const p: Partial<Record<keyof Form, string>> = {};
  if (f.name.trim().length < 3) p.name = "At least 3 characters.";
  if (f.motto.trim() && f.motto.trim().length < 3) p.motto = "At least 3 characters, or leave it empty.";
  if (f.address.trim() && f.address.trim().length < 3) p.address = "At least 3 characters, or leave it empty.";
  if (!/^\+?\d{10,}$/.test(f.phone.replace(/\s/g, ""))) p.phone = "At least 10 digits, can start with +.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) p.email = "Enter a valid email address.";
  return p;
}

type Msg = { type: "success" | "error"; text: string } | null;

/** A result shown inside a card (pop-up messages aren't shown in the app) */
function CardNotice({ msg, onDismiss }: { msg: Msg; onDismiss: () => void }) {
  if (!msg) return null;
  return (
    <div
      role={msg.type === "error" ? "alert" : "status"}
      className={`mt-4 flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
        msg.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-green-200 bg-green-50 text-green-800"
      }`}
    >
      <span className="flex items-start gap-2">
        {msg.type === "error" ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
        {msg.text}
      </span>
      <button type="button" onClick={onDismiss} className="opacity-60 hover:opacity-100" aria-label="Dismiss">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

/** School Admins: the school's logo and details (shown on receipts, report cards and other documents). */
export default function SchoolProfile() {
  const { selectedTenant, setSelectedTenant } = useTenant();
  const schoolId = selectedTenant?.id;
  const queryClient = useQueryClient();

  const [detailsMsg, setDetailsMsg] = useState<Msg>(null);
  const [streamsMsg, setStreamsMsg] = useState<Msg>(null);
  const [chatsMsg, setChatsMsg] = useState<Msg>(null);
  const [attendanceMsg, setAttendanceMsg] = useState<Msg>(null);
  // Which sample report card is open (1: O-Level, 2: A-Level)
  const [preview, setPreview] = useState<1 | 2 | null>(null);
  const [logoMsg, setLogoMsg] = useState<Msg>(null);
  const offline = "Couldn't reach Atom. Check your connection and try again.";

  const { data: school, isLoading, error: loadError, refetch: reloadSchool } = useQuery({
    queryKey: ["school", schoolId],
    enabled: !!schoolId,
    queryFn: async (): Promise<SchoolDetails> => {
      const res = await schoolsApi.get(schoolId!);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the school."));
      const body = await res.json();
      return body?.data ?? body;
    },
  });

  const { refreshProfile } = useProfile();
  const [savingChats, setSavingChats] = useState(false);
  const saveChats = async (on: boolean) => {
    setSavingChats(true);
    setChatsMsg(null);
    try {
      const res = await schoolsApi.update(schoolId!, { chatsEnabled: on });
      if (!res.ok) {
        setChatsMsg({ type: "error", text: await errorMessage(res, `Couldn't turn chats ${on ? "on" : "off"}. Please try again.`) });
        return;
      }
      queryClient.setQueryData<SchoolDetails>(["school", schoolId], (old) => (old ? { ...old, chats_enabled: on } : old));
      await refreshProfile(); // the menu and chat polling follow the new setting
      setChatsMsg({ type: "success", text: on ? "Chats turned on. Staff will see My Chats in the menu." : "Chats turned off." });
    } catch {
      setChatsMsg({ type: "error", text: offline });
    } finally {
      setSavingChats(false);
    }
  };
  const [savingAttendance, setSavingAttendance] = useState(false);
  const saveAttendance = async (on: boolean) => {
    setSavingAttendance(true);
    setAttendanceMsg(null);
    try {
      const res = await schoolsApi.update(schoolId!, { attendanceEnabled: on });
      if (!res.ok) {
        setAttendanceMsg({ type: "error", text: await errorMessage(res, `Couldn't turn attendance ${on ? "on" : "off"}. Please try again.`) });
        return;
      }
      queryClient.setQueryData<SchoolDetails>(["school", schoolId], (old) => (old ? { ...old, attendance_enabled: on } : old));
      await refreshProfile(); // the menu, dashboard and student page follow the new setting
      setAttendanceMsg({ type: "success", text: on ? "Attendance turned on. Teachers will see Attendance in the menu." : "Attendance turned off." });
    } catch {
      setAttendanceMsg({ type: "error", text: offline });
    } finally {
      setSavingAttendance(false);
    }
  };
  const [savingStreams, setSavingStreams] = useState(false);
  const saveStreams = async (on: boolean) => {
    setSavingStreams(true);
    setStreamsMsg(null);
    try {
      const res = await schoolsApi.update(schoolId!, { usesStreams: on });
      if (!res.ok) {
        // e.g. "12 students are enrolled in streams. Move them … before turning streams off."
        setStreamsMsg({ type: "error", text: await errorMessage(res, `Couldn't turn streams ${on ? "on" : "off"}. Please try again.`) });
        return;
      }
      queryClient.setQueryData<SchoolDetails>(["school", schoolId], (old) => (old ? { ...old, uses_streams: on } : old));
      await refreshProfile(); // the rest of the app (Classes page) follows the new setting
      setStreamsMsg({ type: "success", text: on ? "Streams turned on. Add streams to your classes on the Classes page." : "Streams turned off." });
    } catch {
      setStreamsMsg({ type: "error", text: offline });
    } finally {
      setSavingStreams(false);
    }
  };

  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (school) setForm(formOf(school));
  }, [school]);

  const errs = form ? problems(form) : {};
  const changed = !!(form && school && JSON.stringify(form) !== JSON.stringify(formOf(school)));

  const saveDetails = async () => {
    if (!form || !school) return;
    setTried(true);
    if (Object.keys(errs).length) return;
    setSaving(true);
    setDetailsMsg(null);
    try {
      const body = {
        name: form.name.trim(),
        motto: form.motto.trim(),
        address: form.address.trim(),
        phone: form.phone.replace(/\s/g, ""),
        email: form.email.trim(),
      };
      const res = await schoolsApi.update(schoolId!, body);
      if (!res.ok) {
        setDetailsMsg({ type: "error", text: await errorMessage(res, "Couldn't save the details. Please try again.") });
        return;
      }
      queryClient.setQueryData<SchoolDetails>(["school", schoolId], (old) =>
        old ? { ...old, ...body, motto: body.motto || null, address: body.address || null } : old,
      );
      if (selectedTenant && selectedTenant.name !== body.name) setSelectedTenant({ ...selectedTenant, name: body.name });
      setTried(false);
      setDetailsMsg({ type: "success", text: "School details saved." });
    } catch {
      setDetailsMsg({ type: "error", text: offline });
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) =>
    form && (
      <div className="space-y-1.5">
        <Label htmlFor={`school-${key}`}>{label}</Label>
        <Input
          id={`school-${key}`}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          aria-invalid={tried && !!errs[key]}
          {...props}
        />
        {tried && errs[key] && <p className="text-xs text-red-600">{errs[key]}</p>}
      </div>
    );

  const saveLogo = async (url: string | null) => {
    setLogoMsg(null);
    try {
      const res = await schoolsApi.update(schoolId!, { logoUrl: url ?? "" });
      if (!res.ok) {
        setLogoMsg({ type: "error", text: await errorMessage(res, "Couldn't save the logo. Please try again.") });
        return;
      }
      queryClient.setQueryData<SchoolDetails>(["school", schoolId], (old) => (old ? { ...old, logo_url: url } : old));
      setLogoMsg({ type: "success", text: url ? "Logo saved." : "Logo removed." });
    } catch {
      setLogoMsg({ type: "error", text: offline });
    }
  };

  return (
    <AppLayout title="School profile" description="Your school's logo and details, as they appear on receipts and documents." breadcrumbs={[{ label: "School profile" }]}>
      {/* Details on the left; logo and account facts beside it (stacked on small screens) */}
      {loadError && (
        <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" /> {(loadError as Error).message || "Couldn't load the school."}
          </span>
          <Button size="sm" variant="outline" onClick={() => reloadSchool()}>Try again</Button>
        </div>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>School details</CardTitle>
          <CardDescription>Printed on receipts, report cards and statements.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading || !school || !form ? (
            <Skeleton className="h-64 w-full" />
          ) : (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                saveDetails();
              }}
            >
              {field("name", "School name")}
              <div className="grid gap-4 sm:grid-cols-2">
                {field("motto", "Motto (optional)", { placeholder: "e.g. Strive for excellence" })}
                {field("address", "Address (optional)", { placeholder: "e.g. Plot 12, Mbarara Road" })}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {field("phone", "Phone", { type: "tel", placeholder: "+256700000000" })}
                {field("email", "Email", { type: "email" })}
              </div>
              <div className="flex items-center justify-end gap-2">
                {changed && (
                  <Button type="button" variant="ghost" disabled={saving} onClick={() => { setForm(formOf(school)); setTried(false); }}>
                    Undo changes
                  </Button>
                )}
                <Button type="submit" disabled={!changed || saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save details
                </Button>
              </div>
            </form>
          )}
          <CardNotice msg={detailsMsg} onDismiss={() => setDetailsMsg(null)} />
        </CardContent>
      </Card>
      {/* Settings: side by side so the page needs less scrolling */}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Card className="flex h-full flex-col border-slate-200">
          <CardHeader>
            <CardTitle>Classes</CardTitle>
            <CardDescription>How your school organises its classes.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading || !school ? (
              <Skeleton className="h-12 w-full" />
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Label htmlFor="uses-streams" className="text-sm font-medium text-slate-900">This school uses streams</Label>
                  <p className="mt-1 text-sm text-slate-500">
                    Split a class into streams, such as S1 East and S1 West. Each stream has its own students, results and
                    class position. You add streams on the Classes page.
                  </p>
                </div>
                <Switch
                  id="uses-streams"
                  checked={!!school.uses_streams}
                  disabled={savingStreams}
                  onCheckedChange={saveStreams}
                />
              </div>
            )}
            <CardNotice msg={streamsMsg} onDismiss={() => setStreamsMsg(null)} />
          </CardContent>
        </Card>
        <Card className="flex h-full flex-col border-slate-200">
          <CardHeader>
            <CardTitle>Staff chat</CardTitle>
            <CardDescription>Messaging between staff at your school.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading || !school ? (
              <Skeleton className="h-12 w-full" />
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Label htmlFor="chats-enabled" className="text-sm font-medium text-slate-900">Staff can use My Chats</Label>
                  <p className="mt-1 text-sm text-slate-500">
                    Direct messages and groups between staff. When off, My Chats leaves the menu for everyone at this
                    school. Existing messages are kept and come back if you turn it on again.
                  </p>
                </div>
                <Switch
                  id="chats-enabled"
                  checked={school.chats_enabled === true}
                  disabled={savingChats}
                  onCheckedChange={saveChats}
                />
              </div>
            )}
            <CardNotice msg={chatsMsg} onDismiss={() => setChatsMsg(null)} />
          </CardContent>
        </Card>
        <Card className="flex h-full flex-col border-slate-200">
          <CardHeader>
            <CardTitle>Attendance</CardTitle>
            <CardDescription>Daily class registers taken by teachers.</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading || !school ? (
              <Skeleton className="h-12 w-full" />
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Label htmlFor="attendance-enabled" className="text-sm font-medium text-slate-900">Take daily registers in Atom</Label>
                  <p className="mt-1 text-sm text-slate-500">
                    When off, Attendance leaves the menu for everyone at this school, and the dashboard and student pages
                    stop showing attendance. Registers already taken are kept and come back if you turn it on again.
                  </p>
                </div>
                <Switch
                  id="attendance-enabled"
                  checked={school.attendance_enabled === true}
                  disabled={savingAttendance}
                  onCheckedChange={saveAttendance}
                />
              </div>
            )}
            <CardNotice msg={attendanceMsg} onDismiss={() => setAttendanceMsg(null)} />
          </CardContent>
        </Card>
      </div>
      </div>
      <div className="space-y-6">
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>School logo</CardTitle>
          <CardDescription>Shown on receipts and other documents your school prints or sends.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading || !school ? (
            <Skeleton className="h-28 w-full" />
          ) : (
            <ImageUpload
              kind="SCHOOL_LOGO"
              value={school.logo_url}
              onChange={saveLogo}
              onError={(text) => setLogoMsg({ type: "error", text })}
              size={112}
              placeholder={<span className="text-3xl font-bold text-slate-300">{school.name.charAt(0)}</span>}
            />
          )}
          <CardNotice msg={logoMsg} onDismiss={() => setLogoMsg(null)} />
        </CardContent>
      </Card>
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>Report card templates</CardTitle>
          <CardDescription>
            How printed report cards look, with sample data and your logo. O-Level classes use the first
            template and A-Level classes the second.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setPreview(1)}>Preview O-Level card</Button>
          <Button variant="outline" onClick={() => setPreview(2)}>Preview A-Level card</Button>
        </CardContent>
      </Card>
      <Dialog open={preview !== null} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-auto">
          <DialogHeader>
            <DialogTitle>{preview === 2 ? "A-Level" : "O-Level"} report card (sample)</DialogTitle>
          </DialogHeader>
          <div className="flex justify-center">
            <div className="border bg-white shadow">
              {preview === 1 && (
                <ReportCard data={{ ...exampleData, school: { ...exampleData.school, logoUrl: school?.logo_url ?? null } }} config={exampleConfig} />
              )}
              {preview === 2 && (
                <ReportCard2 data={{ ...exampleData2, school: { ...exampleData2.school, logoUrl: school?.logo_url ?? null } }} config={exampleConfig2} />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Ask Atom support if any of these need to change.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading || !school ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {[
                ["School code", school.code],
                ["School type", SCHOOL_TYPES[school.institution_type] ?? school.institution_type],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-medium text-slate-900">{v}</dd>
                </div>
              ))}
              <div>
                <dt className="text-slate-500">Time zone</dt>
                <dd className="font-medium text-slate-900">{school.time_zone}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Time there now</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  <SchoolClock timeZone={school.time_zone} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Currency</dt>
                <dd className="font-medium text-slate-900">{school.currency}</dd>
              </div>
              <div>
                <dt className="text-slate-500">On Atom since</dt>
                <dd className="font-medium text-slate-900">
                  {new Date(school.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>
      </div>
      </div>
    </AppLayout>
  );
}

/** The current time in the school's time zone, updated every second */
function SchoolClock({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  try {
    const time = now.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const day = now.toLocaleDateString("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" });
    return (
      <>
        {time}
        <span className="block text-xs font-normal text-slate-500">{day}</span>
      </>
    );
  } catch {
    // Unknown time zone name: nothing sensible to show
    return <>—</>;
  }
}
