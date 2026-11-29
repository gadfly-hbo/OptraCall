# Issue 155 independent security expectations

Reviewer: non-author security context; source, tests and frozen inputs read-only.
Candidate: be15a589b8e099d3073bca3ae88094b22ceed135.
Frozen inputs: 2f6013fd759ebac5b37999c82817e3461a245107, spec.md / tasks.md / ui-demo.html.
Derived before relying on author verdicts; graph tools unavailable in current tool inventory, so rg/source reads used.

- AB04: every work/revision/action has one durable operation before an outbound effect. Repeated calls and restart cannot re-send submitted/UNKNOWN; reconciliation requires the exact repository, author, work marker and body revision.
- AB05: effective grant/repository/account/visibility and exact authorized outbound content must remain valid at dispatch. Model-supplied private text or secrets cannot become approved merely by selecting GitHub.
- AB06: only server-verified principal in the grant can claim a published current work revision; atomic competition gives one valid lease; expired/revoked/wrong epoch/reviewed work cannot regain validity. Claim/renew/release repeated requests are idempotent.
- AB07–08: metadata and body require principal, live grant, live claim/epoch, explicit enterprise, exact allowlist and original current Studio qualification. Ref/version/hash/location must be exact. Recheck eligibility after async read and before response. Do not return revoked data or silently choose latest.
- AB09–10: real TLS + SDK Streamable HTTP + pre-registered OAuth/PKCE; wrong audience/issuer/expiry rejected per request; URL tokens, proxying unrelated Host routes, credential forwarding and public management approval denied. Asset surface remains read-only.
- AB11: manifests, preservation and receipts are identity-bound; same idempotency key with different content conflicts; another task/principal cannot retrieve or adopt the original receipt. Enforce 512 KiB chunks, 1 MiB args, 256 KiB manifest/body, 20 files, 100 MiB/delivery, 50 MiB/file. Reject traversal/arbitrary local paths and URL fetching. Recheck lease/grant after async preservation before marking complete.
- AB14: stop pauses local resume, cancel withdraws new claim/access, unknown remote effects stay unknown and cannot unlock unsafe redistribution. Expired or late work cannot revive active authority.
- AB15: separate additive ledger/storage, atomic commits; old business/native files preserved. Crash/restart retains UNKNOWN and new records. Incomplete chunks cleaned after 24h, confirmed delivery files retained.
- AB17: Interface v3 and exact official Pi 1.4.0/MCP 1.32.2; owner-bound capability, single runtime entry, no new model loop or Host business decisions; shared consumers and synthetic third integration need evidence.

Frozen Demo inspected as source for scope/authorization/recovery behavior; visual UI conformance is assigned to the separate product reviewer, not asserted by this report.
