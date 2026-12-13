import { useCurrentRole } from "@/context/TenantContext";
import { useProfile } from "@/context/ProfileContext";
import { canManageSchoolSetup } from "@/lib/roles";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  useUpdateAcademicYearStatus,
} from "@/hooks/use-academic-structure";
import { useToast } from "@/hooks/use-toast";
import { termTemplatesApi } from "@/lib/api";
import { AlertCircle, Calendar, Plus, Zap } from "lucide-react";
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
      <Tabs defaultValue="templates" className="w-full">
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
  const { data: templates } = useTermTemplates(schoolId);
  const templatesToUse = templates ?? initialTemplates ?? [];
  const { mutate: createYear, isPending: isCreatingYear } =
    useCreateAcademicYear();
  const { mutate: updateStatus, isPending: isUpdatingStatus } =
    useUpdateAcademicYearStatus();
  const { toast } = useToast();
  const [yearErrors, setYearErrors] = useState<Record<string, string>>({});
  const { register, handleSubmit, reset, formState: { errors, isValid }, control } = useForm({
    defaultValues: {
      name: "",
      startDate: "",
      endDate: "",
      termTemplateId: "",
    },
    mode: "onChange",
  });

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

    if (!data.startDate || !data.endDate) {
      toast({
        title: "Error",
        description: "Please select both start and end dates",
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
        startDate: data.startDate,
        endDate: data.endDate,
        termTemplateId: data.termTemplateId,
      },
      {
        onSuccess: () => {
          toast({
            title: "Success",
            description: "Academic year created",
          });
          reset();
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
              <div className="max-h-[32rem] space-y-3 overflow-y-auto overscroll-contain pr-1">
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
              </div>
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
                {!templatesToUse || templatesToUse.length === 0 ? (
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
                          <SelectTrigger id="term-template">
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

              <div>
                <Label htmlFor="start-date">Start Date</Label>
                <Input
                  id="start-date"
                  type="date"
                  {...register("startDate", { required: "Start date is required" })}
                />
                {errors.startDate && <p className="text-xs text-red-500 mt-1">{String(errors.startDate.message)}</p>}
              </div>

              <div>
                <Label htmlFor="end-date">End Date</Label>
                <Input
                  id="end-date"
                  type="date"
                  {...register("endDate", { required: "End date is required" })}
                />
                {errors.endDate && <p className="text-xs text-red-500 mt-1">{String(errors.endDate.message)}</p>}
              </div>

              <Button type="submit" disabled={isCreatingYear || !isValid} className="w-full">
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
  schoolId,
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
  // const { data: terms, isLoading: termsLoading } = useTerms(year.id);

  return (
    <div className="p-4 border border-slate-200 rounded-lg hover:bg-slate-50">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h4 className="font-semibold text-slate-900">Academic Year {year.name}</h4>
          <p className="text-sm text-slate-500">
            {formatDateDMY(year.start_date)} - {formatDateDMY(year.end_date)}
          </p>
          {year.term_template?.name && (
            <p className="text-sm text-slate-500 mt-1">Term Template: {year.term_template.name}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={
              year.status === "active"
                ? "default"
                : year.status === "planned"
                  ? "secondary"
                  : "outline"
            }
          >
            {year.status.charAt(0).toUpperCase() + year.status.slice(1)}
          </Badge>
          {canManage && year.status === "planned" && (
            <Button
              size="sm"
              onClick={onActivate}
              disabled={isUpdatingStatus}
            >
              Activate
            </Button>
          )}
        </div>
      </div>

      {/* {termsLoading ? (
        <div className="space-y-1">
          <Skeleton className="h-6 w-32" />
        </div>
      ) : terms && terms.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {terms.map((term: any) => (
            <Badge key={term.id} variant="outline">
              {term.name}
            </Badge>
          ))}
        </div>
      ) : null} */}
      {yearError && (
        <div className="mt-3">
          <Alert variant="destructive">
            <AlertDescription>{yearError}</AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}
