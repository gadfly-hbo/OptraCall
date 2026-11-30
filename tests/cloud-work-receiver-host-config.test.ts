import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, symlink, link, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadCloudReceiverConfigurations } from '../src/host/cloud-work-receiver/host-config.ts';
import { receiverConfig } from './cloud-work-receiver-helpers.ts';

async function fixture(t: import('node:test').TestContext) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'optracall-receiver-config-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, file: path.join(root, 'cloud-work-receivers.json') };
}

test('normal default startup discovers a local repository registry without querying any external service', async t => {
  const { root, file } = await fixture(t);
  assert.deepEqual(await loadCloudReceiverConfigurations({ dataRoot: root }).then(value => [value.configured, value.issue, value.configFor()]), [false, undefined, null]);
  await writeFile(file, JSON.stringify({ schema: 1, receivers: [receiverConfig({ repository: 'Acme/First' }), receiverConfig({ repository: 'acme/second', repositoryId: '456' })] }), { mode: 0o600 });
  const registry = await loadCloudReceiverConfigurations({ dataRoot: root });
  assert.equal(registry.configured, true);
  assert.equal(registry.configFor(), null, 'multiple repositories are never silently selected');
  assert.equal(registry.configFor('ACME/FIRST')!.repository, 'acme/first');
  assert.equal(registry.configFor('outside/repo'), null);
  registry.configFor('acme/first')!.trustedWriterIds.push('9999');
  assert.deepEqual(registry.configFor('acme/first')!.trustedWriterIds, ['9001']);
});

for (const value of ['{bad json', { schema: 2, receivers: [] }, { ...receiverConfig(), genesisCommit: undefined }, { schema: 1, receivers: [receiverConfig(), receiverConfig()] }]) test(`invalid local receiver config blocks only external setup: ${JSON.stringify(value).slice(0,50)}`, async t => {
  const { root, file } = await fixture(t);
  await writeFile(file, typeof value === 'string' ? value : JSON.stringify(value), { mode: 0o600 });
  const registry = await loadCloudReceiverConfigurations({ dataRoot: root });
  assert.equal(registry.configured, false);
  assert.equal(registry.issue, 'cloud_receiver_configuration_invalid');
  assert.equal(registry.configFor('acme/synthetic'), null);
});

test('unsafe, oversized, linked and explicitly missing configuration never becomes authority', async t => {
  const { root, file } = await fixture(t);
  await writeFile(file, JSON.stringify(receiverConfig()), { mode: 0o600 });
  const alias = path.join(root, 'alias.json');
  await symlink(file, alias);
  assert.equal((await loadCloudReceiverConfigurations({ dataRoot: root, file: alias })).configured, false);
  await link(file, path.join(root, 'hardlink.json'));
  assert.equal((await loadCloudReceiverConfigurations({ dataRoot: root })).configured, false);
  await rm(path.join(root, 'hardlink.json'));
  await chmod(file, 0o666);
  assert.equal((await loadCloudReceiverConfigurations({ dataRoot: root })).configured, false);
  await chmod(file, 0o600);
  await writeFile(file, ' '.repeat(65537));
  assert.equal((await loadCloudReceiverConfigurations({ dataRoot: root })).configured, false);
  assert.equal((await loadCloudReceiverConfigurations({ dataRoot: root, file: path.join(root, 'missing') })).issue, 'cloud_receiver_configuration_unavailable');
});
