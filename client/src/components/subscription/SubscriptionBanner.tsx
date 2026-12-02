import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { subscriptionApi, SUBSCRIPTION_READ_ONLY_EVENT } from "@/lib/api";
import { fetchJson } from "@/lib/fetch-json";
import type { SchoolSubscription } from "@/lib/subscription";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Lock } from "lucide-react";
import { useEffect, useRef } from "react";

/** Until in-app payment exists, renewing goes through support. */
const SUPPORT_EMAIL = "info.atomsoftware@gmail.com";

export const SUBSCRIPTION_KEY = ["subscription", "school"];

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

/**
 * Subscription notices at the top of every page:
 * - School Admins: the trial or subscription ends soon, has ended (grace), or the school is read-only.
 * - Everyone: when a change is refused because the school is read-only, a message says why.
 */
export function SubscriptionBanner() {
  const { selectedTenant } = useTenant();
  const role = useCurrentRole();
  const isAdmin = role === "SCHOOL_ADMIN";
  const schoolId = selectedTenant?.id;
  const qc = useQueryClient();
  const { toast } = useToast();
  const lastToast = useRef(0);

  const sub = useQuery({
    queryKey: [...SUBSCRIPTION_KEY, schoolId],
    queryFn: () => fetchJson<SchoolSubscription>(subscriptionApi.forSchool(schoolId!)),
    enabled: !!schoolId && isAdmin,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  useEffect(() => {
    const onReadOnly = (e: Event) => {
      qc.invalidateQueries({ queryKey: SUBSCRIPTION_KEY });
      // One message for a burst of refused requests
      if (Date.now() - lastToast.current < 8000) return;
      lastToast.current = Date.now();
      toast({
        variant: "destructive",
        title: "Atom is read-only for your school",
        description:
          (e as CustomEvent<string | undefined>).detail ??
          "Your school's subscription has ended. You can still view everything; a School Admin can renew it.",
      });
    };
    window.addEventListener(SUBSCRIPTION_READ_ONLY_EVENT, onReadOnly);
    return () => window.removeEventListener(SUBSCRIPTION_READ_ONLY_EVENT, onReadOnly);
  }, [qc, toast]);

  const s = sub.data;
  if (!isAdmin || !s) return null;
  const what = s.current_period_end ? "subscription" : "free trial";
  const school = selectedTenant?.name ?? "your school";
  const contact = (
    <>
      To renew, contact{" "}
      <a className="font-medium underline" href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Renew Atom for ${school}`)}`}>
        {SUPPORT_EMAIL}
      </a>
      .
    </>
  );

  if (s.effective_status === "SUSPENDED" || s.effective_status === "CANCELED") {
    return s.enforced ? (
      <Alert className="border-red-200 bg-red-50 text-red-900 print:hidden">
        <Lock className="h-4 w-4" />
        <AlertTitle>Atom is read-only for {school}</AlertTitle>
        <AlertDescription>
          Your {what} ended on {fmt(s.entitlement_ends_at)}. Everyone can still view your school's data, but nothing can
          be added or changed until it's renewed. Nothing has been deleted. {contact}
        </AlertDescription>
      </Alert>
    ) : (
      <Alert className="border-amber-200 bg-amber-50 print:hidden">
        <CreditCard className="h-4 w-4" />
        <AlertTitle>Your {what} for {school} has ended</AlertTitle>
        <AlertDescription>It ended on {fmt(s.entitlement_ends_at)}. Please renew to keep using Atom. {contact}</AlertDescription>
      </Alert>
    );
  }

  if (s.effective_status === "PAST_DUE") {
    return (
      <Alert className="border-amber-200 bg-amber-50 print:hidden">
        <CreditCard className="h-4 w-4" />
        <AlertTitle>Your {what} for {school} has ended</AlertTitle>
        <AlertDescription>
          Everything keeps working until {fmt(s.grace_ends_at)}
          {s.enforced ? "; after that Atom becomes read-only until it's renewed" : ""}. {contact}
        </AlertDescription>
      </Alert>
    );
  }

  if (s.days_left <= 7) {
    return (
      <Alert className="border-amber-200 bg-amber-50 print:hidden">
        <CreditCard className="h-4 w-4" />
        <AlertTitle>
          Your {what} for {school} ends {s.days_left <= 1 ? "tomorrow" : `in ${s.days_left} days`}
        </AlertTitle>
        <AlertDescription>It ends on {fmt(s.entitlement_ends_at)}. {contact}</AlertDescription>
      </Alert>
    );
  }
  return null;
}
