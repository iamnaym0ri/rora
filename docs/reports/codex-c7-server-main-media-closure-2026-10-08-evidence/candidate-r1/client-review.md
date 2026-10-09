# C7 candidate revision 1 — client source review

Status: **PASS, no concrete client-source blocker found**. This is an independent source and Git-object review, not a device receipt or deployment authorization. No application files were edited and no live requests/sends, build, installation, or deployment were performed by this reviewer. The server lead owns final R freeze and combined validation.

## Verified input

- Tested client C: `f489267a4a880f18618bd6e473f41e50339fa352`.
- C frontend tree, independently resolved with `git rev-parse C:rora-frontend`: `14320df2d48c44f0146a0b50c8f455eda3e13c1e`.
- `origin/android/phase8b-device-testing:docs/mobile/product-readiness/c7-2026-10-08/android-client-ready.json` records the same C/tree, `C7_CLIENT_READY`, client revision 1, current and not superseded.
- Commits after C on the reviewed Android ref (`5e8071dc`, `79722d16`, `8ecf8ffd`) change only `docs/`. None substitutes application source for C.
- Comparisons used production `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`, C6 `301af7af1c93cc6fc9a152dbb9da6d00ee80245c`, and prepared server `3b67b05ef3e5eb3594b8e59f48c89601d169df59`.

## Four client fix intents

| Intent | Reviewed source in C | Finding and relevant coverage |
| --- | --- | --- |
| F-MW1, `20bfa8ee84015f12acb9e9d12c5463cedadefbb4` | `rora-frontend/src/main/messages/MessagesSection.jsx:471`, `:3058`, `:3124`, `:3236` | `preparingScopesRef` claims ownership before each fresh `prepare`, retains it until enqueue, and clears it on preparation failure. The recovery effect skips preparing scopes alongside queued/failed jobs and kept operations. Both new-send and retry preparation gaps are covered in `failedSendsPersist.test.mjs`; actual component pointer-click cases in `messages-repick-attached.spec.ts` cover online waiting and offline/reconnect and observe the maximum matching row count. |
| F-I2, original `36ccf3dad07e7d80cb36e7433255cd744fad42c1`, integrated `5ccc719f0240235c1ae0224c004bc6d3cf019723` | `MessagesSection.jsx:3226` | The effect reads the current journal row before deciding whether it is a leftover, rejecting absent rows and stale state/attempt snapshots. This guard precedes and coexists with F-MW1 ownership. Confirmed/remove-pending/refused/recovering branches use the live row. Operation-based settlement and reconciliation are unchanged. `savedSubmissionsLive.test.mjs` guards the wiring; the re-pick browser case checks that the stopped row disappears after the saved operation is answered. |
| F-I1, original `8ad79de30ff0fc5acd12b31798cf8462e72c435c`, integrated `56f7d3628913eec0e0607893861afc0d0c9b6441` | `MessagesSection.jsx:3080` | The hidden picker input is appended before `click()`, removed on `change` before processing files, and removed by a one-shot `cancel` handler. Accept policy, same-operation re-pick, file descriptor/digest validation and queue ownership remain intact. `repickAttached.test.mjs` checks both cleanup branches; `messages-repick-attached.spec.ts` checks connected-before-answer/disconnected-after-answer, preserved idempotency key, and different-file refusal without POST. Browser tests cannot reproduce native iOS picker collection itself; exact-R device preflight remains required. |
| Finite Back, `5099ed3117d63ce134b01a2e9e20557b58fcc37a` | `rora-frontend/src/platform/historyBack.js:21` | A finite numeric index retains previous behavior. NaN/Infinity use the existing history-length fallback, so malformed Router indices do not minimize the app when history exists. Existing null/missing-index fallback and start-of-history behavior remain. `historyBack.test.mjs` covers these cases. `NativePlatformBridge.jsx:296` and native iOS navigation source are unchanged; dismiss-layer/modal precedence remains. |

## Additional C changes

`d027602926cd4e0e378eb6b74635aa2eca6b71c9` changes `protect.jsx:59` so a cold offline gate subscribes to reconnect as the existing quiet offline banner does. It calls the existing `retryAccountState`; it does not set user/auth state, bypass account restrictions, or render protected children while waiting. `Auth.jsx:314` still owns the coalesced refresh path and authoritative response projection. `startup-reconnect.spec.ts` covers active/banned/anonymous responses, three reconnect events producing one pending probe, no shell before response, and no repeated probe after an authoritative result.

`f489267a4a880f18618bd6e473f41e50339fa352` changes only Android build evidence helpers under `docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/`. `artifact.ps1:44` compares each generated Capacitor dependency path with the committed path through `realpathSync.native`, requires all other generated content to match, and only then restores committed spelling. `build.ps1:39` rechecks source after normalization; package, signer and bundled web-asset identity checks remain. `build-helper-tests.ps1` exercises unchanged settings and rejection of dependency/content drift without overwriting rejected content. This helper has no app runtime/native source delta.

The additional shared-post Back and inbox swipe tests are local mocked-navigation regressions. They are not a claim that the historical Android 126px return offset or native empty/loading swipe cases have passed on R.

## Preservation

Production, C6 and C have identical Git objects for:

- Android tree: `c6060db355ff8632c3f9fc8a0418a6ea342f3498`.
- iOS tree: `4eaf06a1438b8647eb1a571b587cf8dcf3f743bb`.
- Capacitor config, frontend package/lock files, `.github`, and all three Vercel config files. Each Vercel config retains `git.deploymentEnabled: false`.

Outside tests, C changes only three frontend runtime files relative to C6/production: `MessagesSection.jsx`, `protect.jsx`, and `historyBack.js`. Attachment admission policy, account/session implementation, native entitlements/assets/configuration, and other runtime source are unchanged. In the server lead’s clean staged merge reviewed here, `backend-logic`, `embed-worker`, `rora-admin-portal`, `rora-landing`, `rora-waitlist`, and `shared` are byte-identical to prepared server `3b67b05e`; client history does not replace production backend/worker with C’s older versions.

Production contributes eight frontend verification files absent from C. The lead’s stated resolution is to preserve their exact bytes under `candidate-r1/preserved-server-only-frontend-tests/`, with original paths and hashes, and remove the originals from the candidate frontend to obtain the agreed exact C tree. They contain tests/config only. Archived files retain original relative imports, so running them later requires restoration to the mapped paths or an explicitly adapted harness. Final tree/archival verification belongs to the lead’s complete candidate diff evidence.

## Validation scope and remaining gates

This review independently checked Git objects/diffs and source/control-flow/test coverage. It does not duplicate the lead’s affected test runs. Android’s receipt reports 72 focused tests, 274 account-state tests, 203 mobile tests (3 platform skips), 16 Chromium tests, 306 legal bindings with activation disabled, 2 legal-guard tests and 11 build-helper checks; those remain attributed to Android until candidate validation evidence records the server runs.

No missing source test identified here prevents candidate assembly. Native re-pick behavior, both exact-R install/preflight receipts, any concrete iOS blocker, current legal-binding verification, and the owner-confirmed release window remain separate gates. Historical A1/A7 sends and isolated A4 proofs need not be repeated for this source review.
