import { errorMessage } from "@/lib/chat-stream";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProfile } from "@/context/ProfileContext";
import { useTenant } from "@/context/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { authApi, schoolsApi } from "@/lib/api";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { SchoolTermsFields } from "@/components/legal/SchoolTermsFields";
import { useCurrentLegalDocuments } from "@/components/legal/TermsGate";
import { EMPTY_SCHOOL_TERMS, SCHOOL_DOCUMENT_TYPES, schoolTermsComplete, type SchoolTermsValue } from "@/lib/legal";
import { useForm } from "react-hook-form";
import { useLocation } from "wouter";
import { z } from "zod";

const createSchoolFormSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(7),
  address: z.string().optional(),
  // logoUrl: z.string().url().optional(),
  currency: z.string().min(1),
  timeZone: z.string().min(1),
  institutionType: z.enum(["PRIMARY_SCHOOL", "SECONDARY_SCHOOL", "UNIVERSITY"]).optional(),
});

/** Preview of the domain the server makes from the name (keep in step with school-domain.ts in the API). */
function slugifySchoolName(name: string): string {
  if (!name.trim()) return "";
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");
  return slug.length >= 3 ? slug : `school${slug ? `-${slug}` : ""}`;
}

export default function CreateSchool() {
  const { toast } = useToast();
  type FormSchema = z.infer<typeof createSchoolFormSchema>;
  const form = useForm<FormSchema>({
    resolver: zodResolver(createSchoolFormSchema),
    defaultValues: {
      code: "",
      name: "",
      email: "",
      phone: "",
      address: "",
      // logoUrl: "",
      currency: "UGX",
      timeZone: "Africa/Kampala",
      institutionType: "PRIMARY_SCHOOL",
    },
  });
  const [, navigate] = useLocation();
  const { setProfile, profile, refreshProfile } = useProfile();
  // Self-registered accounts wait for Atom support's approval before they can create a school
  const approvalStatus: string | undefined = profile?.approvalStatus;
  const notApproved = approvalStatus === "PENDING" || approvalStatus === "REJECTED";
  const [checkingApproval, setCheckingApproval] = useState(false);
  const checkApproval = async () => {
    setCheckingApproval(true);
    try {
      await refreshProfile();
    } finally {
      setCheckingApproval(false);
    }
  };
  const { setSelectedTenant } = useTenant();
  const [isResending, setIsResending] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [mainErrorMessage, setMainErrorMessage] = useState<string>("");
  const legalDocs = useCurrentLegalDocuments();
  const schoolDocs = (legalDocs.data ?? []).filter((d) => SCHOOL_DOCUMENT_TYPES.includes(d.type));
  const privacyPolicy = legalDocs.data?.find((d) => d.type === "PRIVACY_POLICY");
  // Once Atom's terms are published, a school is created only with them accepted
  const needsTerms = schoolDocs.length > 0;
  const [terms, setTerms] = useState<SchoolTermsValue>(EMPTY_SCHOOL_TERMS);
  const termsReady = !needsTerms || schoolTermsComplete(terms);

  const handleResend = async () => {
    if (isResending) return;
    setIsResending(true);
    try {
      const res = await authApi.resendVerification();
      if (!res.ok) {
        toast({ variant: "destructive", title: "Couldn't resend", description: await errorMessage(res, "Failed to resend verification email") });
        return;
      }
      toast({ title: "Verification sent", description: "A verification email has been sent. Check your inbox." });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.message || "Unexpected error" });
    } finally {
      setIsResending(false);
    }
  };

  const onSubmit = async (data: FormSchema) => {
    setServerErrors([]);
    setMainErrorMessage("");
    try {
      const res = await schoolsApi.create({
        ...data,
        ...(needsTerms
          ? {
              terms: {
                documentIds: schoolDocs.map((d) => d.id),
                signatoryName: terms.signatoryName.trim(),
                signatoryTitle: terms.signatoryTitle.trim(),
                confirmedAuthority: terms.confirmedAuthority,
              },
            }
          : {}),
      });
      if (!res.ok) {
        let errors: string[] = [];
        let mainMsg = "Failed to create school";
        const err = await res.json().catch(() => ({ message: mainMsg }));
        if (err?.error) {
          if (err.error.message) mainMsg = err.error.message;
          if (err.error.errors && Array.isArray(err.error.errors)) {
            errors = err.error.errors.map((e: any) => e.message || String(e));
          }
        } else if (err?.message) {
          mainMsg = err.message;
        }
        setMainErrorMessage(mainMsg);
        setServerErrors(errors);
        toast({ variant: "destructive", title: "Error", description: mainMsg });
        return;
      }

      const created = await res.json();
      toast({ title: "Success", description: created?.name ? `School "${created.name}" created and selected.` : "School created successfully" });

      // Select the newly created school as active tenant
      try {
        if (created && created.id) {
          setSelectedTenant({ id: String(created.id), name: created.name });
        }
      } catch { }

      // Refresh profile to include new membership
      try {
        const profileRes = await authApi.profile();
        if (profileRes.ok) {
          const p = await profileRes.json();
          try {
            setProfile(p);
          } catch { }
        }
      } catch { }

      navigate("/dashboard");
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.message || "Unexpected error" });
    }
  };

  return (
    <AppLayout
      title="Create School"
      description="Create your first school to manage classes, students and teachers."
      centered
    >
      <div className="max-w-xl mx-auto">
        <Card className="border-slate-200">
          <CardHeader>
            <CardTitle>Create a School</CardTitle>
            <CardDescription>You'll be assigned as the School Admin for this school.</CardDescription>
          </CardHeader>
          <CardContent>
            {(mainErrorMessage || serverErrors?.length > 0) && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>
                  {mainErrorMessage && <div>{mainErrorMessage}</div>}
                  {serverErrors?.length > 0 && (
                    <ul className="mt-2 ml-4 list-disc space-y-1">
                      {serverErrors?.map((error, idx) => (
                        <li key={idx}>{error}</li>
                      ))}
                    </ul>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {profile?.emailVerified === false && (
              <Alert variant="destructive" className="mb-4">
                <AlertTitle>Email not verified</AlertTitle>
                <AlertDescription>
                  <div className="flex items-center justify-between gap-4">
                    <div>Please verify your email by clicking the link we sent to your email address before creating a school.</div>
                    <div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleResend}
                        disabled={isResending || profile?.emailVerified === true}
                      >
                        {isResending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Resend verification"}
                      </Button>
                    </div>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            {approvalStatus === "PENDING" && (
              <Alert className="mb-4 border-amber-300 bg-amber-50 text-amber-900">
                <AlertTitle>Your account is awaiting approval</AlertTitle>
                <AlertDescription>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      Atom support reviews every new sign-up before a school can be created. We'll email you as soon as
                      you're approved, usually within one working day. You can fill in the form meanwhile.
                    </div>
                    <Button variant="outline" size="sm" onClick={checkApproval} disabled={checkingApproval}>
                      {checkingApproval ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check again"}
                    </Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}
            {approvalStatus === "REJECTED" && (
              <Alert variant="destructive" className="mb-4">
                <AlertTitle>Your sign-up wasn't approved</AlertTitle>
                <AlertDescription>
                  You can't create a school with this account. We've emailed you the details. If you think this is a
                  mistake, contact Atom support.
                </AlertDescription>
              </Alert>
            )}

            <Alert className="mb-4">
              <AlertTitle>Note:</AlertTitle>
              <AlertDescription>
                Other app sections are hidden until you create and are assigned to a school.
                {/* You can still access <strong>Settings</strong> while you set up your school. */}
              </AlertDescription>
            </Alert>

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="code">School Code</Label>
                  <Input id="code" placeholder="e.g. SCH002" {...form.register("code")} className="focus-visible:ring-primary" />
                  {form.formState.errors.code && <p className="text-sm text-red-500">{form.formState.errors.code.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="domain">Domain</Label>
                  <Input
                    id="domain"
                    readOnly
                    tabIndex={-1}
                    value={slugifySchoolName(form.watch("name") ?? "")}
                    placeholder="Made from the school name"
                    className="bg-muted font-mono text-sm"
                  />
                  <p className="text-xs text-muted-foreground">Made from the school name. A number is added if it's already taken.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="name">School Name</Label>
                  <Input id="name" placeholder="e.g. Atom High School" {...form.register("name")} className="focus-visible:ring-primary" />
                  {form.formState.errors.name && <p className="text-sm text-red-500">{form.formState.errors.name.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Contact Email</Label>
                  <Input id="email" type="email" placeholder="contact@domain.test" {...form.register("email")} className="focus-visible:ring-primary" />
                  {form.formState.errors.email && <p className="text-sm text-red-500">{form.formState.errors.email.message}</p>}
                </div>
                {/* {false && <div className="space-y-2">
                  <Label htmlFor="logoUrl">Logo URL</Label>
                  <Input id="logoUrl" placeholder="https://example.com/logo.png" {...form.register("logoUrl")} className="focus-visible:ring-primary" />
                  {form.formState.errors.logoUrl && <p className="text-sm text-red-500">{form.formState.errors.logoUrl.message}</p>}
                </div>} */}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="institutionType">Institution Type</Label>
                  <Select value={form.watch("institutionType") || "PRIMARY_SCHOOL"} onValueChange={(value) => form.setValue("institutionType", value as "PRIMARY_SCHOOL" | "SECONDARY_SCHOOL" | "UNIVERSITY")}>
                    <SelectTrigger id="institutionType" className="focus-visible:ring-primary">
                      <SelectValue placeholder="Select institution type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PRIMARY_SCHOOL">Primary School</SelectItem>
                      <SelectItem value="SECONDARY_SCHOOL">Secondary School</SelectItem>
                      {/* <SelectItem value="UNIVERSITY">University</SelectItem> */}
                    </SelectContent>
                  </Select>
                  {form.formState.errors.institutionType && <p className="text-sm text-red-500">{form.formState.errors.institutionType.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="timeZone">Time Zone</Label>
                  <Input id="timeZone" placeholder="Africa/Kampala" {...form.register("timeZone")} className="focus-visible:ring-primary" />
                  {form.formState.errors.timeZone && <p className="text-sm text-red-500">{form.formState.errors.timeZone.message}</p>}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" placeholder="0700000001" {...form.register("phone")} className="focus-visible:ring-primary" />
                {form.formState.errors.phone && <p className="text-sm text-red-500">{form.formState.errors.phone.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Address</Label>
                <Input id="address" placeholder="123 Main Street" {...form.register("address")} className="focus-visible:ring-primary" />
                {form.formState.errors.address && <p className="text-sm text-red-500">{form.formState.errors.address.message}</p>}
              </div>

              {needsTerms && (
                <SchoolTermsFields
                  schoolName={form.watch("name")}
                  documents={schoolDocs}
                  privacyPolicy={privacyPolicy}
                  value={terms}
                  onChange={setTerms}
                  disabled={form.formState.isSubmitting}
                />
              )}

              <Button type="submit" disabled={form.formState.isSubmitting || profile?.emailVerified === false || notApproved || !termsReady || legalDocs.isLoading} className="w-full gap-2">
                {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {form.formState.isSubmitting ? "Creating..." : "Create School"}
              </Button>
              {profile?.emailVerified === false && (
                <p className="text-sm text-red-500 text-center mt-2">Please verify your email by clicking the verification link we sent to your email before creating a school.</p>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
