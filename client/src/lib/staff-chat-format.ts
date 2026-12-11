/** Staff chat labels (pure: safe to import in tests). */

type ChatKind = "DM" | "PRIVATE_GROUP" | "PUBLIC_GROUP";

/** "10:42", "Yesterday", "Mon", "3 Dec" for the chat list */
export function listTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((day(now) - day(d)) / 86_400_000);
  if (diffDays === 0) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** "Today", "Yesterday" or "Wed 3 Dec 2026" between messages from different days */
export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (same(d, now)) return "Today";
  if (same(d, y)) return "Yesterday";
  const weekday = d.toLocaleDateString("en-GB", { weekday: "short" });
  return `${weekday} ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Under your latest message: "Seen" (DM) or "Seen by 3" (group), or null if nobody yet */
export function seenLabel(kind: ChatKind, seenBy: string[]): string | null {
  if (!seenBy.length) return null;
  return kind === "DM" ? "Seen" : `Seen by ${seenBy.length}`;
}

/** Initials for an avatar: "Brenda Nakato" → "BN" */
export const initials = (name: string | null | undefined) =>
  (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "?";

/** The reactions people can add (same fixed set as the backend) */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "🙏", "✅"] as const;

/**
 * An "@name" being typed just before the caret, e.g. "Hi @Bre|" → { start: 3, query: "Bre" }.
 * The @ must start the text or follow a space/new line (so emails don't trigger it).
 */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,30})$/.exec(before);
  if (!m) return null;
  return { start: before.length - m[2].length - 1, query: m[2] };
}

/** Puts "@Full Name " in place of the "@que" being typed; returns the new text and caret */
export function insertMention(text: string, start: number, caret: number, name: string): { text: string; caret: number } {
  const insert = `@${name} `;
  return { text: text.slice(0, start) + insert + text.slice(caret), caret: start + insert.length };
}

/** People whose "@Full Name" is in the text (longest names first, so "Ann Lee" beats "Ann") */
export function mentionedIds(text: string, people: { id: string; name: string }[]): string[] {
  const found: string[] = [];
  let rest = text;
  for (const p of [...people].sort((a, b) => b.name.length - a.name.length)) {
    const tag = `@${p.name}`;
    const i = rest.indexOf(tag);
    if (i >= 0 && !/[\w]/.test(rest[i + tag.length] ?? "")) {
      found.push(p.id);
      rest = rest.split(tag).join(" ");
    }
  }
  return found;
}

/** Splits a message into plain text and @mentions of people in it, for highlighting */
export function splitMentions(body: string, people: { id: string; name: string }[]): { text: string; mentionId?: string }[] {
  const names = [...people].sort((a, b) => b.name.length - a.name.length).filter((p) => p.name);
  if (!names.length) return [{ text: body }];
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`@(${names.map((p) => escape(p.name)).join("|")})(?![\\w])`, "g");
  const out: { text: string; mentionId?: string }[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    if (m.index > last) out.push({ text: body.slice(last, m.index) });
    const name = m[1];
    out.push({ text: m[0], mentionId: names.find((p) => p.name === name)!.id });
    last = m.index + m[0].length;
  }
  if (last < body.length) out.push({ text: body.slice(last) });
  return out;
}

// ─── Attachments ────────────────────────────────────────────────────────────

/** Same rules as the backend */
export const CHAT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const CHAT_FILE_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "csv", "txt"];
export const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_CHAT_ATTACHMENTS = 5;
/** For the file picker */
export const CHAT_ACCEPT = [...CHAT_IMAGE_TYPES, ...CHAT_FILE_EXTENSIONS.map((e) => `.${e}`)].join(",");

/** "photo" for pictures, "file" for documents we accept, or why it can't be attached */
export function chatFileKind(file: { name: string; type: string; size: number }): { kind: "image" | "file" } | { problem: string } {
  if (file.size > MAX_CHAT_FILE_BYTES) return { problem: `${file.name} is over 10 MB.` };
  if (file.size === 0) return { problem: `${file.name} is empty.` };
  if (CHAT_IMAGE_TYPES.includes(file.type)) return { kind: "image" };
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1] ?? "").toLowerCase();
  if (CHAT_FILE_EXTENSIONS.includes(ext)) return { kind: "file" };
  return { problem: `${file.name} can't be attached. Send a photo, or a PDF, Word, Excel, PowerPoint, CSV or text file.` };
}

/** "820 KB", "3.4 MB" */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "PDF", "DOCX" for the file card */
export const fileExtension = (name: string) => (/\.([a-z0-9]{1,5})$/i.exec(name)?.[1] ?? "file").toUpperCase();
