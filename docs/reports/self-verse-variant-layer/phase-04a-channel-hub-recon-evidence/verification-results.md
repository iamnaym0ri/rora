# Verification results — 2026-07-18

## Baseline

- Branch/HEAD: `main` / `ce2769993d0e894dc91c95d76ef01ddcb522e583`
- Node/npm: `v24.14.1` / `11.11.0`
- Pre-existing dirty paths preserved: `docs/parking2.md`, `docs/parking3.md`, and untracked `docs/reports/self-verse-variant-layer/phase-03-final-post-deployment-confirmation.md`.

## Read-only production proof

Command:

```text
node --env-file=backend-logic/.env /tmp/channel_hub_recon_readonly.mjs
```

Result: exit 0. The script connected with `pg`, began `BEGIN READ ONLY`, queried catalog metadata and aggregate counts, committed, and printed sanitized JSON. No production write was attempted. Condensed output is in `production-schema-aggregate-probe.json`.

## Channel Hub backend contracts

| Command | Result |
|---|---|
| `node tests/channelHubRuntimeContract.mjs` | PASS 7/7 |
| `node tests/channelHubPhase2Contracts.mjs` | PASS 16/16 |
| `node tests/channelHubPhase3Contracts.mjs` | PASS 51/51 |
| `node tests/channelHubVariantValidation.mjs` | PASS 56/56 |
| `node tests/channelHubAccountManifest.mjs` | PASS 10/10 |
| `node tests/channelHubAccountSerialization.mjs` | PASS 24/24 |
| `node tests/channelHubAccountPatchSchema.mjs` | PASS 11/11 |
| `node tests/channelHubModerationServiceContracts.mjs` | FAIL 1 of 8 cases; 7 cases passed |

Total for the first seven suites: **175 passed, 0 failed**. The moderation suite failure is a stale fixture: `message target rejects cross-verse rows before channel fallback` supplies a removed `verse_id` property and rejects the now-required `verse_chat_channels` lookup. Current service code intentionally resolves `message -> channel/room -> verse`, matching the live schema.

## Frontend contracts and build

| Command | Result |
|---|---|
| `node src/commands/__tests__/commandRegistry.contract.mjs` | PASS 153/153 |
| `npm run build` | PASS; 2,105 modules; 22.06s |
| `npm run lint` | FAIL; 75 findings: 27 errors, 48 warnings across repository |
| targeted `npx eslint` over Channel Hub container/layout/blocks/commands | FAIL; 2 errors in `ownerSetupBlock.jsx`, 2 hook-dependency warnings in `verseNav.jsx` |

Build warnings: two CSS parse warnings from prose-like CSS content and large chunks (`index` JS 2.35 MB, vendor 961 KB, CSS 1.35 MB before gzip). The build nevertheless exited 0.

## Visual evidence protocol

Four existing sanitized fixtures were inspected at original resolution: desktop, tablet, phone, and phone drawer. They prove historical implemented composition, not current authenticated production behavior. No live authenticated browser mutation-capable flow was run after the source-verified P0 findings.

## Explicitly not run

- `channelHubE2EProof.mjs`, `channelHubLiveRoundTrip.mjs`, invite/join probes, chat send, setup completion, read-marker writes, moderation writes, and fixture creation: excluded because they can mutate production or require stateful authenticated actions.
- Destructive or adversarial production security reproduction: excluded.
- Full role × state × breakpoint browser matrix: not available as deterministic non-production fixtures; this is a material blind spot and prevents GREEN.
