import { useMemo, useState } from "react";
import { AtSign, Globe, Lock, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { initials, listTime, type ChatSummary } from "@/lib/staff-chat-api";

/** The left-hand list: your chats, latest first, unread in bold with a count. */
export function ChatList({
  chats,
  loading,
  error,
  selectedId,
  onSelect,
}: {
  chats: ChatSummary[] | undefined;
  loading: boolean;
  error: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (chats ?? []).filter((c) => !s || (c.name ?? "").toLowerCase().includes(s));
  }, [chats, q]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-slate-100 p-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="h-9 pl-8" aria-label="Search chats" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-3 p-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="m-3 rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>
        ) : !shown.length ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            {q ? "No chats match that name." : "No chats yet. Start one with New message or New group."}
          </div>
        ) : (
          <ul>
            {shown.map((c) => {
              const active = c.id === selectedId;
              const unread = c.unread > 0;
              return (
                <li key={c.id}>
                  <button
                    onClick={() => onSelect(c.id)}
                    className={`flex w-full items-center gap-3 px-3 py-3 text-left transition ${active ? "bg-primary/10" : "hover:bg-slate-50"}`}
                  >
                    <ChatAvatar chat={c} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`truncate text-sm ${unread ? "font-semibold text-slate-900" : "font-medium text-slate-800"}`}>{c.name}</span>
                        {c.kind === "PRIVATE_GROUP" && <Lock className="h-3 w-3 shrink-0 text-slate-400" aria-label="Private group" />}
                        {c.kind === "PUBLIC_GROUP" && <Globe className="h-3 w-3 shrink-0 text-slate-400" aria-label="Public group" />}
                        {c.lastMessage && <span className="ml-auto shrink-0 text-xs text-slate-400">{listTime(c.lastMessage.at)}</span>}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className={`truncate text-xs ${unread ? "text-slate-700" : "text-slate-500"}`}>
                          {c.lastMessage ? `${c.kind !== "DM" || c.lastMessage.from === "You" ? `${c.lastMessage.from}: ` : ""}${c.lastMessage.text}` : "No messages yet"}
                        </span>
                        {c.mentioned && <AtSign className="ml-auto h-3.5 w-3.5 shrink-0 text-primary" aria-label="You were mentioned" />}
                        {unread && (
                          <span className={`${c.mentioned ? "" : "ml-auto"} shrink-0 rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-white`}>
                            {c.unread > 99 ? "99+" : c.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ChatAvatar({ chat, size = 40 }: { chat: Pick<ChatSummary, "kind" | "name">; size?: number }) {
  const group = chat.kind !== "DM";
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${group ? "bg-emerald-100 text-emerald-700" : "bg-primary/10 text-primary"}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {initials(chat.name)}
    </span>
  );
}
