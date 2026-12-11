# Staff Chat Implementation Plan

> **Progress: 100%** · 16 of 16 tasks done · auto-updated by `npm run plans:progress`

## Progress tracker
_Started 2026-12-09. Tick items here as work lands._

### Phase 1: Backend core
- [x] 1. Tables: chats (DM / private group / public group), members, messages, reactions (`chat_mgt` schema)
  - _Done 2026-12-09: migration `20261209120000_staff_chat` (creates only; applied to the test DB, not production yet)._
- [x] 2. Direct messages: one chat per pair of staff in a school, opened or reused
  - _Done: `POST /chats/dm`; reused whoever opens it; both people must be staff at the school._
- [x] 3. Groups: anyone creates; public groups listed for all staff to join; private groups by invite; owners add/remove people and rename; anyone can leave
  - _Done: `POST /chats/groups`, `GET /chats/public-groups`, join / leave / members / `PATCH`. The longest-standing member becomes owner when the last owner leaves._
- [x] 4. Messages: send, page back through history, fetch new ones since the last check (polling)
  - _Done: `GET/POST /chats/:id/messages` (50 a page, `?before=` for older). Replies, mentions and reactions are in the backend already (UI in Phase 3)._
- [x] 5. Read state: mark a chat read; unread counts per chat and in total; "Seen by" per message
  - _Done: `POST /chats/:id/read`, `GET /chats/unread`, unread + @mentioned per chat, `seenBy` per message._
- [x] 6. Rules tests: only staff of the same school; only members read or post; private groups invisible to non-members
  - _Done: `chat.logic.spec.ts` + an end-to-end check on the test DB (other staff can't read DMs or private groups, outsiders refused, public groups need joining). Message text, reactions and read points are kept out of the audit trail._

### Phase 2: Chat page
- [x] 7. Chat page: list of chats (unread first, latest message), the open chat, "New message" and "New group"
  - _Done 2026-12-09: `/chat` (`pages/StaffChat.tsx`, `components/staff-chat/*`). Search chats; the open chat is kept in the address (`?c=`); on phones the list and the chat take turns._
- [x] 8. Live updates by polling: open chat every 4 s, list and menu badge every 30 s; paused when the tab is hidden
  - _Done: React Query polling, which already pauses while the tab is hidden. Marks the chat read when a new message arrives while you're looking; stays at the bottom unless you've scrolled up._
- [x] 9. Unread badge on the menu; "Seen" under your last message (DMs) / "Seen by 3" (groups)
  - _Done: badge on the Chat menu item (both menus). "Seen by" names show on hover. Chat is for School Admins, Bursars and Teachers (not support)._
- [x] 10. Browse public groups and join; group info: members, add/remove, rename, leave
  - _Done: "Groups" button lists public groups to join; group info sheet: rename, description, private/public switch, add/remove (owners), leave with a confirm._

### Phase 3: Replies, mentions, reactions
- [x] 11. Reply to a message (quoted above yours)
  - _Done 2026-12-10: Reply button on each message; "Replying to …" bar above the box (Esc or × cancels); the quote in the message jumps to the original._
- [x] 12. @mentions with a picker; mentioned chats highlighted in the list
  - _Done: typing @ lists the chat's members (↑/↓, Enter/Tab, Esc); mentions highlighted in messages (yours in amber); the chat list shows @ for unread mentions. Not offered in DMs._
- [x] 13. Emoji reactions (a small fixed set), with who reacted
  - _Done: React button with 👍 ❤️ 😂 😮 🙏 ✅; chips under the message with counts, names on hover, click to add/remove yours._

### Phase 4: Photos and files
- [x] 14. Photos in messages (Cloudinary, school folder, resized)
  - _Done 2026-12-10: `POST /chats/:id/upload-ticket` signs an upload into `atom/schools/<school>/chat/<chat>/`; photos resized to 1600px on upload; checked against the chat's folder when the message is sent. Paperclip, paste a screenshot, or drag and drop; up to 5 a message._
- [x] 15. Documents (PDF, Word, Excel) up to 10 MB, downloaded by link
  - _Done: PDF, Word, Excel, PowerPoint, CSV, text; stored as raw files. **Needs "Allow delivery of PDF and ZIP files" on in Cloudinary (Settings → Security)**: tested 2026-12-10, PDFs upload but download is refused (401) until it's on._
- [x] 16. Photos shown as thumbnails, open full size; files show name and size
  - _Done: one photo shown large, several in a 2-column grid (small optimised copies; click opens full size); files as cards with name, type, size and download. Photo-only messages read "📷 Photo" in the list and in reply quotes._

### Later (not counted)
- [~] Groups made automatically (All staff, per class) and an admins-only announcements channel
- [~] Edit / delete your own message within 15 minutes; admins remove messages
- [~] Search in a chat; mute a chat; email when messages stay unread for a day
- [~] Instant delivery with a live service (Pusher / Ably) instead of polling

## Decisions (2026-12-09)
- **Who:** staff of one school (School Admins, Bursars, Teachers) chat with each other. Chats belong to the selected school; someone at two schools sees each school's chats separately. Atom support and parents are not included.
- **Live updates:** polling, no extra service (the backend runs on Vercel, which can't hold live connections).
- **Groups:** anyone can create one. Public = listed for all staff at the school to join. Private = invite only, and invisible to others.
- **First version:** unread counts and read receipts, replies / mentions / reactions, photos and files.

## Rules
- Every request checks the person is staff at the chat's school, and a member of the chat (public groups: listing and joining only, until they join).
- Message text is not copied into the audit trail. Creating, renaming a group and member changes are.
- A person removed from a school loses access to its chats; their old messages stay, with their name.
- Someone who leaves a group stops seeing new messages; history before they left stays visible to the others.
