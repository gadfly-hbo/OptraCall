import { parseTaskAssignment, type TaskAssignment, type ProjectAgreement, type ProjectStage, type ProjectStageInput } from './task-assignment.ts';
import { readRunDiagnostic, type RunDiagnostic } from '../agent/run-diagnostics.ts';
import path from 'node:path';
import fs from 'node:fs/promises';
import { constants, lstatSync, unlinkSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { isProjectUploadName, PROJECT_TEXT_UPLOAD_EXTENSIONS, PROJECT_UPLOAD_MAX_BYTES } from './project-upload.ts';
import { isTaskCapability, type TaskCapability } from './task-capabilities.ts';
import { validateTaskServiceBindings, type ServiceId, type TaskServiceBinding, type TaskServiceBindings } from './service-connection-types.ts';

export const PROJECT_DIRECTORIES = ['010_draw', '020_clean', '060_reports'] as const;
export type ProjectDirectory = typeof PROJECT_DIRECTORIES[number];
export interface ProjectConfiguration { id: string; revision: number; provider: string; model: string; name: string; baseUrl: string; api?: string; thinkingLevel?: string }
export interface ProjectRun { id: string; status: 'running' | 'completed' | 'cancelled' | 'failed' | 'interrupted'; startedAt: string; settledAt?: string; diagnostic?: RunDiagnostic }
export interface UploadedFile { id: string; originalName: string; path: string; bytes: number; sha256: string; uploadedAt: string; source: { kind: 'upload' | 'copy' | 'user-save-report'; from?: string } }
export interface FeedbackTaskOrigin { handoffId: string; operationId: string; requestHash: string }
export interface PlanTaskOrigin { confirmationId: string; taskKey: string; requestHash: string }
export interface TaskRecord { serviceConnections?: TaskServiceBindings; externalDispatchBinding?: TaskServiceBinding; externalDispatchBindingRevision?: number; createRequestFingerprint?: string; createFingerprint?: string; assignment?: TaskAssignment; id: string; name: string; createdAt: string; updatedAt: string; draft: string; configuration: ProjectConfiguration; sessionStorage: 'legacy' | 'task'; sessionFile?: string; lastRun?: ProjectRun; sessionDirectory: string; simulationTools?: boolean; tradeAreaTools?: boolean; weatherTools?: boolean; modelTools?: boolean; feedbackOrigin?: FeedbackTaskOrigin; reviewDraftIds?: string[]; archivedAt?: string | null; planOrigin?: PlanTaskOrigin }
export interface ProjectDecompositionHandoffOrigin {
  goalId: string;
  handoffId: string;
  gsaPlanId: string;
  gsaPlanVersion: number;
  publicationId: string;
  publicationVersion: number;
  rowId: string;
  checkpointId: string;
}
export interface ProjectRecord { goalOrigin?: { goal: import('./strategy-goals-types.ts').GoalRef; decompositionHandoff?: ProjectDecompositionHandoffOrigin }; stages?: ProjectStage[]; agreements?: ProjectAgreement[]; schemaVersion: 2; id: string; name: string; createdAt: string; updatedAt: string; configuration: ProjectConfiguration; uploads: UploadedFile[]; archivedAt: string | null; tasks: TaskRecord[]; rootPath: string }
export interface FileNode { name: string; path: string; kind: 'file' | 'directory'; bytes?: number; children?: FileNode[] }
export class ProjectStoreFault extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

type StoredTask = Omit<TaskRecord, 'sessionDirectory'>;
type StoredProject = Omit<ProjectRecord, 'rootPath' | 'tasks'> & { tasks: StoredTask[] };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const runStates = new Set(['running', 'completed', 'cancelled', 'failed', 'interrupted']);
const maxUploadBytes = 10 * 1024 * 1024;
const maxMetadataBytes = 2 * 1024 * 1024;
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const inside = (root: string, candidate: string) => candidate !== root && candidate.startsWith(root + path.sep);
const fail = (code: string): never => { throw new ProjectStoreFault(code); };
const isoDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value));
function publicConfiguration(input: unknown): ProjectConfiguration {
  if (!object(input)) return fail('invalid_configuration');
  for (const key of ['id', 'name', 'provider', 'model', 'baseUrl']) if (typeof input[key] !== 'string' || !(input[key] as string).trim() || (input[key] as string).length > 2000) fail('invalid_configuration');
  if (!Number.isSafeInteger(input.revision) || (input.revision as number) < 1) fail('invalid_configuration');
  for (const key of ['api', 'thinkingLevel']) if (input[key] !== undefined && (typeof input[key] !== 'string' || (input[key] as string).length > 100)) fail('invalid_configuration');
  return { id: input.id as string, name: input.name as string, provider: input.provider as string, model: input.model as string, baseUrl: input.baseUrl as string, revision: input.revision as number, ...(input.api === undefined ? {} : { api: input.api as string }), ...(input.thinkingLevel === undefined ? {} : { thinkingLevel: input.thinkingLevel as string }) };
}
function projectName(value: unknown): string { if (typeof value !== 'string' || !value.trim() || value.trim().length > 80 || /[\u0000-\u001f\u007f]/.test(value)) return fail('invalid_project_name'); return value.trim(); }
function feedbackOrigin(value: unknown): FeedbackTaskOrigin {
  if (!object(value) || typeof value.handoffId !== 'string' || !uuid.test(value.handoffId) || typeof value.operationId !== 'string' || !uuid.test(value.operationId) || typeof value.requestHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.requestHash)) return fail('invalid_feedback_origin');
  return { handoffId: value.handoffId, operationId: value.operationId, requestHash: value.requestHash };
}
function planOrigin(value: unknown): PlanTaskOrigin {
  if (!object(value) || typeof value.confirmationId !== 'string' || !uuid.test(value.confirmationId) || typeof value.taskKey !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value.taskKey) || typeof value.requestHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.requestHash)) return fail('invalid_plan_origin');
  return { confirmationId: value.confirmationId, taskKey: value.taskKey, requestHash: value.requestHash };
}
function validRun(value: unknown): ProjectRun {
  if (!object(value) || typeof value.id !== 'string' || !uuid.test(value.id) || typeof value.status !== 'string' || !runStates.has(value.status) || !isoDate(value.startedAt) || (value.status === 'running' ? value.settledAt !== undefined : !isoDate(value.settledAt))) return fail('invalid_run');
  const diagnostic = readRunDiagnostic(value.diagnostic, value.status === 'completed' || value.status === 'failed' || value.status === 'cancelled' ? value.status : undefined);
  return { id: value.id, status: value.status as ProjectRun['status'], startedAt: value.startedAt, ...(value.settledAt === undefined ? {} : { settledAt: value.settledAt as string }), ...(diagnostic ? { diagnostic } : {}) };
}

export class ProjectStore {
  readonly dataRoot: string;
  readonly projectsRoot: string;
  #ready = false;
  #token = randomUUID();
  #ownsLock = false;
  #gate: Promise<unknown> = Promise.resolve();
  constructor(options: { dataRoot: string; projectsRoot: string }) {
    this.dataRoot = path.resolve(options.dataRoot); this.projectsRoot = path.resolve(options.projectsRoot);
    if (this.dataRoot === this.projectsRoot || inside(this.dataRoot, this.projectsRoot) || inside(this.projectsRoot, this.dataRoot)) fail('overlapping_data_roots');
  }
  async #directory(directory: string, recursive = false, secure = true): Promise<void> {
    try { await fs.mkdir(directory, { recursive, mode: 0o700 }); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    const entry = await fs.lstat(directory); if (!entry.isDirectory() || entry.isSymbolicLink()) fail('unsafe_directory');
    if (secure) await fs.chmod(directory, 0o700);
  }
  async #lock(): Promise<void> {
    const lockPath = path.join(this.dataRoot, '.project-store.lock');
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const handle = await fs.open(lockPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
        try { await handle.writeFile(JSON.stringify({ pid: process.pid, token: this.#token })); await handle.sync(); } finally { await handle.close(); }
        this.#ownsLock = true; return;
      } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
      const stat = await fs.lstat(lockPath); if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > 4096) fail('project_store_locked');
      let previous: unknown; try { previous = JSON.parse(await fs.readFile(lockPath, 'utf8')); } catch { fail('project_store_locked'); }
      if (!object(previous) || !Number.isSafeInteger(previous.pid) || (previous.pid as number) <= 0 || typeof previous.token !== 'string' || !uuid.test(previous.token)) return fail('project_store_locked');
      try { process.kill(previous.pid as number, 0); fail('project_store_locked'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
      const current = await fs.lstat(lockPath); if (current.ino !== stat.ino || current.dev !== stat.dev || await fs.readFile(lockPath, 'utf8') !== JSON.stringify(previous)) fail('project_store_locked');
      await fs.unlink(lockPath);
    }
    fail('project_store_locked');
  }
  async init(): Promise<void> {
    if (this.#ready) return;
    await this.#directory(this.dataRoot, true); await this.#lock();
    try {
      await this.#directory(path.join(this.dataRoot, 'projects'));
      await this.#directory(this.projectsRoot, true, false);
      for (const item of await fs.readdir(this.projectsRoot, { withFileTypes: true })) {
        // Finder writes this metadata beside project directories on macOS.
        if (item.name === '.DS_Store' && item.isFile() && !item.isSymbolicLink()) continue;
        if (!uuid.test(item.name) || !item.isDirectory() || item.isSymbolicLink()) fail('unrecognized_project_root');
        try { await fs.access(this.#metadataPath(item.name)); } catch { fail('unrecognized_project_root'); }
      }
      this.#ready = true;
      for (const item of await fs.readdir(path.join(this.dataRoot, 'projects'), { withFileTypes: true })) {
        if (!uuid.test(item.name) || !item.isDirectory() || item.isSymbolicLink()) fail('invalid_project_metadata');
        const original = await this.#readValue(item.name);
        if (object(original.value) && original.value.schemaVersion === 1) await this.#migrate(item.name, original.value, original.bytes);
      }
      await this.list();
      await fs.chmod(this.projectsRoot, 0o700);
    } catch (error) { await this.close(); throw error; }
  }
  #id(id: string): string { if (typeof id !== 'string' || !uuid.test(id)) return fail('invalid_project_id'); return id; }
  #requireReady(): void { if (!this.#ready) fail('project_store_closed'); }
  projectDirectory(id: string): string { return path.join(this.projectsRoot, this.#id(id)); }
  sessionDirectory(id: string): string { return path.join(this.dataRoot, 'projects', this.#id(id), 'sessions'); }
  #metadataPath(id: string): string { return path.join(this.dataRoot, 'projects', this.#id(id), 'project.json'); }
  #taskDirectory(projectId: string, task: StoredTask): string { return task.sessionStorage === 'legacy' ? this.sessionDirectory(projectId) : path.join(this.dataRoot, 'projects', this.#id(projectId), 'tasks', this.#id(task.id), 'sessions'); }
  #decorateTask(projectId: string, task: StoredTask): TaskRecord { return { ...task, sessionDirectory: this.#taskDirectory(projectId, task) }; }
  #decorate(project: StoredProject): ProjectRecord { return { ...project, rootPath: this.projectDirectory(project.id), tasks: project.tasks.map(task => this.#decorateTask(project.id, task)) }; }
  async #assertDirectory(directory: string): Promise<void> { const entry = await fs.lstat(directory); if (!entry.isDirectory() || entry.isSymbolicLink()) fail('unsafe_directory'); }
  async #assertProject(id: string): Promise<void> {
    this.#requireReady(); this.#id(id);
    await this.#assertDirectory(this.dataRoot); await this.#assertDirectory(path.join(this.dataRoot, 'projects')); await this.#assertDirectory(path.join(this.dataRoot, 'projects', id));
    await this.#assertDirectory(this.projectsRoot); await this.#assertDirectory(this.projectDirectory(id));
    for (const directory of PROJECT_DIRECTORIES) await this.#assertDirectory(path.join(this.projectDirectory(id), directory));
    await this.#assertDirectory(this.sessionDirectory(id));
  }
  #mutation<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#gate.then(() => { this.#requireReady(); return operation(); });
    this.#gate = result.catch(() => {}); return result;
  }
  async #write(project: StoredProject): Promise<ProjectRecord> {
    await this.#assertProject(project.id);
    const bytes = this.#metadataBytes(project);
    const file = this.#metadataPath(project.id), temporary = `${file}.${randomUUID()}.tmp`;
    const handle = await fs.open(temporary, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    await fs.rename(temporary, file); await this.#syncDirectory(path.dirname(file)); return this.#decorate(structuredClone(project));
  }
  #metadataBytes(project: StoredProject): Buffer { const bytes = Buffer.from(JSON.stringify(project, null, 2) + '\n'); if (bytes.length > maxMetadataBytes) fail('project_metadata_too_large'); return bytes; }
  async #syncDirectory(directory: string): Promise<void> { const handle = await fs.open(directory, constants.O_RDONLY); try { await handle.sync(); } finally { await handle.close(); } }
  async #controlBytes(file: string): Promise<Buffer> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const stat = await fs.lstat(file);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1 || stat.size > maxMetadataBytes) return fail('invalid_project_metadata');
      if (stat.nlink === 0) continue;
      const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const current = await handle.stat();
        if (!current.isFile() || current.nlink > 1 || current.size > maxMetadataBytes) return fail('invalid_project_metadata');
        // A valid atomic writer can replace the name after lstat or unlink the
        // opened old inode before fstat. Re-read that race; never relax actual
        // symlink/hardlink checks or read an unverified descriptor.
        if (current.nlink !== 1 || current.ino !== stat.ino || current.dev !== stat.dev) continue;
        return await handle.readFile();
      } finally { await handle.close(); }
    }
    return fail('project_metadata_changed');
  }
  async #readValue(id: string): Promise<{ value: unknown; bytes: Buffer }> {
    await this.#assertProject(id); const bytes = await this.#controlBytes(this.#metadataPath(id));
    let value: unknown; try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { return fail('invalid_project_metadata'); }
    return { value, bytes };
  }
  async #read(id: string): Promise<StoredProject> { return this.#decodeProject(id, (await this.#readValue(id)).value); }
  async #decodeProject(id: string, value: unknown): Promise<StoredProject> {
    if (!object(value) || value.schemaVersion !== 2 || value.id !== id || !isoDate(value.createdAt) || !isoDate(value.updatedAt) || !Array.isArray(value.uploads) || !Array.isArray(value.tasks) || (value.archivedAt !== null && !isoDate(value.archivedAt))) return fail('invalid_project_metadata');
    const name = projectName(value.name), configuration = publicConfiguration(value.configuration);
    const uploads: UploadedFile[] = value.uploads.map(item => {
      if (!object(item) || typeof item.id !== 'string' || !uuid.test(item.id) || typeof item.originalName !== 'string' || typeof item.path !== 'string' || !Number.isSafeInteger(item.bytes) || (item.bytes as number) < 0 || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256) || !isoDate(item.uploadedAt) || !object(item.source) || !['upload', 'copy', 'user-save-report'].includes(item.source.kind as string)) return fail('invalid_project_metadata');
      this.#relative(item.path);
      if (item.source.from !== undefined) { if (typeof item.source.from !== 'string') fail('invalid_project_metadata'); this.#relative(item.source.from as string); }
      return { id: item.id, originalName: item.originalName, path: item.path, bytes: item.bytes as number, sha256: item.sha256, uploadedAt: item.uploadedAt, source: { kind: item.source.kind as UploadedFile['source']['kind'], ...(item.source.from === undefined ? {} : { from: item.source.from as string }) } };
    });
    const tasks: StoredTask[] = [], ids = new Set<string>(); let legacy = 0;
    for (const input of value.tasks) {
      if (!object(input) || typeof input.id !== 'string' || !uuid.test(input.id) || ids.has(input.id) || !isoDate(input.createdAt) || !isoDate(input.updatedAt) || typeof input.draft !== 'string' || input.draft.length > 20000 || !['legacy', 'task'].includes(input.sessionStorage as string)) return fail('invalid_project_metadata');
      ids.add(input.id); if (input.sessionStorage === 'legacy' && ++legacy > 1) fail('invalid_project_metadata');
      const task: StoredTask = { id: input.id, name: projectName(input.name), createdAt: input.createdAt, updatedAt: input.updatedAt, draft: input.draft, configuration: publicConfiguration(input.configuration), sessionStorage: input.sessionStorage as StoredTask['sessionStorage'] };
      await this.#assertTaskDirectory(id, task);
      if (input.sessionFile !== undefined) { if (typeof input.sessionFile !== 'string') fail('invalid_project_metadata'); await this.#validateSession(id, task, input.sessionFile as string); task.sessionFile = input.sessionFile as string; }
      if (input.lastRun !== undefined) task.lastRun = validRun(input.lastRun);
      if (input.archivedAt !== undefined) { if (input.archivedAt !== null && !isoDate(input.archivedAt)) return fail('invalid_project_metadata'); task.archivedAt = input.archivedAt as string | null; }
      if (input.simulationTools !== undefined) { if (typeof input.simulationTools !== 'boolean') return fail('invalid_project_metadata'); task.simulationTools = input.simulationTools; }
      if (input.weatherTools !== undefined) { if (typeof input.weatherTools !== 'boolean') return fail('invalid_project_metadata'); task.weatherTools = input.weatherTools; }
      if (input.tradeAreaTools !== undefined) { if (typeof input.tradeAreaTools !== 'boolean') return fail('invalid_project_metadata'); task.tradeAreaTools = input.tradeAreaTools; }
      if (input.serviceConnections !== undefined) {
        try { task.serviceConnections = validateTaskServiceBindings(input.serviceConnections); } catch { return fail('invalid_project_metadata'); }
      }
      if (input.externalDispatchBinding !== undefined) {
        try {
          const checked = validateTaskServiceBindings({ github: input.externalDispatchBinding });
          if (!checked.github) return fail('invalid_project_metadata');
          task.externalDispatchBinding = checked.github;
        } catch { return fail('invalid_project_metadata'); }
      }
      if (input.externalDispatchBindingRevision !== undefined) {
        if (!Number.isSafeInteger(input.externalDispatchBindingRevision) || Number(input.externalDispatchBindingRevision) < 1) return fail('invalid_project_metadata');
        task.externalDispatchBindingRevision = Number(input.externalDispatchBindingRevision);
      }
      if (input.modelTools !== undefined) { if (typeof input.modelTools !== 'boolean') return fail('invalid_project_metadata'); task.modelTools = input.modelTools; }
      if (input.createRequestFingerprint !== undefined) {
        if (typeof input.createRequestFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.createRequestFingerprint)) return fail('invalid_project_metadata');
        task.createRequestFingerprint = input.createRequestFingerprint;
      }
      if (input.createFingerprint !== undefined) {
        if (typeof input.createFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(input.createFingerprint)) return fail('invalid_project_metadata');
        task.createFingerprint = input.createFingerprint;
      }
      if (input.assignment !== undefined) {
        try { task.assignment = parseTaskAssignment(input.assignment); } catch { return fail('invalid_project_metadata'); }
      }
      if (input.feedbackOrigin !== undefined) task.feedbackOrigin = feedbackOrigin(input.feedbackOrigin);
      if (input.planOrigin !== undefined) task.planOrigin = planOrigin(input.planOrigin);
      if (input.reviewDraftIds !== undefined) {
        if (!Array.isArray(input.reviewDraftIds) || input.reviewDraftIds.some(value => typeof value !== 'string' || !uuid.test(value)) || new Set(input.reviewDraftIds).size !== input.reviewDraftIds.length) fail('invalid_project_metadata');
        task.reviewDraftIds = [...input.reviewDraftIds as string[]];
      }
      tasks.push(task);
    }
    let agreements: ProjectAgreement[] | undefined;
    if (value.agreements !== undefined) {
      if (!Array.isArray(value.agreements) || !value.agreements.every((item, index) => object(item) && item.version === index + 1 && typeof item.text === 'string' && item.text.trim() && item.text.length <= 8000 && typeof item.operationId === 'string' && uuid.test(item.operationId) && isoDate(item.confirmedAt)) || new Set(value.agreements.map(item => item.operationId)).size !== value.agreements.length) return fail('invalid_project_metadata');
      agreements = value.agreements as ProjectAgreement[];
    }
    if (tasks.some(task => task.assignment?.agreementVersion && !agreements?.[task.assignment.agreementVersion - 1])) return fail('invalid_project_metadata');
    let stages: ProjectStage[] | undefined;
    if (value.stages !== undefined) {
      if (!Array.isArray(value.stages) || !value.stages.every((item, index) => object(item) && item.version === index + 1 && typeof item.goal === 'string' && item.goal.length <= 2000 && typeof item.condition === 'string' && item.condition.length <= 2000 && typeof item.done === 'boolean' && typeof item.operationId === 'string' && uuid.test(item.operationId) && isoDate(item.recordedAt)) || new Set(value.stages.map(item => item.operationId)).size !== value.stages.length) return fail('invalid_project_metadata');
      stages = value.stages as ProjectStage[];
    }
    let goalOrigin: ProjectRecord['goalOrigin'];
    if (value.goalOrigin !== undefined) {
      const origin=value.goalOrigin;
      if (!object(origin) || !object(origin.goal) || typeof origin.goal.goalId !== 'string' || !uuid.test(origin.goal.goalId) || !Number.isSafeInteger(origin.goal.version) || Number(origin.goal.version)<1) return fail('invalid_project_metadata');
      let decompositionHandoff: ProjectDecompositionHandoffOrigin | undefined;
      if (origin.decompositionHandoff !== undefined) {
        const h = origin.decompositionHandoff;
        if (
          !object(h) ||
          (h.goalId !== undefined && (typeof h.goalId !== 'string' || !uuid.test(h.goalId))) ||
          typeof h.handoffId !== 'string' || !uuid.test(h.handoffId) ||
          typeof h.gsaPlanId !== 'string' || !uuid.test(h.gsaPlanId) ||
          !Number.isSafeInteger(h.gsaPlanVersion) || Number(h.gsaPlanVersion) < 1 ||
          typeof h.publicationId !== 'string' || !uuid.test(h.publicationId) ||
          !Number.isSafeInteger(h.publicationVersion) || Number(h.publicationVersion) < 1 ||
          typeof h.rowId !== 'string' || !h.rowId.trim() ||
          typeof h.checkpointId !== 'string' || !h.checkpointId.trim()
        ) return fail('invalid_project_metadata');
        decompositionHandoff = {
          goalId: typeof h.goalId === 'string' ? h.goalId : origin.goal.goalId,
          handoffId: h.handoffId,
          gsaPlanId: h.gsaPlanId,
          gsaPlanVersion: Number(h.gsaPlanVersion),
          publicationId: h.publicationId,
          publicationVersion: Number(h.publicationVersion),
          rowId: h.rowId,
          checkpointId: h.checkpointId,
        };
      }
      goalOrigin={goal:{goalId:origin.goal.goalId,version:Number(origin.goal.version)},...(decompositionHandoff?{decompositionHandoff}:{})};
    }
    return { ...(goalOrigin ? {goalOrigin} : {}), ...(stages ? { stages } : {}), ...(agreements ? { agreements } : {}), schemaVersion: 2, id, name, createdAt: value.createdAt, updatedAt: value.updatedAt, configuration, uploads, archivedAt: value.archivedAt as string | null, tasks };
  }
  async #migrate(id: string, legacy: Record<string, unknown>, original: Buffer): Promise<void> {
    const task = { id: randomUUID(), name: '原有任务', createdAt: legacy.createdAt, updatedAt: legacy.updatedAt, configuration: legacy.configuration, draft: legacy.draft, sessionStorage: 'legacy', ...(legacy.sessionFile === undefined ? {} : { sessionFile: legacy.sessionFile }), ...(legacy.lastRun === undefined ? {} : { lastRun: legacy.lastRun }) };
    // Validate the complete target before writing a backup or changing the old
    // metadata. Native JSONL files and their absolute fork lineage stay in place.
    const migrated = await this.#decodeProject(id, { ...legacy, schemaVersion: 2, archivedAt: null, tasks: [task] });
    const backup = path.join(this.dataRoot, 'projects', id, 'project.v1.backup.json');
    let handle;
    try { handle = await fs.open(backup, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (!(await this.#controlBytes(backup)).equals(original)) return fail('migration_backup_conflict');
    }
    if (handle) { try { await handle.writeFile(original); await handle.sync(); } finally { await handle.close(); } }
    await fs.chmod(backup, 0o600); await this.#syncDirectory(path.dirname(backup));
    await this.#write(migrated);
  }
  async create(input: { name: string; configuration: ProjectConfiguration; reservedId?: string; goalOrigin?: ProjectRecord['goalOrigin'] }): Promise<ProjectRecord> {
    const name = projectName(input.name), configuration = publicConfiguration(input.configuration);
    return this.#mutation(async () => {
      const id = input.reservedId === undefined ? randomUUID() : this.#id(input.reservedId), now = new Date().toISOString();
      // A reserved Case operation must never adopt or overwrite an uncertain directory.
      for (const directory of [path.join(this.dataRoot, 'projects', id), this.projectDirectory(id)]) {
        try { await fs.lstat(directory); fail('project_identity_exists'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      }
      await fs.mkdir(path.join(this.dataRoot, 'projects', id), { mode: 0o700 }); await this.#directory(this.sessionDirectory(id));
      await fs.mkdir(this.projectDirectory(id), { mode: 0o700 });
      for (const directory of PROJECT_DIRECTORIES) await this.#directory(path.join(this.projectDirectory(id), directory));
      return this.#write({ ...(input.goalOrigin ? {goalOrigin:input.goalOrigin} : {}), schemaVersion: 2, id, name, configuration, uploads: [], archivedAt: null, tasks: [], createdAt: now, updatedAt: now });
    });
  }
  async list(): Promise<ProjectRecord[]> {
    this.#requireReady(); const projects: ProjectRecord[] = [];
    for (const item of await fs.readdir(path.join(this.dataRoot, 'projects'), { withFileTypes: true })) {
      if (!uuid.test(item.name) || !item.isDirectory() || item.isSymbolicLink()) fail('invalid_project_metadata');
      projects.push(this.#decorate(await this.#read(item.name)));
    }
    return projects.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }
  async get(id: string): Promise<ProjectRecord> { return this.#decorate(await this.#read(id)); }
  /** Data-context saves share the project gate with archive and existing writes. */
  withDataContextMutation<T>(projectId: string, operation: (project: ProjectRecord) => Promise<T>): Promise<T> {
    return this.#mutation(async () => { const project = await this.#read(projectId); this.#active(project); return operation(this.#decorate(project)); });
  }
  #active(project: StoredProject): void { if (project.archivedAt !== null) fail('project_archived'); }
  rename(id: string, input: string): Promise<ProjectRecord> {
    const name = projectName(input);
    return this.#mutation(async () => { const project = await this.#read(id); this.#active(project); return this.#write({ ...project, name, updatedAt: new Date().toISOString() }); });
  }
  archive(id: string): Promise<ProjectRecord> {
    return this.#mutation(async () => { const project = await this.#read(id); if (project.archivedAt !== null) return this.#decorate(project); const now = new Date().toISOString(); return this.#write({ ...project, archivedAt: now, updatedAt: now }); });
  }
  restore(id: string): Promise<ProjectRecord> {
    return this.#mutation(async () => { const project = await this.#read(id); if (project.archivedAt === null) return this.#decorate(project); return this.#write({ ...project, archivedAt: null, updatedAt: new Date().toISOString() }); });
  }
  async #assertTaskDirectory(projectId: string, task: StoredTask): Promise<void> {
    if (task.sessionStorage === 'legacy') { await this.#assertDirectory(this.sessionDirectory(projectId)); return; }
    const tasks = path.join(this.dataRoot, 'projects', this.#id(projectId), 'tasks');
    await this.#assertDirectory(tasks); await this.#assertDirectory(path.join(tasks, this.#id(task.id))); await this.#assertDirectory(this.#taskDirectory(projectId, task));
  }
  #task(project: StoredProject, taskId: string): StoredTask { this.#id(taskId); const task = project.tasks.find(task => task.id === taskId); if (!task) return fail('task_not_found'); return task; }
  async getTask(projectId: string, taskId: string): Promise<TaskRecord> { return this.#decorateTask(projectId, this.#task(await this.#read(projectId), taskId)); }
  archiveTask(projectId: string, taskId: string, options: { isBusy?: () => boolean } = {}): Promise<TaskRecord> {
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const previous = this.#task(project, taskId);
      if (previous.archivedAt) return this.#decorateTask(projectId, previous);
      if (previous.lastRun?.status === 'interrupted') return fail('task_outcome_unknown');
      if (previous.lastRun?.status === 'running' || options.isBusy?.()) return fail('task_busy');
      const now = new Date().toISOString(), task = { ...previous, archivedAt: now, updatedAt: now };
      await this.#write({ ...project, tasks: project.tasks.map(item => item.id === taskId ? task : item), updatedAt: now });
      return this.#decorateTask(projectId, task);
    });
  }
  restoreTask(projectId: string, taskId: string): Promise<TaskRecord> {
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const previous = this.#task(project, taskId); if (!previous.archivedAt) return this.#decorateTask(projectId, previous);
      const now = new Date().toISOString(), task = { ...previous, archivedAt: null, updatedAt: now };
      await this.#write({ ...project, tasks: project.tasks.map(item => item.id === taskId ? task : item), updatedAt: now });
      return this.#decorateTask(projectId, task);
    });
  }
  setStage(projectId: string, input: ProjectStageInput): Promise<ProjectStage> {
    if (!uuid.test(input.operationId) || !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0 || typeof input.goal !== 'string' || typeof input.condition !== 'string' || input.goal.length > 2000 || input.condition.length > 2000 || typeof input.done !== 'boolean') return Promise.reject(new ProjectStoreFault('invalid_project_stage'));
    const goal = input.goal.trim(), condition = input.condition.trim();
    return this.#mutation(async () => {
      const project = await this.#read(projectId), history = project.stages ?? [];
      const previous = history.at(-1), known = history.find(item => item.operationId === input.operationId);
      if (known) {
        if (known.version !== input.expectedVersion + 1 || known.goal !== goal || known.condition !== condition || known.done !== input.done) return fail('project_stage_changed');
        return known;
      }
      this.#active(project);
      if (history.length !== input.expectedVersion || input.done && (!previous || previous.done || !goal && !condition || previous.goal !== goal || previous.condition !== condition)) return fail('project_stage_changed');
      const stage = { version: history.length + 1, operationId: input.operationId, goal, condition, done: input.done, recordedAt: new Date().toISOString() };
      await this.#write({ ...project, stages: [...history, stage], updatedAt: stage.recordedAt });
      return stage;
    });
  }
  confirmAgreement(projectId: string, input: { operationId: string; expectedVersion: number; text: string }): Promise<ProjectAgreement> {
    if (!uuid.test(input.operationId) || !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0 || typeof input.text !== 'string' || !input.text.trim() || input.text.length > 8000) return Promise.reject(new ProjectStoreFault('invalid_project_agreement'));
    const text = input.text.trim();
    return this.#mutation(async () => {
      const project = await this.#read(projectId), history = project.agreements ?? [];
      const known = history.find(row => row.operationId === input.operationId);
      if (known) {
        if (known.version !== input.expectedVersion + 1 || known.text !== text) return fail('project_agreement_changed');
        return known;
      }
      this.#active(project);
      if (history.length !== input.expectedVersion) return fail('project_agreement_changed');
      if (history.at(-1)?.text === text) return history.at(-1)!;
      const confirmedAt = new Date().toISOString(), version = history.length + 1;
      const agreement = { operationId: input.operationId, version, text, confirmedAt };
      await this.#write({ ...project, agreements: [...history, agreement], updatedAt: confirmedAt });
      return agreement;
    });
  }
  createTask(projectId: string, input: { createRequestFingerprint?: string; operationId?: string; assignment?: TaskAssignment; name: string; configuration?: ProjectConfiguration; simulationTools?: boolean; tradeAreaTools?: boolean; weatherTools?: boolean; modelTools?: boolean }): Promise<TaskRecord> {
    const name = projectName(input.name);
    if (input.modelTools !== undefined && typeof input.modelTools !== 'boolean') return Promise.reject(new ProjectStoreFault('invalid_task_capability'));
    if (input.weatherTools !== undefined && typeof input.weatherTools !== 'boolean') return Promise.reject(new ProjectStoreFault('invalid_task_capability'));
    if (input.tradeAreaTools !== undefined && typeof input.tradeAreaTools !== 'boolean') return Promise.reject(new ProjectStoreFault('invalid_task_capability'));
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const assignment = input.assignment && parseTaskAssignment(input.assignment);
      if (input.operationId !== undefined && (!uuid.test(input.operationId) || !assignment)) return fail('invalid_task_creation');
      const fingerprint = input.operationId && createHash('sha256').update(JSON.stringify([name, input.configuration?.id ?? project.configuration.id, input.configuration?.revision ?? project.configuration.revision, assignment, !!input.simulationTools, !!input.tradeAreaTools, !!input.weatherTools, !!input.modelTools])).digest('hex');
      const existing = input.operationId && project.tasks.find(task => task.id === input.operationId);
      if (existing) {
        if (existing.createFingerprint !== fingerprint) return fail('task_creation_changed');
        return this.#decorateTask(projectId, existing);
      }
      if (assignment?.agreementVersion && assignment.agreementVersion !== project.agreements?.at(-1)?.version) return fail('project_agreement_changed');
      const configuration = publicConfiguration(input.configuration ?? project.configuration), id = input.operationId ?? randomUUID(), now = new Date().toISOString();
      const task: StoredTask = { ...(input.createRequestFingerprint ? {createRequestFingerprint:input.createRequestFingerprint} : {}), ...(fingerprint ? { createFingerprint: fingerprint } : {}), ...(assignment ? { assignment } : {}), id, name, createdAt: now, updatedAt: now, configuration, draft: '', sessionStorage: 'task', ...(input.simulationTools ? { simulationTools: true } : {}), ...(input.tradeAreaTools ? { tradeAreaTools: true } : {}), ...(input.weatherTools ? { weatherTools: true } : {}), ...(input.modelTools ? { modelTools: true } : {}) };
      const next = { ...project, tasks: [...project.tasks, task], updatedAt: now }; this.#metadataBytes(next);
      const tasks = path.join(this.dataRoot, 'projects', projectId, 'tasks');
      await this.#directory(tasks); await this.#directory(path.join(tasks, id)); await this.#directory(this.#taskDirectory(projectId, task));
      await this.#write(next); return this.#decorateTask(projectId, task);
    });
  }
  /** Host-only stable creation: retries read the original task, including later user edits. */
  createTaskWithFeedback(projectId: string, input: { taskId: string; name: string; draft: string; feedbackOrigin: FeedbackTaskOrigin; configuration?: ProjectConfiguration }): Promise<TaskRecord> {
    const name = projectName(input.name), origin = feedbackOrigin(input.feedbackOrigin);
    this.#id(input.taskId);
    if (typeof input.draft !== 'string' || input.draft.length > 20000) return Promise.reject(new ProjectStoreFault('invalid_draft'));
    return this.#mutation(async () => {
      const project = await this.#read(projectId), existing = project.tasks.find(task => task.id === input.taskId);
      if (existing) {
        if (!existing.feedbackOrigin || JSON.stringify(existing.feedbackOrigin) !== JSON.stringify(origin)) return fail('feedback_origin_conflict');
        return this.#decorateTask(projectId, existing);
      }
      this.#active(project);
      const now = new Date().toISOString(), task: StoredTask = { id: input.taskId, name, createdAt: now, updatedAt: now, configuration: publicConfiguration(input.configuration ?? project.configuration), draft: input.draft, sessionStorage: 'task', feedbackOrigin: origin };
      const next = { ...project, tasks: [...project.tasks, task], updatedAt: now }; this.#metadataBytes(next);
      const directory = path.join(this.dataRoot, 'projects', projectId, 'tasks');
      await this.#directory(directory); await this.#directory(path.join(directory, task.id)); await this.#directory(this.#taskDirectory(projectId, task));
      await this.#write(next); return this.#decorateTask(projectId, task);
    });
  }
  /** Host-only plan creation; a stable origin makes an uncertain create safe to read back. */
  createTaskWithPlan(projectId: string, input: { taskId: string; name: string; draft?: string; planOrigin: PlanTaskOrigin; configuration?: ProjectConfiguration; simulationTools?: boolean; tradeAreaTools?: boolean; weatherTools?: boolean; modelTools?: boolean }): Promise<TaskRecord> {
    const name = projectName(input.name), origin = planOrigin(input.planOrigin), draft = input.draft ?? '';
    for (const field of ['simulationTools', 'tradeAreaTools', 'weatherTools', 'modelTools'] as const) if (input[field] !== undefined && typeof input[field] !== 'boolean') return Promise.reject(new ProjectStoreFault('invalid_task_capability'));
    this.#id(input.taskId); if (typeof draft !== 'string' || draft.length > 20000) return Promise.reject(new ProjectStoreFault('invalid_draft'));
    return this.#mutation(async () => {
      const project = await this.#read(projectId), existing = project.tasks.find(task => task.id === input.taskId);
      if (existing) {
        if (!existing.planOrigin || JSON.stringify(existing.planOrigin) !== JSON.stringify(origin)) return fail('plan_origin_conflict');
        return this.#decorateTask(projectId, existing);
      }
      this.#active(project);
      const now = new Date().toISOString(), task: StoredTask = { id: input.taskId, name, createdAt: now, updatedAt: now, configuration: publicConfiguration(input.configuration ?? project.configuration), draft, sessionStorage: 'task', planOrigin: origin, ...(input.simulationTools ? { simulationTools: true } : {}), ...(input.tradeAreaTools ? { tradeAreaTools: true } : {}), ...(input.weatherTools ? { weatherTools: true } : {}), ...(input.modelTools ? { modelTools: true } : {}) };
      const next = { ...project, tasks: [...project.tasks, task], updatedAt: now }; this.#metadataBytes(next);
      const directory = path.join(this.dataRoot, 'projects', projectId, 'tasks');
      await this.#directory(directory); await this.#directory(path.join(directory, task.id)); await this.#directory(this.#taskDirectory(projectId, task));
      await this.#write(next); return this.#decorateTask(projectId, task);
    });
  }

  #updateTask(projectId: string, taskId: string, update: (task: StoredTask) => StoredTask | Promise<StoredTask>): Promise<TaskRecord> {
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const previous = this.#task(project, taskId); if (previous.archivedAt) return fail('task_archived');
      const now = new Date().toISOString(), task = { ...await update(previous), updatedAt: now };
      await this.#write({ ...project, tasks: project.tasks.map(item => item.id === taskId ? task : item), updatedAt: now }); return this.#decorateTask(projectId, task);
    });
  }
  saveDraft(projectId: string, taskId: string, draft: string): Promise<TaskRecord> {
    if (typeof draft !== 'string' || draft.length > 20000) return Promise.reject(new ProjectStoreFault('invalid_draft'));
    return this.#updateTask(projectId, taskId, task => ({ ...task, draft }));
  }
  /** The draft and its review receipt share the same existing atomic project
   * write, so refresh, repeat clicks and a later cleared draft cannot duplicate it. */
  appendReviewToDraft(projectId: string, taskId: string, reviewId: string, text: string): Promise<{ task: TaskRecord; appended: boolean }> {
    if (!uuid.test(reviewId) || typeof text !== 'string' || !text.trim()) return Promise.reject(new ProjectStoreFault('invalid_review_draft'));
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const previous = this.#task(project, taskId);
      if (previous.reviewDraftIds?.includes(reviewId)) return { task: this.#decorateTask(projectId, previous), appended: false };
      if (previous.archivedAt) return fail('task_archived');
      const draft = previous.draft + (previous.draft ? '\n\n' : '') + text;
      if (draft.length > 20_000) fail('review_draft_too_large');
      const now = new Date().toISOString(), task = { ...previous, draft, reviewDraftIds: [...(previous.reviewDraftIds ?? []), reviewId], updatedAt: now };
      await this.#write({ ...project, tasks: project.tasks.map(value => value.id === taskId ? task : value), updatedAt: now });
      return { task: this.#decorateTask(projectId, task), appended: true };
    });
  }
  setTaskSkill(projectId: string, taskId: string, skill: TaskAssignment['skill']) {
    return this.#updateTask(projectId, taskId, task => {
      if (!task.assignment) return fail('task_assignment_required');
      return { ...task, assignment: parseTaskAssignment({ ...task.assignment, skill }) };
    });
  }
  setTaskCapability(projectId: string, taskId: string, capability: TaskCapability, enabled: boolean): Promise<TaskRecord> {
    if (!isTaskCapability(capability) || typeof enabled !== 'boolean') return Promise.reject(new ProjectStoreFault('invalid_task_capability'));
    return this.#updateTask(projectId, taskId, task => ({ ...task, [capability]: enabled || undefined }));
  }
  setTaskServiceConnection(projectId: string, taskId: string, service: ServiceId, binding: TaskServiceBinding | undefined): Promise<TaskRecord> {
    return this.#updateTask(projectId, taskId, task => {
      const bindings = { ...task.serviceConnections };
      if (binding) bindings[service] = binding; else delete bindings[service];
      const checked = validateTaskServiceBindings(bindings);
      return { ...task, serviceConnections: Object.keys(checked).length ? checked : undefined };
    });
  }
  setTaskExternalDispatchBinding(projectId: string, taskId: string, binding: TaskServiceBinding | undefined): Promise<TaskRecord> {
    return this.#updateTask(projectId, taskId, task => {
      const nextRevision = (task.externalDispatchBindingRevision ?? 0) + 1;
      if (!binding) return { ...task, externalDispatchBinding: undefined, externalDispatchBindingRevision: nextRevision };
      const checked = validateTaskServiceBindings({ github: binding });
      if (!checked.github) return fail('invalid_project_metadata');
      return { ...task, externalDispatchBinding: checked.github, externalDispatchBindingRevision: nextRevision };
    });
  }
  async #validateSession(projectId: string, task: StoredTask, file: string): Promise<void> {
    const relative = path.relative(this.#taskDirectory(projectId, task), file);
    if (!path.isAbsolute(file) || !relative || relative.includes(path.sep) || relative.startsWith('..') || path.extname(file) !== '.jsonl') fail('invalid_session_file');
    try { const stat = await fs.lstat(file); if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) fail('invalid_session_file'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  setSession(projectId: string, taskId: string, file: string): Promise<TaskRecord> {
    return this.#updateTask(projectId, taskId, async task => { await this.#validateSession(projectId, task, file); return { ...task, sessionFile: file }; });
  }
  markRun(projectId: string, taskId: string, run: ProjectRun): Promise<TaskRecord> {
    const clean = validRun(run); return this.#updateTask(projectId, taskId, task => ({ ...task, lastRun: clean }));
  }
  clearDraftIf(projectId: string, taskId: string, expectedText: string, options?: { matchTrimmed?: boolean }): Promise<TaskRecord> {
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const previous = this.#task(project, taskId); if (previous.archivedAt) return fail('task_archived');
      const matches = options?.matchTrimmed ? previous.draft.trim() === expectedText.trim() : previous.draft === expectedText;
      if (!matches || !previous.draft) return this.#decorateTask(projectId, previous);
      const now = new Date().toISOString(), task = { ...previous, draft: '', updatedAt: now };
      await this.#write({ ...project, tasks: project.tasks.map(item => item.id === taskId ? task : item), updatedAt: now });
      return this.#decorateTask(projectId, task);
    });
  }
  #relative(relative: string): string[] {
    if (typeof relative !== 'string' || relative.length > 2000 || /[\\\u0000-\u001f\u007f]/.test(relative) || path.isAbsolute(relative)) return fail('invalid_file_path');
    const parts = relative.split('/');
    if (!PROJECT_DIRECTORIES.includes(parts[0] as ProjectDirectory) || parts.some(part => !part || part === '.' || part === '..' || part.length > 255)) return fail('invalid_file_path');
    return parts;
  }
  async #safePath(id: string, relative: string, missingLeaf = false): Promise<string> {
    await this.#assertProject(id); const parts = this.#relative(relative); let target = this.projectDirectory(id);
    for (let index = 0; index < parts.length; index++) {
      target = path.join(target, parts[index]);
      try {
        const entry = await fs.lstat(target);
        if (entry.isSymbolicLink() || (index !== parts.length - 1 && !entry.isDirectory()) || (!entry.isDirectory() && (!entry.isFile() || entry.nlink !== 1))) fail('unsafe_file_path');
      } catch (error) { if (!(missingLeaf && index === parts.length - 1 && (error as NodeJS.ErrnoException).code === 'ENOENT')) throw error; }
    }
    const projectRoot = await fs.realpath(this.projectDirectory(id));
    const actual = await fs.realpath(target).catch(async error => { if (missingLeaf && (error as NodeJS.ErrnoException).code === 'ENOENT') return path.join(await fs.realpath(path.dirname(target)), path.basename(target)); throw error; });
    if (!inside(projectRoot, actual)) fail('unsafe_file_path'); return target;
  }
  #uploadInput(name: string, value: Uint8Array, kind: 'text' | 'project-material' = 'text'): { originalName: string; bytes: Buffer } {
    const material = kind === 'project-material';
    if (typeof name !== 'string' || (material ? !isProjectUploadName(name) : !name.trim() || name.length > 200 || /[\\/\u0000-\u001f\u007f]/.test(name) || !['.csv', '.json', '.md', '.txt'].includes(path.extname(name.trim()).toLowerCase()))) fail('invalid_upload_name');
    if (!(value instanceof Uint8Array) || value.byteLength > (material ? PROJECT_UPLOAD_MAX_BYTES : maxUploadBytes)) fail('upload_too_large');
    const bytes = Buffer.from(value);
    if (!material || PROJECT_TEXT_UPLOAD_EXTENSIONS.includes(path.extname(name.trim()).toLowerCase())) {
      try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { fail('upload_requires_utf8'); }
    }
    return { originalName: name, bytes };
  }
  async #upload(id: string, input: { originalName: string; bytes: Buffer }, directory: ProjectDirectory, source: UploadedFile['source'], exclusiveName = false): Promise<UploadedFile> {
    const project = await this.#read(id); this.#active(project); const fileId = randomUUID();
    const original = input.originalName.trim(), extension = path.extname(original), stem = original.slice(0, -extension.length);
    let relative = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      const name = attempt === 0 ? original : `${stem}__${randomUUID().slice(0, 8)}${extension}`;
      relative = `${directory}/${name}`;
      const target = await this.#safePath(id, relative, true);
      const uploaded: UploadedFile = { id: fileId, originalName: input.originalName, path: relative, bytes: input.bytes.length, sha256: createHash('sha256').update(input.bytes).digest('hex'), uploadedAt: new Date().toISOString(), source };
      const next = { ...project, uploads: [...project.uploads, uploaded], updatedAt: uploaded.uploadedAt }; this.#metadataBytes(next);
      let handle;
      try { handle = await fs.open(target, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') { if (exclusiveName) fail('upload_name_conflict'); continue; } throw error; }
      try { await handle.writeFile(input.bytes); await handle.sync(); } finally { await handle.close(); }
      await this.#write(next); return uploaded;
    }
    return fail('upload_name_conflict');
  }
  upload(input: { projectId: string; name: string; bytes: Uint8Array; directory?: '010_draw' | '020_clean' }): Promise<UploadedFile> {
    const prepared = this.#uploadInput(input.name, input.bytes, 'project-material'), directory = input.directory ?? '010_draw';
    if (directory !== '010_draw' && directory !== '020_clean') return Promise.reject(new ProjectStoreFault('invalid_upload_directory'));
    return this.#mutation(() => this.#upload(input.projectId, prepared, directory, { kind: 'upload' }));
  }
  copyToClean(projectId: string, relativeRawPath: string): Promise<UploadedFile> {
    const parts = this.#relative(relativeRawPath);
    if (parts[0] !== '010_draw' || parts.length < 2) return Promise.reject(new ProjectStoreFault('copy_requires_raw_file'));
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project); const source = await this.readFile(projectId, relativeRawPath);
      const originalName = project.uploads.find(item => item.path === relativeRawPath)?.originalName ?? source.name;
      return this.#upload(projectId, this.#uploadInput(originalName, source.bytes, 'project-material'), '020_clean', { kind: 'copy', from: relativeRawPath });
    });
  }
  async tree(projectId: string, directories: readonly ProjectDirectory[] = PROJECT_DIRECTORIES): Promise<FileNode[]> {
    await this.#assertProject(projectId);
    const node = async (relative: string): Promise<FileNode> => {
      const target = await this.#safePath(projectId, relative), stat = await fs.lstat(target), name = path.basename(target);
      if (stat.isFile()) return { name, path: relative, kind: 'file', bytes: stat.size };
      const children: FileNode[] = [];
      for (const entry of (await fs.readdir(target)).sort((a, b) => a.localeCompare(b))) children.push(await node(`${relative}/${entry}`));
      return { name, path: relative, kind: 'directory', children };
    };
    return Promise.all(directories.map(directory => node(directory)));
  }
  async readFile(projectId: string, relativePath: string): Promise<{ name: string; bytes: Buffer }> {
    const target = await this.#safePath(projectId, relativePath), before = await fs.lstat(target);
    if (!before.isFile()) return fail('file_not_found');
    const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const actual = await handle.stat();
      if (!actual.isFile() || actual.nlink !== 1 || actual.ino !== before.ino || actual.dev !== before.dev) return fail('unsafe_file_path');
      return { name: path.basename(target), bytes: await handle.readFile() };
    } finally { await handle.close(); }
  }
  async observeFile(projectId: string, relativePath: string): Promise<{ sha256: string; bytes: number; observedAt: string }> {
    const target = await this.#safePath(projectId, relativePath), before = await fs.lstat(target);
    if (!before.isFile() || before.nlink !== 1) return fail('unsafe_file_path');
    const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const initial = await handle.stat();
      if (!initial.isFile() || initial.nlink !== 1 || initial.ino !== before.ino || initial.dev !== before.dev) return fail('unsafe_file_path');
      const digest = createHash('sha256'), buffer = Buffer.allocUnsafe(64 * 1024); let bytes = 0;
      for (;;) { const chunk = await handle.read(buffer, 0, buffer.length, null); if (!chunk.bytesRead) break; bytes += chunk.bytesRead; digest.update(buffer.subarray(0, chunk.bytesRead)); }
      const final = await handle.stat(), current = await fs.lstat(target);
      if (bytes !== initial.size || final.size !== initial.size || final.mtimeMs !== initial.mtimeMs || final.ctimeMs !== initial.ctimeMs || current.ino !== initial.ino || current.dev !== initial.dev || current.nlink !== 1 || current.isSymbolicLink()) return fail('file_changed_during_observation');
      return { sha256: digest.digest('hex'), bytes, observedAt: new Date().toISOString() };
    } finally { await handle.close(); }
  }
  /** Same-handle capture; feedback keeps its 10 MiB default, explicitly fixed inputs may use the upload bound. */
  async captureFeedbackFile(projectId: string, relativePath: string, maximum = maxUploadBytes): Promise<{ bytes: Buffer; sha256: string; observedAt: string }> {
    if (!Number.isSafeInteger(maximum) || maximum < 0 || maximum > PROJECT_UPLOAD_MAX_BYTES) return fail('invalid_capture_limit');
    if (!/^(020_clean|060_reports)\//.test(relativePath)) return fail('invalid_feedback_file');
    const target = await this.#safePath(projectId, relativePath), before = await fs.lstat(target, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n) return fail('unsafe_file_path');
    if (before.size > BigInt(maximum)) return fail('upload_too_large');
    const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const initial = await handle.stat({ bigint: true });
      if (!initial.isFile() || initial.nlink !== 1n || initial.ino !== before.ino || initial.dev !== before.dev) return fail('unsafe_file_path');
      const chunks: Buffer[] = []; let length = 0;
      for (;;) { const buffer = Buffer.allocUnsafe(65536), chunk = await handle.read(buffer, 0, buffer.length, null); if (!chunk.bytesRead) break; length += chunk.bytesRead; if (length > maximum) return fail('upload_too_large'); chunks.push(buffer.subarray(0, chunk.bytesRead)); }
      const final = await handle.stat({ bigint: true }), current = await fs.lstat(target, { bigint: true });
      if (BigInt(length) !== initial.size || final.size !== initial.size || final.mtimeNs !== initial.mtimeNs || final.ctimeNs !== initial.ctimeNs || current.ino !== initial.ino || current.dev !== initial.dev || current.size !== initial.size || current.mtimeNs !== initial.mtimeNs || current.ctimeNs !== initial.ctimeNs || current.nlink !== 1n || current.isSymbolicLink()) return fail('file_changed_during_observation');
      const bytes = Buffer.concat(chunks, length); return { bytes, sha256: createHash('sha256').update(bytes).digest('hex'), observedAt: new Date().toISOString() };
    } finally { await handle.close(); }
  }
  async observeFeedbackReference(projectId: string, relativePath: string): Promise<{ availability: 'available' | 'missing' | 'unavailable' | 'too_large'; observation: { sha256: string; bytes: number; observedAt: string } | null }> {
    if (!/^(020_clean|060_reports)\//.test(relativePath)) return fail('invalid_feedback_file');
    await this.#assertProject(projectId); this.#relative(relativePath);
    try {
      const target = await this.#safePath(projectId, relativePath, true), stat = await fs.lstat(target);
      if (!stat.isFile() || stat.nlink !== 1) return fail('unsafe_file_path');
      if (stat.size > maxUploadBytes) return { availability: 'too_large', observation: null };
      return { availability: 'available', observation: await this.observeFile(projectId, relativePath) };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') return { availability: 'missing', observation: null };
      if (code === 'EACCES' || code === 'EPERM') return { availability: 'unavailable', observation: null };
      throw error;
    }
  }
  saveFeedbackFile(projectId: string, operationId: string, text: string, recoverExisting = false): Promise<UploadedFile> {
    this.#id(operationId);
    const prepared = this.#uploadInput(`feedback-${operationId}.md`, Buffer.from(text, 'utf8'));
    return this.#mutation(async () => {
      const project = await this.#read(projectId); this.#active(project);
      const relativePath = `020_clean/${prepared.originalName}`, expected = createHash('sha256').update(prepared.bytes).digest('hex');
      const existing = project.uploads.find(file => file.path === relativePath);
      if (existing) {
        const observed = await this.observeFile(projectId, relativePath);
        if (existing.sha256 !== expected || observed.sha256 !== expected || observed.bytes !== prepared.bytes.length) return fail('feedback_file_changed');
        return existing;
      }
      const target = await this.#safePath(projectId, relativePath, true);
      try {
        await fs.lstat(target);
        if (!recoverExisting) return fail('feedback_file_needs_review');
        const observed = await this.observeFile(projectId, relativePath);
        if (observed.sha256 !== expected || observed.bytes !== prepared.bytes.length) return fail('feedback_file_changed');
        const file: UploadedFile = { id: randomUUID(), originalName: prepared.originalName, path: relativePath, bytes: observed.bytes, sha256: observed.sha256, uploadedAt: observed.observedAt, source: { kind: 'upload' } };
        await this.#write({ ...project, uploads: [...project.uploads, file], updatedAt: file.uploadedAt }); return file;
      } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
      return this.#upload(projectId, prepared, '020_clean', { kind: 'upload' }, true);
    });
  }
  /** Explicitly save the bytes observed now, without making the original or the copy immutable. */
  saveArtifactVersion(projectId: string, relativePath: string, operationId: string): Promise<{ file: UploadedFile; source: { sha256: string; bytes: number; observedAt: string } }> {
    return this.#mutation(async () => {
      if (!uuid.test(operationId)) return fail('invalid_operation_id');
      const project = await this.#read(projectId); this.#active(project);
      const target = await this.#safePath(projectId, relativePath), before = await fs.lstat(target, { bigint: true });
      if (!before.isFile() || before.nlink !== 1n) return fail('unsafe_file_path');
      if (before.size > BigInt(maxUploadBytes)) return fail('upload_too_large');
      const handle = await fs.open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
      let bytes: Buffer;
      try {
        const initial = await handle.stat({ bigint: true });
        if (!initial.isFile() || initial.nlink !== 1n || initial.ino !== before.ino || initial.dev !== before.dev) return fail('unsafe_file_path');
        const chunks: Buffer[] = []; let length = 0;
        for (;;) {
          const buffer = Buffer.allocUnsafe(64 * 1024), chunk = await handle.read(buffer, 0, buffer.length, null);
          if (!chunk.bytesRead) break;
          length += chunk.bytesRead; if (length > maxUploadBytes) return fail('upload_too_large');
          chunks.push(buffer.subarray(0, chunk.bytesRead));
        }
        const final = await handle.stat({ bigint: true }), current = await fs.lstat(target, { bigint: true });
        if (BigInt(length) !== initial.size || final.size !== initial.size || final.mtimeNs !== initial.mtimeNs || final.ctimeNs !== initial.ctimeNs || current.ino !== initial.ino || current.dev !== initial.dev || current.size !== initial.size || current.mtimeNs !== initial.mtimeNs || current.ctimeNs !== initial.ctimeNs || current.nlink !== 1n || current.isSymbolicLink()) return fail('file_changed_during_observation');
        bytes = Buffer.concat(chunks, length);
      } finally { await handle.close(); }
      const source = { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, observedAt: new Date().toISOString() };
      const extension = path.extname(relativePath), suffix = /^\.[a-z0-9_-]{1,20}$/i.test(extension) ? extension : '.bin';
      const file = await this.#upload(projectId, { originalName: `adopted-${operationId}${suffix}`, bytes }, '060_reports', { kind: 'copy', from: relativePath }, true);
      const check = await this.observeFile(projectId, file.path);
      if (check.sha256 !== source.sha256 || check.bytes !== source.bytes) return fail('file_changed_during_observation');
      return { file, source };
    });
  }
  async saveReport(projectId: string, name: string, text: string): Promise<UploadedFile> {
    if (typeof name !== 'string' || !['.md', '.txt'].includes(path.extname(name.trim()).toLowerCase())) return fail('invalid_report_name');
    if (typeof text !== 'string') return fail('invalid_report_text');
    const prepared = this.#uploadInput(name, Buffer.from(text, 'utf8'));
    return this.#mutation(() => this.#upload(projectId, prepared, '060_reports', { kind: 'user-save-report' }));
  }
  async writeBoundReport(projectId: string, taskId: string, filename: string, content: string, context: {
    signal: AbortSignal; requestId: string; sessionId: string; toolCallId: string; assertCurrent(): void;
    beforePublication?(input: { projectId: string; taskId: string; relativePath: string; sha256: string; bytes: number }): void;
  }) {
    if (typeof filename !== 'string' || !filename.trim() || filename === '.' || filename === '..' ||
        Buffer.byteLength(filename, 'utf8') > 255 || /[\\/\u0000-\u001f\u007f]/u.test(filename)) fail('invalid_report_name');
    if (typeof content !== 'string' || Buffer.from(content, 'utf8').toString('utf8') !== content) fail('invalid_report_text');
    const bytes = Buffer.from(content, 'utf8');
    if (bytes.length > PROJECT_UPLOAD_MAX_BYTES) fail('upload_too_large');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const assertCurrent = () => { context.signal.throwIfAborted(); context.assertCurrent(); };
    assertCurrent();
    return this.#mutation(async () => {
      assertCurrent();
      const project = await this.#read(projectId);
      this.#active(project); if (this.#task(project, taskId).archivedAt) return fail('task_archived');
      const relativePath = '060_reports/' + filename;
      const target = await this.#safePath(projectId, relativePath, true);
      const directory = path.dirname(target), identity = await fs.lstat(directory, { bigint: true });
      const temporary = path.join(directory, '.optracall-report-' + randomUUID() + '.tmp');
      const checkDirectory = async () => {
        await this.#safePath(projectId, '060_reports');
        const current = await fs.lstat(directory, { bigint: true });
        if (!current.isDirectory() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino) fail('unsafe_directory');
      };
      assertCurrent();
      const handle = await fs.open(temporary, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
      let published = false, temporaryRemoved = false;
      try {
        const opened = await handle.stat({ bigint: true });
        const matches = (current: typeof opened) => current.isFile() && current.dev === opened.dev && current.ino === opened.ino;
        const checkStaging = async (size: number) => {
          const staged = await fs.lstat(temporary, { bigint: true }).catch(() => fail('report_staging_unverified'));
          if (!matches(staged) || staged.nlink !== 1n || staged.size !== BigInt(size)) fail('report_staging_unverified');
        };
        await checkDirectory();
        await checkStaging(0);
        assertCurrent();
        await handle.writeFile(bytes); await handle.sync();
        assertCurrent();
        await checkDirectory();
        await checkStaging(bytes.length);
        assertCurrent();
        if (context.beforePublication) {
          const prior = await fs.lstat(target).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error;
            return undefined;
          });
          if (prior) fail('report_name_conflict');
          assertCurrent();
          context.beforePublication({ projectId, taskId, relativePath, sha256, bytes: bytes.length });
        }
        try { await fs.link(temporary, target); }
        catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') fail('report_name_conflict'); throw error; }
        published = true;
        await checkDirectory();
        const staged = lstatSync(temporary, { bigint: true }), linked = lstatSync(target, { bigint: true });
        if (!matches(staged) || !matches(linked)) {
          // Roll back only a new link that is still tied to the staging name.
          // Preserve unrelated files and any name whose identity is uncertain.
          if (staged.dev === linked.dev && staged.ino === linked.ino && linked.nlink > 1n) unlinkSync(target);
          fail('report_publication_unverified');
        }
        await fs.unlink(temporary);
        temporaryRemoved = true;
        await this.#syncDirectory(directory);
        await checkDirectory();
        const saved = await this.observeFile(projectId, relativePath);
        const installed = await fs.lstat(target, { bigint: true });
        if (!matches(installed) || installed.nlink !== 1n || installed.size !== BigInt(bytes.length) ||
            saved.sha256 !== sha256 || saved.bytes !== bytes.length) fail('report_publication_unverified');
        assertCurrent();
      } catch (error) {
        if (published) fail('report_publication_unverified');
        throw error;
      } finally {
        try {
          if (!temporaryRemoved) {
            const opened = await handle.stat({ bigint: true });
            const staged = await fs.lstat(temporary, { bigint: true }).catch((error: NodeJS.ErrnoException) => {
              if (error.code !== 'ENOENT') throw error;
            });
            if (staged?.isFile() && staged.dev === opened.dev && staged.ino === opened.ino) await fs.unlink(temporary);
          }
        } finally { await handle.close(); }
      }
      return { projectId, taskId, filename, path: target, relativePath, sha256,
        bytes: bytes.length, requestId: context.requestId, sessionId: context.sessionId, toolCallId: context.toolCallId };
    });
  }
  async close(): Promise<void> {
    await this.#gate; this.#ready = false;
    if (!this.#ownsLock) return;
    const file = path.join(this.dataRoot, '.project-store.lock');
    const stat = await fs.lstat(file); if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) fail('project_store_lock_changed');
    let value: unknown; try { value = JSON.parse(await fs.readFile(file, 'utf8')); } catch { fail('project_store_lock_changed'); }
    if (!object(value) || value.token !== this.#token || value.pid !== process.pid) fail('project_store_lock_changed');
    await fs.unlink(file); this.#ownsLock = false;
  }
}
