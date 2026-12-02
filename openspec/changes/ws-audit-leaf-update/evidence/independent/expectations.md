# Independent review expectations (before candidate/source evidence inspection)

Fixed candidate: 2493cbbc3b70a8d10cc33e5afcadc3b425099b73; baseline: c6372fcf1ea80d151ec98c5cd17cb216de7d3f92.

- Establish current project workflow, issue scope, and reviewer independence before verdict.
- Permit only ws lock leaf version/resolved/integrity 8.22.0 -> 8.23.0 plus scoped specification/evidence documents; reject manifest, overrides, other lock entries, official SDK/MCP packages/source, CI or product behavior changes.
- Verify official npm registry provenance and integrity, installed ws bytes/version and compatible parent semver ranges independently.
- Verify retained official Pi/MCP versions and bytes/source, with no custom bypass, manual package patch, user migration step or extra product permission.
- Independently exercise a real local WS echo/automatic-pong and smallest relevant Pi/MCP path. Inspect rather than blindly repeat applicable existing logs; synthetic/local tests must not imply external account/model/device verification.
- Confirm advisory fix at high threshold, preserve/report remaining moderate findings, and assess rollback accurately (restoring the vulnerable leaf is operational rollback, not security acceptance).
- Require genuine future PR-head and main CI separately; local review cannot sign them PASS. UI demo/product screenshot gates are N/A only if the fixed diff genuinely has no UI or user journey change.
- Report PASS or REQUEST_CHANGES on the fixed candidate, limits and applicable gates; any blocker reported immediately. Write outputs only in this review directory, never alter candidate or GitHub.
