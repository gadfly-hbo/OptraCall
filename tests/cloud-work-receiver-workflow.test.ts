/**
 * E12b workflow 静态安全属性（cloud-receiver-design §1/§2、cloud-receiver-research「官方依据」、
 * spec §6.1、AB09/AB19）。只读静态验证；真实安装/触发保持 NOT_RUN。
 * 覆盖：触发面限定（无 dispatch 暗触发）、PR 明确排除、最小权限、同 Issue 串行队列不取消、
 * 第三方 action 固定完整官方 SHA（与 check.yml 相同、不升级）、无脚本注入、超时与凭据不落盘。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW_FILE = path.join(root, '.github/workflows/optracall-work-receiver.yml');
const raw = readFileSync(WORKFLOW_FILE, 'utf8');
const doc = parseYaml(raw) as Record<string, any>;

const CHECKOUT_SHA = '3d3c42e5aac5ba805825da76410c181273ba90b1'; // v7.0.1，同 check.yml，不升级
const SETUP_NODE_SHA = '949feb2413d6458794dcd2491c4babbbce0c15c1'; // v7.1.0，同 check.yml，不升级

test('触发面只有 issue_comment(created/edited/deleted) 与维护者显式 workflow_dispatch，无暗触发', () => {
  const on = doc.on ?? doc['true']; // YAML 1.1 解析器可能把 on 转成布尔 true 键
  assert.ok(on && typeof on === 'object', '必须声明 on 触发器');
  assert.deepEqual(Object.keys(on).sort(), ['issue_comment', 'workflow_dispatch'],
    '不得存在 schedule/repository_dispatch/workflow_run/push 等暗触发');
  assert.deepEqual(on.issue_comment.types, ['created', 'edited', 'deleted']);
  assert.equal(on.workflow_dispatch.inputs.issueNumber.required, true,
    'workflow_dispatch 仅作维护者显式补扫，必须要求 issueNumber 输入');
});

test('PR 评论被 job 级条件明确排除（issue_comment 对 PR 也触发）', () => {
  const job = doc.jobs.receive;
  assert.ok(job, '必须存在 receive job');
  assert.equal(typeof job.if, 'string');
  assert.match(job.if, /github\.event\.issue\.pull_request/, 'job if 必须显式排除 PR 评论');
  assert.match(job.if, /!/, '排除必须是否定条件');
  assert.match(job.if, /workflow_dispatch/, 'dispatch 补扫不受 issue 条件影响');
});

test('权限最小化：只 contents:write、issues:write、actions:read', () => {
  assert.deepEqual(doc.permissions, { contents: 'write', issues: 'write', actions: 'read' });
});

test('并发：同 Issue 串行组、不取消进行中、queue:max（只辅助排队，不代替持久 CAS）', () => {
  assert.equal(doc.concurrency.group, 'optracall-work-${{ github.repository_id }}-${{ github.event.issue.number || inputs.issueNumber }}');
  assert.equal(doc.concurrency['cancel-in-progress'], false);
  assert.equal(doc.concurrency.queue, 'max');
});

test('第三方 action 固定完整官方 SHA（与 check.yml 相同版本，不升级），Node 25.9.0，超时 10 分钟，凭据不落盘', () => {
  const job = doc.jobs.receive;
  assert.equal(job['timeout-minutes'], 10);
  assert.equal(typeof job['runs-on'], 'string');
  const steps = job.steps as Array<Record<string, any>>;
  assert.ok(Array.isArray(steps) && steps.length >= 2);
  for (const step of steps) {
    if (typeof step.uses === 'string') {
      assert.match(step.uses, /^[^@]+@[a-f0-9]{40}$/, `uses 必须固定完整 commit SHA：${step.uses}`);
    }
  }
  const uses = steps.filter(s => typeof s.uses === 'string').map(s => s.uses);
  assert.ok(uses.includes(`actions/checkout@${CHECKOUT_SHA}`), 'checkout 必须与 check.yml 相同的固定 SHA');
  assert.ok(uses.includes(`actions/setup-node@${SETUP_NODE_SHA}`), 'setup-node 必须与 check.yml 相同的固定 SHA');
  const checkout = steps.find(s => s.uses?.startsWith('actions/checkout@'));
  assert.ok(checkout, '必须使用 actions/checkout');
  assert.equal(checkout.with['persist-credentials'], false, 'checkout 不得持久化凭据');
  const setupNode = steps.find(s => s.uses?.startsWith('actions/setup-node@'));
  assert.ok(setupNode, '必须使用 actions/setup-node');
  assert.equal(String(setupNode.with['node-version']), '25.9.0');
});

test('无脚本注入：run 不内联表达式、入口固定为受信处理器脚本，未信任输入只经环境变量', () => {
  const steps = doc.jobs.receive.steps as Array<Record<string, any>>;
  const runSteps = steps.filter(s => typeof s.run === 'string');
  assert.equal(runSteps.length, 1, '只允许一个固定入口 run 步骤');
  assert.equal(runSteps[0].run.trim(), 'node scripts/cloud-work-receiver/main.ts');
  for (const step of steps) {
    if (typeof step.run === 'string') {
      assert.ok(!step.run.includes('${{'), 'run 脚本内不得内联任何 GitHub 表达式');
      assert.ok(!/\b(curl|wget|eval|bash -c|sh -c)\b/.test(step.run), '不得下载或执行外部脚本');
    }
  }
  // 事件正文/评论正文等未信任文本绝不以表达式形式出现在 workflow 任何位置。
  assert.ok(!raw.includes('github.event.comment'), '不得内联评论正文表达式');
  assert.ok(!raw.includes('github.event.issue.body'), '不得内联 Issue 正文表达式');
  assert.ok(!raw.includes('github.event.issue.title'), '不得内联 Issue 标题表达式');
  const runStep = runSteps[0];
  assert.equal(runStep.env.GH_TOKEN, '${{ secrets.GITHUB_TOKEN }}', '令牌只经 env 传入处理器');
});
