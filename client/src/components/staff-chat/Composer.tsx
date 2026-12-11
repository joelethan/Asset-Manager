import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CornerUpLeft, FileText, Loader2, Paperclip, SendHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CHAT_ACCEPT, initials, insertMention, MAX_CHAT_ATTACHMENTS, mentionQuery } from "@/lib/staff-chat-format";

/** A file being attached: uploading, ready, or failed */
export interface Upload {
  id: string;
  name: string;
  kind: "image" | "file";
  /** A local preview for photos while they upload */
  preview?: string;
  progress: number;
  status: "uploading" | "done" | "failed";
  error?: string;
}

export interface ReplyTarget {
  id: string;
  senderName: string;
  text: string;
}

/**
 * The box to type in: Enter sends, Shift+Enter starts a new line. Typing "@" lists the chat's
 * members (↑/↓ to move, Enter or Tab to pick, Esc to close). Shows the message you're replying to.
 */
export function Composer({
  chatId,
  draft,
  setDraft,
  replyTo,
  onCancelReply,
  people,
  onSend,
  uploads,
  onAddFiles,
  onRemoveUpload,
}: {
  chatId: string;
  draft: string;
  setDraft: (s: string) => void;
  replyTo: ReplyTarget | null;
  onCancelReply: () => void;
  /** Members you can @mention (not you) */
  people: { id: string; name: string }[];
  onSend: () => void;
  uploads: Upload[];
  onAddFiles: (files: File[]) => void;
  onRemoveUpload: (id: string) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const uploading = uploads.some((u) => u.status === "uploading");
  const ready = uploads.some((u) => u.status === "done");
  const canSend = (!!draft.trim() || ready) && !uploading;
  const box = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);

  // Replying or switching chats: put the cursor in the box
  useEffect(() => {
    box.current?.focus();
  }, [replyTo?.id, chatId]);

  const q = mentionQuery(draft, caret);
  const open = !!q && dismissedAt !== q.start && people.length > 0;
  const matches = useMemo(() => {
    if (!q) return [];
    const s = q.query.toLowerCase();
    return people.filter((p) => p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(s)) || p.name.toLowerCase().startsWith(s)).slice(0, 6);
  }, [q?.query, people]);
  useEffect(() => setActive(0), [q?.query]);

  const pick = (name: string) => {
    if (!q) return;
    const next = insertMention(draft, q.start, caret, name);
    setDraft(next.text);
    setCaret(next.caret);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  return (
    <div className="border-t border-slate-200 bg-white">
      {replyTo && (
        <div className="flex items-start gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
          <CornerUpLeft className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1 border-l-4 border-primary/50 pl-2 text-xs">
            <p className="font-semibold text-slate-700">Replying to {replyTo.senderName}</p>
            <p className="truncate text-slate-500">{replyTo.text}</p>
          </div>
          <button type="button" onClick={onCancelReply} className="rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Cancel reply">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {uploads.length > 0 && (
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-3 pt-3 pb-2">
          {uploads.map((u) => (
            <div
              key={u.id}
              className={`relative flex h-16 items-center gap-2 overflow-hidden rounded-lg border pr-7 ${u.status === "failed" ? "border-red-300 bg-red-50" : "border-slate-200 bg-slate-50"} ${u.preview ? "w-16 pr-0" : "max-w-[14rem] pl-2"}`}
              title={u.error ?? u.name}
            >
              {u.preview ? (
                <img src={u.preview} alt={u.name} className="h-full w-full object-cover" />
              ) : (
                <>
                  <FileText className="h-6 w-6 shrink-0 text-slate-500" />
                  <span className="truncate text-xs text-slate-700">{u.name}</span>
                </>
              )}
              {u.status === "uploading" && (
                <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-medium text-slate-700">
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> {u.progress}%
                </span>
              )}
              {u.status === "failed" && (
                <span className="absolute inset-0 flex items-center justify-center bg-red-50/80 text-red-600">
                  <AlertCircle className="h-5 w-5" />
                </span>
              )}
              <button
                type="button"
                onClick={() => onRemoveUpload(u.id)}
                className="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5 text-slate-500 shadow hover:text-slate-900"
                aria-label={`Remove ${u.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <form
        className="relative flex items-end gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) onSend();
        }}
      >
        <input
          ref={picker}
          type="file"
          multiple
          accept={CHAT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            onAddFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-slate-500"
          disabled={uploads.length >= MAX_CHAT_ATTACHMENTS}
          onClick={() => picker.current?.click()}
          aria-label="Attach photos or files"
          title="Attach photos or files (up to 5, 10 MB each)"
        >
          <Paperclip className="h-5 w-5" />
        </Button>
        {open && matches.length > 0 && (
          <ul className="absolute bottom-full left-3 z-20 mb-1 w-64 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg" role="listbox" aria-label="Mention someone">
            {matches.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(p.name);
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${i === active ? "bg-primary/10" : "hover:bg-slate-50"}`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">{initials(p.name)}</span>
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Textarea
          ref={box}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setCaret(e.target.selectionStart ?? e.target.value.length);
            setDismissedAt(null);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
          onPaste={(e) => {
            // Pasting a screenshot attaches it
            const files = Array.from(e.clipboardData.files ?? []);
            if (files.length) {
              e.preventDefault();
              onAddFiles(files);
            }
          }}
          onKeyDown={(e) => {
            if (open && matches.length) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => (a + 1) % matches.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a - 1 + matches.length) % matches.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                pick(matches[active].name);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setDismissedAt(q!.start);
                return;
              }
            }
            if (e.key === "Escape" && replyTo) {
              onCancelReply();
              return;
            }
            // Enter sends; Shift+Enter starts a new line
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={people.length ? "Type a message — @ to mention someone" : "Type a message"}
          rows={1}
          maxLength={4000}
          className="max-h-40 min-h-[40px] resize-none"
          aria-label="Message"
        />
        <Button type="submit" size="icon" disabled={!canSend} aria-label="Send" title={uploading ? "Waiting for files to finish uploading" : undefined}>
          <SendHorizontal className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
