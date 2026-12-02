import { createHash } from 'node:crypto';

const object = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Annotate a read projection only; SDK messages and persisted source envelopes stay intact. */
export function presentContextMessages<Message extends { role: string; content?: unknown }>(messages: readonly Message[], entries: readonly unknown[], sessionId?: string): (Message & { originalUserText?: string; userQuoteEligible?: boolean; nativeEntryId?: string; nativeSessionId?: string; nativeRequestId?: string })[] {
  const questions = new Map<string, { text: string; userQuoteEligible: boolean }>();
  const replies = new Map<string, string[]>();
  // A read-only projection of existing Host run boundaries. SDK validation can reject a tool
  // before its implementation runs, so the tool's own payload cannot always supply identity.
  // Never infer it from message position alone, a timestamp, or an error's free text.
  const requests = new Map<string, string>();
  const occurrences = new Map<string, number>();
  let requestId: string | undefined;
  const calls = new Map<string, string | null>();
  for (const entry of entries) {
    if (object(entry) && entry.type === 'message' && object(entry.message)) {
      const key = JSON.stringify(entry.message);
      occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
    }
    if (object(entry) && entry.type === 'custom' && entry.customType === 'optracall.run' && object(entry.data)) {
      calls.clear();
      requestId = sessionId && entry.data.phase === 'started' && entry.data.sessionId === sessionId
        && typeof entry.data.requestId === 'string' && entry.data.requestId.trim()
        ? entry.data.requestId : undefined;
    }
    if (requestId && object(entry) && entry.type === 'message' && object(entry.message)) {
      const message = entry.message;
      if (message.role === 'assistant') {
        requests.set(JSON.stringify(message), requestId);
        if (Array.isArray(message.content)) for (const part of message.content) {
          if (object(part) && part.type === 'toolCall' && typeof part.id === 'string' && part.id
            && typeof part.name === 'string' && part.name) calls.set(part.id, calls.has(part.id) ? null : part.name);
        }
      } else if (message.role === 'toolResult' && typeof message.toolCallId === 'string') {
        if (calls.has(message.toolCallId) && typeof message.toolName === 'string' && calls.get(message.toolCallId) === message.toolName) requests.set(JSON.stringify(message), requestId);
        calls.delete(message.toolCallId);
      }
    }
    if (sessionId && object(entry) && entry.type === 'message' && typeof entry.id === 'string' && object(entry.message) && entry.message.role === 'assistant') {
      const key = JSON.stringify(entry.message), ids = replies.get(key) ?? [];
      ids.push(entry.id); replies.set(key, ids);
    }
    if (!object(entry) || entry.type !== 'custom' || entry.customType !== 'optracall.run' || !object(entry.data)) continue;
    const context = entry.data.providedContext;
    if (!object(context) || context.version !== 1 || typeof context.originalUserText !== 'string' || context.originalUserText.length > 20000 ||
      typeof context.requestTextSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(context.requestTextSha256)) continue;
    const prior = questions.get(context.requestTextSha256);
    // Only the original Host's same-session started receipt can attest to a human quote.
    // Identical prompt bytes shared by human/automatic/unknown origins never upgrade an origin.
    const userQuoteEligible = context.userQuoteEligible === true && entry.data.phase === 'started'
      && Boolean(sessionId && entry.data.sessionId === sessionId && typeof entry.data.requestId === 'string' && entry.data.requestId.trim())
      && (!prior || prior.userQuoteEligible && prior.text === context.originalUserText);
    questions.set(context.requestTextSha256, { text: context.originalUserText, userQuoteEligible });
  }
  return messages.map(message => {
    const key = JSON.stringify(message);
    const nativeRequestId = occurrences.get(key) === 1 ? requests.get(key) : undefined;
    const projected = nativeRequestId ? { ...message, nativeRequestId } : message;
    if (message.role === 'assistant' && sessionId) {
      const nativeEntryId = replies.get(JSON.stringify(message))?.shift();
      return nativeEntryId ? { ...projected, nativeEntryId, nativeSessionId: sessionId } : projected;
    }
    if (message.role !== 'user') return projected;
    const raw = typeof message.content === 'string' ? message.content : Array.isArray(message.content) ? message.content
      .filter((part): part is Record<string, unknown> => object(part) && part.type === 'text' && typeof part.text === 'string').map(part => part.text).join('') : undefined;
    const question = raw === undefined ? undefined : questions.get(createHash('sha256').update(raw).digest('hex'));
    return { ...message, ...(question ? { originalUserText: question.text } : {}), userQuoteEligible: question?.userQuoteEligible === true };
  });
}
