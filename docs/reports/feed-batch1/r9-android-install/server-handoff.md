# R9 — reviewed Friends fractional restoration handoff

**R9 is ready for exact-source Android/iPhone builds and coordinated in-place installation under existing authority.** It fixes AND-R8-FRIENDS-01 in reviewed source. Both phones are still on R8; the defect is not yet certified fixed on either installed device. No RPC/API rollout, website change or additional approval is needed. Do not replace an app during the owner's active walkthrough.

| Build identity | Exact value |
| --- | --- |
| Combined R / revision | `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e` / **9** |
| Complete reviewed C | `87a255e536564adf9e940507ee41c2d2921d4b18` |
| Combined root | `31114e374f584e6e3dce733f70f46089d20cf1a7` |
| Frontend, exact reviewed C | `4493a003a99c71e7daee9fca2c9f3501614e26f2` |
| Client root | `894a0f87b45f4f1a5699f2eab4656422aab18582` |
| Backend, exact deployed S | `c465ff15d117db7ffdea2b479044f6c2019c3a27` |
| Shared / legal manifest blob | `ff74d420bc6d2490d49f1c8f66366e8229bfe8a2` / `9be4aff812a4d8c33ef24016b6f3a033f0000588` |
| Matching focused iMac PASS | `1b94eb3c39d4e79f26fdae560891c26730be752d` |
| Android source publication | `6ce43f5e2e0e1a4d762b6ba988d444fe8dc73381` |
| Publication branch | `server/feed-friends-r9` |

Build **R itself**, from a complete checkout. The later documentation tip carries current controls/receipts and is not the build source. R has the existing R8 server publication `cc82a7037bcf41ca82bbfaab808eb1f12ac15b53` as first parent and exact C as second parent. The [current candidate](../mobile/product-readiness/c7-2026-10-08/server-candidate.json), [control](../mobile/product-readiness/c7-2026-10-08/server-candidate-control.json) and [platform handoff](../mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json) supersede historical R8 controls embedded in R. Previous controls are preserved under `history/*-before-r9-publication.json`.

## Change and verification

The only application-source delta from R8 is `friendsScrollRestore.js` and its tests. Rounded integer layout dimensions can understate a valid fractional scroll range. The helper now allows one CSS pixel for that difference before attempting assignment, then verifies actual readback on the same connected, measurable node. A nonzero target cannot complete at zero; rejected or excessively clamped writes remain pending. Genuinely insufficient layout, detached/zero-sized nodes, session invalidation, dismissal, ref replacement and later user scrolling retain their protections. There is no new retry timer or forced reset.

Server imported and verified all **81 changed client blobs**, reconstructed the full client root exactly, rejected unexpected overlaps and matched the local combined root to GitHub's tree. A complete **13,433-file** checkout is materialized. Combined frontend/shared trees equal reviewed C; backend equals deployed S. Both native projects, signing configuration, dependency manifests/locks, deployment guards and unrelated service trees are unchanged. All **306 legal source bindings** pass, activationAllowed remains false, and source whitespace checks pass. [Assembly evidence](feed-friends-r9-evidence/assembly.json), [integrity checks](feed-friends-r9-evidence/assembly-validation.json).

Matching iMac review passes **10 controller tests**, the original Android regression, real Chromium fractional geometry, real WebKit setter/readback and **three affected WebKit lifecycle cases**. Those cover rejected/clamped writes, zero/subpixel results, insufficient/detached layout, replacement during assignment, session boundaries, dismissal and preserving later user scroll. Android's 17-test/build evidence remains author evidence; independent review did not relabel it as its own run. Server carries this focused proof through exact source equality without repeating tests or builds. Unaffected client review `9b576644ab5ae1b9bd3cae6be4ca93b5f31c0145` and scoped backend review `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` carry. [Exact matching review](feed-friends-r9-evidence/matching-review.md), [review verification](feed-friends-r9-evidence/matching-review-verification.json).

The client's inherited backend is older; assembly deliberately retains deployed **S `ad5159af8b7157ff8a38319a364ca6b833403191`**, API deployment `fe533e38-79d6-45c8-8d87-c2d6662582e5`. The existing [R8 production receipt](feed-batch1-release-evidence/rollout-receipt.json) carries unchanged. R9 changes no API contract, RPC, migration, environment setting or backend byte. No new production checks or deployment were performed, and no service is scheduled for rollout to align version labels.

## Platform handoff

Android and iMac each build the same exact R above with their own existing signing and platform artifact. Keep host work bounded and serial where practical. At a coordinated safe owner stopping point, freshly inspect the current account/session/signing, every legitimate draft and durable pending operation. Preserve intervening owner activity, install in place without uninstall or data clear, and run the platform's installation/preflight checks. The R8 receipts' six Android and four iPhone draft rows and zero actions are historical observations, not this replacement boundary.

After each platform's own preflight, perform a **brief affected Friends profile → Back restoration check**: capture the saved and actual returned position where the available list permits it, verify the returned list is connected/measurable with correct focus, confirm later user scrolling is not overwritten, and dismiss cleanly. Record fixture limitations rather than inventing native fractional coverage on a non-scrolling list. Isolated denial/lifecycle evidence carries; do not force live account switches, create social fixtures or restart a broad checklist. Report each own artifact/source/digest, preservation result and Friends disposition independently. No additional owner checklist or readiness approval is required.

Installed state remains R8 R `aa0044689e4a893eb059b29e0f032c54745fc98a`, C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325`: Android pr-19/account30, publication `743e48c52430c3917ff20e3184b1e2e36dfdccf4`; iPhone/account28, publication `9b55b6a709235a7b1ba3b8216a759ff4691cb42c`. Both R8 installation/preflight passes remain valid. R9 installation, its physical Friends result and owner acceptance are **pending**, not inferred from source review. Server will reconcile those new platform receipts independently.

## Carried limitations and preserved boundaries

The first new desktop WebKit geometry sweep did not reproduce Android's fractional maximum: its 12 measured combinations returned integer accepted positions. Its fixture failure remains retained. The separate WebKit test supplies the recorded Android target to the real setter and checks its actual clamped result; Chromium reproduces the original geometry exactly. This distinction is not native iPhone proof. The earlier ambiguous session-reset/zero-height assertion remains historically unexplained despite subsequent passing checks; its cause is not relabelled fixed or a confirmed harness issue.

Verse-owned comments remain originating-Verse activity even from Main. Absence of a generic Main inbox event is expected. Native Verse notification delivery, same-event Overview aggregation, authorization/preferences at both surfaces, missing integrations, the generic Verse Main-emitter mismatch and pagination/reply-continuation findings remain deferred/unverified. The recorded 30-root/20-reply defaults are future work, not R9 contract changes. Same-ID/exact-payload uncertain recovery rules remain intact. Broader accessibility, native gesture/IME coverage, live recovery/social writes, missing fixtures and store obligations retain their existing limits.

Website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`, frontend `a9860352cdfd0eca600cde3681f6b31b84d02264` and deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` remain separately preserved. Automatic deployments remain disabled. No phone access, collector, generated social action, production mutation or unrelated deployment occurred in this assembly. Photo312, Video323/event1928 and closed recovery proof remain intact; operations `0947aa67` and `20dcb1ce` were not replayed.
