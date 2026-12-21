import { useUrlTab } from "@/hooks/use-url-tab";
import { useCurrentRole } from "@/context/TenantContext";
import { useProfile } from "@/context/ProfileContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTenant } from "@/context/TenantContext";
import {
  useAcademicYears,
  useCreateAcademicYear,
  useCreateTermTemplate,
  useTermTemplates,
  useTerms,
  useUpdateAcademicYearStatus,
  useUpdateYearTerm,
} from "@/hooks/use-academic-structure";
import { useToast } from "@/hooks/use-toast";
import { termTemplatesApi } from "@/lib/api";
import { AlertCircle, Calendar, Pencil, Plus, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";

function formatDateDMY(input?: string | Date | null) {
  if (!input) return "";
  const d = new Date(input as any);
  if (isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export default function AcademicStructure() {
  const [tab, setTab] = useUrlTab(["templates", "years"], "templates");
  const { selectedTenant } = useTenant();

  if (!selectedTenant) {
    return (
      <AppLayout
        title="Academic Structure"
        description="Configure terms, academic years, and school calendar."
        breadcrumbs={[{ label: "Academic Structure" }]}
      >
        <div className="text-center py-12">
          <p className="text-slate-500">Please select a school from the top header to get started.</p>
        </div>
      </AppLayout>
    );
  }

  const [prefetchedTemplates, setPrefetchedTemplates] = useState<any[] | null>(null);
  const schoolId = selectedTenant.id;

  useEffect(() => {
    let mounted = true;
    termTemplatesApi
      .list(schoolId)
      .then((res) => res.json())
      .then((data) => {
        if (!mounted) return;
        setPrefetchedTemplates(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!mounted) return;
        setPrefetchedTemplates([]);
      });

    return () => {
      mounted = false;
    };
  }, [schoolId]);

  return (
    <AppLayout
      title="Academic Structure"
      description="Configure terms, academic years, and school calendar."
      breadcrumbs={[{ label: "Academic Structure" }]}
    >
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2 border-b">
          <TabsTrigger value="templates">Term Templates</TabsTrigger>
          <TabsTrigger value="years">Academic Years</TabsTrigger>
        </TabsList>

        <TabsContent value="templates">
          <TermTemplatesSection schoolId={schoolId} initialTemplates={prefetchedTemplates} />
        </TabsContent>

        <TabsContent value="years">
          <AcademicYearsSection
            schoolId={schoolId}
            initialTemplates={prefetchedTemplates}
          />
        </TabsContent>
      </Tabs>
    </AppLayout>
  );
}

function TermTemplatesSection({
  schoolId,
  initialTemplates,
}: {
  schoolId: string;
  initialTemplates?: any[] | null;
}) {
  // Teachers and bursars can view the structure but not change it
  const canManage = canManageSchoolSetup(useCurrentRole());
  const { data: templates, isLoading } = useTermTemplates(schoolId);
  const templatesToShow = templates ?? initialTemplates ?? [];
  const { mutate: createTemplate, isPending } = useCreateTermTemplate();
  const { toast } = useToast();
  const { register, handleSubmit, reset, watch, formState: { errors, isValid }, control } = useForm<Record<string, any>>({
    defaultValues: {
      name: "",
      structure: [{ ordinal: 1, name: "" }, { ordinal: 2, name: "" }],
    },
    mode: "onChange",
  });
  const [serverError, setServerError] = useState<string>("");
  const [serverErrorList, setServerErrorList] = useState<string[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const { fields, append, remove } = watch("structure") ?
    {
      fields: watch("structure"),
      append: (item: any) => {
        const current = watch("structure");
        reset({ name: watch("name"), structure: [...current, { ordinal: current.length + 1, name: "" }] });
      },
      remove: (idx: number) => {
        const current = watch("structure");
        const updated = current.filter((_: any, i: number) => i !== idx).map((item: any, i: number) => ({ ...item, ordinal: i + 1 }));
        reset({ name: watch("name"), structure: updated });
      }
    }
    : { fields: [], append: () => { }, remove: () => { } };

  const onSubmit = (data: any) => {
    setServerError("");
    setServerErrorList([]);
    if (!data.name.trim()) {
      toast({
        title: "Error",
        description: "Please enter a template name",
        variant: "destructive",
      });
      return;
    }

    const structure = data.structure
      .filter((item: any) => item.name.trim())
      .map((item: any, idx: number) => ({
        ordinal: idx + 1,
        name: item.name,
      }));

    if (structure.length === 0) {
      toast({
        title: "Error",
        description: "Please add at least one term",
        variant: "destructive",
      });
      return;
    }

    createTemplate(
      {
        schoolId,
        name: data.name,
        structure,
      },
      {
        onSuccess: () => {
          toast({ title: "Success", description: "Term template created" });
          reset();
          setServerError("");
          setServerErrorList([]);
          setShowCreateForm(false);
        },
        onError: (error: any) => {
          let msg = "Failed to create template";
          let errorList: string[] = [];
          if (error?.error?.errors && Array.isArray(error.error.errors)) {
            msg = error?.error?.message || msg;
            errorList = error.error.errors.map((e: any) => e.message);
          } else if (error?.error?.message) {
            msg = error.error.message;
          }
          setServerError(msg);
          setServerErrorList(errorList);
          toast({
            title: "Error",
            description: errorList.length > 0 ? errorList[0] : msg,
            variant: "destructive",
          });
        },
      }
    );
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calendar className="h-5 w-5" />
          Term Templates
        </CardTitle>
        <CardDescription>
          Define term structures for the school
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className={`grid gap-6 ${showCreateForm ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"}`}>
          {/* Left: Existing Templates */}
          <div className={showCreateForm ? "" : "col-span-1 lg:col-span-2"}>
            {false && <Button
              size="sm"
              variant="outline"
              className="mb-4"
              onClick={() => setShowCreateForm((v) => !v)}
            >
              {showCreateForm ? "Hide Create Form" : "Create New Template"}
            </Button>}
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : templatesToShow.length > 0 ? (
              <div className="space-y-2">
                {templatesToShow.map((template: any) => (
                  <div
                    key={template.id}
                    className="p-4 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold text-slate-900">
                        {template.name}
                      </h4>
                      <Badge variant="outline">
                        {template.structure?.length || 0} Terms
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {template.structure?.map((term: any, idx: number) => (
                        <Badge key={idx} variant="secondary">
                          {term.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-slate-500 py-8">
                No term templates yet. Create one to get started.
              </p>
            )}
          </div>

          {/* Right: Create Form */}
          {canManage && showCreateForm && (
            <div className="border border-slate-200 rounded-lg p-6 bg-slate-50">
              <h3 className="font-semibold text-slate-900 mb-4">Create New Template</h3>
              {(serverError || serverErrorList.length > 0) && (
                <Alert variant="destructive" className="mb-4">
                  {serverErrorList.length === 0 && <AlertCircle className="h-4 w-4" />}
                  <AlertDescription>
                    {serverError && serverErrorList.length === 0 && <div>{serverError}</div>}
                    {serverErrorList.length > 0 && (
                      <ul className="mt-2 ml-4 list-disc space-y-1">
                        {Array.from(new Set(serverErrorList)).map((err, idx) => (
                          <li key={idx}>{err}</li>
                        ))}
                      </ul>
                    )}
                  </AlertDescription>
                </Alert>
              )}
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <Label htmlFor="template-name">Template Name</Label>
                  <Input
                    id="template-name"
                    placeholder="e.g., Standard 3-Term Template"
                    {...register("name", {
                      required: "Template name is required",
                      minLength: { value: 1, message: "Name cannot be empty" }
                    })}
                  />
                  {errors.name && <p className="text-xs text-red-500 mt-1">{String(errors.name?.message)}</p>}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <Label>Term Structure</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => append({ ordinal: watch("structure").length + 1, name: "" })}
                    >
                      <Plus className="h-4 w-4 mr-1" /> Add Term
                    </Button>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {watch("structure")?.map((item: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-500 w-8">
                          {idx + 1}.
                        </span>
                        <Input
                          placeholder={`Term name`}
                          {...register(`structure.${idx}.name`)}
                          className="flex-1"
                        />
                        {watch("structure").length > 1 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => remove(idx)}
                          >
                            ✕
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <Button type="submit" disabled={isPending || watch("structure").every((s: any) => !s.name.trim())} className="w-full">
                  {isPending ? "Creating..." : "Create Template"}
                </Button>
              </form>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function AcademicYearsSection({
  schoolId,
  initialTemplates,
}: {
  schoolId: string;
  initialTemplates?: any[] | null;
}) {
  // Teachers and bursars can view the structure but not change it
  const canManage = canManageSchoolSetup(useCurrentRole());
  const { data: years, isLoading: yearsLoading } = useAcademicYears(schoolId);
  const { data: templates, isLoading: templatesLoading } = useTermTemplates(schoolId);
  const templatesToUse = templates ?? initialTemplates ?? [];
  const { mutate: createYear, isPending: isCreatingYear } =
    useCreateAcademicYear();
  const { mutate: updateStatus, isPending: isUpdatingStatus } =
    useUpdateAcademicYearStatus();
  const { toast } = useToast();
  const [yearErrors, setYearErrors] = useState<Record<string, string>>({});
  const { register, handleSubmit, reset, watch, formState: { errors, isValid }, control } = useForm({
    defaultValues: {
      name: "",
      termTemplateId: "",
    },
    mode: "onChange",
  });
  // Dates for each term of the chosen template; the year runs from the first term's start to the last term's end.
  const [termDates, setTermDates] = useState<Record<string, { startDate: string; endDate: string }>>({});
  const selectedTemplate = templatesToUse.find((t: any) => t.id === watch("termTemplateId"));
  const templateTerms: Array<{ id: string; name: string }> = selectedTemplate?.structure ?? [];
  const allTermDatesSet = templateTerms.length > 0 && templateTerms.every((t) => termDates[t.id]?.startDate && termDates[t.id]?.endDate);
  const setTermDate = (id: string, key: "startDate" | "endDate", value: string) =>
    setTermDates((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { startDate: "", endDate: "" }), [key]: value } }));

  const [yearServerError, setYearServerError] = useState<string>("");
  const [yearServerErrorList, setYearServerErrorList] = useState<string[]>([]);

  const onSubmit = (data: any) => {
    setYearServerError("");
    setYearServerErrorList([]);
    if (!data.name.trim()) {
      toast({
        title: "Error",
        description: "Please enter a year name",
        variant: "destructive",
      });
      return;
    }

    if (!allTermDatesSet) {
      toast({
        title: "Error",
        description: "Please give each term a start and end date",
        variant: "destructive",
      });
      return;
    }

    if (!data.termTemplateId) {
      toast({
        title: "Error",
        description: "Please select a term template",
        variant: "destructive",
      });
      return;
    }

    createYear(
      {
        schoolId,
        name: data.name,
        termTemplateId: data.termTemplateId,
        terms: templateTerms.map((t) => ({ termId: t.id, ...termDates[t.id] })),
      },
      {
        onSuccess: () => {
          toast({
            title: "Success",
            description: "Academic year created",
          });
          reset();
          setTermDates({});
          setYearServerError("");
          setYearServerErrorList([]);
        },
        onError: (error: any) => {
          let msg = "Failed to create academic year";
          let errorList: string[] = [];
          if (error?.error?.errors && Array.isArray(error.error.errors)) {
            msg = error?.error?.message || msg;
            errorList = error.error.errors.map((e: any) => e.message);
          } else if (error?.error?.message) {
            msg = error.error.message;
          }
          setYearServerError(msg);
          setYearServerErrorList(errorList);
          toast({
            title: "Error",
            description: errorList.length > 0 ? errorList[0] : msg,
            variant: "destructive",
          });
        },
      }
    );
  };

  const handleActivateYear = (yearId: string) => {
    // Clear any previous error for this year
    setYearErrors((prev) => {
      const copy = { ...prev };
      delete copy[yearId];
      return copy;
    });

    updateStatus(
      { id: yearId, status: "active" },
      {
        onSuccess: () => {
          toast({
            title: "Success",
            description: "Academic year activated",
          });
          setYearErrors((prev) => {
            const copy = { ...prev };
            delete copy[yearId];
            return copy;
          });
        },
        onError: (error: any) => {
          let msg = "Failed to activate academic year";
          if (error?.error?.message) {
            msg = error.error.message;
          } else if (error?.message) {
            msg = error.message;
          }
          // keep toast for global visibility
          toast({
            title: "Error",
            description: msg,
            variant: "destructive",
          });
          // record per-year error to show inline
          setYearErrors((prev) => ({ ...prev, [yearId]: msg }));
          // Auto-clear this error after a short delay
          setTimeout(() => {
            setYearErrors((prev) => {
              const copy = { ...prev };
              delete copy[yearId];
              return copy;
            });
          }, 6000);
        },
      }
    );
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Zap className="h-5 w-5" />
          Academic Years
        </CardTitle>
        {/* <CardDescription>
          Create and manage academic years with terms
        </CardDescription> */}
      </CardHeader>
      <CardContent>
        <div className={`grid grid-cols-1 gap-6 ${canManage ? "lg:grid-cols-2" : ""}`}>
          {/* Left: Existing Years */}
          <div>
            {yearsLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : years && years.length > 0 ? (
              <Accordion
                type="multiple"
                // The active year starts open; the others show just their name, dates and status
                defaultValue={years.filter((y: any) => y.status === "active").map((y: any) => y.id)}
                className="max-h-[32rem] space-y-3 overflow-y-auto overscroll-contain pr-1"
              >
                {[...years].sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime()).map((year: any) => (
                  <AcademicYearCard
                    key={year.id}
                    year={year}
                    onActivate={() => handleActivateYear(year.id)}
                    isUpdatingStatus={isUpdatingStatus}
                    schoolId={schoolId}
                    yearError={yearErrors?.[year.id]}
                  />
                ))}
              </Accordion>
            ) : (
              <p className="text-center text-slate-500 py-8">
                {canManage ? "No academic years yet. Create one to get started." : "No academic years yet."}
              </p>
            )}
          </div>

          {/* Right: Create Form */}
          {canManage && <div className="border border-slate-200 rounded-lg p-6 bg-slate-50">
            <h3 className="font-semibold text-slate-900 mb-4">Create New Year</h3>
            {(yearServerError || yearServerErrorList.length > 0) && (
              <Alert variant="destructive" className="mb-4">
                {yearServerErrorList.length === 0 && <AlertCircle className="h-4 w-4" />}
                <AlertDescription>
                  {yearServerError && yearServerErrorList.length === 0 && <div>{yearServerError}</div>}
                  {yearServerErrorList.length > 0 && (
                    <ul className="mt-2 ml-4 list-disc space-y-1">
                      {Array.from(new Set(yearServerErrorList)).map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  )}
                </AlertDescription>
              </Alert>
            )}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <Label htmlFor="year-name">Year Name</Label>
                <Input
                  id="year-name"
                  placeholder="e.g., 2025"
                  {...register("name", {
                    required: "Year name is required",
                    minLength: { value: 1, message: "Name cannot be empty" }
                  })}
                />
                {errors.name && <p className="text-xs text-red-500 mt-1">{String(errors.name.message)}</p>}
              </div>

              <div>
                <Label htmlFor="term-template">Term Template</Label>
                {!templatesLoading && (!templatesToUse || templatesToUse.length === 0) ? (
                  <p className="text-sm text-slate-500">
                    Create a term template first
                  </p>
                ) : (
                  <>
                    <Controller
                      name="termTemplateId"
                      control={control}
                      rules={{ required: "Please select a template" }}
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger loading={templatesLoading} id="term-template">
                            <SelectValue placeholder="Select a template..." />
                          </SelectTrigger>
                          <SelectContent>
                            {templatesToUse.map((template: any) => (
                              <SelectItem
                                key={template.id}
                                value={template.id.toString()}
                              >
                                {template.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {errors.termTemplateId && <p className="text-xs text-red-500 mt-1">{String(errors.termTemplateId.message)}</p>}
                  </>
                )}
              </div>

              {templateTerms.length > 0 && (
                <div className="space-y-3">
                  <div>
                    <Label>Term dates</Label>
                    <p className="text-xs text-slate-500">The year starts when the first term starts and ends when the last term ends.</p>
                  </div>
                  {templateTerms.map((t) => (
                    <div key={t.id} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2">
                      <span className="text-sm font-medium text-slate-700">{t.name}</span>
                      <Input
                        type="date"
                        aria-label={`${t.name} start date`}
                        value={termDates[t.id]?.startDate ?? ""}
                        onChange={(e) => setTermDate(t.id, "startDate", e.target.value)}
                      />
                      <Input
                        type="date"
                        aria-label={`${t.name} end date`}
                        value={termDates[t.id]?.endDate ?? ""}
                        min={termDates[t.id]?.startDate || undefined}
                        onChange={(e) => setTermDate(t.id, "endDate", e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}

              <Button type="submit" disabled={isCreatingYear || !isValid || !allTermDatesSet} className="w-full">
                {isCreatingYear ? "Creating..." : "Create Year"}
              </Button>
            </form>
          </div>}
        </div>
      </CardContent>
    </Card>
  );
}

function AcademicYearCard({
  year,
  onActivate,
  isUpdatingStatus,
  yearError,
}: {
  year: any;
  onActivate: () => void;
  isUpdatingStatus: boolean;
  schoolId: string;
  yearError?: string;
}) {
  // Teachers and bursars can view the structure but not change it
  const canManage = canManageSchoolSetup(useCurrentRole());
  const status = String(year.status ?? "");

  return (
    <AccordionItem value={year.id} className="rounded-lg border border-slate-200 px-4">
      <AccordionTrigger className="py-3 hover:no-underline">
        <div className="flex flex-1 items-center justify-between gap-3 pr-2 text-left">
          <div>
            <h4 className="font-semibold text-slate-900">Academic Year {year.name}</h4>
            <p className="text-sm font-normal text-slate-500">
              {formatDateDMY(year.start_date)} - {formatDateDMY(year.end_date)}
            </p>
          </div>
          <Badge variant={status === "active" ? "default" : status === "planned" ? "secondary" : "outline"}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </Badge>
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-3">
        {year.term_template?.name && (
          <p className="text-sm text-slate-500">Term Template: {year.term_template.name}</p>
        )}
        {/* Rendered only while open, so a year's terms load when it's opened */}
        <YearTerms yearId={year.id} editable={canManage && status !== "closed"} />
        {canManage && status === "planned" && (
          <Button size="sm" onClick={onActivate} disabled={isUpdatingStatus}>
            Activate
          </Button>
        )}
        {yearError && (
          <Alert variant="destructive">
            <AlertDescription>{yearError}</AlertDescription>
          </Alert>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

function YearTerms({ yearId, editable }: { yearId: string; editable: boolean }) {
  const { data: terms, isLoading } = useTerms(yearId);
  if (isLoading) return <Skeleton className="h-6 w-48" />;
  if (!terms?.length) return null;
  return (
    <div className="space-y-1.5">
      {terms.map((term: any) => (
        <YearTermRow key={term.id} yearId={yearId} term={term} editable={editable} />
      ))}
    </div>
  );
}

const toDateInput = (d?: string | null) => (d ? String(d).slice(0, 10) : "");

/** One term of a year, with its dates. School Admins can change the dates of a year that isn't closed. */
function YearTermRow({ yearId, term, editable }: { yearId: string; term: any; editable: boolean }) {
  const { toast } = useToast();
  const { mutate: save, isPending } = useUpdateYearTerm();
  const [editing, setEditing] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");

  const startEdit = () => {
    setStartDate(toDateInput(term.startDate));
    setEndDate(toDateInput(term.endDate));
    setError("");
    setEditing(true);
  };
  const submit = () => {
    if (!startDate || !endDate) return setError("Give a start and an end date");
    save(
      { yearId, termId: term.id, startDate, endDate },
      {
        onSuccess: () => {
          setEditing(false);
          toast({ title: "Saved", description: `${term.name} dates updated` });
        },
        onError: (e: any) => setError(e?.error?.errors?.[0]?.message ?? e?.error?.message ?? "Couldn't save the dates"),
      },
    );
  };

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-slate-700">{term.name}</span>
        <span className="flex items-center gap-1 text-slate-500">
          {formatDateDMY(term.startDate)} - {formatDateDMY(term.endDate)}
          {editable && (
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={startEdit} aria-label={`Change ${term.name} dates`}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
        </span>
      </div>
    );
  }
  return (
    <div className="space-y-1.5 rounded-md border border-slate-200 bg-white p-2">
      <div className="grid grid-cols-[5rem_1fr_1fr] items-center gap-2">
        <span className="text-sm font-medium text-slate-700">{term.name}</span>
        <Input type="date" aria-label={`${term.name} start date`} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        <Input type="date" aria-label={`${term.name} end date`} value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={isPending}>Cancel</Button>
        <Button type="button" size="sm" onClick={submit} disabled={isPending}>{isPending ? "Saving..." : "Save"}</Button>
      </div>
    </div>
  );
}
