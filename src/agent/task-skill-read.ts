import path from 'node:path';
import { realpathSync, lstatSync, readFileSync } from 'node:fs';
import { readProjectFileText } from './project-files.ts';
import { isSkillPackageMemberName } from './skill-catalog.ts';

export function taskSkillError(code: string) { const error = new Error(code) as Error & { code: string }; error.code = code; return error; }
export async function readTaskSkillPackageFile(input: { baseDir: string; file: unknown; offset?: number; limit?: number; signal: AbortSignal; toolCallId: string }) {
  const rel = typeof input.file === 'string' && input.file.trim() ? input.file.trim() : 'SKILL.md';
  if (rel.startsWith('/') || rel.includes('\\') || rel.includes('\0') || rel.split('/').some(seg => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    throw taskSkillError('task_skill_path_invalid');
  }
  if (rel.split('/').some(seg => !isSkillPackageMemberName(seg))) throw taskSkillError('task_skill_file_unavailable');
  const baseReal = realpathSync(input.baseDir);
  const candidate = path.resolve(baseReal, rel);
  if (!candidate.startsWith(baseReal + path.sep)) throw taskSkillError('task_skill_path_invalid');
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(candidate); } catch { throw taskSkillError('task_skill_file_unavailable'); }
  if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1 || stat.size > 4 * 1024 * 1024) throw taskSkillError('task_skill_file_unavailable');
  if (!realpathSync(candidate).startsWith(baseReal + path.sep)) throw taskSkillError('task_skill_path_invalid');
  const read = await readProjectFileText({
    bytes: readFileSync(candidate),
    signal: input.signal,
    toolCallId: input.toolCallId,
    ...(input.offset === undefined ? {} : { offset: input.offset }),
    ...(input.limit === undefined ? {} : { limit: input.limit }),
  });
  return { rel, content: read.content, details: read.details as Record<string, unknown> };
}

