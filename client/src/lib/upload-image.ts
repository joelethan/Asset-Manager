import { apiClient } from "./api";
import { errorMessage } from "./chat-stream";

export type ImageKind = "SCHOOL_LOGO" | "STUDENT_PHOTO";

export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Why a picked file can't be uploaded, or null if it's fine. */
export function imageFileProblem(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return "Choose a PNG, JPG or WEBP image.";
  if (file.size > MAX_IMAGE_BYTES) return "The image must be under 5 MB.";
  return null;
}

interface UploadTicket {
  upload_url: string;
  api_key: string;
  timestamp: number;
  signature: string;
  params: Record<string, string>;
}

/**
 * Uploads an image straight to Cloudinary using a short-lived signature from our backend
 * (the file never passes through our server). Resolves with the image's https URL.
 */
export async function uploadImage(kind: ImageKind, file: File, onProgress?: (percent: number) => void): Promise<string> {
  const problem = imageFileProblem(file);
  if (problem) throw new Error(problem);

  const res = await apiClient.post("/uploads/image-ticket", { kind });
  if (!res.ok) throw new Error(await errorMessage(res, "Couldn't start the upload."));
  const ticket = (await res.json()) as UploadTicket;

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", ticket.api_key);
  form.append("timestamp", String(ticket.timestamp));
  form.append("signature", ticket.signature);
  for (const [k, v] of Object.entries(ticket.params)) form.append(k, v);

  // XHR rather than fetch, for upload progress
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", ticket.upload_url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: { secure_url?: string; error?: { message?: string } } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* handled below */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.secure_url) resolve(body.secure_url);
      else reject(new Error(body.error?.message ? `Upload failed: ${body.error.message}` : "Upload failed. Please try again."));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(form);
  });
}
