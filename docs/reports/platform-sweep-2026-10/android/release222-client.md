# Release 2.2.2 client corrections

Task `android-fix-release`, execution `android-mvyep8mj-netwt`, input release-findings #1696 (`8b25de32-eee2-436e-8d0f-2eed884514fd`), release `e298456f4e6fdee3d46066e6f6bc922e0e666d42`. Review delta starts at client `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`; the intervening `da7e5d6d` was the completed install report (#1693), not new product code. Server #1695 confirmed the previously uncertain post holds were automated.

## Result and scope

**Implemented on source; not installed or live.** R221-A2 now clears the deleted Aesthetic phone post's focus and saved preview on confirmed success, refreshes the feed, and replaces the focus route. A failed delete preserves the post and return path. If the person opens another post while the delete is pending, its success removes only the deleted post from the saved focus stack and leaves the new focus open. Seed content still cannot issue this delete. Create/edit navigation is unchanged.

PS-FUNC-API-065 client work retains the server's review/publication/availability metadata in Main profile normalization, and moderation metadata in Aesthetic profile normalization. Existing Aesthetic feed/focus and desktop feed/focus adapters already retain moderation. Existing Aesthetic create/edit and Showcase create/edit classifiers already require both `review.stage=automated` and `review.admission.state=checking` to treat an `in_review` save as a normal author post. The real submit callbacks are now tested through those fields: no review notice or Done step for that explicit automated state; human, uncertain, legacy, missing-admission and conflicting-admission responses retain the review step. A displayed author post does not prove delivery to another user.

The “sanitizer” in the R2.2.1 receipt was a diagnostic metadata recorder, not an Axios/product response transform. Its narrow metadata allowlist now retains the enumerated stage and nested admission state while excluding prose, URLs, provider details and credentials. The historical response receipts remain unchanged; the recorder was not rerun. No earlier missing field is retrospectively claimed to have been observed.

No owner/recipient authority was widened. Unavailable Main post links still fail closed; normalized availability and server image descriptors remain intact. No scan label is added to a recipient or author surface. No feature or new contract was invented.

## Verification

Source/fixture proof only. `evidence/release222/checks.json` and its logs record the exact commands' outcomes. New tests execute the real component callbacks and navigation handler with closure-only doubles; they do not certify React effects, browser Back gestures, or either phone.

- New delete and response suites: 22/22 in the working tree.
- Negative control on client `9b6e919c`: 18 pass and four expected failures (stale focus, stale stack, Main profile metadata loss, Aesthetic profile metadata loss). Failed-delete, seed protection and create/edit controls pass.
- Clean exact-lock npm ci: 301 backend and 287 frontend packages. Focused suites 71/71; pipeline reconstruction 63/63; CP05 recovery 23/23; Phase 6 39/39; lint zero errors and 114 inherited warnings. Locks unchanged.
- Guarded ordinary build: operations 18/18, then freeze 9812/9813. The sole mismatch is the intentionally changed `POST_CREATED` bodyHash, `8a061a50839579a5` → `db683bd781e7c9ad`, in server-owned `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json`. It stops prebuild before Vite; no artifact produced. A separate read-only `assertLegalArtifactIntegrity({verifySources:true})` reports only the verseNav source binding mismatch. Both guards remain intact. Final green CI cannot be claimed before these server folds.

The published `cs6-send.3` contract/source `42359007` supports the response cases used here. The additive 065 server source and its final fixtures have not arrived during this work. Therefore this checkpoint is a **contract request**, not the final reviewable client-source or a release pass. Once the server publishes 065 plus the binding fold, incorporate only that exact delta, hash-verify its fixtures, rerun the ordinary build and exact-head CI, and publish the single cumulative client-source requested by the coordinator.

## Binding and handoff

`legal-binding-request.json` is cumulative and final for these edits. Exactly one of 349 source bindings needs refresh: `rora-frontend/src/verseNav.jsx`, required Git-blob SHA-256 `95a9ed3eb8b9344a535dc8ea55ca6c7a05542af12f2390d8e258b6fa99d3d45f`. The other 16 entries in the cumulative request carry unchanged. **BOUND FILES FINAL: yes.** Android did not edit `shared/legal/release.json`; `activationAllowed=false` remains unchanged.

Requested server action: fold that one legal hash and the intentional `POST_CREATED` freeze hash with the 065 source and provide its exact response fixtures. `release222-contract-request.json` names both old/new hashes and paths. This is an agent dependency, not an owner permission stop. Final green build/CI and source handoff remain outstanding.

Moved items: R221-A2 proposed fixed-unverified on source; PS-FUNC-API-065 client response retention implemented, final server-fixture verification outstanding; PS-SAFE-API-912 / PS-3.26 remains in progress. No whole-finding closure or owner acceptance is claimed.

MAIN UI TOUCHED: Main profile post normalization retains the server's 065 review/publication metadata; no layout or copy change. Aesthetic phone post removal is the assigned R221-A2 correction. No phone, install, production, migration, environment, user-email or store action. Account30, drafts, installed e298456f APK and the reversed social ledger remain as recorded in `release221-installed.md`. All 12 inherited untracked entries are preserved; three Vercel deploy guards stay false.

Skills used: none; this turn uses source/callback tests and local build tools, with no browser or phone operation.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release222-client.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release222/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release222-contract-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
