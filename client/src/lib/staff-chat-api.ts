import { apiClient } from "@/lib/api";
import { errorMessage } from "@/lib/chat-stream";

/** Staff chat: DMs, private and public groups in the selected school. */

export type ChatKind = "DM" | "PRIVATE_GROUP" | "PUBLIC_GROUP";

export interface ChatSummary {
  id: string;
  kind: ChatKind;
  name: string | null;
  otherUserId: string | null;
  memberCount: number;
  myRole: "OWNER" | "MEMBER";
  unread: number;
  mentioned: boolean;
  lastMessage: { at: string; from: string; text: string } | null;
  sortAt: string;
}

export interface ChatPerson {
  id: string;
  name: string;
  role: string;
}

export interface ChatDetail {
  id: string;
  kind: ChatKind;
  name: string | null;
  description: string | null;
  myRole: "OWNER" | "MEMBER";
  canRename: boolean;
  canAdd: boolean;
  canRemove: boolean;
  canLeave: boolean;
  members: { id: string; name: string; role: "OWNER" | "MEMBER"; lastReadAt: string | null }[];
}

export interface ChatAttachment {
  url: string;
  name: string;
  size: number;
  kind: "image" | "file";
  width?: number;
  height?: number;
}

export interface ChatReaction {
  emoji: string;
  count: number;
  userIds: string[];
  mine: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  mine: boolean;
  body: string;
  deleted: boolean;
  attachments: ChatAttachment[];
  mentions: string[];
  createdAt: string;
  editedAt: string | null;
  replyTo: { id: string; senderName: string; text: string } | null;
  reactions: ChatReaction[];
  seenBy: string[];
}

export interface PublicGroup {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
}

async function json<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) throw new Error(await errorMessage(res, fallback));
  const body = await res.json();
  return (body?.data ?? body) as T;
}

const send = (method: string, endpoint: string, body?: unknown) =>
  apiClient.request(endpoint, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });

export const staffChatApi = {
  list: async () => json<ChatSummary[]>(await apiClient.get("/chats"), "Couldn't load your chats."),
  unread: async () => json<{ total: number; chats: number }>(await apiClient.get("/chats/unread"), "Couldn't load unread messages."),
  people: async () => json<ChatPerson[]>(await apiClient.get("/chats/people"), "Couldn't load staff."),
  publicGroups: async () => json<PublicGroup[]>(await apiClient.get("/chats/public-groups"), "Couldn't load groups."),
  detail: async (chatId: string) => json<ChatDetail>(await apiClient.get(`/chats/${chatId}`), "Couldn't load this chat."),
  messages: async (chatId: string, before?: string) =>
    json<{ hasOlder: boolean; messages: ChatMessage[] }>(
      await apiClient.get(`/chats/${chatId}/messages${before ? `?before=${encodeURIComponent(before)}` : ""}`),
      "Couldn't load messages.",
    ),
  openDm: async (userId: string) => json<{ id: string }>(await send("POST", "/chats/dm", { userId }), "Couldn't open the chat."),
  createGroup: async (input: { name: string; description?: string; isPublic: boolean; memberIds: string[] }) =>
    json<{ id: string }>(await send("POST", "/chats/groups", input), "Couldn't create the group."),
  updateGroup: async (chatId: string, input: { name?: string; description?: string; isPublic?: boolean }) =>
    json<{ id: string }>(await send("PATCH", `/chats/${chatId}`, input), "Couldn't save the group."),
  join: async (chatId: string) => json<{ id: string }>(await send("POST", `/chats/${chatId}/join`), "Couldn't join the group."),
  leave: async (chatId: string) => json<unknown>(await send("POST", `/chats/${chatId}/leave`), "Couldn't leave the group."),
  addMembers: async (chatId: string, userIds: string[]) =>
    json<{ added: number }>(await send("POST", `/chats/${chatId}/members`, { userIds }), "Couldn't add people."),
  removeMember: async (chatId: string, userId: string) =>
    json<unknown>(await send("DELETE", `/chats/${chatId}/members/${userId}`), "Couldn't remove them."),
  send: async (chatId: string, input: { body: string; replyToId?: string; mentions?: string[]; attachments?: ChatAttachment[] }) =>
    json<{ id: string; createdAt: string }>(await send("POST", `/chats/${chatId}/messages`, input), "Couldn't send the message."),
  markRead: async (chatId: string) => json<unknown>(await send("POST", `/chats/${chatId}/read`), "Couldn't mark as read."),
  react: async (messageId: string, emoji: string) =>
    json<{ reacted: boolean }>(await send("POST", `/chats/messages/${messageId}/reactions`, { emoji }), "Couldn't add the reaction."),
};

/** Polling intervals (paused while the tab is hidden; your own actions refresh at once) */
export const OPEN_CHAT_POLL_MS = 2_000;
export const LIST_POLL_MS = 10_000;
/** Group name and members change rarely */
export const DETAIL_POLL_MS = 30_000;

export { dayLabel, initials, listTime, seenLabel } from "./staff-chat-format";
