# Receiver-to-original-report supplementary evidence

Fixed product: `bde3de6cdcf4da38476a91068ae42921dff7d6b3`. Result: scoped synthetic engineering PASS; actual GitHub installation remains NOT_RUN.

This is one actual trace, not the older adjacent 81 receiver/read and 9404 seeded-report slices. See report.json, typedfacts.json, matrix.csv and the exact synthetic body/file/report bytes. native-tool-facts.json is a minimal projection of the real native, not a replacement native. Full native, Provider transcripts, private config and generated private keys are intentionally excluded.

Reproduction: create a detached `worktree/` at the fixed product beside these fixture scripts, make the already verified standard node_modules available to that checkout without package/source edits, create `raw/` and `tmp/`, and run `REVIEW_PROTECTION_MODE=personal node normal-host-report-chain.ts` under Node25.9.0. Only local HTTP is allowed by runhost-entry.ts; GitHub API hosts are remapped to the isolated fixture. All generated data stays below this directory. The script self-validates bytes/owner/session/hash and saves observations; inspect for chain-error because it preserves failures rather than discarding them. No real credentials or realplatform access is needed.

Source provenance and later terminal-LF-only applicability are separately recorded in the final-delta package. Old reports and conclusions remain unchanged.
