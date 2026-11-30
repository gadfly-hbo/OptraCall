// R-U2 同视口核对：真实产品任务视图 vs 冻结 Demo（1440/1024/390）。
// 运行方式：在仓库根 `node openspec/changes/agent-brain-external-collaboration/evidence/product/layout-rework-ru2-verify.mjs`；
// playwright 取自本机全局 @playwright/mcp 附带包（仓库依赖不含 playwright，未改动 package.json）。
// 仅本机 Host/合成数据；截图与度量写入 evidence/product。
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from '/opt/homebrew/lib/node_modules/@playwright/mcp/node_modules/playwright/index.mjs';
import { startTestHost } from '../../../../../tests/fixtures/host-process.ts';
import { startSyntheticProvider } from '../../../../../tests/fixtures/synthetic-provider.ts';

const uiPort = Number(process.env.OPTRACALL_RU2_UI_PORT || 4791);
const origin = `http://127.0.0.1:${uiPort}`;
const evidence = 'openspec/changes/agent-brain-external-collaboration/evidence/product';
const demoFile = path.resolve('openspec/changes/agent-brain-external-collaboration/ui-demo.html');
const provider = await startSyntheticProvider();
let host, frontend, browser;
const report = { checks: {}, notes: [] };

try {
  host = await startTestHost({ uiPort });
  await host.request('/api/configuration', 'PUT', {
    name: 'R-U2 布局核对模型', provider: 'openai-compatible', model: 'synthetic',
    baseUrl: provider.baseUrl, apiKey: 'synthetic-only',
  });
  frontend = spawn(process.execPath, ['scripts/frontend.mjs', 'dev', '--port', String(uiPort), '--strictPort'], {
    env: { ...process.env, OPTRACALL_HOST_PORT: String(host.port) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve, reject) => {
    const clock = setTimeout(() => reject(new Error('frontend startup timed out')), 20_000);
    frontend.stdout.on('data', chunk => { if (chunk.toString().includes(origin + '/')) { clearTimeout(clock); resolve(); } });
    frontend.once('exit', code => { clearTimeout(clock); reject(new Error(`frontend exited: ${code}`)); });
  });
  const { project } = await (await host.request('/api/projects', 'POST', { name: '四店会员资料核查' })).json();
  const taskBody = { name: '会员资料一致性核查', assignment: { type: 'analysis', skill: 'data-analysis' } };
  const taskRes = await host.request(`/api/projects/${project.id}/tasks`, 'POST', taskBody);
  const task = taskRes.ok ? (await taskRes.json()).task : (await (await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: '会员资料一致性核查' })).json()).task;
  await host.request(`/api/projects/${project.id}/tasks/${task.id}/draft`, 'PATCH', { text: '继续核对四店字段差异与跨店重复。' });

  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking'] });
  const taskUrl = `${origin}/?project=${project.id}&task=${task.id}`;
  const demoUrl = `file://${demoFile}#task/analysis`;

  for (const width of [1440, 1024, 390]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(taskUrl);
    await page.waitForSelector('.task-view-head h1, .pv-header h1', { timeout: 15000 });
    await page.waitForTimeout(1200);
    const key = String(width);
    const checks = report.checks[key] = {};
    checks.h1 = await page.locator('.task-view-head h1').first().textContent();
    checks.eyebrow = await page.locator('.task-view-head .eyebrow').first().textContent();
    checks.tabLabels = await page.locator('nav[aria-label="任务内容"] button').allInnerTexts();
    checks.banner = await page.locator('[data-testid="task-entry-context"]').first().textContent();
    checks.workflowDetails = await page.locator('.task-workflow-disclosure').count();
    checks.workflowOpen = checks.workflowDetails ? await page.locator('.task-workflow-disclosure').first().evaluate(node => node.open) : null;
    checks.sidebarWidth = await page.locator('.workspace-panel-navigation').first().evaluate(node => Math.round(node.getBoundingClientRect().width)).catch(() => 'drawer');
    checks.scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    await page.screenshot({ path: path.join(evidence, `layout-rework-ru2-product-${key}-light.png`), fullPage: false });

    if (width === 1440) {
      assert.match(checks.h1.trim(), /会员资料一致性核查/, 'task name is the top-level title');
      assert.match(checks.eyebrow.trim(), /^TASK \/ /, 'frozen TASK / type eyebrow');
      const labels = checks.tabLabels.map(label => label.replace(/\d+$/, '').trim());
      assert.deepEqual(labels.slice(0, 4), ['任务对话', '报告与成果', '保留的草稿', '外部协作'], 'four frozen entries');
      assert.match(checks.banner, /原归属：分析 Analysis Task|原归属：通用 Task/);
      assert.equal(checks.workflowDetails, 1, 'workflow lives in a disclosure');
      assert.equal(checks.workflowOpen, false, 'collapsed by default, no resident top strip');
      assert.equal(checks.sidebarWidth, 180, 'frozen 180px rail in the task view');
      // draft tab round-trip against the real draft
      const draftTab = page.locator('nav[aria-label="任务内容"] button', { hasText: '保留的草稿' });
      // 会话接通后 chat-page 会自动滚到底；真实用户先回滚再点页签。
      await page.locator('.chat-page').evaluate(node => { node.scrollTop = 0; });
      await page.waitForTimeout(300);
      checks.draftTabHit = await draftTab.evaluate(node => { const r = node.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return hit === node ? 'self' : hit?.className || hit?.tagName; });
      await draftTab.click();
      await page.waitForSelector('#task-draft-saved');
      checks.draftValue = await page.locator('#task-draft-saved').inputValue();
      assert.equal(checks.draftValue, '继续核对四店字段差异与跨店重复。', 'draft tab shows the persisted real draft');
      await page.screenshot({ path: path.join(evidence, 'layout-rework-ru2-product-draft-tab-1440.png') });
      await page.locator('nav[aria-label="任务内容"] button', { hasText: '任务对话' }).evaluate(node => node.click());
      await page.waitForSelector('.task-view-head h1');
      // report tab still reaches the existing report desk
      await page.locator('nav[aria-label="任务内容"] button', { hasText: '报告与成果' }).evaluate(node => node.click());
      await page.waitForSelector('.pv-header', { timeout: 15000 });
      checks.reportDesk = await page.locator('.pv-header h1').first().textContent();
      checks.reportTabs = await page.locator('.pv-work-tabs button').allInnerTexts();
      assert.match(checks.reportTabs.join('|'), /报告与成果/);
      assert.match(checks.reportTabs.join('|'), /保留的草稿/);
      await page.screenshot({ path: path.join(evidence, 'layout-rework-ru2-product-report-tab-1440.png') });
      // expanded disclosure shows the four steps without per-character wrapping at 1024 later
      await page.locator('.pv-work-tabs button', { hasText: '任务对话' }).evaluate(node => node.click());
      await page.waitForSelector('nav[aria-label="任务内容"] button');
      await page.locator('.task-workflow-disclosure > summary').evaluate(node => node.click());
      checks.stepButtons = await page.locator('.task-workflow-disclosure nav button').count();
      assert.equal(checks.stepButtons, 4, 'four steps preserved when expanded');
    }
    if (width === 1024) {
      await page.locator('.task-workflow-disclosure > summary').evaluate(node => node.click());
      const cols = await page.locator('.task-workflow-disclosure .task-workflow ol').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length);
      checks.stepGridColumns = cols;
      assert.ok(cols <= 2, '1024 step grid wraps by cards (2 columns), not one narrow per-character column');
      const wrap = await page.locator('.task-workflow-disclosure nav button').first().evaluate(node => ({ width: Math.round(node.getBoundingClientRect().width), scroll: node.scrollWidth }));
      checks.firstStepCard = wrap;
      assert.ok(wrap.width >= 150, 'step cards keep readable width at 1024');
    }
    assert.ok(checks.scrollWidth <= width + 1, `no horizontal page overflow at ${width}`);
    await page.close();

    const demo = await browser.newPage();
    await demo.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await demo.goto(demoUrl);
    await demo.waitForSelector('.task-entry-context');
    await demo.screenshot({ path: path.join(evidence, `layout-rework-ru2-demo-${key}-light.png`) });
    await demo.close();
  }
  report.notes.push('screenshots written per viewport for product and demo; 1440 product includes draft-tab and report-tab states');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await mkdir(evidence, { recursive: true });
  await browser?.close();
  if (frontend && frontend.exitCode === null) { const stopped = once(frontend, 'exit'); if (frontend.kill('SIGTERM')) await stopped; }
  await host?.close();
  await provider?.close?.();
}
