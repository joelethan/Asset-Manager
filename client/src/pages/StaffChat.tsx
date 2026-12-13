import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Compass, MessageSquarePlus, MessagesSquare, Users } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { ChatList } from "@/components/staff-chat/ChatList";
import { ChatThread } from "@/components/staff-chat/ChatThread";
import { BrowseGroupsDialog, NewGroupDialog, NewMessageDialog } from "@/components/staff-chat/StartChatDialogs";
import { Button } from "@/components/ui/button";
import { useTenant } from "@/context/TenantContext";
import { chatsEnabledFor } from "@/lib/features";
import { LIST_POLL_MS, staffChatApi } from "@/lib/staff-chat-api";

/** The open chat lives in the address (?c=<id>) so a refresh or a shared link keeps it open */
const chatFromUrl = () => new URLSearchParams(window.location.search).get("c");
function setChatInUrl(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("c", id);
  else url.searchParams.delete("c");
  window.history.replaceState(null, "", url.toString());
}

/** Staff chat, or a notice when the school has chats switched off (nothing is fetched then). */
export default function StaffChat() {
  const { selectedTenant } = useTenant();
  if (!chatsEnabledFor(selectedTenant)) {
    return (
      <AppLayout title="My Chats">
        <div className="rounded-md border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Chats are switched off for this school. A School Admin can turn them on in School profile.
        </div>
      </AppLayout>
    );
  }
  return <StaffChatInner />;
}

/** Staff chat: DMs and groups with other staff at the selected school. */
function StaffChatInner() {
  const { selectedTenant } = useTenant();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(chatFromUrl);
  const [dialog, setDialog] = useState<"dm" | "group" | "browse" | null>(null);

  const chats = useQuery({
    queryKey: ["staff-chat", "list", selectedTenant?.id],
    queryFn: staffChatApi.list,
    enabled: !!selectedTenant?.id,
    refetchInterval: LIST_POLL_MS,
  });

  // Another school: its chats are separate
  useEffect(() => {
    qc.removeQueries({ queryKey: ["staff-chat"], type: "inactive" });
  }, [selectedTenant?.id, qc]);

  const open = (id: string | null) => {
    setSelected(id);
    setChatInUrl(id);
  };

  return (
    <AppLayout title="Chat" description="Message other staff at your school, one to one or in groups." breadcrumbs={[{ label: "Chat" }]}>
      <div className="flex h-[calc(100vh-14rem)] min-h-[28rem] overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Chats */}
        <aside className={`${selected ? "hidden md:flex" : "flex"} w-full flex-col border-r border-slate-200 md:w-80 lg:w-96`}>
          <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
            <Button size="sm" onClick={() => setDialog("dm")}>
              <MessageSquarePlus className="mr-1.5 h-4 w-4" /> New message
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDialog("group")}>
              <Users className="mr-1.5 h-4 w-4" /> New group
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDialog("browse")} title="Public groups you can join">
              <Compass className="mr-1.5 h-4 w-4" /> Groups
            </Button>
          </div>
          <ChatList
            chats={chats.data}
            loading={chats.isLoading}
            error={chats.error ? (chats.error as Error).message : null}
            selectedId={selected}
            onSelect={open}
          />
        </aside>

        {/* Open chat */}
        <section className={`${selected ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
          {selected ? (
            <ChatThread chatId={selected} onBack={() => open(null)} onLeft={() => open(null)} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessagesSquare className="h-12 w-12 text-slate-300" />
              <p className="mt-4 font-semibold text-slate-900">Choose a chat</p>
              <p className="mt-1 max-w-sm text-sm text-slate-500">Pick one on the left, or start a new message or group. Only staff at this school can see your chats.</p>
            </div>
          )}
        </section>
      </div>

      <NewMessageDialog open={dialog === "dm"} onOpenChange={(o) => setDialog(o ? "dm" : null)} onOpened={open} />
      <NewGroupDialog open={dialog === "group"} onOpenChange={(o) => setDialog(o ? "group" : null)} onCreated={open} />
      <BrowseGroupsDialog open={dialog === "browse"} onOpenChange={(o) => setDialog(o ? "browse" : null)} onJoined={open} />
    </AppLayout>
  );
}
