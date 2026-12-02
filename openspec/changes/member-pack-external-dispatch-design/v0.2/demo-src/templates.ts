export { renderExternalWorkIssue } from '../../../../../src/host/external-work-issue.ts';
export { renderExternalWorkControl } from '../../../../../src/host/external-work-control.ts';
export { parseOptraCallWorkV2Register } from '../../../../../src/host/external-work-v2.ts';
export { sha256Hex } from './crypto.js';
export function fixture(input: Record<string, string> = {}) {
  const validFrom='2026-12-02T00:00:00.000Z', validUntil='2026-12-03T00:00:00.000Z';
  const grant = {grantId:'demo-grant-170-v02',grantVersion:1,projectId:'demo-project-170',taskId:'demo-task-170',
    goal:input.goal ?? '编写复购分析方法模板',scope:input.scope ?? '提供30/60/90天窗口的抽象方法和空表模板',forbidden:input.forbidden ?? '不得索要企业订单、手机号或内部经营明细',
    repository:{stableId:'demo-org/member-work',visibility:input.visibility ?? 'private'},assetRefs:[],disclosures:[],
    enterprise:'演示企业',enterpriseId:'demo-enterprise',allowedExecutors:['90001','90002'],allowedGitHubAccounts:['90001','90002'],
    protocol:'optracall-work/v2',connection:{stableId:'demo-connection',accountId:'90001'},validFrom,validUntil,
    resourcePolicy:{maxWorks:1,windowHours:24},autoResumeAllowed:true,createdAt:validFrom};
  const work={workId:'demo-work-170-v02',projectId:grant.projectId,taskId:grant.taskId,grantId:grant.grantId,grantVersion:1,revision:1,
    summary:input.summary ?? '整理复购分析方法模板',deliveryCriteria:input.criteria ?? '交付方法说明及仅使用合成样例的脚本，供原Agent核验',inputs:[],status:'authorized',createdAt:validFrom,updatedAt:validFrom};
  return {grant,work};
}
