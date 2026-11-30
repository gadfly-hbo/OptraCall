import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../src/host/server.ts';
import { makeTaskAssignment } from '../src/host/task-assignment.ts';

test('fixed Skill human preview returns the pinned package, refuses invalid paths/line offsets, and never falls back to another Task', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-skill-preview-'));
  const host = createHost({ cwd: process.cwd(), uiPorts: [4199], transportVersion: 'synthetic-skill-preview', dataRoot: path.join(root, 'data'), projectsRoot: path.join(root, 'projects') });
  t.after(async () => { await host.close(); await rm(root, { recursive: true, force: true }); });
  await host.ready;
  await new Promise<void>(resolve => host.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(host.server.address() as { port: number }).port}`;
  const request = async (route: string, method = 'GET', body?: unknown) => {
    const response = await fetch(base + route, { method, headers: { 'x-optracall-client': '1', origin: 'http://127.0.0.1:4199', 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, value: await response.json() as any };
  };
  assert.equal((await request('/api/configuration', 'PUT', { name: 'Synthetic configuration only', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:65500/v1', model: 'synthetic', apiKey: 'synthetic-not-invoked' })).status, 200);
  const created = await request('/api/projects', 'POST', { name: 'Synthetic fixed Skill preview' });
  assert.equal(created.status, 201, JSON.stringify(created.value));
  const project = created.value.project;
  const task = (await request(`/api/projects/${project.id}/tasks`, 'POST', { name: 'Pinned analysis', assignment: makeTaskAssignment('analysis', true) })).value.task;
  const route = `/api/projects/${project.id}/tasks/${task.id}/local-assets/skill`;
  const initial = await request(route);
  assert.equal(initial.status, 200); assert.equal(initial.value.available, true);
  assert.equal(initial.value.skill.id, 'data-analysis'); assert.match(initial.value.skill.sha256, /^[a-f0-9]{64}$/);
  assert.ok(initial.value.content.some((part: any) => part.type === 'text' && part.text.length > 0));
  for (const file of ['../AGENTS.md', '/etc/passwd', 'references/../../AGENTS.md']) {
    const response = await request(route + '?file=' + encodeURIComponent(file));
    assert.equal(response.status, 400); assert.equal(response.value.code, 'task_skill_path_invalid');
    assert.equal(response.value.content, undefined);
  }
  for (const offset of ['-1', '0', 'NaN', 'Infinity', '1.5', '']) {
    const response = await request(route + '?offset=' + offset);
    assert.equal(response.status, 400); assert.equal(response.value.code, 'task_skill_offset_invalid');
    assert.equal(response.value.content, undefined);
  }
  const missing = await request(route + '?file=references/does-not-exist.md');
  assert.equal(missing.status, 404); assert.equal(missing.value.code, 'task_skill_file_unavailable');
  assert.deepEqual((await request(route + '?offset=1')).value, initial.value);
  const other = (await request('/api/projects', 'POST', { name: 'Synthetic other owner' })).value.project;
  assert.equal((await request(`/api/projects/${other.id}/tasks/${task.id}/local-assets/skill`)).status, 404);
  const noSkill = (await request(`/api/projects/${project.id}/tasks`, 'POST', { name: 'No fixed Skill' })).value.task;
  assert.deepEqual((await request(`/api/projects/${project.id}/tasks/${noSkill.id}/local-assets/skill`)).value, { available: false, reason: 'task_skill_not_enabled' });
});
