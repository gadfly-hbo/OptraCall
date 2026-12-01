# Executed command index

All commands use Node v25.9.0/npm 11.12.1 by `PATH=/workspace/scratch/visual-ci-toolchain/bin:$PATH`. Candidate source checkout was read-only; product execution was archived at `source/`. Independent probes use only synthetic data/credentials and local Providers.

| Working directory | Command | Exit/output |
|---|---|---|
| source | npm ci | 0; raw/npm-ci.log |
| source | node --test tests/local-asset-mcp-compat-observation.test.ts tests/local-asset-mcp-runtime.test.ts tests/local-asset-mcp-host.test.ts tests/local-asset-mcp.test.ts tests/semantic-context-runtime.test.ts tests/external-settings-v2-ui.test.ts | 0; 70 tests/69pass/1skip; raw/target-tests.log |
| source | TMPDIR=/workspace/issue168-first-independent/tmp node --test tests/local-asset-mcp-graph-host.test.ts tests/external-work-panel-v2-ui.test.ts tests/agent-sessions.test.ts tests/external-dispatch-v2-ui.test.ts | 0; 73 tests/71pass/2skip; raw/regression-tests.log |
| source | npm run check:agent-sessions | 0; raw/boundary.log |
| source | npm run build | 1 at stamp only: archived copy lacks .git; raw/build.log |
| source | GIT_DIR=/workspace/OptraCall/.git/worktrees/OptraCall-168-review GIT_WORK_TREE=/workspace/OptraCall-168-review npm run build | 0; original stamp read fixed candidate metadata without source mutation; raw/build-retry.log |
| source | npm audit --audit-level=high | 0; 2 moderate/0 high-critical; raw/audit.log |
| source | npm ls @earendil-works/pi-coding-agent @earendil-works/pi-ai @earendil-works/pi-agent-core @earendil-works/pi-codemode @earendil-works/pi-mcp @modelcontextprotocol/sdk --all | 0; raw/npm-ls.log |
| source | npm --cache=/workspace/issue168-first-independent/.npm-cache pack @earendil-works/pi-coding-agent@1.4.0 @modelcontextprotocol/sdk@1.32.2 @earendil-works/pi-ai@1.4.0 @earendil-works/pi-agent-core@1.4.0 @earendil-works/pi-codemode@1.4.0 @earendil-works/pi-mcp@1.4.0 --pack-destination=/workspace/issue168-first-independent/raw | 0; raw/npm-pack.log; tar SHA256 per member comparison raw/official-archive-compare.json, all2993 match |
| review root | node probes.ts | 0; intentional behavioral counterexamples recorded as JSON rather than pretending probe exit0 means product PASS; raw/probes.json |
| review root | node zai-probes.ts | 0; same, real official model catalog config but local fake Provider only; raw/zai-probes.json |
| review root | node response-wire.ts | 0; actual original SDK Responses request; raw/responses-wire.json |
| review root | node budget-probe.ts | 0; intentional21-vs20 counterexample; raw/budget-probe.json |
| review root | TMPDIR=/workspace/issue168-first-independent/tmp node host-budget.ts | 0; after ui-host/asset-ui evidence, real Host GET history→create/open20 zero-model tasks→restart→GET null; raw/host-budget.json/log; intentionally collected product failure |
| review root | TMPDIR=/workspace/issue168-first-independent/tmp node ui-host.ts | final0; actual production preview+Host and real frozen HTTP Demo; raw/ui-evidence.json; prior file-scheme/mobile locator failures preserved |
| review root | TMPDIR=/workspace/issue168-first-independent/tmp node asset-ui.ts | final0; raw/asset-ui-final.log; raw/assets-evidence.json; prior locator/fault-route failures preserved |

The exact source scripts are included at this review root. Their own helpers use genuine Pi/MCP/Host paths. They never patch SDK prototypes, instances, module loading, registered validation schemas or boundary allowlists. No full npm test, real ZAI/OpenAI API, device/real business data, PR/CI/merge operation occurred.
