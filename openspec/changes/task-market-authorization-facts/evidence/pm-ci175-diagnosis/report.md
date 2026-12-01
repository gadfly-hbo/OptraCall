# PR 175 CI counterexample diagnosis

Conclusion: the failure is a pre-existing fail-closed native snapshot/read concurrency window, exposed by an overly strict intermediate polling assertion. A test-only bounded eventual condition for the configuration-retirement read is the minimal supported correction. No product snapshot protection should change. This diagnosis does not approve a new implementation or replace its independent final review/CI.

## Fixed inputs and original failure

- Candidate: `74d824716cbca5f3066a55773d825473469578ab`; baseline main: `52024598549d400f12a2d693ab17897dd76f7edb`.
- Original PR 175 run `46682367426`, job `142766935589`: 4429 total, 4226 PASS, 1 FAIL, 202 SKIP. [Original log](logs/pr175-attempt1-original.log) retained unchanged.
- The failure at test line 91 is the **third run**, after replacing only the configured synthetic API credential. The original first completed run and second public-stop run already passed. `idle(changed)` requires every intermediate GET to return 200; it immediately fails on `409 session_history_unavailable`.
- PM's later unmodified isolated attempt 05 also failed at the same point. [Log](logs/root-isolated-05-original.log) and [native/project originals](runs/root-isolated-05-original/) are preserved as supplied. These genuine failures remain FAIL; later controls do not supersede them.

## Exact path and identity

1. Configuration PUT changes the credential without waiting for this in-flight SDK turn to terminate.
2. The delayed original declaration tools return. In `server.ts` case-declaration `assertCurrent`, the original captured credential differs from the newly available credential. It rejects and starts `projectSessions.close()`; the session ledger removes `slot.resource` and revokes it before awaiting driver cleanup.
3. A concurrent task GET sees no live current resource and falls back to `savedTaskHistory`. The original SDK/adapter can still append its failed tool result and the **same original request/session's** settled record during cleanup.
4. `readNativeSessionSnapshot` deliberately checks the opened file, inode/device/link count, bounded bytes, and metadata again. A legitimate concurrent append yields `native_snapshot_changed`. `savedTaskHistory` catches this and exposes the generic `409 session_history_unavailable`.
5. The original test turns that transient read refusal into a final test failure before its intended eventual terminal-state assertion.

The reader, saved-history adapter, session ledger, runtime transport and original test are byte-identical between baseline and candidate; see [source identities](source-identity.json). Package manifests/lockfile also have no delta. `project-session.ts` differs only in the two #167 external-work tool descriptions; the run write/settlement path is unchanged. The new context presentation runs after successful snapshot reading, downstream of this catch. This mechanism is inherited; it is not evidence of cross-run identity reuse, disclosure, a new SDK error, or replay.

The CI log does not contain its internal reader code, so its precise inner exception cannot be retroactively measured. The deterministic controls reproduce the same HTTP/body/assertion at the same lifecycle phase and expose the underlying `native_snapshot_changed`; this is the directly established mechanism, with the CI attribution supported by the unchanged path and matching failure.

## Independent controls and diagnostic scheduling

All commands ran in independently archived candidate/baseline copies below this directory, with ordinary copied installed official dependencies and Node 25.9.0. No original source, native file, global configuration, SDK package or GitHub state was changed by this reviewer.

| Run | Result | Meaning |
| --- | --- | --- |
| candidate-natural | PASS | Original timing/assertions, diagnostic error logging only |
| baseline-natural | PASS | Same control on old main |
| candidate-observed | PASS | Eight read-only observers of the real configuration transition, no observed refusal |
| baseline-observed | PASS | Same observer control on old main |
| candidate-deterministic | FAIL, expected original assertion | Actual original SDK settled append crossed snapshot before-stat; underlying changed → generic 409 |
| baseline-deterministic | FAIL, expected original assertion | Same inherited counterexample on old main |
| candidate-eventual | PASS | Proposed scoped read-only wait observed one refusal, then the same request cancelled with 200; all original business/provider assertions passed |
| baseline-eventual | FAIL, diagnostic harness assertion | Two observed changed refusals followed by successful final 200; reviewer added an unjustified “exactly one refusal” assertion. This new harness failure remains preserved. |
| baseline-eventual-bounded | PASS | Corrected only that diagnostic count to at least one; same scoped bounded wait and all original assertions passed |

Every run has separate [log and exit files](logs/) and preserved [runtime roots/native bytes](runs/). PASS is not inferred from a blind rerun: the natural controls, read-observer control, controlled failure and hypothetical-helper verification answer distinct questions.

The deterministic controls add scheduling barriers **only to the reviewer copies**: before the adapter's existing real `settled` append and after the native reader's existing before-stat. The real original SDK tool response and Host rejection still execute; no synthetic native entry is written. The writer waits for the read to capture metadata, performs the existing append, then the reader continues through every original protection and rejects. Patches are under [probes](probes/), generated by [prepare-deterministic.py](probes/prepare-deterministic.py). The exact replay fixtures are `candidate/.local/ci175-deterministic.test.ts` and `baseline/.local/ci175-deterministic.test.ts`. Use fresh gate directories/run roots when replaying. Gate directory names include `deterministic` and were reused as scheduling scratch for the later eventual controls; their retained JSON now names the actual eventual native file, not the initial deterministic native. Initial FAIL logs/native originals remain separate and unchanged.

The hypothetical wait is explicitly diagnostic, under `candidate/.local/ci175-eventual.test.ts` and `baseline/.local/ci175-eventual-bounded.test.ts`. It is not the author's implemented fix and not an independent acceptance of a changed candidate.

## Minimal recommendation

Change only the test's third-run eventual wait: explicitly opt in for this known credential-invalidation transition; accept only HTTP 409 with exact code `session_history_unavailable` as a pending **read**, retain the existing total deadline and pause, and require a subsequent 200 for the same original request ID with non-running terminal status and idle snapshot. Any other error should still fail immediately; persistent history failure must reach the deadline and fail. Keep normal waits strict. Do not retry POST, model calls, tools, configuration changes or business mutations.

Retain all original assertions: original request ownership, non-completed invalidated run, edge/request revision unchanged, original provider invocation count unchanged, no request to replacement provider, public stop behavior and native terminal record. Both successful hypothetical controls passed those original assertions with five total synthetic provider calls and the configuration-invalidated run cancelled. Do not loosen metadata/path/link/size/UTF-8/JSONL safeguards or silently repair history. More than one transient refusal is reachable, so “retry once” is not a valid bound.

No production fix, PR write, merge, real GitHub/model/credential operation or new screenshots were performed. The original failed CI remains failed; the eventual changed candidate requires the PM's implementation, a non-author final review and actual CI. This report is limited to diagnosis and the hypothetical wait evidence.
