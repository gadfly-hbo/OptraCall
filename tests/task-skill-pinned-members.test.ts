import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { packageIdentity } from '../src/agent/skill-catalog.ts';
import { readTaskSkillPackageFile } from '../src/agent/task-skill-read.ts';

test('every bound fixed Skill read is covered by the same package member set as its pinned digest', async t => {
  const baseDir = await mkdtemp(path.join(os.tmpdir(), 'optracall-fixed-members-'));
  t.after(() => rm(baseDir, { recursive: true, force: true }));
  await writeFile(path.join(baseDir, 'SKILL.md'), '# Fixed synthetic instructions');
  const originalHash = packageIdentity(path.join(baseDir, 'SKILL.md'));
  const ignored = ['__pycache__/not-pinned.txt', 'outside-cache.pyc', 'node_modules/not-pinned.txt', 'references/__pycache__/not-pinned.txt'];
  for (const file of ignored) {
    await mkdir(path.dirname(path.join(baseDir, file)), { recursive: true });
    await writeFile(path.join(baseDir, file), 'UNPINNED_BODY_MUST_NOT_READ');
  }
  assert.equal(packageIdentity(path.join(baseDir, 'SKILL.md')), originalHash);
  const read = (file: string) => readTaskSkillPackageFile({ baseDir, file, signal: new AbortController().signal, toolCallId: 'synthetic-pinned-member' });
  for (const file of ignored) await assert.rejects(read(file), { code: 'task_skill_file_unavailable' });
  for (const file of ['references/approved.md', 'scripts/approved.py', 'templates/approved.md']) {
    await mkdir(path.dirname(path.join(baseDir, file)), { recursive: true });
    await writeFile(path.join(baseDir, file), `PINNED_BODY ${file}`);
    assert.ok((await read(file)).content.some(part => part.text.includes(`PINNED_BODY ${file}`)));
  }
  assert.notEqual(packageIdentity(path.join(baseDir, 'SKILL.md')), originalHash);
});
