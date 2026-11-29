import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyHref, parseInline, parseMarkdown } from "./chat-markdown";
import { createSseParser } from "./chat-stream";

describe("createSseParser", () => {
  it("returns complete events and keeps partial ones for the next chunk", () => {
    const parse = createSseParser();
    assert.deepEqual(parse('data: {"type":"text","text":"Hel'), []);
    assert.deepEqual(parse('lo"}\n\ndata: {"type":"ticket","number":7}\r\n\r\n'), [
      { type: "text", text: "Hello" },
      { type: "ticket", number: 7 },
    ]);
  });
  it("skips malformed events", () => {
    assert.deepEqual(createSseParser()("data: nope\n\n"), []);
  });
});

describe("chat markdown", () => {
  it("only allows in-app, http(s) and mailto links", () => {
    assert.deepEqual(classifyHref("/students"), { href: "/students", internal: true });
    assert.equal(classifyHref("javascript:alert(1)"), null);
    assert.equal(classifyHref("//evil.com"), null);
    assert.deepEqual(parseInline("[x](javascript:void)"), [{ kind: "text", text: "x" }]);
  });

  it("parses inline formatting", () => {
    assert.deepEqual(parseInline("Go to **Students** then [open](/students)"), [
      { kind: "text", text: "Go to " },
      { kind: "bold", children: [{ kind: "text", text: "Students" }] },
      { kind: "text", text: " then " },
      { kind: "link", href: "/students", internal: true, children: [{ kind: "text", text: "open" }] },
    ]);
  });

  it("parses numbered steps, bullets and tables", () => {
    const blocks = parseMarkdown("Steps:\n1. One\n2. Two\n\n- a\n- b\n\n| Name | Mark |\n|---|---|\n| Ann | 80 |");
    assert.equal(blocks[0].kind, "paragraph");
    assert.deepEqual(
      blocks.map((b) => b.kind),
      ["paragraph", "list", "list", "table"],
    );
    const ol = blocks[1] as Extract<(typeof blocks)[number], { kind: "list" }>;
    assert.equal(ol.ordered, true);
    assert.equal(ol.items.length, 2);
    const table = blocks[3] as Extract<(typeof blocks)[number], { kind: "table" }>;
    assert.equal(table.rows.length, 1);
  });
});
