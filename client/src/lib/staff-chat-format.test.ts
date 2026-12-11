import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dayLabel, initials, listTime, seenLabel } from "./staff-chat-format";
import { canAccessRoute } from "./roles";

const now = new Date(2026, 11, 9, 15, 0); // Wed 9 Dec 2026, 15:00

describe("staff chat labels", () => {
  it("list times: today's time, Yesterday, weekday, then date", () => {
    assert.equal(listTime(new Date(2026, 11, 9, 10, 42).toISOString(), now), "10:42");
    assert.equal(listTime(new Date(2026, 11, 8, 23, 0).toISOString(), now), "Yesterday");
    assert.equal(listTime(new Date(2026, 11, 7, 9, 0).toISOString(), now), "Mon");
    assert.equal(listTime(new Date(2026, 10, 20, 9, 0).toISOString(), now), "20 Nov");
  });

  it("day separators", () => {
    assert.equal(dayLabel(new Date(2026, 11, 9, 8).toISOString(), now), "Today");
    assert.equal(dayLabel(new Date(2026, 11, 8, 8).toISOString(), now), "Yesterday");
    assert.equal(dayLabel(new Date(2026, 11, 3, 8).toISOString(), now), "Thu 3 Dec 2026");
  });

  it("Seen in a DM, Seen by N in a group, nothing before anyone reads", () => {
    assert.equal(seenLabel("DM", ["u1"]), "Seen");
    assert.equal(seenLabel("PRIVATE_GROUP", ["u1", "u2", "u3"]), "Seen by 3");
    assert.equal(seenLabel("PUBLIC_GROUP", []), null);
  });

  it("initials", () => {
    assert.equal(initials("Brenda Nakato"), "BN");
    assert.equal(initials("P.5 teachers"), "PT");
    assert.equal(initials(""), "?");
  });

  it("Chat is for school staff, not Atom support", () => {
    for (const role of ["SCHOOL_ADMIN", "TEACHER", "BURSAR"]) assert.equal(canAccessRoute(role, "/chat"), true, role);
    assert.equal(canAccessRoute("SUPER_ADMIN", "/chat"), false);
  });
});

import { insertMention, mentionedIds, mentionQuery, splitMentions } from "./staff-chat-format";

describe("staff chat mentions", () => {
  const people = [
    { id: "ann", name: "Ann" },
    { id: "annlee", name: "Ann Lee" },
    { id: "brenda", name: "Brenda Nakato" },
  ];

  it("spots an @name being typed, not emails", () => {
    assert.deepEqual(mentionQuery("Hi @Bre", 7), { start: 3, query: "Bre" });
    assert.deepEqual(mentionQuery("@", 1), { start: 0, query: "" });
    assert.equal(mentionQuery("mail me at a@b.com", 18), null);
    assert.equal(mentionQuery("Hi @Bre and", 11), null);
  });

  it("inserts the full name and moves the caret after it", () => {
    assert.deepEqual(insertMention("Hi @Bre!", 3, 7, "Brenda Nakato"), { text: "Hi @Brenda Nakato !", caret: 18 });
  });

  it("finds who is mentioned, longest names first", () => {
    assert.deepEqual(mentionedIds("Thanks @Ann Lee and @Brenda Nakato", people).sort(), ["annlee", "brenda"]);
    assert.deepEqual(mentionedIds("Thanks @Ann, see you", people), ["ann"]);
    assert.deepEqual(mentionedIds("@Annette", people), []);
  });

  it("splits a message for highlighting", () => {
    assert.deepEqual(splitMentions("Hi @Brenda Nakato, ok?", people), [
      { text: "Hi " },
      { text: "@Brenda Nakato", mentionId: "brenda" },
      { text: ", ok?" },
    ]);
    assert.deepEqual(splitMentions("No tags", people), [{ text: "No tags" }]);
  });
});

import { chatFileKind, fileExtension, fileSize } from "./staff-chat-format";

describe("staff chat attachments", () => {
  const f = (name: string, type: string, size = 1000) => ({ name, type, size });
  it("photos and accepted documents", () => {
    assert.deepEqual(chatFileKind(f("a.jpg", "image/jpeg")), { kind: "image" });
    assert.deepEqual(chatFileKind(f("Report.PDF", "application/pdf")), { kind: "file" });
    assert.deepEqual(chatFileKind(f("marks.xlsx", "")), { kind: "file" });
  });
  it("refuses other types, empty and large files", () => {
    assert.ok("problem" in chatFileKind(f("setup.exe", "application/x-msdownload")));
    assert.ok("problem" in chatFileKind(f("a.jpg", "image/jpeg", 0)));
    assert.ok("problem" in chatFileKind(f("a.jpg", "image/jpeg", 11 * 1024 * 1024)));
  });
  it("sizes and extensions in words", () => {
    assert.equal(fileSize(500), "500 B");
    assert.equal(fileSize(840_000), "820 KB");
    assert.equal(fileSize(3_565_158), "3.4 MB");
    assert.equal(fileExtension("Term 1.docx"), "DOCX");
  });
});
