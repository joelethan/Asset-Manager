import { apiClient } from "./api";
import { errorMessage } from "./chat-stream";
import type { ChatAttachment } from "./staff-chat-api";

interface UploadTicket {
  upload_url: string;
  api_key: string;
  timestamp: number;
  signature: string;
  params: Record<string, string>;
}

/**
 * Uploads a chat photo or document straight to Cloudinary, with a short-lived signature for
 * this chat's folder (the file never passes through our server).
 */
export async function uploadChatFile(chatId: string, kind: "image" | "file", file: File, onProgress?: (percent: number) => void): Promise<ChatAttachment> {
  const res = await apiClient.post(`/chats/${chatId}/upload-ticket`, { kind, name: file.name });
  if (!res.ok) throw new Error(await errorMessage(res, "Couldn't start the upload."));
  const ticket = (await res.json()) as UploadTicket;

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", ticket.api_key);
  form.append("timestamp", String(ticket.timestamp));
  form.append("signature", ticket.signature);
  for (const [k, v] of Object.entries(ticket.params)) form.append(k, v);

  return new Promise<ChatAttachment>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", ticket.upload_url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let body: { secure_url?: string; width?: number; height?: number; bytes?: number; error?: { message?: string } } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* handled below */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.secure_url) {
        resolve({
          url: body.secure_url,
          name: file.name,
          size: body.bytes || file.size,
          kind,
          ...(kind === "image" && body.width && body.height ? { width: body.width, height: body.height } : {}),
        });
      } else reject(new Error(body.error?.message ? `Upload failed: ${body.error.message}` : "Upload failed. Please try again."));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    xhr.send(form);
  });
}
