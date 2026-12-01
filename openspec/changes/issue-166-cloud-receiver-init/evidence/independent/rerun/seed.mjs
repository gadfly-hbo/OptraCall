// 独立复核重跑：仅向隔离数据根写入明确标注的合成 verified 连接（无真实 GitHub 调用）。
import { ServiceConnectionStore } from '/Users/bendandebaba/.qoder-cn/worktrees/issue-166-cloud-receiver-init/src/host/service-connection-store.ts';

const dataRoot = '/Users/bendandebaba/.qoder-cn/worktrees/issue-166-cloud-receiver-init/.local/issue-166-independent-review/rerun/host';
const store = new ServiceConnectionStore({ dataRoot });
await store.init();
const saved = await store.saveConfiguration('github', {
  scopes: ['read'],
  repositories: ['synthetic-team/cloud-fixture'],
  credentials: { accessToken: 'synthetic-review-only-token' },
});
const verified = await store.verifyConnection('github', {
  accountId: '900000001',
  accountLabel: 'synthetic-publisher',
  scopes: ['read'],
  tools: [],
  repositories: ['synthetic-team/cloud-fixture'],
}, saved.revision);
console.log('SEEDED', JSON.stringify({ status: verified.status, accountLabel: verified.accountLabel, repositories: verified.repositories, revision: verified.revision }));