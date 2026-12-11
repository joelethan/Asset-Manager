import { useState } from "react";
import { CornerUpLeft, SmilePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { REACTIONS, splitMentions } from "@/lib/staff-chat-format";
import type { ChatMessage } from "@/lib/staff-chat-api";
import { Attachments } from "./Attachments";

/**
 * One message: who sent it (groups), the message it replies to, the text with @mentions
 * highlighted, the time, reaction chips, and Reply / React buttons on hover (always shown on touch).
 */
export function MessageBubble({
  m,
  showSender,
  people,
  myId,
  names,
  seen,
  seenTitle,
  onReply,
  onReact,
  onJumpTo,
}: {
  m: ChatMessage;
  showSender: boolean;
  people: { id: string; name: string }[];
  myId: string | undefined;
  names: Map<string, string>;
  seen: string | null;
  seenTitle: string;
  onReply: () => void;
  onReact: (emoji: string) => void;
  onJumpTo: (messageId: string) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const actions = !m.deleted && (
    <div className={`flex shrink-0 items-center gap-0.5 self-center opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 ${pickerOpen ? "opacity-100" : ""}`}>
      <button type="button" onClick={onReply} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700" aria-label="Reply" title="Reply">
        <CornerUpLeft className="h-4 w-4" />
      </button>
      <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
        <PopoverTrigger asChild>
          <button type="button" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700" aria-label="React" title="React">
            <SmilePlus className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="top" className="flex w-auto gap-1 rounded-full p-1.5">
          {REACTIONS.map((e) => {
            const mine = m.reactions.some((r) => r.emoji === e && r.mine);
            return (
              <button
                key={e}
                type="button"
                onClick={() => {
                  onReact(e);
                  setPickerOpen(false);
                }}
                className={`rounded-full px-1.5 py-0.5 text-xl transition hover:scale-125 ${mine ? "bg-primary/10" : ""}`}
                aria-label={`React ${e}`}
              >
                {e}
              </button>
            );
          })}
        </PopoverContent>
      </Popover>
    </div>
  );

  return (
    <div id={`msg-${m.id}`} className={`group flex items-end gap-1 ${m.mine ? "justify-end" : "justify-start"}`}>
      {m.mine && actions}
      <div className={`flex max-w-[80%] flex-col sm:max-w-[70%] ${m.mine ? "items-end" : "items-start"}`}>
        {showSender && <span className="mb-0.5 px-1 text-xs font-medium text-slate-600">{m.senderName}</span>}
        <div
          className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm ${
            m.deleted ? "border border-slate-200 bg-white italic text-slate-400" : m.mine ? "bg-primary text-white" : "bg-white text-slate-900 shadow-sm"
          }`}
        >
          {m.replyTo && (
            <button
              type="button"
              onClick={() => onJumpTo(m.replyTo!.id)}
              className={`mb-1.5 block w-full rounded-lg border-l-4 px-2 py-1 text-left text-xs ${m.mine ? "border-white/60 bg-white/15 text-white/90" : "border-primary/50 bg-slate-100 text-slate-600"}`}
            >
              <span className="block font-semibold">{m.replyTo.senderName}</span>
              <span className="line-clamp-2">{m.replyTo.text}</span>
            </button>
          )}
          {!m.deleted && m.attachments.length > 0 && (
            <div className={m.body ? "mb-1.5" : ""}>
              <Attachments items={m.attachments} mine={m.mine} />
            </div>
          )}
          {m.deleted
            ? "Message deleted"
            : splitMentions(m.body, people).map((part, i) =>
                part.mentionId ? (
                  <span
                    key={i}
                    className={`rounded px-0.5 font-semibold ${part.mentionId === myId ? (m.mine ? "bg-white/25" : "bg-amber-100 text-amber-900") : m.mine ? "underline decoration-white/50" : "text-primary"}`}
                  >
                    {part.text}
                  </span>
                ) : (
                  <span key={i}>{part.text}</span>
                ),
              )}
          <span className={`ml-2 inline-block align-bottom text-[10px] ${m.mine ? "text-white/70" : "text-slate-400"}`}>
            {new Date(m.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
        {m.reactions.length > 0 && (
          <div className={`-mt-1.5 flex flex-wrap gap-1 px-2 ${m.mine ? "justify-end" : ""}`}>
            {m.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => onReact(r.emoji)}
                title={r.userIds.map((id) => (id === myId ? "You" : names.get(id) ?? "Someone")).join(", ")}
                className={`flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-xs shadow-sm ${r.mine ? "border-primary/40 bg-primary/10 text-primary" : "border-slate-200 bg-white text-slate-600"}`}
              >
                <span>{r.emoji}</span>
                {r.count > 1 && <span className="font-medium">{r.count}</span>}
              </button>
            ))}
          </div>
        )}
        {seen && (
          <span className="mt-0.5 px-1 text-[11px] text-slate-500" title={seenTitle}>
            {seen}
          </span>
        )}
      </div>
      {!m.mine && actions}
    </div>
  );
}
