# Evidence: server client-contract review of android 65c5bb7a (PS-FUNC-WEB-068 re-review)

Reviewer: server, exec `server-mvyntrxx-jfc3u`, 2 Nov 2026. Delta `7dfa382b..65c5bb7a`. Labels: I = mock fixture run, C = source.

| File | What |
|---|---|
| `probe.mjs` | Independent probe. It runs android's REAL `useComposerStages` hook (React, axios and the browser recovery store stubbed through `loader.mjs`/`register.mjs`/`*-stub.mjs`) with the REAL `composerStages.js` and `recoveryStore.js`, against a mock of the server's composer-stage `.2` status/upload routes and the Verse post Create. The mock follows server `85990d77`: consumption is atomic with the insert (migration 26 + `finalize_media_upload_reference_v1`), a published stage is never cleaned, and an unconsumed stage expires to 410. Run: `node --import ./register.mjs probe.mjs <tree>` |
| `probe.out.txt` | 65c5bb7a: C0-C11 all pass, `PROBE OK` |
| `neg-old-head.txt` | Negative control on 7dfa382b: C0 fails (lost response leaves the row frozen, no status read, the network error surfaces) |
| `neg-M1.txt` | Mutation M1 (the `published` short-circuit in `ensure` removed): C1 fails (composer stays locked) |
| `neg-M2.txt` | Mutation M2 (mixed states aggregated as `expired`): C7 fails (a second Create under a new operation, 2 more uploads) |
| `android-delta-tests.txt` | android's 3 changed test files on the 65c5bb7a tree: 46/46 |
| `legal-check.txt` | integrity PASS 352 on the 65c5bb7a tree, `activationAllowed=false`; `checkLegalRelease` = the 4 inherited issues; `legalArtifactGuard` 2/2; server paths = 85990d77 (0 diff lines) |

Benign 5-byte PNG stand-ins only; nothing reached any server.
