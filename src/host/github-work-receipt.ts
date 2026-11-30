/** Current official issue_write returns {method,issue:{id,url}} while its
 * text block contains the minimal {id,url}. Comments return {id,html_url}.
 * A database id, arbitrary prose or an interactive form is not an Issue ACK. */
export function githubWorkReceipt(value: unknown, repository: string, action: 'issue-create' | 'issue-comment', expectedIssue?: number): { outcome: 'succeeded'; issueNumber: number; url: string } | { outcome: 'rejected' } | null {
  const record = (item: unknown): item is Record<string, any> => !!item && typeof item === 'object' && !Array.isArray(item);
  const queue: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  const found = new Map<string, { issueNumber: number; url: string }>();
  let awaiting = false, invalid = false, visited = 0;
  const decode = (text: unknown, depth: number) => {
    if (typeof text !== 'string' || text.length > 200000) return;
    try { queue.push({ value: JSON.parse(text), depth }); } catch { /* prose is not a receipt */ }
  };
  while (queue.length && visited++ < 64) {
    const item = queue.shift()!, object = item.value;
    if (item.depth > 6 || !record(object)) continue;
    if (object.isError === true) return null;
    if (object.status === 'awaiting_user_submission') awaiting = true;
    for (const key of typeof object.html_url === 'string' ? ['html_url'] : ['url']) if (typeof object[key] === 'string') {
      try {
        const url = new URL(object[key]);
        const match = /^\/([^/]+\/[^/]+)\/issues\/([1-9]\d*)$/.exec(url.pathname);
        if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port || url.username || url.password || url.search || !match || match[1]!.toLowerCase() !== repository.toLowerCase()) { invalid = true; continue; }
        const issueNumber = Number(match[2]);
        if (!Number.isSafeInteger(issueNumber) || expectedIssue !== undefined && issueNumber !== expectedIssue || typeof object.number === 'number' && object.number !== issueNumber) { invalid = true; continue; }
        if (action === 'issue-create') {
          if (url.hash) { invalid = true; continue; }
        } else {
          const comment = /^#issuecomment-([1-9]\d*)$/.exec(url.hash);
          if (!comment || String(object.id) !== comment[1]) { invalid = true; continue; }
        }
        found.set(`${issueNumber}${url.hash}`, { issueNumber, url: url.href });
      } catch { invalid = true; }
    }
    for (const key of ['structuredContent', 'issue', 'comment', 'data', 'result']) if (record(object[key])) queue.push({ value: object[key], depth: item.depth + 1 });
    if (Array.isArray(object.content)) for (const part of object.content) {
      if (!record(part)) continue;
      if (part.type === 'text') decode(part.text, item.depth + 1);
      else if (part.type === 'resource' && record(part.resource)) decode(part.resource.text, item.depth + 1);
    }
  }
  if (queue.length || invalid || found.size > 1 || awaiting && found.size) return null;
  if (awaiting) return { outcome: 'rejected' };
  const receipt = [...found.values()][0];
  return receipt ? { outcome: 'succeeded', ...receipt } : null;
}
