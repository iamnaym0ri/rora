# Server focus-binding review — e942f689

PLATFORM-SWEEP r3 / imac-review-server / imac-mw3zhdrf-3x5t0.
**Verdict: review-pass**, satisfies server-review, for
**e942f689152ea1e36d90f840b0f62403662b2564** (server #2083).
Last server pass: **#2067**, **1d4f0f5a5901819772188768c8caf825f8f3a996**.
Fold parent: release-source **5f9c4d93d4e3802a3f5f3a6cef8eb19309c2e549**.
Current Android request: **b65dda027d3795d8262caa6e52f51ef2897ca348** (#2081).
Both branches were fetched; review uses the exact immutable commits.

## Accepted scope

The sole product change is the `shared/legal/release.json` source binding for
`rora-frontend/src/verseNav.jsx`:

- Before: `fbda9a42ed577876a78d163b850afb8361b1f50e9eb7dd3bcfedaf80da7af488`.
- After: `8445d6d1855bcc655a1eeb53f8cf238d1f3ce3d14a47fe2f61830960ac05a1d0`.

That new digest is the SHA256 of Android's exact Git blob and matches the current
`focusParity225` request. Replacing just that hash in the parent manifest yields
the complete new manifest byte for byte. The other **356** bindings, all metadata
and `activationAllowed=false` are preserved. Historical sections of the cumulative
request do not authorize additional changes.

Compared with the last server pass, the only changed path in backend-logic,
shared, scripts, workflows, infra and embed-worker is this manifest. The freeze
inventory and legal guard are unchanged. Backend authorization and the earlier
W-05/W-06/W-09/W-10/W-22/W-24 verdicts carry by identity. There is no new migration
requiring sensitivity, rollback, catalog or D-066 verification in this delta.
The intervening assembly carries the old **0d67f0b2** client source tree and
unchanged **d2c298e7** iOS tree. This review does not certify the new client UI.

## Independent verification

`python3 docs/reports/platform-sweep-2026-10/imac/evidence/server-review-e942f689/verify-fold.py`
checks immutable Git blobs and runs the exact legal guard in a temporary fixture
inside the managed worktree. No product file or guard is edited.

- **5/5** supplied server artifact hashes and **8/8** Android artifact hashes
  recorded in the verified input receipt match.
- **25/25** cumulative requested hashes match Android's bytes and the folded
  manifest. **357/357** combined source hashes match. All other 356 bound paths
  also have identical Git object IDs between server and Android.
- The real unchanged `assertLegalArtifactIntegrity()` passes **357** bindings
  using the exact combined files. Restoring the old manifest fails on exactly
  `verseNav.jsx`. Restoring the server's old client file under the new manifest
  also fails on exactly that path. These two negative controls preserve the guard.
- The frozen inventory remains
  `855dc56240c566e814cbb26bf84f8db6e3facd5906f06e3a246e83f525d4b0c5`.
  All three deployment guards remain false; whitespace and scoped checks pass.

Proof is **SOURCE / FIXTURE** only. The full legal readiness gate still reports
the carried unresolved prerequisites; artifact integrity is not activation
approval. Android's Chromium/Node behavior results remain attributed peer
evidence, not independently rerun behavior tests in this hash review.

## Gates and remaining work

This mechanical binding-only head follows the explicit `[skip ci]` fold cadence;
no hosted CI is required for this head. No build, install or CI rerun occurred.
Android must incorporate it once, run the intact ordinary build and publish the
corrected combined client-source with all **10** required exact-head hosted jobs
green. The replacement release-source must also pass all 10, without exceptions.
Old release-source **5f9c4d93** still contains client0d and cannot certify the new
focus correction.

Prior iMac changes-required handoff **#2079** is confirmed delivered, with docs
**17adce22c855d2c50d22628c7d9a95dd321153cc**. Its scoped installed/live passes for
742/745/746 carry. Android's proposed fixes 471/469/470 correspond to iMac
747/748/749, respectively. None of those three iMac IDs is closed by this review;
C-731 cold deletion and the remaining targeted phone checks still need proof.

Confirmed Private test post **3511** remains for exact removal and absence proof
through the corrected UI after the separately scheduled install. No DELETE was
sent in the prior parity; no replacement post is needed. Both older account28
unknown attempts (#2009 and operation f7fa063d-9353-47aa-8acf-6a7507b1667e) remain
untouched and UNKNOWN. They require separate identity-bound read-only
reconciliation; zero aggregate counts do not establish individual outcomes.
PS466, deferred phone rows, legal readiness and owner release/store steps carry.

## Preservation and publication

No phone access or social action this turn. Historical preservation from #2079
remains the latest observed state: account28, client0d/native d2 installed, Main
Feed, no dialog, all12 original recovery rows byte-identical, working/durable SHA
`61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6`.
This is a carried observation, not a fresh device read.

Only iMac documentation and evidence changed. Five inherited untracked paths are
preserved. No new finding or register closure. PS-3.11 remains in_progress.
MAIN UI TOUCHED: none. Skills used: none applicable to this source/hash review.
No production read/write, migration, deploy, environment, user email or store action.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing
documentation commit cited in the handoff. Evidence: `evidence/server-review-e942f689/`.
