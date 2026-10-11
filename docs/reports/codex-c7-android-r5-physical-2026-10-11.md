# Android R5 affected physical acceptance — progress record

> Historical preparation record. The completed window, two findings, cleanup and safe iPhone handoff are published in [R5 results and coordinator handoff](codex-c7-android-r5-results-and-handoff-2026-10-11.md) and `docs/mobile/product-readiness/c7-2026-10-08/android-r5-physical.json`. The waiting instructions below are superseded.

## Current state

Installation and preflight **PASS**, published at `ce8dad9a` with build-log/manifest follow-up `4e18d065` on `android/phase8b-device-testing`. See [installation report](codex-c7-android-install-r5-2026-10-11.md).

Installed pr-15, revision5:

- R: `73e1f01db954f3ff482d79ee545d76d8c688e412`
- C: `afe687f6a2f644bf8d8d277c134998f3ec97de11`
- Frontend: `6c1ef2825fad1a171e7ba5045f145ecfc80eb62a`
- Root: `e5e09ad760ffc5973eda6542b2f5c6df4bce6743`

Owner confirmed connected/unlocked/ready. The next physical instruction is pending: hold the A16 sideways with its top pointing left before the controller cold-launches Rora. No additional general permission is required. This record does not close the authorized physical window or hand ownership to the iPhone agent.

## Case status

| Case | Status | Evidence / next action |
| --- | --- | --- |
| Exact R5 installation, loaded entry, account/session/three drafts, zero actions | PASS | `install-r5/preflight-verification.json` |
| Packaged MainActivity portrait and bundled zoom configuration | PASS — artifact inspection only | `r5-physical-20261011/packaged-policy.json` |
| Sideways cold launch, both directions, navigation/resume | NOT_RUN | Await first positioning response; then enable auto-rotate and launch |
| Native camera/picker/share/fullscreen compatibility | NOT_RUN | Existing fixtures; cancellation sufficient |
| Changed inbox header/six filters/list/sheet | NOT_RUN | No live row opening or mutation controls |
| Look Into header/Info/Verse/composer/Edit-Cancel | NOT_RUN | Existing authorized fixtures; missing native renderer fixture remains explicit |
| Actual pinch/double-tap, pan/tap/swipe/focus | NOT_RUN | Physical evidence still required |
| Cold offline screen/icon/Retry and reconnect | NOT_RUN | Fresh zero-action gate first |
| Broader accessibility/enlarged text | DEFERRED | Not certified or silently waived |

## Safe wait and cleanup

After the fresh successful preflight, Rora was stopped for the cold-launch case. Auto-rotate was briefly enabled as preparation, then restored to its original `accelerometer_rotation=0` while awaiting the positioning response. Original `user_rotation=0`, fontScale1.0 and all other settings remain unchanged. No physical portrait result is inferred from this preparation. No temporary hooks, attachment/editor or collector was started; ADB forwards are empty. All three drafts and account30 were verified preserved in the installation preflight.

Continue under the existing cue when the owner responds. Re-enable auto-rotate only for the active checks, then restore it. No new sends/uploads, Edit Save, inbox mutations, calls or production actions. Preserve Photo312, Video323/event1928 and the closed recovery correlations; never replay0947aa67/20dcb1ce.

## Evidence

- `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r5/`
- `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r5-physical-20261011/window-state.json`
- The latter folder also contains prepared bounded inspection/filter helpers. These are not executed physical-case passes.
