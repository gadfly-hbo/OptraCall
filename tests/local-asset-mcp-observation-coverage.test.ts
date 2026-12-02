import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, link, unlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import test, { type TestContext } from 'node:test';
import { findLatestLocalAssetMcpObservation } from '../src/host/local-asset-mcp-observation.ts';
import type { ProjectRecord } from '../src/host/project-store.ts';
import { startTestHost } from './fixtures/host-process.ts';
import { readJson } from './fixtures/joint-context.ts';

async function fixture(t: TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-168-coverage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const native = path.join(root, 'native'), projectRoot = path.join(root, 'project');
  await mkdir(native); await mkdir(path.join(projectRoot, '020_clean'), { recursive: true });
  const timestamp = '2026-12-02T00:00:00.000Z';
  const file = path.join(native, 'session.jsonl');
  const bytes = [
    { type: 'session', version: 3, id: 'session', timestamp, cwd: path.join(projectRoot, '020_clean') },
    { type: 'custom', id: 'observation', parentId: null, timestamp, customType: 'optracall.local-asset-mcp',
      data: { projectId: 'project', taskId: 'task', observedAt: timestamp, clientCalls: 1, serverHandlerCalls: 1, tools: ['semantic_context'] } },
  ].map(value => JSON.stringify(value)).join('\n') + '\n';
  await writeFile(file, bytes);
  const task = { id: 'task', sessionFile: file, sessionDirectory: native, createdAt: timestamp, updatedAt: timestamp, lastRun: { startedAt: timestamp, settledAt: timestamp } };
  const projects = (tasks = [task]) => [{ id: 'project', rootPath: projectRoot, tasks }] as unknown as ProjectRecord[];
  return { root, native, file, bytes, task, projects };
}

test('#168 PM: incomplete native tail is unknown, keeps original bytes and recovers on next complete snapshot', async t => {
  const f = await fixture(t);
  assert.equal((await findLatestLocalAssetMcpObservation(f.projects()))?.clientCalls, 1);
  const incomplete = f.bytes + '{"type":"custom"';
  await writeFile(f.file, incomplete);
  const value = await findLatestLocalAssetMcpObservation(f.projects());
  assert.equal(value?.lifecycle, 'unknown');
  assert.equal(value?.scanCoverage?.complete, false);
  assert.equal(value?.scanCoverage?.scannedSessions, 0);
  assert.equal(value?.scanCoverage?.unreadableSessions, 1);
  assert.equal(value?.clientCalls, undefined);
  assert.equal(await readFile(f.file, 'utf8'), incomplete);
  await writeFile(f.file, f.bytes);
  const restored = await findLatestLocalAssetMcpObservation(f.projects());
  assert.equal(restored?.clientCalls, 1);
  assert.equal(restored?.scanCoverage, undefined);
});

test('#168 PM: damaged JSON and UTF8 are unreadable, not proof of empty history', async t => {
  const f = await fixture(t);
  for (const bytes of [Buffer.from(f.bytes + '{bad-json}\n'), Buffer.concat([Buffer.from(f.bytes), Buffer.from([0xff, 0x0a])])]) {
    await writeFile(f.file, bytes);
    const value = await findLatestLocalAssetMcpObservation(f.projects());
    assert.equal(value?.lifecycle, 'unknown');
    assert.equal(value?.scanCoverage?.unreadableSessions, 1);
    assert.equal(value?.scanCoverage?.scannedSessions, 0);
    assert.deepEqual(await readFile(f.file), bytes);
  }
});

test('#168 PM: missing file and unsafe links stay rejected without claiming a complete scan', async t => {
  const f = await fixture(t);
  const alias = path.join(f.native, 'alias.jsonl');
  const tasks = [{ ...f.task, sessionFile: alias }];
  for (const kind of ['missing', 'symlink', 'hardlink']) {
    if (kind === 'symlink') await symlink(f.file, alias);
    if (kind === 'hardlink') await link(f.file, alias);
    const value = await findLatestLocalAssetMcpObservation(f.projects(tasks));
    assert.equal(value?.lifecycle, 'unknown', kind);
    assert.equal(value?.scanCoverage?.unreadableSessions, 1, kind);
    assert.equal(value?.scanCoverage?.scannedSessions, 0, kind);
    assert.equal(value?.clientCalls, undefined, kind);
    if (kind !== 'missing') await unlink(alias);
  }
  assert.equal(await readFile(f.file, 'utf8'), f.bytes);
});

test('#168 PM: valid observation plus unreadable session is only the latest in verified range', async t => {
  const f = await fixture(t);
  const value = await findLatestLocalAssetMcpObservation(f.projects([
    { ...f.task, id: 'newer', updatedAt: '2026-12-03T00:00:00.000Z', sessionFile: path.join(f.native, 'missing.jsonl') }, f.task,
  ]));
  assert.equal(value?.lifecycle, 'historical');
  assert.equal(value?.clientCalls, 1);
  assert.equal(value?.scanCoverage?.complete, false);
  assert.equal(value?.scanCoverage?.scannedSessions, 1);
  assert.equal(value?.scanCoverage?.totalSessions, 2);
  assert.equal(value?.scanCoverage?.unreadableSessions, 1);
});

test('#168 PM: paths rejected before native read still consume the bounded attempt budget', async t => {
  const f = await fixture(t);
  const tasks = Array.from({ length: 24 }, (_, i) => ({ ...f.task, id: `bad-${i}`, sessionFile: path.join(f.native, `wrong-${i}.log`) }));
  const value = await findLatestLocalAssetMcpObservation(f.projects(tasks));
  assert.equal(value?.lifecycle, 'unknown');
  assert.equal(value?.scanCoverage?.scannedSessions, 0);
  assert.equal(value?.scanCoverage?.unreadableSessions, 20);
  assert.equal(value?.scanCoverage?.totalSessions, 24);
  assert.equal(value?.scanCoverage?.truncatedReason, 'file_budget_exhausted');
});

test('#168 PM: complete safe empty scan stays null and cancellation stays cancellation', async t => {
  const f = await fixture(t);
  await writeFile(f.file, f.bytes.split('\n')[0] + '\n');
  assert.equal(await findLatestLocalAssetMcpObservation(f.projects()), null);
  const controller = new AbortController();
  const reason = new DOMException('synthetic cancellation', 'AbortError');
  controller.abort(reason);
  await assert.rejects(findLatestLocalAssetMcpObservation(f.projects(), { signal: controller.signal }), error => error === reason);
});

test('#168 PM: explicit Host refresh retries partial historical coverage after a native fixture recovers', async t => {
  const f = await fixture(t);
  const dataRoot = path.join(f.root, 'host'), projectsRoot = path.join(f.root, 'projects');
  let host = await startTestHost({ dataRoot, projectsRoot });
  try {
    // No model request: the test only opens sessions and seeds clearly synthetic
    // native observations to exercise the real settings/cache projection.
    await readJson(await host.request('/api/configuration', 'PUT', {
      name: 'Synthetic metadata only', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:9/v1', model: 'synthetic', apiKey: 'synthetic-key',
    }));
    const { project } = await readJson(await host.request('/api/projects', 'POST', { name: 'Synthetic history refresh' }), 201);
    const tasks: Array<{ id: string; sessionFile: string }> = [];
    for (let i = 0; i < 2; i++) {
      const { task } = await readJson(await host.request(`/api/projects/${project.id}/tasks`, 'POST', { name: `Synthetic task ${i}` }), 201);
      const opened = await readJson(await host.request(`/api/projects/${project.id}/tasks/${task.id}/open`, 'POST', {}));
      tasks.push(opened.task);
    }
    await host.close();
    const originals: string[] = [];
    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i]!;
      const header = JSON.parse((await readFile(task.sessionFile, 'utf8')).split('\n')[0]!);
      const timestamp = `2026-12-02T00:0${i}:00.000Z`;
      const entry = { type: 'custom', id: `synthetic-${i}`, parentId: null, timestamp, customType: 'optracall.local-asset-mcp',
        data: { observedAt: timestamp, projectId: project.id, taskId: task.id, clientCalls: i + 1, serverHandlerCalls: i + 1, tools: ['semantic_context'] } };
      const bytes = JSON.stringify(header) + '\n' + JSON.stringify(entry) + '\n';
      originals.push(bytes); await writeFile(task.sessionFile, bytes);
    }
    await writeFile(tasks[1]!.sessionFile, originals[1]! + '{"incomplete":');
    host = await startTestHost({ dataRoot, projectsRoot });
    const first = await readJson(await host.request('/api/external-dispatch/settings'));
    assert.equal(first.localMcp.clientCalls, 1);
    assert.equal(first.localMcp.scanCoverage.complete, false);
    await writeFile(tasks[1]!.sessionFile, originals[1]!);
    const refreshed = await readJson(await host.request('/api/external-dispatch/settings'));
    assert.equal(refreshed.localMcp.clientCalls, 2, 'explicit refresh must reconsider partial coverage without requiring Host restart');
    assert.equal(refreshed.localMcp.scanCoverage, undefined);
    assert.equal(await readFile(tasks[1]!.sessionFile, 'utf8'), originals[1]);
  } finally { await host.close(); }
});
