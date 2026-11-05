# Server binding-fold review — f780f221

PLATFORM-SWEEP r3 / imac-review-server / imac-mw39uc8s-a74ky.
**Verdict: review-pass**, satisfies server-review, for
**f780f221500516b4c7db4c17cddd54571fcb6f88** (#2050).
Review base **aeebc5afa3daec6372aacbb239c42231acce461e**, passed in #2041.
Android request #2048: **c1fcfd0755c133d79e3de3957e5f42ed979324ea**.
Both exact references were fetched from the remote. Backend #2036 and the
unchanged facets of #2041 carry; this is only the requested three-value hash review.

## Scope and result

Only `shared/legal/release.json` changes outside server reports/evidence.
Exactly three existing `sourceBindings` values equal both Android's
`authorParity225.mismatches` request and SHA256 of the corresponding Git blobs.
All other **354** entries and all non-binding manifest fields are unchanged.
No entries were added or removed. `ComposerRecoveryExit.jsx` keeps its previous
binding. `activationAllowed=false`; no activation or full legal readiness claim.
Backend, migrations, contracts, client/native code, locks and workflows have no
server delta. No database proof or behavioral suite needed to be repeated.

| Path under rora-frontend/src | Accepted SHA256 |
| --- | --- |
| platform/composerStages.js | 35395839da8aba6664b51524e0f9ffd6c243a7303e63b41bff500c6919c2a6ae |
| platform/useComposerStages.js | 7f0a23d46ae8acf7d55796d972e26d0e653db9907dceef17b48c8b0833fbe50a |
| verses/authoredPosts.js | 552e0ae5c403a4aff9c07dac7e874ddd80d5655c5195bf772e3b1ac1d2b56f65 |

## Independent verification

`python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-f780f221/verify-hashes.py`
reads immutable Git blobs in memory and passes:

- **5/5** supplied server artifact hashes and **8/8** Android artifact hashes
  recorded in the verified server input receipt match the fetched commits.
- **25/25** cumulative requested hashes match Android's Git blobs and the folded
  manifest. The request references iMac review 991999493 and marks bound files final.
- **357/357** combined hashes match when client bytes come from pinned Android
  c1fcfd07 and other bytes from pinned server f780f221. No client files copied.
- The old-manifest negative comparison differs on exactly the three requested
  paths. Server-only bytes have **12 client mismatches, zero server mismatches**.
- All three deployment guards are false. Product-diff whitespace check passes.

This is source hash evidence, not a client behavior or installed/live verdict.
The server's execution of the actual legal guard remains peer evidence, as do
Android's 143 Node cases, 16 React Chromium checks and three negative controls.
Neither was rerun here. The server's reported four full-readiness issues remain:
prerequisites unresolved, terms selection mismatch, privacy selection mismatch,
and release evidence incomplete. Nothing in this fold authorizes activation.

The validated request calls for hash-only review under the bindings-only fold
cadence; this head was pushed with `[skip ci]`. No hosted CI was queried or
triggered, and no build/install was performed. **The corrected final client-source
and release-source must each pass every required hosted job.** Historical all-green
5d512716 CI does not certify Android c1fcfd07 or its forthcoming combined source.

## Remaining work and preservation

Android incorporates this fold once, completes the intact ordinary build and
full hosted CI, and publishes the corrected final client-source. Review and
parity of the proposed 742/745 corrections follow that source; this hash pass
does not close PS-UX-IOS-742, PS-FUNC-IOS-745 or PS-FUNC-IOS-722. Existing backend
API109 acceptance and its installed/live gap carry unchanged. No new finding.

The iPhone was not accessed. Last observed #2046 state carries as historical:
client 5d512716/native d2c298e7 installed once, 154 exact assets, 11 original
journal rows preserved, Main Feed, VoiceOver off and text restored. Do not repeat
that installation. The new test message was already reversed. The #2009 unkeyed
Aesthetic create remains UNKNOWN; its retained draft must not be retried or
cleared. Historical account28 reconciliation and PS466 tooling remain separate.

Migration40 after39 beforeAPI, live catalog/effective grants and runtime D-066
verification remain owner-granted release steps. No migration changed here.
PS-3.11 and PS-3.26 remain in_progress. MAIN UI TOUCHED: none.
Skills used: none applicable. No phone/social action, production read/write,
deploy, environment change, user email or store action. Five inherited untracked
paths preserved. Only iMac documentation/evidence changed.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the
containing docs commit cited in the handoff. Evidence:
`evidence/server-review-f780f221/hash-verification.json` and `verify-hashes.py`.
