# Service repair — IR-SVC-01/02/03 corrected complete client

2026-10-14. **Corrected implementation and focused authored checks PASS; matching independent recheck and combined delivery pending.** Consumed exact iMac review `87d45fa63ab5bad818fb61bb7f8604770a20d727`. Reviewed C `ea5721e1b3aaecff3635caa450956699022a62ca` remains **changes-required**, not eligible for installation. Server preparation published at `a3725a963e99eb028df4206c31340bdc2e017497` is historical preparation only.

## Exact complete successor

- C **`711d83d3468af38cde853708e17850172d9eaeef`**, branch `android/feed-repair-batch2`.
- Root `49b8132c88628d6712ea0c6bb3556ae39fe770f4`.
- Frontend `38442242462792024c7bb8e670c8ff9c7df1c4f0`.
- Shared `45525f385484a8c92e41b852c1bdae41fa8f465c`.
- Historical client backend remains `c465ff15d117db7ffdea2b479044f6c2019c3a27`, **not an assembly/deployment source**. Server assembles directly with preserved S3 after matching client PASS; no separate admin rollout dependency.
- Included iMac native N `c66950087f6ce0fce70cbee211fd7c3c7731ea2b`: all five native/test blobs remain exact. Prior independent native source review and authored Mac/Android compile evidence carry; no native code/signing/configuration change in this correction.

`source.json` records exact trees and the eight-file delta from reviewed C. This is one complete successor, including the entire preceding service repair and native incorporation.

## Corrections

**IR-SVC-01 — definitive responses supersede their own outage.** The broker now settles a newer authoritative non-infrastructure4xx from a safe GET/HEAD/OPTIONS in the same request key/current read-owner/session scope. It records the newer sequence so an older503 cannot revive. Unrelated resources, query keys, newer failures, replaced/unmounted owners and previous sessions remain isolated. Cancellation, no response and timeout do not constitute terminal recovery. Mutation notices and durable operation evidence are not resolved by this rule; no resend or journal behavior changed. Normal401/session authority remains unchanged.

**IR-SVC-02 — pointer activation has a safe return target.** A small shared activation tracker links requests dispatched by a click to the actual live control even when WebKit does not focus it. Only the activation's dispatch turn can attach that target; background requests cannot borrow a historical click. The target expires on another interaction, route/session change, removal, disabling or hiding. The modal captures its eligible target on opening and uses the existing focus hook; an already superseded activation falls back to the current opening context. A newer live focused control/successor layer wins over deferred restoration. Reopening the quiet notice retains its live status control for return. Existing inert ownership, focus epochs, Back/exit handling and typing deferral remain in place.

**IR-SVC-03 — Feed honors access denial.** A current401/403 from the Feed list or its same-endpoint action reconciliation removes protected card projections and related overlays, clears the denied pagination cursor and shows the server's actual denial in a Feed access boundary. This remains closed through an uncertain retry and reopens only after a successful current Feed read. It does not log out, reset account/session state, clear a draft or alter pending-operation evidence. Late reads from an unmounted/session-stale/superseded view cannot apply the denial. Other definitive refusals, including422/429, render visible inline feedback while retaining available cards. Service/transport failures keep warm content and their central service presentation. Feed restoration happens through its safe read, without page reload.

Changed files: `serviceNoticeStore.js` and focused terminal tests; new `serviceNoticeFocus.js`; Axios request ticket activation link; `ServiceNoticeHost.jsx`; the existing `useModalFocus.js` restoration guard; `FeedSection.jsx`; two affected existing source hashes in `shared/legal/release.json`. No backend/API/SQL/env/deploy change.

## Focused evidence

- Supplied four reviewer Node cases reproduce **4 failures before correction** (`terminal-before.txt`) and pass afterward. **26/26 focused Node checks PASS** (`units.txt`): four reviewer regressions, four added terminal-response scope groups, and the existing18 broker/classification checks. Covers unrelated/legal failure retention, older errors, query scopes, cancellation/unknown/timeout, mutation isolation and replaced/session-stale owners.
- Actual Axios/registered-read transition503→401/403/422/429: **4 cases PASS in WebKit and Chromium**. Exactly two GETs per case; old notice and broker failure retire. The small generic fixture uses `error.message`; actual Feed assertions separately verify server-provided permission/rate/validation text. See `first.webkit.json` and `final.chromium.json`.
- Original pointer-versus-keyboard diagnostic passes both activation paths in WebKit. **17 focus/lifecycle assertions PASS in both engines** (`focus-settled.webkit.json`, `final.chromium.json`): pointer Escape/Close/scrim/Back/healthy recovery, background isolation, quiet-notice reopen, newer focus, later typing/selection, superseded and detached activation, unrelated background request, session change. No artificial prefocus is used in the pointer matrix.
- Actual Feed **29 assertions PASS in both engines** (`feed-final.webkit.json`, `final.chromium.json`): five warm cards through503;401/403 show their denial and zero cards; another503 does not reopen denied content;422/429 remain visible with five cards;200 restores five cards and clears feedback without reload. A real isolated Reader draft remains byte-identical throughout. No comment POST or retry is generated. Request statuses are `503,403,503,200,503,429,200,503,422,200,503,401,503,200`.
- Common focus-hook affected consumers rechecked in WebKit: **12/12 interruption assertions PASS** and actual Friends profile→Back/connected zero-layout restoration120px/subsequent user scroll310px/live trigger/clean dismissal PASS (`focused.webkit.json`, passing entries). The separate initial focus harness failure in that file is not relabelled a pass.
- Exact successor mobile build **PASS**; private-data-plane guard:67 text assets,0 forbidden findings. Existing large-chunk/Node deprecation advisories carry. Changed-source lint has **zero new diagnostics**, with only the four exact reviewed Feed unused-variable errors retained (`lint.json`). `git diff --check` passes.
- All306 legal bindings verify. Exactly two hashes change from reviewed C: Axios and FeedSection (`legal-bindings.json`). Other release fields and activation=false remain unchanged. Relative to the earlier client base, the same five frontend binding paths remain affected; server must preserve its backend/mainContentService binding and merge by path.

Unchanged evidence carried from iMac87d45fa6: the remainder of the supplied51 checks beyond the broker subset rerun here,22 profile checks, accepted service classification/UI/keyboard/geometry, C01 reliable comment recovery, Search/Inbox/nested Reader/Share lifecycle, native incorporation review, and prior build/source evidence where unchanged. These are carried results, not claims of re-execution or physical phone acceptance.

## Harness adjudication and limits

The CLI-first WebKit launch stalled on this Windows host and was stopped. The installed matching Playwright/WebKit pair launched successfully; `run-browser.mjs` adapts iMac's direct runner, bounds launch/fixture operations, isolates routes/WebSockets and closes every context/browser. No `@playwright/test` suite or broad historical run was added.

Two retained exploratory focus captures (`focused.webkit.json`, `focus-diagnostic2.webkit.json`) attempted Escape on a freshly reopened DOM before its focus/dismissal hooks had claimed ownership. The focused fixture now waits for the actual modal to contain focus before that dismissal; no fixed delay or product change hides the condition. The settled17 assertions then pass in both engines. The supplied independent pointer failure is separately verified fixed, including the original diagnostic and five pointer dismissal/recovery paths. Desktop WebKit on Windows is browser evidence, **not physical iPhone touch/VoiceOver certification**.

No phone was polled, replaced or modified during this correction. Both remain last-reported R10. No production fault injection, credential submission, live social mutation, storage reset, fixture account switch, deployment or environment change. The isolated fixture draft is test data only. Prior phone draft counts are historical and will not substitute for a fresh installation boundary. Browser contexts/owned4186 server are cleaned up after the run.

## Next exact-source boundary

**iMac:** recheck C711d83d3 and the three changed paths, carrying unaffected evidence. **Server:** after matching PASS, assemble directly with preserved deployed S3 and current legal/source protections, preserve website/Aesthetic, and publish the exact combined R. The separate admin deployment is not a prerequisite. Neither C alone nor the historical prepared tree is an installation source.

Android and iMac then build the same combined R, inspect fresh account/session/signing/drafts/pending state at safe stopping points, install in place, verify native connectivity/normal authenticated recovery/brief modal and Feed behavior, and publish independent receipts. No owner readiness relay or retry now.

Only `AND-R10-AVATAR-01` (avatar-host provenance/resolution) and `AND-R10-TYPE-01` (non-link commenter-name hierarchy) remain deferred to **Feed Batch3**. IR-SVC-01/02/03 belong to this service repair and are presented for recheck here, not deferred.
