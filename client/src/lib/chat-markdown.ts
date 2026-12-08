/**
 * A small Markdown parser for assistant answers: paragraphs, headings, numbered and bullet
 * lists, tables, and inline bold, italic, code and links. It returns plain data (no HTML), so
 * the renderer never injects markup and model text can't run scripts.
 */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: Inline[] }
  | { kind: "italic"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; href: string; internal: boolean; children: Inline[] };

export type Block =
  | { kind: "paragraph"; children: Inline[] }
  | { kind: "heading"; level: number; children: Inline[] }
  | { kind: "list"; ordered: boolean; start: number; items: Inline[][] }
  | { kind: "table"; header: Inline[][]; rows: Inline[][][] };

/** In-app links start with a single "/"; only http(s) and mailto are allowed for others. */
export function classifyHref(href: string): { href: string; internal: boolean } | null {
  const h = href.trim();
  if (h.startsWith("/") && !h.startsWith("//")) return { href: h, internal: true };
  if (/^(https?:|mailto:)/i.test(h)) return { href: h, internal: false };
  return null;
}

const INLINE = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_)/;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let rest = text;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push({ kind: "text", text: rest });
      break;
    }
    if (m.index > 0) out.push({ kind: "text", text: rest.slice(0, m.index) });
    if (m[2] !== undefined) out.push({ kind: "bold", children: parseInline(m[2]) });
    else if (m[3] !== undefined) out.push({ kind: "code", text: m[3] });
    else if (m[4] !== undefined) {
      const link = classifyHref(m[5]);
      out.push(link ? { kind: "link", ...link, children: parseInline(m[4]) } : { kind: "text", text: m[4] });
    } else out.push({ kind: "italic", children: parseInline(m[6] ?? m[7]) });
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => parseInline(c.trim()));

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "paragraph", children: parseInline(para.join(" ")) });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (!t) {
      flush();
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(t);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1].length, children: parseInline(heading[2]) });
      continue;
    }
    // Table: a | row followed by a |---| separator row
    if (t.startsWith("|") && /^\|?\s*:?-{2,}/.test(lines[i + 1]?.trim() ?? "")) {
      flush();
      const header = cells(t);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      i--;
      blocks.push({ kind: "table", header, rows });
      continue;
    }
    const item = /^(\d+)[.)]\s+(.*)$/.exec(t) ?? /^([-*•])\s+(.*)$/.exec(t);
    if (item) {
      flush();
      const ordered = /\d/.test(item[1]);
      const prev = blocks[blocks.length - 1];
      if (prev?.kind === "list" && prev.ordered === ordered) {
        prev.items.push(parseInline(item[2]));
      } else {
        blocks.push({ kind: "list", ordered, start: ordered ? Number(item[1]) : 1, items: [parseInline(item[2])] });
      }
      continue;
    }
    // A wrapped line continues the previous list item
    const prev = blocks[blocks.length - 1];
    if (!para.length && prev?.kind === "list" && /^\s+/.test(line) && lines[i - 1]?.trim()) {
      prev.items[prev.items.length - 1].push({ kind: "text", text: " " }, ...parseInline(t));
      continue;
    }
    para.push(t);
  }
  flush();
  return blocks;
}
