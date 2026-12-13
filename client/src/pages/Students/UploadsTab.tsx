import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, DownloadCloud, Loader2, UploadCloud } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { studentsApi } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

/** Many students at once: download the template, fill it in, upload it. */
export function UploadsTab({
  schoolId,
  onEnrollUploaded,
}: {
  schoolId: string;
  /** Go to To enroll with the uploaded students already ticked */
  onEnrollUploaded: (studentIds: string[]) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  /** The students just uploaded, to offer enrolling them */
  const [uploaded, setUploaded] = useState<string[] | null>(null);

  const downloadTemplate = async () => {
    setDownloading(true);
    try {
      const res = await studentsApi.templateDownload();
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't download the template."));
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "students_template.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast({ title: "Couldn't download the template", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setDownloading(false);
    }
  };

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    setProblems([]);
    setUploaded(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await studentsApi.importStudents(schoolId, fd);
      if (!res.ok) {
        // Row-by-row problems come back as a list; show each one
        const body = await res.clone().json().catch(() => null);
        const list: string[] = (Array.isArray(body?.error?.errors) ? body.error.errors : [])
          .map((e: unknown) => (typeof e === "string" ? e : (e as { message?: string })?.message))
          .filter((m: unknown): m is string => typeof m === "string" && !!m);
        const message = await errorMessage(res, "The upload failed.");
        setProblems(list.length ? list : [message]);
        toast({ title: "Some rows couldn't be imported", description: list.length ? `${list.length} problem(s), listed below.` : message, variant: "destructive" });
        return;
      }
      const body = await res.json().catch(() => null);
      const ids: string[] = Array.isArray(body?.importedIds) ? body.importedIds : [];
      toast({ title: "Students uploaded" });
      setFile(null);
      setUploaded(ids);
      await queryClient.invalidateQueries({ queryKey: ["student-directory", schoolId] });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setProblems([message]);
      toast({ title: "The upload failed", description: message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle>Student Uploads</CardTitle>
        <CardDescription>Download the template, fill in one student per row, and upload it.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {uploaded && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {uploaded.length > 0
                ? `${uploaded.length} student${uploaded.length === 1 ? "" : "s"} uploaded. They're waiting on To enroll until you put them in a class.`
                : "Students uploaded. They're waiting on To enroll until you put them in a class."}
            </span>
            <Button size="sm" onClick={() => onEnrollUploaded(uploaded)}>
              {uploaded.length > 0 ? `Enroll ${uploaded.length === 1 ? "them" : `these ${uploaded.length}`}` : "Go to To enroll"}
            </Button>
          </div>
        )}
        <Button variant="outline" onClick={downloadTemplate} className="w-full" disabled={downloading}>
          {downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <DownloadCloud className="mr-2 h-4 w-4" />}
          {downloading ? "Downloading…" : "Download template"}
        </Button>

        <label
          htmlFor="students-upload"
          className="flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 p-6 transition-colors hover:border-blue-400"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) setFile(e.dataTransfer.files[0]);
          }}
        >
          <Input
            id="students-upload"
            type="file"
            accept=".csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <span className="text-slate-600">
            Drag & drop your file here, or <span className="text-blue-600 underline">browse</span>
          </span>
          {file && <p className="mt-2 text-sm">Selected: {file.name}</p>}
        </label>

        <Button onClick={upload} disabled={uploading || !file} className="w-full">
          {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}
          {uploading ? "Uploading…" : "Upload"}
        </Button>

        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>Use the Excel template (.xlsx). Students get their numbers automatically.</AlertDescription>
        </Alert>

        {problems.length > 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Fix these and upload again:</strong>
              <ul className="mt-2 list-inside list-disc text-sm">
                {problems.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
