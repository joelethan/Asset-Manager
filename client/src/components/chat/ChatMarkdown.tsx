import { parseMarkdown, type Block, type Inline } from "@/lib/chat-markdown";
import { Fragment, useMemo } from "react";
import { Link } from "wouter";

function InlineNodes({ nodes, onNavigate }: { nodes: Inline[]; onNavigate?: () => void }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.kind) {
          case "text":
            return <Fragment key={i}>{n.text}</Fragment>;
          case "bold":
            return (
              <strong key={i} className="font-semibold">
                <InlineNodes nodes={n.children} onNavigate={onNavigate} />
              </strong>
            );
          case "italic":
            return (
              <em key={i}>
                <InlineNodes nodes={n.children} onNavigate={onNavigate} />
              </em>
            );
          case "code":
            return (
              <code key={i} className="rounded bg-slate-100 px-1 py-0.5 text-[0.85em]">
                {n.text}
              </code>
            );
          case "link":
            return n.internal ? (
              <Link key={i} href={n.href} onClick={onNavigate} className="font-medium text-primary underline underline-offset-2">
                <InlineNodes nodes={n.children} />
              </Link>
            ) : (
              <a key={i} href={n.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                <InlineNodes nodes={n.children} />
              </a>
            );
        }
      })}
    </>
  );
}

function BlockNode({ block, onNavigate }: { block: Block; onNavigate?: () => void }) {
  switch (block.kind) {
    case "paragraph":
      return (
        <p>
          <InlineNodes nodes={block.children} onNavigate={onNavigate} />
        </p>
      );
    case "heading":
      return (
        <p className="font-semibold text-slate-900">
          <InlineNodes nodes={block.children} onNavigate={onNavigate} />
        </p>
      );
    case "list": {
      const items = block.items.map((item, i) => (
        <li key={i}>
          <InlineNodes nodes={item} onNavigate={onNavigate} />
        </li>
      ));
      return block.ordered ? (
        <ol start={block.start} className="list-decimal space-y-1 pl-5">
          {items}
        </ol>
      ) : (
        <ul className="list-disc space-y-1 pl-5">{items}</ul>
      );
    }
    case "table":
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {block.header.map((c, i) => (
                  <th key={i} className="border-b border-slate-200 px-2 py-1 text-left font-semibold">
                    <InlineNodes nodes={c} onNavigate={onNavigate} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((c, i) => (
                    <td key={i} className="border-b border-slate-100 px-2 py-1">
                      <InlineNodes nodes={c} onNavigate={onNavigate} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

/** Renders an assistant answer. In-app links navigate without reloading. */
export function ChatMarkdown({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className="space-y-2">
      {blocks.map((b, i) => (
        <BlockNode key={i} block={b} onNavigate={onNavigate} />
      ))}
    </div>
  );
}
