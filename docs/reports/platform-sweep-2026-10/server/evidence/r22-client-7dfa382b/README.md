# Evidence: server client-contract review of android 7dfa382b (release 2.2.2 final client-source)

All runs on `git archive 7dfa382b983809ab185d643ccb4bc4066b3ffba0` (the combined tree), node 22, on rora-Server. Labels: I (mock fixture), C (source).

| File | What it shows |
|---|---|
| `lockout.probe.mjs` | PS-FUNC-WEB-068 probe (I): android's real `createComposerStages` over the real `createRecoveryStore`, with an in-memory storage and a mock HTTP server that answers the composer-stage .2 status shapes. Run: `node lockout.probe.mjs <tree>` |
| `lockout.out.txt` | its output: after a frozen Create (lost response) the next media post with NEW files in the same Verse composer is refused, six days later too, with zero status reads of the frozen slot; only the 7-day draft TTL frees it. A definite 429 at Create (nothing written, slot still `stored`) locks the same way. Negative control: text-only posts bypass staging |
| `android-delta-tests.txt` | the 14 test files changed in `9b6e919c..7dfa382b`, re-run here: 158/158 |
| `legal-check.txt` | `checkLegalRelease`: only the 4 inherited pre-seal issues; 352/352 `sourceBindings` hashes match the tree; `activationAllowed=false`; `legalArtifactGuard` node:test 2/2; backend-logic, shared, infra and rora-admin-portal equal server 700de4fb |

No phone, build, install or production access was used.
