# Author parity binding fold

PLATFORM-SWEEP r3 / server-contract-request / server-mw39jtwa-gd973.
Input Android #2048, message `b7639fc7-cd77-41bd-8139-f988809640d5`, exact source
**c1fcfd0755c133d79e3de3957e5f42ed979324ea**. Server base:
**aeebc5afa3daec6372aacbb239c42231acce461e**, reviewed by iMac #2041.

The prior four-binding request #2035 was already completed at that base and
handed off in #2038. This turn applies the active #2048 request: exactly three
existing `sourceBindings` values in `authorParity225.mismatches`.
`ComposerRecoveryExit.jsx` does not change again. The other 354 entries and all
other manifest fields remain unchanged, including `activationAllowed=false`.

| Path under rora-frontend/src | Required SHA256 |
| --- | --- |
| platform/composerStages.js | 35395839da8aba6664b51524e0f9ffd6c243a7303e63b41bff500c6919c2a6ae |
| platform/useComposerStages.js | 7f0a23d46ae8acf7d55796d972e26d0e653db9907dceef17b48c8b0833fbe50a |
| verses/authoredPosts.js | 552e0ae5c403a4aff9c07dac7e874ddd80d5655c5195bf772e3b1ac1d2b56f65 |

## Fresh source and fixture verification

All eight supplied artifact hashes were verified from the fetched Android
commit, and all 25 cumulative requested file hashes match its Git blobs. The
other 22 requested entries already match the server manifest. Before/after
values and provenance are in `evidence/release-2-2-5-author-parity-bindings/inputs.json`.

The unchanged actual legal artifact guard passes **357/357** bindings with the
exact pinned Android Git bytes supplied in memory for client file reads. No
client file was copied or edited. With the previous manifest, the same fixture
fails on **exactly three** requested paths. Deep comparison proves that only
the three authorized manifest values changed. Reproduce with:

```sh
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-author-parity-bindings/legal-proof.mjs
```

The server-only checkout still has twelve expected client mismatches and zero
server mismatches. This is a source fixture, not a combined build. Full legal
readiness still refuses activation for the four carried prerequisite, selection
and evidence issues. All three Vercel deployment guards remain false.

This bindings-only source is pushed with **[skip ci]** under the requested fold
cadence and is reviewed by hash, without hosted CI on this head. Android then
incorporates once and runs the intact ordinary build and full hosted CI. Both
the final client-source and release-source must pass every required job. The
historical 5d512716 client CI does not certify the new client correction.

## Scope and remaining work

Backend PASS #2036 on c6294d6fa and binding PASS #2041 on aeebc5afa carry for
unchanged bytes. This fold is not a new review of client behavior. Android's
143 Node checks, 16 Chromium checks and three negative controls remain peer
evidence. They support its source corrections for PS-UX-IOS-742 / PS-UX-WEB-462
and PS-FUNC-IOS-745 / PS-FUNC-WEB-467; final combined CI and targeted iMac parity
remain required. There is no requested backend, contract, migration or helper
binding addition.

PS-FUNC-API-109 remains fixed-unverified at installed/live scope. The historical
account28 unkeyed create remains UNKNOWN and separately scheduled for read-only
reconciliation before any retry or cleanup. Carried iMac #2046 preservation:
5d512716 is already installed; eleven original journal rows and retained draft
remain, final Main Feed, VoiceOver off and text restored. Do not repeat that
install or resend the historical operation. No fresh phone observation is
claimed here. A16 preservation and PS-SEC-WEB-466 tooling work also carry.

Migration40 application after39 beforeAPI and live catalog/effective grants/
runtime D-066 verification remain owner-granted release steps. PS-3.11, PS-3.26
and PS-4.02 stay in_progress. No new product finding or closure is claimed.

Only `shared/legal/release.json` changes outside server documentation/evidence.
MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0. Skills used: none applicable.
No client/native/backend behavior, dependencies, workflows, build/install,
production read/write/deploy, environment, phone/social/call or user-email action.
E2EE stays OFF and activation remains false.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at this
source commit. Evidence directory contains `inputs.json`, `legal-proof.mjs` and
`legal-proof.json`, with the exact old-manifest negative and readiness limits.
