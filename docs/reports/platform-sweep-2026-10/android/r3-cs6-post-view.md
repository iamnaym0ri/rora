# CS-6 Main post media and removal consumers

Task: `android-incorporate-server`, execution `android-mvw56lxm-wzbyx`, 31 Oct 2026. Source: the commit containing this report, based on `2e0c31c97be3176fdf5bea517100448266bab97e` (client-work #1515). **CLIENT-WORK**, not the combined client-source candidate.

## Start check and input identity

The saved context, clean tracked tree and relay inbox showed that #1511's exact server source `211f625cf82ed388067048712da408b7095310f4` was already incorporated in merge `c19d078c462fabb1e2c106dc06b3e31dd24bb0fd`. The restricted Verse-local report consumer was already complete in `2e0c31c9`. Neither was repeated. This turn continues the coordinator's remaining post-media consumers.

All five #1511 artifact hashes are verified against that remote-fetched commit. Backend, admin, embed-worker and shared/legal paths still equal that source. The existing `cs6-send-2026-10-31.3` fixture SHA-256 is `f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c`. These are source and fixture contracts, not deployed behaviour. No new server merge, migration application or contract change.

## Implemented

**PS-SAFE-API-912:** Main post-rendering subset is **fixed-unverified (source/fixture)**; the complete CS-6 client remains in progress. Pinboard PS-3.26 remains `in_progress`. Pinned criteria: owner CS-6 decision of 31 Oct and cs6-send .3; MASVS v2.1.0 for protected-media boundaries; WCAG 2.2 for the touched controls. No independent, phone, live or owner-acceptance claim. Android's 23 finding rows remain unchanged; 912 belongs to the coordinator register.

| Consumer | Change and evidence |
|---|---|
| `src/main/contracts/postAdmission.js` | One read-only projection handles packet `moderation` and row `_moderation`. Only the explicit soft-hidden, under-review, automated, checking combination permits a quiet fallback. Removal/refusal overrides stale machine fields. Only public `adult_policy_violation` yields a guidelines link. Human, legacy and quarantined holds keep bytes unavailable. |
| `src/main/feed/PostMedia.jsx` | Post image/video wrappers retain the existing protected-media transport. They remount on a projection transition so a released unchanged URL loads again. Removed-post copy has no private reason. Guidelines use the existing `InfoLink` navigation. Empty automatic media has a neutral reserved frame, without a scan label. |
| `src/components/media/ProtectedImage.jsx` | Optional `not-found` fallback preserves a known native 401/403/429/500 as unavailable; 404 can remain a neutral frame during the explicit machine hold. Existing boolean callers retain their behaviour. HTML media errors do not expose HTTP status: those remain opaque, with a neutral frame only during the explicit machine hold; no bytes or authorization are inferred. |
| Joined feed and generic/recipe renderers | `JoinedFeedPost`, `JoinedVerseMediaTile`, `RendererFamilies`, `RecipePacketCards`: ordinary author media when served, quiet failed-load frame during a machine check, no bytes during human holds, and generic removal without stale body/actions. The boundary also covers direct generic/recipe renderer placements. |
| `PostOpenView` | Rebuilds presentation from the current packet, replacing the initial media/title/body snapshot. Removal unmounts media and content actions. Close remains available with a 48-pixel hit area. |
| Saved cards and focus | `ProfileVerseLibrary` applies local like/save patches only to their source snapshot, so a refreshed packet takes effect in the current render. `SavedContentFocusOverlay` hides stale media, snapshot title, discussion and content actions on removal; owned Unsave and Close remain. A typed discussion draft stays in durable storage. |

These consumers respond to the caller's current authorized projection. This change does not add polling, a realtime delivery channel, URL rewriting, a local publication verdict or new upload requests. A packet without an updated server projection is not treated as proof of a new moderation outcome. Existing feed human-review/appeal notice selection is unchanged and covered by the carried selector test.

**MAIN UI TOUCHED:** owner-approved CS-6 Main feed post media, generic/recipe cards, Saved cards/focus and post open views; removal wording and L2 guidelines link; removal-view Close. No Verse identity/profile-hero redesign. `VersePostPresentation.jsx` is a Verse identity card, not a post-media consumer, and was not edited.

## Verification

**I/C, isolated actual-component Chromium:** 232 assertions at widths 412 and 1280. Uses only synthetic account 999 and locally generated solid colours/shapes. Zero page exceptions, external requests or real API requests in the successful run. Covers feed tiles, generic cards, Showcase/Atlas/Discovery recipe cards, saved generic/recipe cards, both open viewers and Reader open content. Checks quiet held 404, one unchanged-URL read on release, current-packet media/title/body replacement, human-held byte unmount, generic and L2 removals, removal of content actions, preserved close/cleanup, video error/removal, and durable discussion draft preservation. The video assertions cover rendering/error/unmount, not video playback. Four screenshots recorded; removed-phone-width and served-desktop-width screenshots inspected.

The first browser run stopped on fixture modal isolation: the fixture created the portal root in the same initial render, then moved the portal under an inert ancestor. The fixture now creates the persistent shell in HTML, matching the application's existing shell. No modal isolation was relaxed. Inspection also caught the removal Close stretching across a grid row; it now uses a bounded hit area, and the guidelines link uses inherited text colour and underline.

**C, Node:** 42/42 across `postAdmission.test.mjs` (12), `editOutcome.test.mjs` (19), `protectedMedia.test.mjs` (11). Three new tests exercise real projection boundaries and the actual ProtectedImage render with injected hook results, including native denial and opaque HTML errors. Protected-media tests cover fail-closed byte loads, abort, revocation, shared-load reuse, non-cached failures and account-change late responses.

**Negative control:** the new ProtectedImage status test executing the exact base component fails at the known-denial fallback (11 pass, one expected failure). Current source passes. This is a counterfactual contract check, not a current red test. The negative log is retained.

**C, lint:** 13 changed JS/JSX/MJS files, zero errors; one inherited Fast Refresh warning for the existing `postOpenState` named export. Reproduced against the exact base file. Diff whitespace check passes. Earlier prebuild 9813/9813 carries because no Command Panel source changed; full ordinary build is pending the final binding fold under the coordinator's sequence. No guard bypass or build artifact.

**P2:** `evidence/cs6-post-view/verify.py` verifies all input hashes, server ancestry/ownership, fixture identity, lockfiles, source hashes, binding state and deployment guards. `verification.json` is the machine-readable receipt.

## Binding, preservation and cleanup

348/349 legal bindings match. The sole mismatch is the earlier FeedSection edit: required SHA-256 `9910755799fbecc230bee2d8b7733c91967e2d033b23a7224dfe639b118769b4`. No file changed in this chunk is bound. The cumulative request remains 14 files and is current. **BOUND FILES FINAL: no.** No intermediate refresh requested; final request follows the remaining consumers. `activationAllowed=false`; frontend, landing and waitlist Vercel deployment guards remain false. Both lockfiles unchanged.

Phone actions 0; SWEEP-SOCIAL ledger delta 0. No install, production traffic, environment change, deployment, migration or other-checkout edit. Twelve inherited untracked entries preserved. Owned Playwright session `sweeppostview` closed; owned foreground Vite session 47469 stopped; no listener on 4242.

Skills used: **playwright**, for local browser fixture checks. No phone skill used because the phone was untouched.

## Remaining work and next handoff

1. Native Verse post focus/list consumers, including `AestheticPhonePostFocus`, grunge post focus and active feed renderers. Preserve their persona/row IDs and `_moderation`; do not confuse Verse identity heroes with posts.
2. Terminal `admission.failed` recovery in Look Into, Verse DM/rooms and Channel Hub, now that server R4 is incorporated. Fresh status, new operation, retained bytes and durable replacement receipt before failed-copy deletion; unknown/reload/late-ack guards. Never reinterpret a text quarantine as failed media.
3. Once every bound-file edit is done, publish **one CHANGES-REQUIRED / contract-request** with the final cumulative binding request and `BOUND FILES FINAL: yes`. Server folds once. Then guarded ordinary build and one client-source from reviewed base `3eef61b3`, including R3C, CS clients, 719 and grooming, for independent and physical parity reviews.

No owner action is needed for the next source chunk. Do not repeat the server merge, restricted Verse report work or the completed Main post chunk. Scan-on-attach and rolling-rescan remain deferred after release 2. Physical/live verification and release remain separate.

Report: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-post-view.md

Evidence: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-post-view/verification.json

Context: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
