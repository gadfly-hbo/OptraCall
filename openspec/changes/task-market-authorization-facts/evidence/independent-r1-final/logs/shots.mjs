// Independent R1-final browser verification. Synthetic loopback product + frozen demo only.
import { chromium } from '/opt/homebrew/lib/node_modules/@playwright/mcp/node_modules/playwright/index.mjs';
import { writeFileSync } from 'node:fs';

const BASE = process.env.PRODUCT_URL;
const PID = process.env.PROJECT_ID;
const TID = process.env.TASK_ID;
const MODE = process.env.MODE;
const OUT = process.env.OUT ?? '.';
const DEMO_URL = process.env.DEMO_URL;
const facts = { mode: MODE, capturedAt: new Date().toISOString(), candidate: 'd77d1095957f0b3dfe6e62ca5ca286c978db58e1', steps: [] };
const note = (step, detail) => { facts.steps.push({ step, detail }); console.log(`STEP ${step}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };

const browser = await chromium.launch({ headless: true });

async function openDrawer(page) {
  await page.goto(`${BASE}/?project=${PID}&task=${TID}`, { waitUntil: 'domcontentloaded' });
  const entry = page.getByRole('button', { name: '通过 GitHub 外派' });
  await entry.waitFor({ state: 'visible', timeout: 30000 });
  await entry.click();
  await page.locator('[data-ed-dialog="authorize"]').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('[data-testid="ed-repository-visibility"]').waitFor({ state: 'visible', timeout: 15000 });
}
const visibilityText = page => page.locator('[data-testid="ed-repository-visibility"]').innerText();
async function fillAndConfirm(page) {
  await page.fill('#ed-goal', '核对四店合成会员资料的一致性，列明差异与未知。');
  await page.fill('#ed-scope', '只核对合成字段映射与重复记录。');
  await page.fill('#ed-forbidden', '不修改生产，不联系真实会员，不扩大范围。');
  await page.fill('#ed-criteria', '交回准确差异清单与未知项。');
  await page.getByRole('button', { name: /确认外派，范围内自主推进/ }).click();
}
async function apiSummary(page) {
  return page.evaluate(async ([pid, tid]) => {
    const r = await fetch(`/api/projects/${pid}/tasks/${tid}/external-dispatch`, { headers: { 'x-optracall-client': '1' } });
    return { status: r.status, body: await r.json() };
  }, [PID, TID]);
}

if (BASE) {
  // Desktop 1440x1000 light
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  await openDrawer(page);
  const preview = await visibilityText(page);
  note('preview-visibility', preview);
  const hint = await page.locator('[data-testid="ed-repository-capability-hint"]').count()
    ? await page.locator('[data-testid="ed-repository-capability-hint"]').innerText() : null;
  note('capability-hint', hint);
  const resource = await page.locator('[data-testid="ed-resource-policy"]').innerText();
  note('resource-policy', resource);
  await page.screenshot({ path: `${OUT}/${MODE}-drawer-1440-light.png` });

  // Narrow 390x844 dark — captured before any confirmation so the entry stays enabled.
  const ctxN = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  const pageN = await ctxN.newPage();
  await openDrawer(pageN);
  note('narrow-visibility', await visibilityText(pageN));
  const box = await pageN.locator('[data-ed-dialog="authorize"]').boundingBox();
  note('narrow-drawer-box', box);
  await pageN.screenshot({ path: `${OUT}/${MODE}-drawer-390-dark.png` });
  await ctxN.close();

  await fillAndConfirm(page);
  if (MODE === 'drift') {
    await page.locator('[role="alert"]').waitFor({ state: 'visible', timeout: 15000 });
    const error = await page.locator('[role="alert"]').first().innerText();
    note('refusal-error', error);
    await page.waitForFunction(() => document.querySelector('[data-testid="ed-repository-visibility"]')?.textContent?.includes('可见性：public'), null, { timeout: 15000 });
    note('reread-visibility', await visibilityText(page));
    await page.screenshot({ path: `${OUT}/${MODE}-refused-reread-1440-light.png` });
    await page.getByRole('button', { name: /确认外派，范围内自主推进/ }).click();
    await page.locator('[data-ed-dialog="authorize"]').waitFor({ state: 'detached', timeout: 15000 });
    note('reconfirm', 'drawer closed after second confirmation with the re-displayed public fact');
    const summary = await apiSummary(page);
    note('ledger-after-reconfirm', { status: summary.status, works: summary.body?.summary?.works?.map(w => ({ workId: w.workId, status: w.status })) });
  } else if (MODE === 'stable') {
    await page.locator('[data-ed-dialog="authorize"]').waitFor({ state: 'detached', timeout: 15000 });
    note('confirm', 'drawer closed after confirmation with the matching private fact');
    const summary = await apiSummary(page);
    note('ledger-after-confirm', { status: summary.status, works: summary.body?.summary?.works?.map(w => ({ workId: w.workId, status: w.status })) });
  } else if (MODE === 'capability') {
    await page.locator('[role="alert"]').waitFor({ state: 'visible', timeout: 15000 });
    note('refusal-error', await page.locator('[role="alert"]').first().innerText());
    const stillOpen = await page.locator('[data-ed-dialog="authorize"]').count();
    note('drawer-still-open', stillOpen === 1);
    const summary = await apiSummary(page);
    note('ledger-after-refusal', { status: summary.status, works: summary.body?.summary?.works ?? [] });
    await page.screenshot({ path: `${OUT}/${MODE}-refused-1440-light.png` });
    await page.keyboard.press('Escape');
    await page.locator('[data-ed-dialog="authorize"]').waitFor({ state: 'detached', timeout: 10000 });
    note('escape', 'drawer closed via Escape');
  }
  await ctx.close();
}

if (DEMO_URL) {
  for (const [label, viewport, colorScheme] of [['1440-light', { width: 1440, height: 1000 }, 'light'], ['390-dark', { width: 390, height: 844 }, 'dark']]) {
    const ctxD = await browser.newContext({ viewport, colorScheme });
    const pageD = await ctxD.newPage();
    await pageD.goto(DEMO_URL, { waitUntil: 'domcontentloaded' });
    if (colorScheme === 'dark') await pageD.locator('button[data-act="theme"]').click();
    const railTask = pageD.locator('aside.rail button[data-task="analysis"]');
    if (await railTask.isVisible().catch(() => false)) {
      await railTask.click();
    } else {
      // narrow layout hides the rail; the demo routes #task/<id> to the same task page
      await pageD.goto(`${DEMO_URL}#task/analysis`, { waitUntil: 'domcontentloaded' });
      await pageD.waitForTimeout(400);
    }
    await pageD.getByRole('button', { name: '通过 GitHub 外派' }).click();
    await pageD.locator('dialog.drawer').waitFor({ state: 'visible', timeout: 10000 });
    const demoText = await pageD.locator('dialog.drawer').innerText();
    note(`demo-${label}-drawer-text`, demoText.slice(0, 1200));
    const box = await pageD.locator('dialog.drawer').boundingBox();
    note(`demo-${label}-drawer-box`, box);
    await pageD.screenshot({ path: `${OUT}/demo-drawer-${label}.png` });
    await ctxD.close();
  }
}

writeFileSync(`${OUT}/browser-facts-${MODE ?? 'demo'}.json`, JSON.stringify(facts, null, 2));
await browser.close();
console.log('DONE');