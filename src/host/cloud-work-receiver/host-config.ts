import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { MAX_RECEIVER_CONFIG_BYTES, parseCloudReceiverConfiguration } from './config.ts';
import type { CloudWorkReceiverConfig } from './types.ts';
import { ExternalWorkError } from '../external-work-types.ts';

export type CloudReceiverConfigurationRegistry = {
  configured: boolean;
  issue?: 'cloud_receiver_configuration_invalid' | 'cloud_receiver_configuration_unavailable';
  configFor(repository?: string): CloudWorkReceiverConfig | null;
};
const unavailable = (issue?: CloudReceiverConfigurationRegistry['issue']): CloudReceiverConfigurationRegistry => ({ configured: false, ...(issue ? { issue } : {}), configFor: () => null });

/** Only local trusted startup input is read here. Invalid external setup never
 * prevents internal work/MCP, and no GitHub/model/network action occurs. */
export async function loadCloudReceiverConfigurations(options: { file?: string; dataRoot: string }): Promise<CloudReceiverConfigurationRegistry> {
  const file = options.file ?? path.join(options.dataRoot, 'cloud-work-receivers.json');
  if (!path.isAbsolute(file) || file.includes('\0')) return unavailable('cloud_receiver_configuration_invalid');
  let handle;
  try {
    handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_RECEIVER_CONFIG_BYTES || stat.mode & 0o022 || typeof process.getuid === 'function' && stat.uid !== process.getuid()) return unavailable('cloud_receiver_configuration_invalid');
    const bytes = await handle.readFile();
    if (bytes.length !== stat.size) return unavailable('cloud_receiver_configuration_invalid');
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
    const record = typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
    let configs: CloudWorkReceiverConfig[];
    if (record?.schema !== undefined) {
      if (record.schema !== 1 || Object.keys(record).some(key => !['schema', 'receivers'].includes(key)) || !Array.isArray(record.receivers) || record.receivers.length > 50) return unavailable('cloud_receiver_configuration_invalid');
      configs = record.receivers.map(parseCloudReceiverConfiguration);
    } else configs = [parseCloudReceiverConfiguration(value)];
    if (new Set(configs.map(config => config.repository)).size !== configs.length || new Set(configs.map(config => config.repositoryId)).size !== configs.length) return unavailable('cloud_receiver_configuration_invalid');
    return { configured: configs.length > 0, configFor(repository) {
      const selected = repository ? configs.find(config => config.repository === repository.toLowerCase()) : configs.length === 1 ? configs[0] : undefined;
      return selected ? structuredClone(selected) : null;
    } };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' && !options.file) return unavailable();
    if (error instanceof SyntaxError || error instanceof TypeError || error instanceof ExternalWorkError || (error as NodeJS.ErrnoException).code === 'ELOOP') return unavailable('cloud_receiver_configuration_invalid');
    return unavailable('cloud_receiver_configuration_unavailable');
  } finally { await handle?.close(); }
}
