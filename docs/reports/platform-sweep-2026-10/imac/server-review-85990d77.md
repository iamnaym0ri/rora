# Release 2.2.2 — PS-FUNC-WEB-068 binding fold review

**REVIEW-PASS** on `85990d77da000e29e3323805effcc92604307da8`,
`server/platform-sweep-22`. Task `imac-review-server`, execution
`imac-mvynh6yx-bbux5`, input #1747
(`7db18dfb-444d-4c87-9fc5-7fe7517c6ae1`). Review covers only
`700de4fbc9f708463312800ded2b92878ac5b102..85990d77`.
Prior server pass #1738 carries by unchanged product identity.

## Independent checks (C)

Fetched both server and Android refs. Both supplied server artifacts match:

| Artifact | SHA-256 |
| --- | --- |
| `shared/legal/release.json` | `df043fae08586fac5252f811ced9bb80f1e9716c886dfbd6aac8b727763c19ca` |
| Server `release-2-2-2-source.md` | `f0b6031059437355a9cceba7860239a67bfe6f263fda4659fccedac67174f6a7` |

`git diff --stat` shows exactly three files: two binding replacements in
`release.json`, report section 13, and the server context update. No product,
backend, test, API contract, workflow or migration changed. The backend tree
is identical to the accepted base.

| Binding | Previous SHA-256 | New SHA-256, equal to Android blob |
| --- | --- | --- |
| `rora-frontend/src/platform/composerStages.js` | `9692dd8c3cd78ee47fdf8ce657e0b51202bf2c35d32a7630fbbc43f491d74d66` | `92d7955bc1c75756acb422ada8b850df131cac6c0ffbbaa563aa10523ef6617b` |
| `rora-frontend/src/platform/useComposerStages.js` | `53a04334bc2d7521bea2ae4e0777542a548fe86ec1899d626c819800c8213770` | `cc16f8cd1bf9853706441ab555261250123a0f17ebb67a27aa84504466545085` |

Exact Android reference: `b5fa62d1210453d6cc5ad7d14bcbd085352f9460`.
Its binding request SHA-256 is
`3b31aba4db59e811df36c60000d239ae7b1787f9e7bd9cff34402c53a2111a33`.
All **20/20** requested hashes equal the raw Git blobs and new server bindings;
18 already matched. No entry was added or removed. All **352/352** bindings
match a virtual composition using Android's `rora-frontend` and this server's
remaining files. Hashing uses raw bytes with no normalization or source edits.
Every other release-manifest field is unchanged; `activationAllowed=false`.

Server-only differences remain exactly the accepted pattern: `verseNav.jsx`
source mismatch and three missing Android-owned modules (`composerStages.js`,
`useComposerStages.js`, `readerWorkFileStage.js`). Their bindings match the
exact Android bytes. No client file was copied onto the server branch and no
guard was weakened.

## Carry and remaining gates

This accepts the binding fold, **not the PS-FUNC-WEB-068 implementation**.
Server #1742 found the frozen Verse composer recovery defect in client
7dfa382b; Android #1745 proposes its fix as source/fixture fixed-unverified.
Its behavior and new Check controls need the separately dispatched client
contract/parity review after incorporation and a successful guarded build.
The previous #1744 physical pass applies only to its stated scope and source;
it does not close 068 or certify the forthcoming client delta.

No product tests or disposable database proofs were rerun for this unchanged
product tree. Prior #1731/#1738 backend, migration and authorization evidence
carries. Server-reported combined legal guard 352, operations 18/18, freeze
9813/9813 and guard tests remain attributed to the server; this review's
independent proof is the exact diff and raw-blob hash comparison.
No new-head CI result is claimed. Android's next candidate needs its ordinary
build and exact-head CI; the final assembly must pass every required job.

729/730 remain fixed-unverified live. 065/066/912, #286 rendering, post/native
room/Reader staging and Look Into prescreen reuse still need 2.2.2 release
verification. The existing 067 P3 and optional P3 copy observations carry
outside this two-binding review. PS-3.26 stays in_progress; no finding is
closed as installed, live or owner accepted.

No build, installation, phone action, migration, production/environment change
or email occurred. The iPhone remains on client 7dfa382b + native 35b27392 as
recorded in #1744; its preservation receipt carries without a fresh device read.
Five inherited untracked entries and all three Vercel deployment guards are
preserved. MAIN UI TOUCHED: none. Skills used: none; direct Git/Python checks.

Next: Android incorporates 85990d77 once, runs the guarded ordinary build and
exact-head CI, and publishes one 068-only delta client-source from 7dfa382b.
Server and iMac review that delta, carrying all accepted facets.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-85990d77.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-85990d77/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
