/**
 * E12b：云端接单器就绪核定。
 * 依据 spec §5「产品核对就绪事实…不默认扩大现有 GitHub 凭据权限、不未经授权写 workflow/仓库设置」、
 * §6.1「无法证明就不标就绪、不降级为任意评论授权」、cloud-receiver-design §7、
 * cloud-receiver-research「保护分支」。
 *
 * 只有全部证明可得才 ready:true：受审代码版本上 workflow 文件存在、受信写者为安装时登记的
 * 稳定 ID、状态 ref 存在、ref 保护可证明（强制/禁 force/限制写者）、固定 workflow 的 run
 * 关系可证明。任何缺配置/权限不足/保护撤销/证明不可得返回 ready:false＋reason；
 * Host 默认未配置（config=null）时 ready:false 且零探针调用——不猜测、不自动安装。
 */
import type { CloudRunIdentity, CloudWorkReceiverConfig } from './types.ts';

export type CloudReceiverProtectionEvidence = {
  enforced: boolean;
  allowsForcePushes: boolean;
  restrictsPushToTrustedWriters: boolean;
};

/** 只读证明探针；GitHub REST 实现见 github-rest.ts。所有方法只读，不安装、不写任何设置。 */
export type CloudReceiverReadinessProbe = {
  /** null = 受审代码版本证明不可得。 */
  readWorkflowFileAtReviewedCommit(): Promise<{ exists: boolean } | null>;
  /** null = 状态 ref 缺失。 */
  readStateRef(): Promise<{ commitSha: string } | null>;
  /** null = 保护证明不可得（权限不足等）。 */
  readStateRefProtection(): Promise<CloudReceiverProtectionEvidence | null>;
  /** null = 固定 workflow 无可读 run，run 关系不可证明。 */
  readReceiverRun(): Promise<CloudRunIdentity | null>;
};

export type CloudReceiverReadinessReason =
  | 'not-configured'
  | 'config-invalid'
  | 'workflow-missing'
  | 'reviewed-code-unproven'
  | 'state-ref-missing'
  | 'state-ref-unproven'
  | 'protection-unproven'
  | 'protection-revoked'
  | 'run-unproven';

export type CloudReceiverCheckState = 'pass' | 'fail' | 'unproven';

export type CloudReceiverReadiness = {
  ready: boolean;
  reason?: CloudReceiverReadinessReason;
  checks: {
    config: CloudReceiverCheckState;
    workflowFile: CloudReceiverCheckState;
    stateRef: CloudReceiverCheckState;
    protection: CloudReceiverCheckState;
    runRelationship: CloudReceiverCheckState;
  };
};

type Checks = CloudReceiverReadiness['checks'];

function unproven(checks: Checks, reason: CloudReceiverReadinessReason): CloudReceiverReadiness {
  return { ready: false, reason, checks };
}

function isTrustedWriterId(value: unknown): value is string {
  // 安装时登记的稳定 ID：GitHub 用户/应用数值 ID。机器人显示名不是身份。
  return typeof value === 'string' && /^\d+$/.test(value);
}

export function isCloudReceiverConfigValid(config: CloudWorkReceiverConfig): boolean {
  return typeof config.repository === 'string' && config.repository.length > 0
    && typeof config.workflowPath === 'string' && config.workflowPath.length > 0
    && typeof config.reviewedCodeSha === 'string' && /^[a-f0-9]{40}$/.test(config.reviewedCodeSha)
    && Array.isArray(config.trustedWriterIds) && config.trustedWriterIds.length > 0
    && config.trustedWriterIds.every(isTrustedWriterId);
}

/**
 * 就绪核定。config 为 null（Host 默认未配置）时 ready:false 且不调用任何探针。
 * 探针异常一律视为证明不可得（unproven），绝不猜 ready。
 */
export async function assessCloudReceiverReadiness(
  config: CloudWorkReceiverConfig | null,
  probe: CloudReceiverReadinessProbe,
): Promise<CloudReceiverReadiness> {
  const checks: Checks = { config: 'unproven', workflowFile: 'unproven', stateRef: 'unproven', protection: 'unproven', runRelationship: 'unproven' };
  if (config === null) return unproven(checks, 'not-configured');
  if (!isCloudReceiverConfigValid(config)) {
    checks.config = 'fail';
    return unproven(checks, 'config-invalid');
  }
  checks.config = 'pass';

  // 1) 受审代码版本上 workflow 文件存在（固定 repository/workflowPath/reviewedCodeSha）。
  let workflowEvidence: { exists: boolean } | null;
  try {
    workflowEvidence = await probe.readWorkflowFileAtReviewedCommit();
  } catch {
    workflowEvidence = null;
  }
  if (workflowEvidence === null) {
    checks.workflowFile = 'unproven';
    return unproven(checks, 'reviewed-code-unproven');
  }
  if (!workflowEvidence.exists) {
    checks.workflowFile = 'fail';
    return unproven(checks, 'workflow-missing');
  }
  checks.workflowFile = 'pass';

  // 2) 可信持久状态存储：状态 ref 必须已存在（真实创建属于维护者一次性接入）。
  let refEvidence: { commitSha: string } | null;
  try {
    refEvidence = await probe.readStateRef();
  } catch {
    checks.stateRef = 'unproven';
    return unproven(checks, 'state-ref-unproven');
  }
  if (refEvidence === null) {
    checks.stateRef = 'fail';
    return unproven(checks, 'state-ref-missing');
  }
  checks.stateRef = 'pass';

  // 3) 保护可证明：强制保护、禁止 force push、写入限制到受信主体；撤销/不可得均不 ready。
  let protection: CloudReceiverProtectionEvidence | null;
  try {
    protection = await probe.readStateRefProtection();
  } catch {
    protection = null;
  }
  if (protection === null) {
    checks.protection = 'unproven';
    return unproven(checks, 'protection-unproven');
  }
  if (!protection.enforced || protection.allowsForcePushes || !protection.restrictsPushToTrustedWriters) {
    checks.protection = 'fail';
    return unproven(checks, 'protection-revoked');
  }
  checks.protection = 'pass';

  // 4) run 关系可证明：固定 workflow 的最近 run 可读，且 repository/workflowPath/受审代码
  //    版本与配置一致、写者是登记的受信稳定 ID。
  let run: CloudRunIdentity | null;
  try {
    run = await probe.readReceiverRun();
  } catch {
    run = null;
  }
  if (run === null
    || run.repository !== config.repository
    || run.workflowPath !== config.workflowPath
    || run.reviewedCodeSha !== config.reviewedCodeSha
    || !config.trustedWriterIds.includes(run.writerId)) {
    checks.runRelationship = 'fail';
    return unproven(checks, 'run-unproven');
  }
  checks.runRelationship = 'pass';

  return { ready: true, checks };
}
