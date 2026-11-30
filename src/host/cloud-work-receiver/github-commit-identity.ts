const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
/** GitHub's verified App commits can have the App as author and GitHub's
 * web-flow signing account as committer. Neither run.actor nor an ACK proves
 * either identity. Public platform evidence is recorded in the PM appendix. */
export const GITHUB_WEB_FLOW_ID = '19864447';
export function githubReceiverCommitIdentity(actual: unknown, writerId: string): boolean {
  if (!record(actual) || !record(actual.author) || !Number.isSafeInteger(actual.author.id) || String(actual.author.id) !== writerId
    || !record(actual.committer) || !Number.isSafeInteger(actual.committer.id)
    || !record(actual.commit) || !record(actual.commit.verification) || actual.commit.verification.verified !== true || actual.commit.verification.reason !== 'valid') return false;
  return String(actual.committer.id) === writerId || String(actual.committer.id) === GITHUB_WEB_FLOW_ID && actual.committer.login === 'web-flow';
}
