import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Clock, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/context/ProfileContext";
import { useToast } from "@/hooks/use-toast";
import { dayLabel, DETAIL_POLL_MS, OPEN_CHAT_POLL_MS, seenLabel, staffChatApi, type ChatMessage } from "@/lib/staff-chat-api";
import { uploadChatFile } from "@/lib/chat-upload";
import { chatFileKind, MAX_CHAT_ATTACHMENTS, mentionedIds } from "@/lib/staff-chat-format";
import type { ChatAttachment } from "@/lib/staff-chat-api";
import { Attachments } from "./Attachments";
import { ChatAvatar } from "./ChatList";
import { Composer, type ReplyTarget, type Upload } from "./Composer";
import { MessageBubble } from "./MessageBubble";
import { GroupInfoSheet } from "./GroupInfoSheet";

/** The open chat: messages (checked every few seconds), "Seen", and the box to type in. */
export function ChatThread({ chatId, onBack, onLeft }: { chatId: string; onBack: () => void; onLeft: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [infoOpen, setInfoOpen] = useState(false);
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  /** Files attached to the message being written, and the uploaded result of each */
  const [uploads, setUploads] = useState<Upload[]>([]);
  const uploaded = useRef(new Map<string, ChatAttachment>());
  const [dragging, setDragging] = useState(false);
  const { profile } = useProfile();
  const myId = profile?.id;
  /** Messages you've sent that aren't saved yet (shown at once, then replaced by the saved one) */
  const [pending, setPending] = useState<Pending[]>([]);
  /** Sends one after another, so messages keep the order you typed them in */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const lastSeenId = useRef<string | null>(null);

  // A different chat: start fresh
  useEffect(() => {
    setOlder([]);
    setHasOlder(null);
    setDraft("");
    setPending([]);
    setReplyTo(null);
    setUploads([]);
    uploaded.current.clear();
    stickToBottom.current = true;
    lastSeenId.current = null;
  }, [chatId]);

  const detail = useQuery({ queryKey: ["staff-chat", "detail", chatId], queryFn: () => staffChatApi.detail(chatId), refetchInterval: DETAIL_POLL_MS });
  // The latest page, every few seconds while the tab is visible: brings new messages and "Seen"
  const latest = useQuery({
    queryKey: ["staff-chat", "messages", chatId],
    queryFn: () => staffChatApi.messages(chatId),
    refetchInterval: OPEN_CHAT_POLL_MS,
  });

  /** People you can @mention: the chat's members, not you */
  const mentionable = useMemo(
    () => (detail.data?.members ?? []).filter((m) => m.id !== myId).map((m) => ({ id: m.id, name: m.name })),
    [detail.data, myId],
  );
  /** Everyone in the chat, for highlighting @mentions (including of you) */
  const everyone = useMemo(() => (detail.data?.members ?? []).map((m) => ({ id: m.id, name: m.name })), [detail.data]);

  const messages = useMemo(() => {
    const recent = latest.data?.messages ?? [];
    const ids = new Set(recent.map((m) => m.id));
    return [...older.filter((m) => !ids.has(m.id)), ...recent];
  }, [older, latest.data]);
  const canLoadOlder = hasOlder ?? latest.data?.hasOlder ?? false;

  // Mark read when something new arrives while you're looking
  const newestId = messages[messages.length - 1]?.id ?? null;
  useEffect(() => {
    if (!newestId || newestId === lastSeenId.current || document.visibilityState !== "visible") return;
    lastSeenId.current = newestId;
    staffChatApi
      .markRead(chatId)
      .then(() => {
        qc.invalidateQueries({ queryKey: ["staff-chat", "list"] });
        qc.invalidateQueries({ queryKey: ["staff-chat", "unread"] });
      })
      .catch(() => undefined);
  }, [newestId, chatId, qc]);

  // Stay at the bottom as messages arrive, unless you've scrolled up to read older ones
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length, chatId]);

  const loadOlder = async () => {
    const first = messages[0];
    if (!first || loadingOlder) return;
    const el = scroller.current;
    const before = el ? el.scrollHeight - el.scrollTop : 0;
    setLoadingOlder(true);
    try {
      const page = await staffChatApi.messages(chatId, first.id);
      setOlder((o) => [...page.messages, ...o]);
      setHasOlder(page.hasOlder);
      // Keep your place after older messages are added above
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - before;
      });
    } catch (e) {
      toast({ title: "Couldn't load older messages", description: (e as Error).message, variant: "destructive" });
    } finally {
      setLoadingOlder(false);
    }
  };

  /** Adds or takes away your reaction, then reloads so everyone's reactions are current */
  const react = async (messageId: string, emoji: string) => {
    try {
      await staffChatApi.react(messageId, emoji);
      await qc.refetchQueries({ queryKey: ["staff-chat", "messages", chatId] });
      // An older message (loaded with "Show older") isn't in the latest page: update it here
      const fresh = qc.getQueryData<{ messages: ChatMessage[] }>(["staff-chat", "messages", chatId]);
      if (!fresh?.messages.some((m) => m.id === messageId)) {
        setOlder((o) =>
          o.map((m) => {
            if (m.id !== messageId) return m;
            const had = m.reactions.find((r) => r.emoji === emoji);
            const mine = !!had?.mine;
            const others = m.reactions.filter((r) => r.emoji !== emoji);
            const count = (had?.count ?? 0) + (mine ? -1 : 1);
            const userIds = mine ? (had?.userIds ?? []).filter((id) => id !== myId) : [...(had?.userIds ?? []), myId ?? ""];
            return { ...m, reactions: count > 0 ? [...others, { emoji, count, userIds, mine: !mine }] : others };
          }),
        );
      }
    } catch (e) {
      toast({ title: "Couldn't add the reaction", description: (e as Error).message, variant: "destructive" });
    }
  };

  /** Scrolls to a message (the one a reply quotes) and flashes it */
  const jumpTo = (messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) {
      toast({ title: "That message is further back", description: "Use \"Show older messages\" to find it." });
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("animate-pulse");
    setTimeout(() => el.classList.remove("animate-pulse"), 1500);
  };

  /** Saves a message in the background; it's already showing in the chat as "Sending…" */
  const deliver = (p: Pending) => {
    setPending((list) => list.map((x) => (x.tempId === p.tempId ? { ...x, status: "sending", error: undefined } : x)));
    queue.current = queue.current.then(async () => {
      try {
        await staffChatApi.send(chatId, { body: p.body, replyToId: p.replyTo?.id, mentions: p.mentions, attachments: p.attachments });
        // Load the saved message from the server, then drop the temporary one
        await qc.refetchQueries({ queryKey: ["staff-chat", "messages", chatId] });
        setPending((list) => list.filter((x) => x.tempId !== p.tempId));
        qc.invalidateQueries({ queryKey: ["staff-chat", "list"] });
      } catch (e) {
        setPending((list) => list.map((x) => (x.tempId === p.tempId ? { ...x, status: "failed", error: (e as Error).message } : x)));
      }
    });
  };
  /** Starts uploading picked, pasted or dropped files (up to 5 a message) */
  const addFiles = (files: File[]) => {
    const room = MAX_CHAT_ATTACHMENTS - uploads.length;
    if (files.length > room) toast({ title: `Up to ${MAX_CHAT_ATTACHMENTS} files a message`, description: room > 0 ? `Only the first ${room} were added.` : "Send these first, then attach more." });
    for (const file of files.slice(0, Math.max(0, room))) {
      const check = chatFileKind(file);
      if ("problem" in check) {
        toast({ title: "Can't attach that", description: check.problem, variant: "destructive" });
        continue;
      }
      const id = `up-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const u: Upload = { id, name: file.name, kind: check.kind, progress: 0, status: "uploading", preview: check.kind === "image" ? URL.createObjectURL(file) : undefined };
      setUploads((list) => [...list, u]);
      uploadChatFile(chatId, check.kind, file, (progress) => setUploads((list) => list.map((x) => (x.id === id ? { ...x, progress } : x))))
        .then((a) => {
          uploaded.current.set(id, a);
          setUploads((list) => list.map((x) => (x.id === id ? { ...x, status: "done", progress: 100 } : x)));
        })
        .catch((e: Error) => setUploads((list) => list.map((x) => (x.id === id ? { ...x, status: "failed", error: e.message } : x))));
    }
  };
  const removeUpload = (id: string) => {
    setUploads((list) => {
      const u = list.find((x) => x.id === id);
      if (u?.preview) URL.revokeObjectURL(u.preview);
      return list.filter((x) => x.id !== id);
    });
    uploaded.current.delete(id);
  };

  const submit = () => {
    const body = draft.trim();
    const attachments = uploads.filter((u) => u.status === "done").map((u) => uploaded.current.get(u.id)!).filter(Boolean);
    if ((!body && !attachments.length) || uploads.some((u) => u.status === "uploading")) return;
    const p: Pending = {
      tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      body,
      createdAt: new Date().toISOString(),
      status: "sending",
      replyTo,
      mentions: mentionedIds(body, mentionable),
      attachments,
    };
    setDraft("");
    setReplyTo(null);
    uploads.forEach((u) => u.preview && URL.revokeObjectURL(u.preview));
    setUploads([]);
    uploaded.current.clear();
    stickToBottom.current = true;
    setPending((list) => [...list, p]);
    deliver(p);
  };

  // Left, removed, or a chat from another school (e.g. an old link)
  if (detail.error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
        <p className="font-semibold text-slate-900">This chat isn't available</p>
        <p className="mt-1 max-w-sm text-sm text-slate-500">{(detail.error as Error).message}. You may have left it, or it belongs to another school.</p>
        <Button variant="outline" className="mt-4" onClick={onBack}>
          Back to chats
        </Button>
      </div>
    );
  }

  const d = detail.data;
  const kind = d?.kind ?? "DM";
  const names = new Map((d?.members ?? []).map((m) => [m.id, m.name]));
  const lastMineId = [...messages].reverse().find((m) => m.mine)?.id;

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary/5 text-sm font-medium text-primary">
          Drop photos or files to attach them
        </div>
      )}
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-200 px-3 py-2.5">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack} aria-label="Back to chats">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        {d ? <ChatAvatar chat={d} size={36} /> : <Skeleton className="h-9 w-9 rounded-full" />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{d?.name ?? " "}</p>
          {d && d.kind !== "DM" && (
            <p className="truncate text-xs text-slate-500">
              {d.members.length} {d.members.length === 1 ? "member" : "members"} · {d.kind === "PUBLIC_GROUP" ? "Public group" : "Private group"}
            </p>
          )}
        </div>
        {d && d.kind !== "DM" && (
          <Button variant="ghost" size="icon" onClick={() => setInfoOpen(true)} aria-label="Group info">
            <Info className="h-5 w-5" />
          </Button>
        )}
      </div>

      {/* Messages */}
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto bg-slate-50/60 px-3 py-4 sm:px-6"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {latest.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
            <Skeleton className="h-10 w-3/5" />
          </div>
        ) : latest.error ? (
          <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{(latest.error as Error).message}</p>
        ) : !messages.length && !pending.length ? (
          <p className="py-16 text-center text-sm text-slate-500">No messages yet. Say hello 👋</p>
        ) : (
          <>
            {canLoadOlder && (
              <div className="mb-4 text-center">
                <Button variant="outline" size="sm" onClick={loadOlder} disabled={loadingOlder}>
                  {loadingOlder ? "Loading…" : "Show older messages"}
                </Button>
              </div>
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
              const sameSender = !newDay && prev?.senderId === m.senderId;
              const seen = m.id === lastMineId ? seenLabel(kind, m.seenBy) : null;
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className="my-4 text-center">
                      <span className="rounded-full bg-white px-3 py-1 text-xs text-slate-500 shadow-sm">{dayLabel(m.createdAt)}</span>
                    </div>
                  )}
                  <div className={sameSender ? "mt-1" : "mt-3"}>
                    <MessageBubble
                      m={m}
                      showSender={!m.mine && kind !== "DM" && !sameSender}
                      people={everyone}
                      myId={myId}
                      names={names}
                      seen={seen}
                      seenTitle={m.seenBy.map((id) => names.get(id) ?? "Someone").join(", ")}
                      onReply={() =>
                        setReplyTo({
                          id: m.id,
                          senderName: m.mine ? "yourself" : m.senderName,
                          text: m.body || (m.attachments.every((a) => a.kind === "image") ? "📷 Photo" : `📎 ${m.attachments[0]?.name ?? "File"}`),
                        })
                      }
                      onReact={(e) => react(m.id, e)}
                      onJumpTo={jumpTo}
                    />
                  </div>
                </Fragment>
              );
            })}
            {pending.map((p) => (
              <div key={p.tempId} className="mt-1 flex justify-end">
                <div className="flex max-w-[80%] flex-col items-end sm:max-w-[70%]">
                  <div className={`whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm text-white ${p.status === "failed" ? "bg-red-500" : "bg-primary/70"}`}>
                    {p.replyTo && (
                      <span className="mb-1.5 block rounded-lg border-l-4 border-white/60 bg-white/15 px-2 py-1 text-xs text-white/90">
                        <span className="block font-semibold">{p.replyTo.senderName}</span>
                        <span className="line-clamp-2">{p.replyTo.text}</span>
                      </span>
                    )}
                    {p.attachments.length > 0 && (
                      <span className={`block ${p.body ? "mb-1.5" : ""}`}>
                        <Attachments items={p.attachments} mine />
                      </span>
                    )}
                    {p.body}
                  </div>
                  {p.status === "sending" ? (
                    <span className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3" /> Sending…
                    </span>
                  ) : (
                    <span className="mt-0.5 flex items-center gap-2 px-1 text-[11px] text-red-600" title={p.error}>
                      <AlertCircle className="h-3 w-3" /> Not sent
                      <button type="button" className="font-medium underline" onClick={() => deliver(p)}>
                        Retry
                      </button>
                      <button type="button" className="text-slate-500 underline" onClick={() => setPending((list) => list.filter((x) => x.tempId !== p.tempId))}>
                        Remove
                      </button>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      <Composer
        chatId={chatId}
        draft={draft}
        setDraft={setDraft}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        people={kind === "DM" ? [] : mentionable}
        onSend={submit}
        uploads={uploads}
        onAddFiles={addFiles}
        onRemoveUpload={removeUpload}
      />

      {d && d.kind !== "DM" && <GroupInfoSheet open={infoOpen} onOpenChange={setInfoOpen} detail={d} onLeft={onLeft} />}
    </div>
  );
}

interface Pending {
  tempId: string;
  body: string;
  createdAt: string;
  status: "sending" | "failed";
  error?: string;
  replyTo: ReplyTarget | null;
  mentions: string[];
  attachments: ChatAttachment[];
}
