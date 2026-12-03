import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { subscriptionApi } from "@/lib/api";
import { fetchJson } from "@/lib/fetch-json";
import type { SchoolUsage } from "@/lib/subscription";
import { useQuery } from "@tanstack/react-query";
import { Gauge } from "lucide-react";

const n = (x: number) => x.toLocaleString();
const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long" });

/** School Admins: this month's message credits or Ask Atom questions are at 80% or used up. */
export function UsageBanner() {
  const { selectedTenant } = useTenant();
  const isAdmin = useCurrentRole() === "SCHOOL_ADMIN";
  const schoolId = selectedTenant?.id;
  const { data } = useQuery({
    queryKey: ["subscription", "usage", schoolId],
    queryFn: () => fetchJson<SchoolUsage>(subscriptionApi.usage(schoolId!)),
    enabled: !!schoolId && isAdmin,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  if (!isAdmin || !data?.warnings?.length) return null;
  const resets = fmt(data.period.resets_at);

  return (
    <>
      {data.warnings.map((w) => {
        const full = w.level === 100;
        const title =
          w.kind === "CREDITS"
            ? full
              ? "This month's message credits are used up"
              : `${w.level}% of this month's message credits used`
            : full
              ? "This month's Ask Atom questions are used up"
              : `${w.level}% of this month's Ask Atom questions used`;
        const text =
          w.kind === "CREDITS"
            ? full
              ? data.has_topup
                ? `SMS and WhatsApp now use your bought credits. The monthly ${n(w.limit)} come back on ${resets}.`
                : `SMS and WhatsApp messages can't be sent until ${resets}. Email still sends, and the rest of Atom keeps working.`
              : `${n(w.used)} of ${n(w.limit)} used. They reset on ${resets}.`
            : full
              ? `Ask Atom answers again on ${resets}. Support tickets still work.`
              : `${n(w.used)} of ${n(w.limit)} asked. They reset on ${resets}.`;
        return (
          <Alert key={w.kind} className={`print:hidden ${full ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50"}`}>
            <Gauge className="h-4 w-4" />
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>{text}</AlertDescription>
          </Alert>
        );
      })}
    </>
  );
}
