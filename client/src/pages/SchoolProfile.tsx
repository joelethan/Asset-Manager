import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import { ImageUpload } from "@/components/common/ImageUpload";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTenant } from "@/context/TenantContext";
import { useToast } from "@/hooks/use-toast";
import { schoolsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

interface SchoolDetails {
  id: string;
  name: string;
  logo_url: string | null;
  motto?: string | null;
}

/** School Admins: the school's logo (shown on receipts and other documents). */
export default function SchoolProfile() {
  const { selectedTenant } = useTenant();
  const schoolId = selectedTenant?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: school, isLoading } = useQuery({
    queryKey: ["school", schoolId],
    enabled: !!schoolId,
    queryFn: async (): Promise<SchoolDetails> => {
      const res = await schoolsApi.get(schoolId!);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the school."));
      const body = await res.json();
      return body?.data ?? body;
    },
  });

  const saveLogo = async (url: string | null) => {
    const res = await schoolsApi.update(schoolId!, { logoUrl: url ?? "" });
    if (!res.ok) {
      toast({ title: "Couldn't save the logo", description: await errorMessage(res, "Please try again."), variant: "destructive" });
      return;
    }
    queryClient.setQueryData<SchoolDetails>(["school", schoolId], (old) => (old ? { ...old, logo_url: url } : old));
    toast({ title: url ? "Logo saved" : "Logo removed" });
  };

  return (
    <AppLayout title="School profile" description="How your school appears on receipts and documents." breadcrumbs={[{ label: "School profile" }]}>
      <Card className="max-w-2xl border-slate-200">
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
              size={112}
              placeholder={<span className="text-3xl font-bold text-slate-300">{school.name.charAt(0)}</span>}
            />
          )}
        </CardContent>
      </Card>
    </AppLayout>
  );
}
