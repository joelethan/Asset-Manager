/** Events the backend streams while answering (POST /assistant/conversations/:id/messages). */
export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "ticket"; number: number }
  | { type: "done"; messageId: string; userMessageId: string }
  | { type: "error"; message: string };

/**
 * Incremental Server-Sent Events parser: feed it chunks as they arrive, get back complete
 * events. Handles events split across chunks and \r\n line endings.
 */
export function createSseParser() {
  let buffer = "";
  return (chunk: string): ChatEvent[] => {
    buffer += chunk.replace(/\r\n/g, "\n");
    const events: ChatEvent[] = [];
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const raw = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const data = raw
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).replace(/^ /, ""))
        .join("\n");
      if (!data) continue;
      try {
        events.push(JSON.parse(data) as ChatEvent);
      } catch {
        // ignore a malformed event rather than break the whole answer
      }
    }
    return events;
  };
}

/** Reads a streaming response body and calls `onEvent` for each event. */
export async function readChatStream(res: Response, onEvent: (e: ChatEvent) => void) {
  if (!res.body) throw new Error("No response body");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const parse = createSseParser();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const e of parse(decoder.decode(value, { stream: true }))) onEvent(e);
  }
  for (const e of parse(decoder.decode() + "\n\n")) onEvent(e);
}

/**
 * Error text from a non-2xx JSON response. The backend's filter sends
 * { error: { message, errors? } }; plain Nest sends { message }.
 * Validation errors are listed instead of the generic "There were validation errors…".
 */
export async function errorMessage(res: Response, fallback: string) {
  const payload = await res.json().catch(() => ({}));
  const err = payload?.error;
  const list = (Array.isArray(err?.errors) ? err.errors : [])
    .map((e: unknown) => (typeof e === "string" ? e : (e as { message?: string })?.message))
    .filter((m: unknown): m is string => typeof m === "string" && !!m);
  if (list.length) return list.join(". ");
  const msg =
    (typeof err === "object" && err ? err.message : undefined) ??
    (Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message);
  return (typeof msg === "string" && msg) || fallback;
}
