import { Download, FileText } from "lucide-react";
import { cloudinaryUrl } from "@/lib/images";
import type { ChatAttachment } from "@/lib/staff-chat-api";
import { fileExtension, fileSize } from "@/lib/staff-chat-format";

/**
 * Photos as thumbnails (a small, optimised copy; click opens the full photo in a new tab) and
 * documents as cards with the name, type and size (click downloads / opens).
 */
export function Attachments({ items, mine }: { items: ChatAttachment[]; mine: boolean }) {
  if (!items.length) return null;
  const photos = items.filter((a) => a.kind === "image");
  const files = items.filter((a) => a.kind === "file");
  return (
    <div className="space-y-1.5">
      {photos.length > 0 && (
        <div className={`grid gap-1 ${photos.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {photos.map((p) => {
            const single = photos.length === 1;
            const size = single ? { width: 320, height: 320, fit: "fit" as const } : { width: 160, height: 160 };
            return (
              <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg bg-slate-100" title={`${p.name} — open full size`}>
                <img
                  src={cloudinaryUrl(p.url, size)}
                  srcSet={`${cloudinaryUrl(p.url, size)} 1x, ${cloudinaryUrl(p.url, size, 2)} 2x`}
                  alt={p.name}
                  loading="lazy"
                  className={single ? "max-h-80 w-auto max-w-full" : "aspect-square h-full w-full object-cover"}
                  style={single && p.width && p.height ? { aspectRatio: `${p.width} / ${p.height}` } : undefined}
                />
              </a>
            );
          })}
        </div>
      )}
      {files.map((f) => (
        <a
          key={f.url}
          href={f.url}
          target="_blank"
          rel="noopener noreferrer"
          download={f.name}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 ${mine ? "bg-white/15 hover:bg-white/25" : "bg-slate-100 hover:bg-slate-200"}`}
          title={`Download ${f.name}`}
        >
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded ${mine ? "bg-white/20" : "bg-white"}`}>
            <FileText className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{f.name}</span>
            <span className={`block text-xs ${mine ? "text-white/70" : "text-slate-500"}`}>
              {fileExtension(f.name)} · {fileSize(f.size)}
            </span>
          </span>
          <Download className="h-4 w-4 shrink-0 opacity-70" />
        </a>
      ))}
    </div>
  );
}
