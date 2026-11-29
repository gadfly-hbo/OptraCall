/**
 * E12b 就绪核定（spec §5「产品核对就绪事实…不默认扩大权限、不未经授权写 workflow/仓库设置」、
 * §6.1「无法证明就不标就绪」、cloud-receiver-design §7、cloud-receiver-research「保护分支」）。
 * 覆盖：全证明 ready:true；未配置/缺字段 ready:false 且零探针调用（不自动安装、不猜）；
 * workflow 文件缺失、受审代码不可得、state ref 缺失、保护撤销/不可证明、run 关系不可证明。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCloudReceiverReadiness } from '../src/host/cloud-work-receiver/readiness.ts';
import type { CloudReceiverReadinessProbe } from '../src/host/cloud-work-receiver/readiness.ts';
import { CLOUD_WORK_STATE_REF } from '../src/host/cloud-work-receiver/types.ts';
import { makeRun, receiverConfig, REPOSITORY, REVIEWED_CODE_SHA, WORKFLOW_PATH, WRITER_ID } from './cloud-work-receiver-helpers.ts';

type ProbeOverrides = Partial<{
  workflow: { exists: boolean } | null | Error;
  stateRef: { commitSha: string } | null | Error;
  protection: { enforced: boolean; allowsForcePushes: boolean; restrictsPushToTrustedWriters: boolean } | null | Error;
  run: ReturnType<typeof makeRun> | null | Error;
}>;

function makeProbe(overrides: ProbeOverrides = {}) {
  const calls: string[] = [];
  const value = async <T>(name: string, fallback: T | null): Promise<T | null> => {
    calls.push(name);
    const source = overrides[name as keyof ProbeOverrides];
    if (source instanceof Error) throw source;
    return source === undefined ? fallback : source as T | null;
  };
  const probe: CloudReceiverReadinessProbe = {
    readWorkflowFileAtReviewedCommit: () => value('workflow', { exists: true }),
    readStateRef: () => value('stateRef', { commitSha: 'd'.repeat(40) }),
    readStateRefProtection: () => value('protection', { enforced: true, allowsForcePushes: false, restrictsPushToTrustedWriters: true }),
    readReceiverRun: () => value('run', makeRun('900', { eventId: 'issue_comment:1' })),
  };
  return { probe, calls };
}

test('全部证明可得时 ready:true，且逐项 checks pass', async () => {
  const { probe } = makeProbe();
  const result = await assessCloudReceiverReadiness(receiverConfig({ stateRef: CLOUD_WORK_STATE_REF }), probe);
  assert.equal(result.ready, true);
  assert.equal(result.reason, undefined);
  assert.deepEqual(result.checks, { config: 'pass', workflowFile: 'pass', stateRef: 'pass', protection: 'pass', runRelationship: 'pass' });
});

test('Host 默认未配置：ready:false 且零探针调用——不猜测、不自动安装、不扩大权限', async () => {
  const { probe, calls } = makeProbe();
  const result = await assessCloudReceiverReadiness(null, probe);
  assert.equal(result.ready, false);
  assert.equal(result.reason, 'not-configured');
  assert.deepEqual(calls, [], '未配置时不得发起任何远端探测，更不得安装');
});

test('配置缺失字段/错版本格式/空受信写者/写者用显示名：config-invalid 失败关闭', async () => {
  const cases: Array<Parameters<typeof receiverConfig>[0]> = [
    { repository: '' },
    { workflowPath: '' },
    { reviewedCodeSha: 'abc123' }, // 非 40hex
    { trustedWriterIds: [] }, // 空受信集合=未就绪
    { trustedWriterIds: ['optracall-receiver[bot]'] }, // 机器人显示名不是稳定 ID
  ];
  for (const overrides of cases) {
    const { probe, calls } = makeProbe();
    const result = await assessCloudReceiverReadiness(receiverConfig(overrides), probe);
    assert.equal(result.ready, false, JSON.stringify(overrides));
    assert.equal(result.reason, 'config-invalid');
    assert.deepEqual(calls, [], '配置无效时不得继续探测');
  }
});

test('受审版本上 workflow 文件缺失或证明不可得：不 ready，原因分开', async () => {
  const missing = makeProbe({ workflow: { exists: false } });
  const r1 = await assessCloudReceiverReadiness(receiverConfig(), missing.probe);
  assert.equal(r1.ready, false);
  assert.equal(r1.reason, 'workflow-missing');
  assert.equal(r1.checks.workflowFile, 'fail');

  const unproven = makeProbe({ workflow: null });
  const r2 = await assessCloudReceiverReadiness(receiverConfig(), unproven.probe);
  assert.equal(r2.ready, false);
  assert.equal(r2.reason, 'reviewed-code-unproven');
  assert.equal(r2.checks.workflowFile, 'unproven');

  const thrown = makeProbe({ workflow: new Error('rest down') });
  const r3 = await assessCloudReceiverReadiness(receiverConfig(), thrown.probe);
  assert.equal(r3.ready, false);
  assert.equal(r3.reason, 'reviewed-code-unproven', '探针异常=证明不可得，不得猜 ready');
});

test('状态 ref 缺失或不可读：不 ready', async () => {
  const missing = makeProbe({ stateRef: null });
  const r1 = await assessCloudReceiverReadiness(receiverConfig(), missing.probe);
  assert.equal(r1.ready, false);
  assert.equal(r1.reason, 'state-ref-missing');

  const thrown = makeProbe({ stateRef: new Error('forbidden') });
  const r2 = await assessCloudReceiverReadiness(receiverConfig(), thrown.probe);
  assert.equal(r2.ready, false);
  assert.equal(r2.reason, 'state-ref-unproven');
});

test('保护撤销（未强制/允许 force/未限制写者）与保护证明不可得：不 ready', async () => {
  const revokedCases = [
    { enforced: false, allowsForcePushes: false, restrictsPushToTrustedWriters: true },
    { enforced: true, allowsForcePushes: true, restrictsPushToTrustedWriters: true },
    { enforced: true, allowsForcePushes: false, restrictsPushToTrustedWriters: false },
  ];
  for (const protection of revokedCases) {
    const { probe } = makeProbe({ protection });
    const result = await assessCloudReceiverReadiness(receiverConfig(), probe);
    assert.equal(result.ready, false, JSON.stringify(protection));
    assert.equal(result.reason, 'protection-revoked');
    assert.equal(result.checks.protection, 'fail');
  }

  const unproven = makeProbe({ protection: null });
  const r2 = await assessCloudReceiverReadiness(receiverConfig(), unproven.probe);
  assert.equal(r2.ready, false);
  assert.equal(r2.reason, 'protection-unproven');
  assert.equal(r2.checks.protection, 'unproven');
});

test('run 关系不可证明（无可读 run／错仓库／错 workflow／错代码版本／不受信写者）：不 ready', async () => {
  const cases: Array<ReturnType<typeof makeRun> | null> = [
    null,
    makeRun('900', { repository: `evil/${REPOSITORY}` }),
    makeRun('900', { workflowPath: '.github/workflows/other.yml' }),
    makeRun('900', { reviewedCodeSha: 'e'.repeat(40) }),
    makeRun('900', { writerId: '7777' }), // 不在安装时登记的受信写者集合
  ];
  for (const run of cases) {
    const { probe } = makeProbe({ run });
    const result = await assessCloudReceiverReadiness(receiverConfig(), probe);
    assert.equal(result.ready, false, JSON.stringify(run));
    assert.equal(result.reason, 'run-unproven');
    assert.equal(result.checks.runRelationship, 'fail');
  }
  // 受信写者以配置为准：登记同一 ID 的 run 才可通过。
  const { probe } = makeProbe({ run: makeRun('900', { writerId: WRITER_ID }) });
  const ok = await assessCloudReceiverReadiness(receiverConfig(), probe);
  assert.equal(ok.ready, true);
  assert.ok(REVIEWED_CODE_SHA && WORKFLOW_PATH);
});
