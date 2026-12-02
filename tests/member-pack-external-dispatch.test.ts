import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import {
  evaluateResourceAccess,
  isDataResourceGrant,
  isExternalWorkResourceGrant,
  type ResourceAuthorizationGrant,
  type ResourceGrantOperation,
} from '../extensions/business-plugins/studio/enterprise-pack.ts';
import { ResourceGrantStore } from '../src/host/resource-grant-store.ts';
import { ExternalWorkStore } from '../src/host/external-work-store.ts';
import {
  ExternalDispatch,
  evaluateWorkMemberPackReadability,
  externalCloudCancelRequestId,
  type MemberPackDispatchPolicyContext,
  type ExternalGrantInput,
} from '../src/host/external-dispatch.ts';
import { ExternalPublisher } from '../src/host/external-publish.ts';
import { createExternalAgentPort } from '../src/host/external-agent-port.ts';
import { ExternalCloudPull } from '../src/host/external-cloud-pull.ts';
import { renderExternalWorkIssue } from '../src/host/external-work-issue.ts';
import { parseOptraCallWorkV2Register } from '../src/host/external-work-v2.ts';
import { ProjectStore } from '../src/host/project-store.ts';
import { createHost } from '../src/host/server.ts';
import { memberPackPolicyReasonText } from '../src/host/ui/external-dispatch-client.ts';
import { cloudStatePath } from '../src/host/cloud-work-receiver/cas.ts';
import { CLOUD_WORK_STATE_SCHEMA } from '../src/host/cloud-work-receiver/types.ts';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

async function authorizeConfirmed(dispatch: ExternalDispatch, projectId: string, taskId: string, input: ExternalGrantInput) {
  const preview = await dispatch.previewOutbound(projectId, taskId, input);
  return dispatch.authorize(projectId, taskId, { ...input, confirmedOutbound: preview.confirmedOutbound });
}

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'optracall-mp-ext-'));
  try { return await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }); }
}

test('AC02: ResourceGrantStore & evaluateResourceAccess strictly isolate external-work-zero-excerpt and fail-closed on unknown ops', async () => {
  await withTempDir(async dir => {
    const store = new ResourceGrantStore(dir);
    const enterpriseId = randomUUID();
    const projectId = randomUUID();

    // Valid external-work grant
    const extGrant = store.grant({
      enterpriseId,
      grantor: 'Studio Authority',
      grantorVerifiedBy: 'host',
      grantBasis: '允许零摘录外派',
      subjectType: 'project',
      subjectId: projectId,
      resourceKind: 'external-work',
      operations: ['external-work-zero-excerpt'],
      scope: {},
      validTo: new Date(Date.now() + 3_600_000).toISOString(),
    });
    assert.equal(extGrant.resourceKind, 'external-work');
    assert.deepEqual(extGrant.operations, ['external-work-zero-excerpt']);
    assert.equal(isExternalWorkResourceGrant(extGrant), true);
    assert.equal(isDataResourceGrant(extGrant), false);

    // Reject mixing data operations, non-project subject, non-empty scope, purposeKeys, resourceRef
    assert.throws(() => store.grant({
      enterpriseId, grantor: 'A', grantBasis: 'b', subjectType: 'project', subjectId: projectId,
      resourceKind: 'external-work', operations: ['external-work-zero-excerpt', 'read-definition'], scope: {},
    }), /invalid_external_work_grant/);
    assert.throws(() => store.grant({
      enterpriseId, grantor: 'A', grantBasis: 'b', subjectType: 'principal', subjectId: 'user-1',
      resourceKind: 'external-work', operations: ['external-work-zero-excerpt'], scope: {},
    }), /invalid_external_work_grant/);
    assert.throws(() => store.grant({
      enterpriseId, grantor: 'A', grantBasis: 'b', subjectType: 'project', subjectId: projectId,
      resourceKind: 'external-work', operations: ['external-work-zero-excerpt'], scope: { stores: ['S1'] },
    }), /invalid_external_work_grant/);
    assert.throws(() => store.grant({
      enterpriseId, grantor: 'A', grantBasis: 'b', subjectType: 'project', subjectId: projectId,
      resourceKind: 'external-work', operations: ['external-work-zero-excerpt'], purposeKeys: ['*'], scope: {},
    }), /invalid_external_work_grant/);
    assert.throws(() => store.grant({
      enterpriseId, grantor: 'A', grantBasis: 'b', subjectType: 'project', subjectId: projectId,
      resourceKind: 'detail', operations: ['external-work-zero-excerpt'], scope: {},
    }), /invalid_external_work_grant/);
    assert.throws(() => store.grant({
      enterpriseId, grantor: 'A', grantBasis: 'b', subjectType: 'project', subjectId: projectId,
      resourceKind: 'detail', operations: ['unknown-future-op' as ResourceGrantOperation], scope: {},
    }), /invalid_grant_operations/);

    // evaluateResourceAccess: external-work grant grants external-work-zero-excerpt ONLY — zero data read rights!
    const allGrants: ResourceAuthorizationGrant[] = [extGrant];
    assert.equal(evaluateResourceAccess(allGrants, { operation: 'external-work-zero-excerpt' }).allowed, true);
    assert.equal(evaluateResourceAccess(allGrants, { operation: 'read-definition' }).allowed, false);
    assert.equal(evaluateResourceAccess(allGrants, { operation: 'cite-summary' }).allowed, false);
    assert.equal(evaluateResourceAccess(allGrants, { operation: 'read-detail-recalculate' }).allowed, false);

    // Unknown operation MUST fail-closed and NEVER fall through to read-detail-recalculate!
    const unknownEval = evaluateResourceAccess(allGrants, { operation: 'unknown-future-op' as ResourceGrantOperation });
    assert.equal(unknownEval.allowed, false);
    assert.equal(unknownEval.restrictionReason, 'unknown_resource_grant_operation');
    assert.equal(unknownEval.neverTreatAsZero, true);
  });
});

test('AC03/AC04/AC05/AC06/AC07/AC08/AC10/AC11: End-to-end memberPackPolicy freeze, masking, zero-excerpt, finite cancel, audit-only pull & rollback', async () => {
  await withTempDir(async dir => {
    const store = new ExternalWorkStore({ dataRoot: dir });
    await store.init();
    const projectId = randomUUID();
    const taskId = randomUUID();
    const enterpriseId = randomUUID();
    const extGrantId = randomUUID();
    const connId = randomUUID();
    const repo = 'demo-org/member-work';
    const accountId = '90001';

    let policyAllowed = true;
    let scopeMode: 'none' | 'deny-detail' | 'allowlist' = 'deny-detail';
    let restricted = true;
    let permissionDigest = sha256('epoch-1');
    let bindingRevision = 1;
    let visibility: 'private' | 'public' | 'unknown' = 'private';
    let effectiveValidUntil = new Date(Date.now() + 6 * 3_600_000).toISOString();
    const dispatchedBodies: Array<{ action: string; body: string }> = [];

    const policyCtx = (): MemberPackDispatchPolicyContext => ({
      restricted,
      allowed: policyAllowed,
      reason: policyAllowed ? 'eligible' : 'external_work_grant_revoked',
      enterpriseId,
      scopeMode,
      permissionDigest,
      grantIds: policyAllowed ? [extGrantId] : [],
      effectiveValidUntil,
      binding: { connectionId: connId, accountId, revision: bindingRevision, selectionDigest: sha256(`selection-${bindingRevision}`), repositories: [repo] },
    });

    const publisher = new ExternalPublisher({
      store,
      transport: {
        dispatch: async req => {
          dispatchedBodies.push({ action: req.action, body: req.body });
          return {
            outcome: 'succeeded',
            repositoryId: req.repositoryId,
            issueNumber: req.issueNumber ?? 42,
            serviceRef: `gh-${dispatchedBodies.length}`,
          };
        },
      },
      hostContext: () => ({ assertCurrent: () => {} }),
    });

    const dispatch = new ExternalDispatch({
      store,
      profiles: () => ({ externalDispatchAllowed: !restricted || policyAllowed }),
      memberPackPolicy: async () => policyCtx(),
      qualifyAssets: () => new Set(),
      publisher,
      cloudReceiverReady: async () => ({ ready: true, configured: true }),
      trustedGithubBinding: async () => ({ connectionId: connId, accountId, repositories: [repo] }),
      repositoryFact: async () => ({ visibility, checkedAt: new Date().toISOString() }),
      enterpriseDirectory: {
        get: id => (id === enterpriseId ? { id, name: '演示企业' } : undefined),
        enterpriseIdForProject: () => enterpriseId,
        associateProject: () => {},
      },
    });

    const baseGrantInput = () => ({
      protocol: 'optracall-work/v2' as const,
      goal: '编写复购分析方法模板',
      scope: '提供30/60/90天窗口的抽象方法和空表模板',
      forbidden: '不得索要企业订单、手机号或内部经营明细',
      allowedExecutors: [accountId],
      allowedGitHubAccounts: [accountId],
      repository: { stableId: repo, visibility: 'private' as const },
      connection: { stableId: connId, accountId },
      enterpriseId,
      enterprise: '演示企业',
      assetRefs: [],
      inputs: [],
      disclosures: [],
      validUntil: new Date(Date.now() + 2 * 3_600_000).toISOString(),
      summary: '整理复购分析方法模板',
      deliveryCriteria: '交付方法说明及合成样例脚本',
      autoResumeAllowed: true,
    });

    // AC04: allowlist consumer project MUST be rejected
    scopeMode = 'allowlist';
    policyAllowed = false;
    await assert.rejects(() => dispatch.authorize(projectId, taskId, baseGrantInput()), { code: 'external_profile_forbidden' });
    scopeMode = 'deny-detail';
    policyAllowed = true;

    // AC05: non-zero disclosure MUST be rejected on restricted consumer project
    const sampleText = '内部摘录';
    await assert.rejects(() => dispatch.authorize(projectId, taskId, {
      ...baseGrantInput(),
      disclosures: [{ source: { authority: 'enterprise', id: 'doc-1', version: '1', hash: sha256('src') }, text: sampleText, sha256: sha256(sampleText) }],
    }), { code: 'external_zero_excerpt_required' });

    // AC05: validUntil exceeding effectiveValidUntil MUST be rejected
    await assert.rejects(() => dispatch.authorize(projectId, taskId, {
      ...baseGrantInput(),
      validUntil: new Date(Date.now() + 12 * 3_600_000).toISOString(),
    }), { code: 'external_grant_exceeds_project_authority' });

    // AC04: unknown visibility MUST be rejected with zero side effects
    visibility = 'unknown';
    await assert.rejects(() => authorizeConfirmed(dispatch, projectId, taskId, baseGrantInput()), { code: 'external_repository_visibility_changed' });
    assert.equal((await store.listWorks({ projectId, taskId })).length, 0);
    visibility = 'private';

    // AC06/AC07: Seed a legacy high-privilege work WITHOUT memberPackPolicy (simulating prior work before narrowing)
    const legacyGrantId = randomUUID();
    const legacyWorkId = randomUUID();
    const nowIso = new Date().toISOString();
    await store.createGrantWithWork({
      grantId: legacyGrantId,
      grantVersion: 1,
      projectId,
      taskId,
      goal: 'SECRET_HIGH_PRIV_GOAL_999',
      scope: 'SECRET_HIGH_PRIV_SCOPE_999',
      forbidden: '禁止外传',
      allowedExecutors: [accountId],
      allowedGitHubAccounts: [accountId],
      repository: { stableId: repo, visibility: 'private' },
      connection: { stableId: connId, accountId },
      enterpriseId,
      enterprise: '演示企业',
      protocol: 'optracall-work/v2',
      assetRefs: [],
      disclosures: [],
      validFrom: nowIso,
      validUntil: new Date(Date.now() + 2 * 3_600_000).toISOString(),
      resourcePolicy: { maxWorks: 5, windowHours: 24 },
      autoResumeAllowed: false,
      createdAt: nowIso,
    }, {
      workId: legacyWorkId,
      projectId,
      taskId,
      revision: 1,
      summary: 'SECRET_HIGH_PRIV_SUMMARY_999',
      deliveryCriteria: 'SECRET_CRITERIA_999',
      inputs: [],
      grantId: legacyGrantId,
      grantVersion: 1,
      status: 'cancelled',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // AC05: Authorize a valid zero-excerpt v2 work — Host freezes memberPackPolicy (NOT in v2 register!)
    const { grant, work } = await authorizeConfirmed(dispatch, projectId, taskId, {
      ...baseGrantInput(),
      resourcePolicy: { maxWorks: 1, windowHours: 24 },
    });
    assert.ok(grant.memberPackPolicy);
    assert.equal(grant.memberPackPolicy.contractVersion, 1);
    assert.equal(grant.memberPackPolicy.permissionDigest, permissionDigest);
    assert.deepEqual(grant.disclosures, []);
    assert.deepEqual(grant.assetRefs, []);

    const issueBody = renderExternalWorkIssue(grant, work, 1, 'issue-create');
    const parsedRegister = parseOptraCallWorkV2Register(issueBody);
    assert.equal('memberPackPolicy' in (parsedRegister as unknown as Record<string, unknown>), false);
    assert.equal(issueBody.includes(permissionDigest), false);

    // AC06/AC07: summarize masks legacy work while exposing current qualified work
    const summary = await dispatch.summarize(projectId, taskId);
    const legacyEntry = summary.works.find(w => w.workId === legacyWorkId)!;
    const currentEntry = summary.works.find(w => w.workId === work.workId)!;
    assert.equal(legacyEntry.contentMasked, true);
    assert.equal(legacyEntry.summary, '历史工单，当前权限未核定');
    assert.equal(JSON.stringify(legacyEntry).includes('SECRET_HIGH_PRIV'), false);
    assert.equal(currentEntry.contentMasked, false);
    assert.equal(currentEntry.summary, work.summary);

    // AC06/AC07/AC08: Agent port reads current work, masks legacy work, rejects template read on legacy work, rejects issue-comment publish, rejects propose with disclosureRefs
    const agentPort = createExternalAgentPort({
      projectId,
      taskId,
      store,
      dispatch,
      restrictedZeroExcerpt: true,
      evaluateWorkReadable: id => dispatch.evaluateWorkReadability(projectId, taskId, id),
      publicationBindingAvailable: async () => true,
      assertOwner: async () => { if (!policyAllowed) throw new Error('forbidden'); },
    });
    const ctx = { signal: new AbortController().signal, requestId: randomUUID(), sessionId: 's1', toolCallId: 't1', assertCurrent: () => {} };

    const readList = await agentPort('work-read', {}, ctx);
    assert.equal(readList.content[0]!.text.includes('SECRET_HIGH_PRIV'), false);
    assert.equal(readList.content[0]!.text.includes(work.summary), true);

    await assert.rejects(() => agentPort('work-read', { workId: legacyWorkId, templateOffset: 0 }, ctx), { code: 'external_work_policy_unverified' });

    const badProposal = await agentPort('propose', {
      summary: 's', goal: 'g', scope: 'sc', forbidden: 'f', deliveryCriteria: 'c',
      disclosureRefs: [{ authority: 'enterprise', id: 'doc', version: '1', hash: sha256('x') }],
    }, ctx);
    assert.equal(badProposal.isError, true);
    assert.equal(badProposal.details.code, 'external_zero_excerpt_required');

    // AC08: arbitrary issue-comment publish is rejected on restricted tasks
    await assert.rejects(() => agentPort('publish', { workId: work.workId, revision: 1, action: 'issue-comment', body: 'free text' }, ctx), { code: 'external_comment_publish_forbidden' });

    // Publish valid issue-create
    const pubRes = await agentPort('publish', { workId: work.workId, revision: 1, action: 'issue-create', body: issueBody }, ctx);
    assert.equal(pubRes.details.attemptStatus, 'succeeded');

    // AC08: Agent review records local review + sends deterministic control WITHOUT local reason in outbound body!
    const claimResult = await store.recordClaim({ workId: work.workId, revision: 1, principal: accountId, leaseDeadline: new Date(Date.now() + 60_000).toISOString() });
    const deliveryId = randomUUID();
    const manifestHash = sha256('manifest');
    const recDelivery = await store.recordDelivery({
      deliveryId, workId: work.workId, revision: 1, claimId: claimResult.claim.claimId, idempotencyKey: 'd1',
      manifestHash, preservation: 'preserved',
      storage: [{ logicalPath: 'report.md', relativePath: 'x/report.md', sha256: sha256('ok'), bytes: 2 }],
      assetsUsed: [], facts: { done: ['ok'], notDone: [], failed: [], unknown: [] }, late: false,
    });
    const revRes = await agentPort('review', {
      workId: work.workId, deliveryId: recDelivery.delivery.deliveryId, decision: 'accepted', reason: 'INTERNAL_SECRET_REVIEW_REASON_DO_NOT_SEND', deliveryHash: manifestHash,
    }, ctx);
    assert.equal((revRes.details.publication as { status: string }).status, 'succeeded');
    const lastOutbound = dispatchedBodies[dispatchedBodies.length - 1]!;
    assert.equal(lastOutbound.body.includes('INTERNAL_SECRET_REVIEW_REASON_DO_NOT_SEND'), false);
    assert.equal(lastOutbound.body.includes('"action":"review"'), true);

    // AC09/AC10: Revoke permission -> current work is masked, finite cancel succeeds ONCE (exempting only member-pack eligibility), repeated revocation does NOT resend!
    policyAllowed = false;
    permissionDigest = sha256('epoch-2-revoked');
    const maskedSummary = await dispatch.summarize(projectId, taskId);
    assert.equal(maskedSummary.works.find(w => w.workId === work.workId)!.contentMasked, true);
    assert.equal(JSON.stringify(maskedSummary).includes('INTERNAL_SECRET_REVIEW_REASON_DO_NOT_SEND'), false);

    const beforeCancelCount = dispatchedBodies.length;
    const cancel1 = await dispatch.cancelWork(work.workId, 'member_pack_permission_revoked', { projectId, taskId, autoRevoke: true });
    assert.equal(cancel1.stopRequest.kind, 'cloud-control');
    assert.equal(cancel1.stopRequest.status, 'requested');
    assert.equal(dispatchedBodies.length, beforeCancelCount + 1);
    assert.equal(dispatchedBodies[dispatchedBodies.length - 1]!.body.includes('"action":"cancel"'), true);
    assert.equal(dispatchedBodies[dispatchedBodies.length - 1]!.body.includes('member_pack_permission_revoked'), false);

    // Repeated revocation MUST NOT resend cancel!
    await dispatch.cancelWork(work.workId, 'member_pack_permission_revoked', { projectId, taskId, autoRevoke: true });
    assert.equal(dispatchedBodies.length, beforeCancelCount + 1);

    // AC07: Re-granting permission with a new epoch MUST NOT resurrect the old work!
    policyAllowed = true;
    permissionDigest = sha256('epoch-3-regranted');
    const afterRegrant = await dispatch.evaluateWorkReadability(projectId, taskId, work.workId);
    assert.equal(afterRegrant.readable, false);
    assert.equal(afterRegrant.reason, 'member_pack_policy_changed');

    // Original ledger records remain intact (never deleted or overwritten!)
    const rawWork = await store.getWork(work.workId);
    assert.equal(rawWork?.summary, work.summary);
    const rawLegacy = await store.getWork(legacyWorkId);
    assert.equal(rawLegacy?.summary, 'SECRET_HIGH_PRIV_SUMMARY_999');

    // Ordinary (non-member-pack) project keeps full historical readability!
    const ordinaryReadability = evaluateWorkMemberPackReadability(rawLegacy!, await store.getGrant(legacyGrantId), {
      ...policyCtx(),
      restricted: false,
    });
    assert.equal(ordinaryReadability.readable, true);
    assert.equal(ordinaryReadability.restricted, false);
  });
});

test('AC10/AC11: Publish-UNKNOWN + revocation -> audit-only pull reconciles anchor & triggers finite cancel without preserving delivery or resuming Agent', async () => {
  await withTempDir(async dir => {
    const store = new ExternalWorkStore({ dataRoot: dir });
    await store.init();
    const projectId = randomUUID();
    const taskId = randomUUID();
    const enterpriseId = randomUUID();
    const extGrantId = randomUUID();
    const connId = randomUUID();
    const repo = 'demo-org/member-work';
    const accountId = '90001';

    let policyAllowed = true;
    let permissionDigest = sha256('epoch-u1');
    let publishOutcome: 'succeeded' | 'unknown' = 'unknown';
    let cancelAttempts = 0;
    let preserveCalled = 0;
    let deliveryPulledCalled = 0;

    const policyCtx = (): MemberPackDispatchPolicyContext => ({
      restricted: true,
      allowed: policyAllowed,
      reason: policyAllowed ? 'eligible' : 'external_work_grant_revoked',
      enterpriseId,
      scopeMode: 'deny-detail',
      permissionDigest,
      grantIds: policyAllowed ? [extGrantId] : [],
      effectiveValidUntil: null,
      binding: { connectionId: connId, accountId, revision: 1, selectionDigest: sha256('selection-1'), repositories: [repo] },
    });

    const publisher = new ExternalPublisher({
      store,
      transport: {
        dispatch: async req => {
          if (req.action === 'issue-comment') cancelAttempts += 1;
          if (req.action === 'issue-create' && publishOutcome === 'unknown') return { outcome: 'unknown' };
          return { outcome: 'succeeded', repositoryId: req.repositoryId, issueNumber: req.issueNumber ?? 77, serviceRef: 'ref-1' };
        },
      },
      hostContext: () => ({ assertCurrent: () => {} }),
    });

    const dispatch = new ExternalDispatch({
      store,
      profiles: () => ({ externalDispatchAllowed: policyAllowed }),
      memberPackPolicy: async () => policyCtx(),
      qualifyAssets: () => new Set(),
      publisher,
      cloudReceiverReady: async () => ({ ready: true, configured: true }),
      trustedGithubBinding: async () => ({ connectionId: connId, accountId, repositories: [repo] }),
      repositoryFact: async () => ({ visibility: 'private', checkedAt: new Date().toISOString() }),
      enterpriseDirectory: {
        get: id => (id === enterpriseId ? { id, name: '演示企业' } : undefined),
        enterpriseIdForProject: () => enterpriseId,
        associateProject: () => {},
      },
    });

    const { grant, work } = await authorizeConfirmed(dispatch, projectId, taskId, {
      protocol: 'optracall-work/v2',
      goal: '测试未知发布后撤权审计',
      scope: '抽象模板',
      forbidden: '禁读明细',
      allowedExecutors: [accountId],
      allowedGitHubAccounts: [accountId],
      repository: { stableId: repo, visibility: 'private' },
      connection: { stableId: connId, accountId },
      enterpriseId,
      enterprise: '演示企业',
      assetRefs: [],
      inputs: [],
      disclosures: [],
      validUntil: new Date(Date.now() + 2 * 3_600_000).toISOString(),
      summary: '未知发布测试',
      deliveryCriteria: '交付模板',
      autoResumeAllowed: true,
    });
    const issueBody = renderExternalWorkIssue(grant, work, 1, 'issue-create');
    const pub = await dispatch.publish(projectId, taskId, { workId: work.workId, revision: 1, action: 'issue-create', body: issueBody });
    assert.equal(pub.attempt.status, 'unknown');

    // Revoke while publish is UNKNOWN: MUST NOT blindly send cancel (no anchor yet!)
    policyAllowed = false;
    permissionDigest = sha256('epoch-u2');
    const revokeStop = await dispatch.cancelWork(work.workId, 'member_pack_permission_revoked', { projectId, taskId, autoRevoke: true });
    assert.equal(revokeStop.stopRequest.status, 'unknown');
    assert.equal(cancelAttempts, 0);

    // Audit-only pull discovers the real Issue #77 anchor -> reconciles anchor -> triggers ONE finite cancel -> SKIPS preserve & onDeliveryPulled!
    const puller = new ExternalCloudPull({
      store,
      read: async (_owner, req) => {
        if (req.tool === 'search_issues') return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { items: [{ number: 77 }] } } };
        if (req.tool === 'issue_read' && req.method === 'get') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { number: 77, body: issueBody, user: { id: Number(accountId) } } } };
        }
        if (req.tool === 'issue_read' && req.method === 'get_comments') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: [] } };
        }
        return { outcome: 'rejected', code: 'service_tool_not_found' };
      },
      resolveBinding: async () => ({ connectionId: connId, accountId, repositories: [repo] }),
      receiverConfig: async () => null,
      auditOnly: (pid, tid, wid) => dispatch.isWorkAuditOnly(pid, tid, wid),
      onAnchorReconciledWhileAuditOnly: async ({ projectId: pid, taskId: tid, workId: wid }) => {
        await dispatch.cancelWork(wid, 'member_pack_permission_revoked', { projectId: pid, taskId: tid, autoRevoke: true });
      },
      preserve: async () => { preserveCalled += 1; return { processed: [] }; },
      onDeliveryPulled: async () => { deliveryPulledCalled += 1; },
      reconcilePublication: async ({ operationId, author, probe }) => {
        const p = new ExternalPublisher({
          store,
          probe,
          transport: { dispatch: async () => { throw new Error('write forbidden'); } },
          hostContext: () => ({ assertCurrent: () => {} }),
        });
        return p.reconcile({ operationId, author });
      },
    });

    await puller.pull(projectId, taskId, work.workId);
    assert.equal(cancelAttempts, 1, 'Finite cancel sent once after anchor reconciled');
    assert.equal(preserveCalled, 0, 'Audit-only pull MUST NOT preserve new delivery bodies');
    assert.equal(deliveryPulledCalled, 0, 'Audit-only pull MUST NOT trigger Agent resume');
    const stopAfter = await store.getStopRequest(externalCloudCancelRequestId(work.workId));
    assert.equal(stopAfter?.status, 'requested');
  });
});

test('AC03/AC11: ProjectStore persists Host-only externalDispatchBinding separately from personal serviceConnections and Host rollback flag blocks new restricted dispatch', async () => {
  await withTempDir(async dir => {
    const projectsRoot = path.join(dir, 'projects');
    const dataRoot = path.join(dir, 'data');
    const store = new ProjectStore({ dataRoot, projectsRoot });
    await store.init();
    const project = await store.create({
      name: '会员消费项目',
      configuration: { id: 'cfg-1', revision: 1, name: 'Test', provider: 'openai', model: 'gpt-4o', baseUrl: 'https://api.example.com' },
    });
    const createdTask = await store.createTask(project.id, { name: '受控外派测试任务' });
    const taskId = createdTask.id;
    const binding = {
      service: 'github' as const,
      connectionId: randomUUID(),
      revision: 2,
      accountId: '90001',
      accountLabel: 'demo-bot',
      scopes: ['read' as const],
      repositories: ['demo-org/member-work'],
      tools: [{ name: 'search_repositories', semanticName: 'search_repositories', inputSchema: { type: 'object' }, scope: 'read' as const, action: 'read' as const, write: false, requiresConfirmation: false }],
    };
    const updated = await store.setTaskExternalDispatchBinding(project.id, taskId, binding);
    assert.equal(updated.serviceConnections, undefined);
    assert.equal(updated.externalDispatchBinding?.connectionId, binding.connectionId);
    const reloaded = await store.get(project.id);
    assert.equal(reloaded.tasks[0]!.externalDispatchBinding?.accountId, '90001');
    assert.equal(reloaded.tasks[0]!.serviceConnections, undefined);

    // Host smoke check with rollback flag memberPackExternalDispatchEnabled: false
    const host = createHost({
      cwd: process.cwd(),
      uiPorts: [4173],
      transportVersion: 'test',
      dataRoot: path.join(dir, 'host-data'),
      projectsRoot: path.join(dir, 'host-projects'),
      memberPackExternalDispatchEnabled: false,
    });
    try {
      await host.ready;
      assert.ok(host.server);
    } finally {
      await host.close();
    }
  });
});

test('R1-F1: Real Host + real Pi session exposes 5 narrow external_work_* tools ONLY after external-work-zero-excerpt grant + opt-in, while keeping personal serviceConnections disabled', async () => {
  await withTempDir(async dir => {
    const host = createHost({
      cwd: process.cwd(),
      uiPorts: [4173],
      transportVersion: 'test',
      dataRoot: path.join(dir, 'data'),
      projectsRoot: path.join(dir, 'projects'),
      memberPackExternalDispatchEnabled: true,
    });
    try {
      await host.ready;
      const headers: Record<string, string> = { 'x-optracall-client': '1', origin: 'http://127.0.0.1:4173', 'content-type': 'application/json' };
      let cookie = '';
      const server = host.server;
      await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
      const addr = server.address() as { port: number };
      const base = `http://127.0.0.1:${addr.port}`;
      const req = async (urlPath: string, method = 'GET', body?: unknown) => {
        const res = await fetch(`${base}${urlPath}`, {
          method,
          headers: { ...headers, ...(cookie ? { cookie } : {}) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const setCookie = res.headers.get('set-cookie');
        if (setCookie) cookie = setCookie.split(';')[0]!;
        return { status: res.status, json: await res.json() as any };
      };
      await req('/api/configuration', 'PUT', { name: 'Synthetic', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1/v1', model: 'synthetic', apiKey: 'test' });
      const entRes = await req('/api/studio/enterprises', 'POST', { requestId: randomUUID(), name: 'F1测试企业' });
      const enterpriseId = entRes.json.id as string;
      const projRes = await req('/api/projects', 'POST', { name: 'F1消费项目' });
      const project = projRes.json.project as { id: string };
      const taskRes = await req(`/api/projects/${project.id}/tasks`, 'POST', { name: 'F1受控外派任务' });
      const taskId = taskRes.json.task.id as string;
      await req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: project.id, enterpriseId });
      const ownerProjRes = await req('/api/projects', 'POST', { name: 'F1建设主项目' });
      const ownerProject = ownerProjRes.json.project as { id: string };
      await req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: ownerProject.id, enterpriseId });
      await req(`/api/projects/${ownerProject.id}`);
      const sysRes = await req('/api/studio/systems', 'POST', { requestId: randomUUID(), enterpriseId, name: 'F1会员系统', projectId: ownerProject.id, goal: '建设', topicTitle: '会员运营' });
      const systemId = sysRes.json.system.id as string;
      await req('/api/studio/enterprise-packs', 'POST', { requestId: randomUUID(), enterpriseId, systemId, projectId: ownerProject.id });

      // 1. Before external-work grant: real Pi session MUST NOT have external tools
      await req(`/api/projects/${project.id}`);
      const beforeOpen = await req(`/api/projects/${project.id}/tasks/${taskId}/open`, 'POST', {});
      assert.equal(beforeOpen.status, 200, JSON.stringify(beforeOpen.json));
      assert.equal((beforeOpen.json.snapshot.tools as string[]).includes('external_work_read'), false, 'Before grant, restricted consumer task must not get external tools');

      // 2. Grant external-work-zero-excerpt -> retires session -> reopen gets ALL 5 external tools & ZERO personal service_* tools!
      await req(`/api/projects/${ownerProject.id}`);
      const authRes = await req(`/api/studio/resource-grants/authority?enterpriseId=${enterpriseId}&projectId=${ownerProject.id}`);
      assert.equal(authRes.status, 200, JSON.stringify(authRes.json));
      const authorityToken = authRes.json.grantAuthority.authorityToken as string;
      const grantRes = await req('/api/studio/resource-grants', 'POST', {
        requestId: randomUUID(), enterpriseId, grantorProjectId: ownerProject.id, authorityToken, grantBasis: 'F1 test',
        resourceKind: 'external-work', subjectType: 'project', subjectId: project.id, operations: ['external-work-zero-excerpt'], scope: {},
      });
      assert.equal(grantRes.status, 200, JSON.stringify(grantRes.json));

      await req(`/api/projects/${project.id}`);
      const afterOpen = await req(`/api/projects/${project.id}/tasks/${taskId}/open`, 'POST', {});
      assert.equal(afterOpen.status, 200, JSON.stringify(afterOpen.json));
      const tools = afterOpen.json.snapshot.tools as string[];
      for (const tool of ['external_work_propose', 'external_work_read', 'external_work_publish', 'external_delivery_read', 'external_delivery_review']) {
        assert.equal(tools.includes(tool), true, `Expected real Host + Pi tool ${tool} to be registered`);
      }
      assert.equal(tools.some(t => t.startsWith('service_')), false, 'Personal serviceConnections tools MUST stay disabled');
    } finally {
      await host.close();
    }
  });
});

test('R1-F2/F3/F5: previewOutbound binds exact bytes with independent summary, concurrent revocation during summarize() masks output, and binding selection revision/digest invalidates prior work', async () => {
  await withTempDir(async dir => {
    const store = new ExternalWorkStore({ dataRoot: dir });
    await store.init();
    const projectId = randomUUID();
    const taskId = randomUUID();
    const enterpriseId = randomUUID();
    const extGrantId = randomUUID();
    const connId = randomUUID();
    const repo = 'demo-org/member-work';
    const accountId = '90001';
    const permissionDigest = sha256('epoch-r1');
    let selectionDigest = sha256('selection-v1');
    let policyCalls = 0;
    let revokeOnSecondCall = false;

    const dispatch = new ExternalDispatch({
      store,
      profiles: () => ({ externalDispatchAllowed: true }),
      memberPackPolicy: async () => {
        policyCalls += 1;
        const allowed = !(revokeOnSecondCall && policyCalls >= 2);
        return {
          restricted: true,
          allowed,
          reason: allowed ? 'eligible' : 'external_work_grant_revoked',
          enterpriseId,
          scopeMode: 'deny-detail',
          permissionDigest,
          grantIds: allowed ? [extGrantId] : [],
          effectiveValidUntil: new Date(Date.now() + 6 * 3_600_000).toISOString(),
          binding: { connectionId: connId, accountId, revision: 1, selectionDigest, repositories: [repo] },
        };
      },
      qualifyAssets: () => new Set(),
      cloudReceiverReady: async () => ({ ready: true, configured: true }),
      trustedGithubBinding: async () => ({ connectionId: connId, accountId, repositories: [repo] }),
      repositoryFact: async () => ({ visibility: 'private' }),
      enterpriseDirectory: { get: id => (id === enterpriseId ? { id, name: '测试企业' } : undefined), enterpriseIdForProject: () => enterpriseId, associateProject: () => {} },
    });

    const draftInput = {
      protocol: 'optracall-work/v2' as const,
      summary: '独立工单标题：零摘录复核脚本',
      goal: '编写独立复核脚本',
      scope: '仅覆盖公开字段格式校验，不等于标题',
      forbidden: '不得读取企业明细',
      deliveryCriteria: '提交脚本并附自测说明',
      allowedExecutors: [accountId],
      allowedGitHubAccounts: [accountId],
      repository: { stableId: repo, visibility: 'private' as const },
      connection: { stableId: connId, accountId },
      enterprise: '测试企业',
      enterpriseId,
      assetRefs: [],
      inputs: [],
      disclosures: [],
      validUntil: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    };

    // F2: previewOutbound renders independent summary, full body, UTF-8 bytes, and SHA-256
    const preview = await dispatch.previewOutbound(projectId, taskId, draftInput);
    assert.equal(preview.title, '[OptraCall 外派工单] 独立工单标题：零摘录复核脚本');
    assert.equal(preview.bodyBytes, Buffer.byteLength(preview.body, 'utf8'));
    assert.equal(preview.bodySha256, sha256(preview.body));
    assert.equal(preview.body.includes('独立工单标题：零摘录复核脚本'), true);
    assert.equal(preview.body.includes('仅覆盖公开字段格式校验，不等于标题'), true);

    // F2 negative: tampering 1 char with stale confirmedOutbound is rejected with zero side effects
    await assert.rejects(
      () => dispatch.authorize(projectId, taskId, { ...draftInput, summary: '被篡改标题', confirmedOutbound: preview.confirmedOutbound }),
      { code: 'external_outbound_preview_mismatch' },
    );
    assert.equal((await store.listWorks({ projectId, taskId })).length, 0);

    // F2 positive: exact confirmedOutbound succeeds and renders byte-identically to preview
    const { grant, work } = await dispatch.authorize(projectId, taskId, { ...draftInput, confirmedOutbound: preview.confirmedOutbound });
    assert.equal(work.summary, '独立工单标题：零摘录复核脚本');
    const renderedAfterFreeze = renderExternalWorkIssue(grant, work, 1, 'issue-create');
    assert.equal(sha256(renderedAfterFreeze), preview.bodySha256);
    assert.equal(grant.memberPackPolicy?.bindingSelectionDigest, selectionDigest);

    // F3: concurrent revocation DURING summarize() I/O masks summary before returning!
    policyCalls = 0;
    revokeOnSecondCall = true;
    const sumConcurrent = await dispatch.summarize(projectId, taskId);
    assert.equal(sumConcurrent.works[0]?.contentMasked, true);
    assert.equal(sumConcurrent.works[0]?.summary, '历史工单，当前权限未核定');
    revokeOnSecondCall = false;

    // F3: changing binding selectionDigest (same connectionId/accountId/revision) invalidates readability!
    selectionDigest = sha256('selection-v2');
    const afterBindingChange = await dispatch.evaluateWorkReadability(projectId, taskId, work.workId);
    assert.equal(afterBindingChange.readable, false);
    assert.equal(afterBindingChange.reason, 'member_pack_binding_changed');

    // F5: accurate status label when eligible but Host binding is not yet configured
    assert.equal(memberPackPolicyReasonText({
      restricted: true, isConstructionOwner: false, allowed: true, reason: 'eligible', scopeMode: 'deny-detail',
      enterpriseId, effectiveValidUntil: null, permissionDigest, zeroExcerptOnly: true, hasHostBinding: false, bindingAccountId: null, bindingRepositories: [],
    }), '已获外派资格 · 待绑定 Host 连接');
    assert.equal(memberPackPolicyReasonText({
      restricted: true, isConstructionOwner: false, allowed: true, reason: 'eligible', scopeMode: 'deny-detail',
      enterpriseId, effectiveValidUntil: null, permissionDigest, zeroExcerptOnly: true, hasHostBinding: true, bindingAccountId: accountId, bindingRepositories: [repo],
    }), '资格齐备（零摘录外派）');

    // F3: ProjectStore increments externalDispatchBindingRevision on every binding change
    const projStore = new ProjectStore({ dataRoot: path.join(dir, 'ps-data'), projectsRoot: path.join(dir, 'ps-projects') });
    await projStore.init();
    const p = await projStore.create({ name: '绑定修订测试', configuration: { id: 'c1', revision: 1, name: 'T', provider: 'openai', model: 'gpt-4o', baseUrl: 'https://api.example.com' } });
    const t = await projStore.createTask(p.id, { name: '任务' });
    const b1 = await projStore.setTaskExternalDispatchBinding(p.id, t.id, {
      service: 'github', connectionId: connId, revision: 1, accountId, accountLabel: 'bot', scopes: ['read'], repositories: [repo],
      tools: [{ name: 'search_repositories', semanticName: 'search_repositories', inputSchema: { type: 'object' }, scope: 'read', action: 'read', write: false, requiresConfirmation: false }],
    });
    const b2 = await projStore.setTaskExternalDispatchBinding(p.id, t.id, {
      service: 'github', connectionId: connId, revision: 1, accountId, accountLabel: 'bot', scopes: ['read'], repositories: ['demo-org/other'],
      tools: [{ name: 'search_repositories', semanticName: 'search_repositories', inputSchema: { type: 'object' }, scope: 'read', action: 'read', write: false, requiresConfirmation: false }],
    });
    assert.equal(b1.externalDispatchBindingRevision, 1);
    assert.equal(b2.externalDispatchBindingRevision, 2);
  });
});

test('R1-F4: auditOnly pull NEVER calls get_comments without unknown cancel and NEVER projects/persists/returns new delivery bodies or filenames', async () => {
  await withTempDir(async dir => {
    const store = new ExternalWorkStore({ dataRoot: dir });
    await store.init();
    const projectId = randomUUID();
    const taskId = randomUUID();
    const enterpriseId = randomUUID();
    const extGrantId = randomUUID();
    const connId = randomUUID();
    const repo = 'demo-org/member-work';
    const accountId = '90001';

    const dispatch = new ExternalDispatch({
      store,
      profiles: () => ({ externalDispatchAllowed: true }),
      memberPackPolicy: async () => ({
        restricted: true, allowed: true, reason: 'eligible', enterpriseId, scopeMode: 'deny-detail',
        permissionDigest: sha256('ep-f4'), grantIds: [extGrantId], effectiveValidUntil: new Date(Date.now() + 6 * 3_600_000).toISOString(),
        binding: { connectionId: connId, accountId, revision: 1, selectionDigest: sha256('selection-1'), repositories: [repo] },
      }),
      qualifyAssets: () => new Set(),
      publisher: new ExternalPublisher({
        store,
        transport: { dispatch: async req => ({ outcome: 'succeeded', repositoryId: req.repositoryId, issueNumber: 88, serviceRef: 'gh-88' }) },
        hostContext: () => ({ assertCurrent: () => {} }),
      }),
      cloudReceiverReady: async () => ({ ready: true, configured: true }),
      trustedGithubBinding: async () => ({ connectionId: connId, accountId, repositories: [repo] }),
      repositoryFact: async () => ({ visibility: 'private' }),
      enterpriseDirectory: { get: id => (id === enterpriseId ? { id, name: '企业' } : undefined), enterpriseIdForProject: () => enterpriseId, associateProject: () => {} },
    });

    const { grant, work } = await authorizeConfirmed(dispatch, projectId, taskId, {
      protocol: 'optracall-work/v2', goal: '目标', scope: '范围', forbidden: '禁做', summary: '审计测试', deliveryCriteria: '标准',
      allowedExecutors: [accountId], allowedGitHubAccounts: [accountId], repository: { stableId: repo, visibility: 'private' },
      connection: { stableId: connId, accountId }, enterprise: '企业', enterpriseId, assetRefs: [], inputs: [], disclosures: [],
      validUntil: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    });
    const issueBody = renderExternalWorkIssue(grant, work, 1, 'issue-create');
    await dispatch.publish(projectId, taskId, { workId: work.workId, revision: 1, action: 'issue-create', body: issueBody });

    let getCommentsCalls = 0;
    let preserveCalls = 0;
    let deliveryPulledCalls = 0;
    const tipSha = 'a'.repeat(40);
    const treeSha = 'c'.repeat(40);
    const blobSha = 'd'.repeat(40);
    const cloudState = {
      schema: CLOUD_WORK_STATE_SCHEMA,
      repository: repo,
      issue: 88,
      work: { workId: work.workId, projectId, taskId, publisherAccountId: accountId, allowedGitHubAccounts: [accountId], validFrom: grant.validFrom, validUntil: grant.validUntil },
      phase: 'delivered',
      revision: 1,
      seq: 2,
      claim: { claimId: randomUUID(), principal: accountId, epoch: 1, leaseDeadline: grant.validUntil, status: 'active' },
      deliveries: [{
        deliveryId: randomUUID(), revision: 1, claimId: randomUUID(), epoch: 1, principal: accountId, seq: 2, late: false,
        commentTextSha256: sha256('SECRET_NEW_DELIVERY_BODY'),
        files: [{ repo, commit: 'b'.repeat(40), path: 'SECRET_DELIVERY_FILE.csv', bytes: 123, sha256: sha256('csv'), mediaType: 'text/csv' }],
      }],
      events: [{ seq: 2, commentId: 'c-2', action: 'deliver', outcome: 'accepted', acceptedAt: new Date().toISOString() }],
      receipts: [{ seq: 2, action: 'deliver', requestId: 'req-d', requestHash: sha256('d'), principal: accountId, outcome: 'accepted', acceptedAt: new Date().toISOString() }],
    };

    const puller = new ExternalCloudPull({
      store,
      read: async (_owner, req) => {
        if (req.tool === 'issue_read' && req.method === 'get') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { number: 88, body: issueBody, user: { id: Number(accountId) } } } };
        }
        if (req.tool === 'issue_read' && req.method === 'get_comments') {
          getCommentsCalls += 1;
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: [{ id: 101, body: 'SECRET_NEW_DELIVERY_COMMENT', user: { id: Number(accountId) } }] } };
        }
        if (req.tool === 'github_evidence' && req.method === 'state-ref') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { object: { type: 'commit', sha: tipSha } } } };
        }
        if (req.tool === 'github_evidence' && req.method === 'commit') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { sha: tipSha, tree: { sha: treeSha }, parents: [] } } };
        }
        if (req.tool === 'github_evidence' && req.method === 'tree') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { tree: [{ type: 'blob', path: cloudStatePath(88), sha: blobSha }], truncated: false } } };
        }
        if (req.tool === 'github_evidence' && req.method === 'blob') {
          return { outcome: 'succeeded', repositoryId: req.repositoryId, value: { structuredContent: { content: Buffer.from(JSON.stringify(cloudState), 'utf8').toString('base64'), encoding: 'base64' } } };
        }
        return { outcome: 'rejected', code: 'service_tool_not_found' };
      },
      resolveBinding: async () => ({ connectionId: connId, accountId, repositories: [repo] }),
      receiverConfig: async () => null,
      auditOnly: async () => true,
      preserve: async () => { preserveCalls += 1; return { processed: [] }; },
      onDeliveryPulled: async () => { deliveryPulledCalls += 1; },
    });

    const outcome = await puller.pull(projectId, taskId, work.workId);
    assert.equal(outcome.status, 'succeeded');
    assert.equal(getCommentsCalls, 0, 'auditOnly pull without unknown cancel MUST NOT call get_comments');
    assert.equal(preserveCalls, 0);
    assert.equal(deliveryPulledCalls, 0);
    assert.deepEqual(outcome.snapshot.deliveries, [], 'auditOnly snapshot MUST NOT return new delivery filenames or refs');
    assert.equal(JSON.stringify(outcome.snapshot).includes('SECRET_DELIVERY_FILE.csv'), false);
    const persisted = await store.getCloudPull(work.workId);
    assert.deepEqual(persisted?.lastSuccess?.deliveries, [], 'Persisted auditOnly snapshot MUST NOT store new delivery filenames');
  });
});

test('R1-F7: memberPackExternalDispatchEnabled defaults to OFF (omitted=false, false=false, true=true) on real Host', async () => {
  await withTempDir(async dir => {
    const checkDefault = async (flag: boolean | undefined) => {
      const sub = path.join(dir, String(flag));
      const host = createHost({
        cwd: process.cwd(),
        uiPorts: [4173],
        transportVersion: 'test',
        dataRoot: path.join(sub, 'data'),
        projectsRoot: path.join(sub, 'projects'),
        ...(flag === undefined ? {} : { memberPackExternalDispatchEnabled: flag }),
      });
      try {
        await host.ready;
        const headers: Record<string, string> = { 'x-optracall-client': '1', origin: 'http://127.0.0.1:4173', 'content-type': 'application/json' };
        let cookie = '';
        const req = async (urlPath: string, method = 'GET', body?: unknown) => {
          const res = await fetch(`${base}${urlPath}`, {
            method,
            headers: { ...headers, ...(cookie ? { cookie } : {}) },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          });
          const setCookie = res.headers.get('set-cookie');
          if (setCookie) cookie = setCookie.split(';')[0]!;
          return { status: res.status, json: await res.json() as any };
        };
        const server = host.server;
        await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
        const addr = server.address() as { port: number };
        const base = `http://127.0.0.1:${addr.port}`;
        await req('/api/configuration', 'PUT', { name: 'Synthetic', provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:1/v1', model: 'synthetic', apiKey: 'test' });
        const entRes = await req('/api/studio/enterprises', 'POST', { requestId: randomUUID(), name: '测试企业' });
        const enterpriseId = entRes.json.id as string;
        const projRes = await req('/api/projects', 'POST', { name: '消费项目' });
        const project = projRes.json.project as { id: string };
        const taskRes = await req(`/api/projects/${project.id}/tasks`, 'POST', { name: '受控外派任务' });
        const taskId = taskRes.json.task.id as string;
        await req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: project.id, enterpriseId });
        const ownerProjRes = await req('/api/projects', 'POST', { name: '建设主项目' });
        const ownerProject = ownerProjRes.json.project as { id: string };
        await req('/api/studio/enterprise-associations', 'POST', { requestId: randomUUID(), kind: 'project', entityId: ownerProject.id, enterpriseId });
        await req(`/api/projects/${ownerProject.id}`);
        const sysRes = await req('/api/studio/systems', 'POST', { requestId: randomUUID(), enterpriseId, name: '会员系统', projectId: ownerProject.id, goal: '建设', topicTitle: '会员运营' });
        const systemId = sysRes.json.system.id as string;
        await req('/api/studio/enterprise-packs', 'POST', { requestId: randomUUID(), enterpriseId, systemId, projectId: ownerProject.id });
        const authRes = await req(`/api/studio/resource-grants/authority?enterpriseId=${enterpriseId}&projectId=${ownerProject.id}`);
        const authorityToken = authRes.json.grantAuthority.authorityToken as string;
        await req('/api/studio/resource-grants', 'POST', {
          requestId: randomUUID(), enterpriseId, grantorProjectId: ownerProject.id, authorityToken, grantBasis: 'F7 test',
          resourceKind: 'external-work', subjectType: 'project', subjectId: project.id, operations: ['external-work-zero-excerpt'], scope: {},
        });
        const edRes = await req(`/api/projects/${project.id}/tasks/${taskId}/external-dispatch`);
        return edRes.json.memberPackPolicy as { restricted: boolean; allowed: boolean; reason: string };
      } finally {
        await host.close();
      }
    };

    const omittedPolicy = await checkDefault(undefined);
    assert.equal(omittedPolicy.restricted, true);
    assert.equal(omittedPolicy.allowed, false, 'Omitted flag MUST default to OFF');
    assert.equal(omittedPolicy.reason, 'member_pack_external_dispatch_disabled');

    const falsePolicy = await checkDefault(false);
    assert.equal(falsePolicy.allowed, false);
    assert.equal(falsePolicy.reason, 'member_pack_external_dispatch_disabled');

    const truePolicy = await checkDefault(true);
    assert.equal(truePolicy.restricted, true);
    assert.equal(truePolicy.allowed, true, 'Explicit true flag MUST enable restricted zero-excerpt dispatch');
    assert.equal(truePolicy.reason, 'eligible');
  });
});

