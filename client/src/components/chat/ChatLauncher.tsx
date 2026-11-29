import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentRole, useTenant } from "@/context/TenantContext";
import { assistantApi } from "@/lib/api";
import { errorMessage, readChatStream } from "@/lib/chat-stream";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  History,
  LifeBuoy,
  Loader2,
  MessageCircleQuestion,
  Plus,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { ChatMarkdown } from "./ChatMarkdown";

/** Roles that can use Ask Atom (the backend checks too). */
const CHAT_ROLES = ["SCHOOL_ADMIN", "TEACHER", "BURSAR"];
const MAX_CHARS = 1000;

const STARTERS: Record<string, string[]> = {
  SCHOOL_ADMIN: ["How do I add a student?", "How do I add a teacher or bursar?", "How do I set up terms for the year?"],
  TEACHER: ["How do I enter marks?", "How do I generate report cards?", "How do I see a class's results?"],
  BURSAR: ["How do I record a payment?", "How do I generate invoices?", "Where do I see who owes fees?"],
};

interface ChatMessage {
  id?: string;
  role: "USER" | "ASSISTANT";
  content: string;
  ticketNumber?: number;
  helpful?: boolean | null;
  streaming?: boolean;
  failed?: boolean;
}
interface Conversation {
  id: string;
  title: string | null;
  updated_at: string;
}

export function ChatLauncher() {
  const role = useCurrentRole();
  const { selectedTenant } = useTenant();
  const [open, setOpen] = useState(false);
  if (!role || !CHAT_ROLES.includes(role) || !selectedTenant) return null;

  return (
    <>
      {open && <ChatPanel key={selectedTenant.id} role={role} onClose={() => setOpen(false)} />}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-medium text-white shadow-lg hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary/40 print:hidden"
        >
          <MessageCircleQuestion className="h-5 w-5" />
          Ask Atom
        </button>
      )}
    </>
  );
}

function ChatPanel({ role, onClose }: { role: string; onClose: () => void }) {
  const [location] = useLocation();
  const [view, setView] = useState<"chat" | "history">("chat");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, view]);

  const patchLast = (fn: (m: ChatMessage) => ChatMessage) =>
    setMessages((ms) => (ms.length ? [...ms.slice(0, -1), fn(ms[ms.length - 1])] : ms));

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setNotice(null);
    setBusy(true);
    setInput("");
    setMessages((ms) => [...ms, { role: "USER", content: question }, { role: "ASSISTANT", content: "", streaming: true }]);
    try {
      let id = conversationId;
      if (!id) {
        const res = await assistantApi.startConversation();
        if (!res.ok) throw new Error(await errorMessage(res, "Couldn't start a chat."));
        id = (await res.json()).id as string;
        setConversationId(id);
      }
      abort.current = new AbortController();
      const res = await assistantApi.ask(id, question, location, abort.current.signal);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't send your question."));
      await readChatStream(res, (e) => {
        if (e.type === "text") patchLast((m) => ({ ...m, content: m.content + e.text }));
        else if (e.type === "ticket") patchLast((m) => ({ ...m, ticketNumber: e.number }));
        else if (e.type === "done") {
          patchLast((m) => ({ ...m, id: e.messageId, streaming: false }));
          setMessages((ms) => ms.map((m, i) => (i === ms.length - 2 ? { ...m, id: e.userMessageId } : m)));
        } else if (e.type === "error") patchLast((m) => ({ ...m, content: m.content || e.message, failed: true }));
      });
      patchLast((m) => ({ ...m, streaming: false }));
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      // Drop the empty answer bubble and show why
      setMessages((ms) => (ms[ms.length - 1]?.content ? ms.map((m) => ({ ...m, streaming: false })) : ms.slice(0, -1)));
      setNotice(msg);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  const newChat = () => {
    abort.current?.abort();
    setConversationId(null);
    setMessages([]);
    setNotice(null);
    setView("chat");
  };

  const openHistory = async () => {
    setView("history");
    setLoadingHistory(true);
    try {
      const res = await assistantApi.conversations();
      setConversations(res.ok ? await res.json() : []);
    } finally {
      setLoadingHistory(false);
    }
  };

  const openConversation = async (id: string) => {
    setLoadingHistory(true);
    try {
      const res = await assistantApi.messages(id);
      if (!res.ok) throw new Error(await errorMessage(res, "Couldn't open that chat."));
      const rows: { id: string; role: "USER" | "ASSISTANT"; content: string; feedback: { helpful: boolean } | null }[] =
        await res.json();
      setMessages(rows.map((r) => ({ id: r.id, role: r.role, content: r.content, helpful: r.feedback?.helpful ?? null })));
      setConversationId(id);
      setView("chat");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Couldn't open that chat.");
    } finally {
      setLoadingHistory(false);
    }
  };

  const rate = async (index: number, helpful: boolean) => {
    const m = messages[index];
    if (!m.id) return;
    setMessages((ms) => ms.map((x, i) => (i === index ? { ...x, helpful } : x)));
    const res = await assistantApi.feedback(m.id, helpful).catch(() => null);
    if (!res?.ok) setMessages((ms) => ms.map((x, i) => (i === index ? { ...x, helpful: m.helpful } : x)));
  };

  return (
    <div
      role="dialog"
      aria-label="Ask Atom"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[85vh] flex-col border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:max-h-[calc(100vh-2.5rem)] sm:w-[400px] sm:rounded-xl print:hidden"
    >
      <div className="flex items-center gap-1 border-b border-slate-200 px-3 py-2">
        {view === "history" ? (
          <Button variant="ghost" size="icon" onClick={() => setView("chat")} aria-label="Back to chat">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        ) : (
          <MessageCircleQuestion className="mx-2 h-5 w-5 text-primary" />
        )}
        <div className="flex-1">
          <p className="text-sm font-semibold text-slate-900">{view === "history" ? "Past chats" : "Ask Atom"}</p>
          {view === "chat" && <p className="text-xs text-slate-500">Help with using Atom</p>}
        </div>
        <Button variant="ghost" size="icon" onClick={openHistory} aria-label="Past chats" title="Past chats" disabled={busy}>
          <History className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={newChat} aria-label="New chat" title="New chat" disabled={busy}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {view === "history" ? (
        <div className="flex-1 overflow-y-auto p-2">
          {loadingHistory && !conversations ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
              ))}
            </div>
          ) : conversations?.length ? (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => openConversation(c.id)}
                className={cn(
                  "w-full rounded-md px-3 py-2 text-left hover:bg-slate-50",
                  c.id === conversationId && "bg-slate-50",
                )}
              >
                <p className="truncate text-sm text-slate-900">{c.title || "New chat"}</p>
                <p className="text-xs text-slate-500">{new Date(c.updated_at).toLocaleString()}</p>
              </button>
            ))
          ) : (
            <p className="p-4 text-center text-sm text-slate-500">No past chats yet. Chats are kept for 12 months.</p>
          )}
        </div>
      ) : (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
          {messages.length === 0 && (
            <div className="space-y-3 pt-2">
              <p className="text-slate-600">
                Hi! Ask me how to do something in Atom. If I can't help, I'll pass your question to our support team.
              </p>
              <div className="flex flex-col gap-2">
                {(STARTERS[role] ?? STARTERS.SCHOOL_ADMIN).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-left text-slate-700 hover:border-primary/40 hover:bg-primary/5"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === "USER" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-white">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="space-y-2">
                <div
                  className={cn(
                    "max-w-[95%] rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 text-slate-800",
                    m.failed && "bg-red-50 text-red-700",
                  )}
                >
                  {m.content ? (
                    <ChatMarkdown text={m.content} />
                  ) : (
                    <span className="flex items-center gap-1 text-slate-500" aria-label="Atom is typing">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:300ms]" />
                    </span>
                  )}
                </div>
                {m.ticketNumber && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">
                    <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-medium">Ticket #{m.ticketNumber} shared with support</p>
                      <Link href={`/support`} className="text-xs underline">
                        View my tickets
                      </Link>
                    </div>
                  </div>
                )}
                {m.id && !m.streaming && !m.failed && (
                  <div className="flex items-center gap-1 text-slate-400">
                    <button
                      type="button"
                      onClick={() => rate(i, true)}
                      aria-label="Helpful"
                      className={cn("rounded p-1 hover:bg-slate-100", m.helpful === true && "text-emerald-600")}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => rate(i, false)}
                      aria-label="Not helpful"
                      className={cn("rounded p-1 hover:bg-slate-100", m.helpful === false && "text-red-600")}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ),
          )}
          {notice && <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-800">{notice}</p>}
          <div ref={bottom} />
        </div>
      )}

      {view === "chat" && (
        <form onSubmit={submit} className="border-t border-slate-200 p-3">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, MAX_CHARS))}
              onKeyDown={onKey}
              placeholder="Ask a question…"
              rows={2}
              className="min-h-0 resize-none text-sm"
              disabled={busy}
              autoFocus
            />
            <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            AI answers can be wrong. Don't share passwords.
            {input.length > MAX_CHARS - 100 && ` ${input.length}/${MAX_CHARS}`}
          </p>
        </form>
      )}
    </div>
  );
}
