# Run23 — exact shared service-state client review

2026-10-14. iMac independent review of Android complete clientC`ea5721e1b3aaecff3635caa450956699022a62ca`, publication`8afe8621fdb955530e674e38d77ec179a090b6e0`, branch`android/feed-repair-batch2`.

**Disposition:CHANGES REQUIRED.** Three concrete findings below are assigned to Android as shared implementation owner. No competing shared implementation was made. iPhone installation waits for the corrected matching review and server's cleared exact combinedR; no intermediate app was built/installed on a phone.

## Exact identity and native ownership

| Identity | Verified value |
|---|---|
| Complete C | ea5721e1b3aaecff3635caa450956699022a62ca |
| Root | e41531263bf78880058dfe9a90d07403f2d24382 |
| Frontend | 42d544298cb6ebac5edf5216ea1de1928a02c99e |
| Shared | a87951ff62dd42939e9357d936df661ee94060dc |
| Historical client backend, **not for assembly/deployment** | c465ff15d117db7ffdea2b479044f6c2019c3a27 |
| Incorporated exact N | c66950087f6ce0fce70cbee211fd7c3c7731ea2b |

Original C commit bytes, complete13596-file root tree and subtrees verified in `/Users/josh/Projects/rora-ios-service-error-c1`. The GitHub R10 comparison diverges at clientbaseb0db2dc5; materialization correctly used that client base rather than accidentally combining C with R10's backend. All36 changed frontend file hashes match the published manifest. The five native/test files match exactN byte-for-byte. Android's independent native source review is consumed and accepted as source-review evidence; its Windows Swift runner was SKIP. My46 Swift assertions/Simulator build remain **authored native evidence**, carried without being relabelled independent. The former missing-client/native-incorporation status is superseded.

## Findings for Android

### IR-SVC-01 — P2: newer definitive HTTP errors leave the previous outage notice active

`rora-frontend/src/api/serviceNoticeStore.js:34–38` returns immediately when `details.notify` is false. A newer response from the same owned safe read therefore cannot retire an earlier503 unless it is2xx. The Axios error path supplies the new classification but has no separate terminal-response reconciliation.

Reproduction on exactC: `/fixture/feed`503 opens the service modal; Try again receives403 or429 through the actual Axios interceptor/registered read. After completion the broker still retains status503/database_unavailable and the modal still says **Rora is temporarily unavailable**. The UI probe logs exactly two GETs and no mutation. Four reviewer Node regressions fail:403/422/429 must retire only their own outage while retaining an unrelated `/legal` failure, and an older503 must not revive after a newer403.

Required correction: reconcile a newer authoritative non-infrastructure response only against its current request/resource/owner/session scope, so the real permission/validation/rate-limit state can surface. Do not treat cancellation, absent responses, old responses or unrelated success as recovery; do not erase another resource's outage or action evidence. Keep normal401/session handling authoritative.

Evidence:`terminal-response-regression.mjs`, its failing log, `terminal-ui-probe.cjs.webkit.json`. Browser probe execution success means the observation was captured; its `regression:true` is a reproduced defect, **not product PASS**.

### IR-SVC-02 — P2: WebKit pointer-triggered notice dismissal strands focus on BODY

`rora-frontend/src/platform/ServiceNoticeHost.jsx:50` invokes the shared focus hook without a live return target; `useModalFocus.js:112` captures only `document.activeElement` after the request failure. WebKit pointer activation can blur the button before the modal opens.

Independent settled diagnostic starts with the live Read Feed button focused. Pointer activation→503→Escape→modal detached→250ms leaves activeElement`BODY`. Keyboard Enter with the same button and response returns to`read`. The supplied immediate opener assertion fails in WebKit; adding `.focus()` before the pointer click still fails. A separately identified keyboard-activation/settled-focus variant passes the40 supplied assertions. That variant is **not** a pass for pointer focus.

Required correction: retain/resolve a safe live activation or view return target for the service notice when pointer activation does not leave browser focus on its opener. Preserve successor-modal ownership, inert/exit protections, current focus and typing; do not steal focus from a newer interaction or restore an unrelated stale control. No competing change to the common hook was made here.

Evidence:`modal-probe.cjs.webkit.json`, `modal-keyboard-probe.cjs.webkit.json`, `focus-diagnostic.cjs.webkit.json`, and passing `modal-keyboard-settled-probe.cjs.webkit.json`. This is Playwright WebKit evidence, not physical iPhone touch/VoiceOver certification. Existing Friends profile-return focus and nested sheet focus pass separately on this source.

### IR-SVC-03 — P1: retained Feed content masks an explicit access denial

`rora-frontend/src/main/sections/FeedSection.jsx:1643–1653,2710–2724` retains existing packets for every failed read and renders the error only when `packets.length===0`. That broadens outage retention to confirmed authorization denials. Previously the nonempty Feed's error branch also hid cards; the new conditional suppresses it.

Settled actual Feed fixture: wait for five cards, inject read503, then its registered Try again receives403`account_suspended` with **This account is suspended**. After closing the stale notice, allfive cards remain, the denial haszero visible matches, and no account gate appears. Captured request statuses are exactly503,403. The earlier exploratory capture started before cards settled; the final settled reproduction supersedes that timing uncertainty and retains both records.

Required correction: keep warm content for uncertain/infrastructure failures, but honor an explicit authenticated/access denial through the appropriate existing authority/view gate. Do not render denied Feed cards or mask the denial merely because cached packets exist. Preserve legitimate drafts/session evidence; this is not permission to log out on infrastructure failure or broaden account switching. Also surface rate-limit/validation feedback truthfully without the stale outage overlay from01.

Evidence:`feed-denial-settled-probe.cjs.webkit.json` (before5, after5, no denial/gate); source diff above. The isolated response matches the existing requireAuth account-suspension contract used by `/feed/joined-verses`. No real account was suspended or switched.

## Passing focused proof carried for the successor

- **51/51 supplied Node checks pass**, covering classification, coalescing, old/session results, read-only retry, same-ID notice receipts, fresh native/browser evidence, Feed action reconciliation and account/gate contracts. Separate service-error contract passes. Channel Hub profile contract has22 internal checks passing (one Node wrapper).
- **40/40 supplied modal assertions pass in the explicitly keyboard-activated, settled-focus WebKit variant**, with the original pointer failure retained as02. Correct three copy states; HTTP response precedence; separate fresh401/403/422/429; one X-eyes vector;44px controls; Tab/Back/Escape/exit; cold `/me` and legal-status recovery; closed authority gate; read-only retry; no credential/action replay; unrelated-success protection; typed draft/selection retention; keyboard/background defer; enlarged text/reduced motion. New transition failures01/03 are outside the supplied fresh-state cases and remain open.
- **12/12 interruption assertions pass**: actual nested MobileBottomSheet and separate body portal; live successor focus, reference-counted inert ownership, current trigger restoration, interrupted close/unmount, original inert state and clean exit.
- **Actual Feed service recovery passes**: five cards retained through503/failed retry and restored without duplicates, exactlythree GETs. This does not certify explicit access-denial retention03.
- **Actual comments/C01 affected checks pass** for uncertain-root and definite-reply Cancel→reload→resolution→later distinct isolated action. Original operation POST stays1, uncertainty performs bounded status reads, canonical rows deduplicate, newer draft/reply survive and no Cancel endpoint is called. The supplied broad text locator matched both textarea and new row; the previously accepted `.main-comments-threads` scoping was reapplied without changing identity/draft/assertions. Original harness failure is retained.
- **Affected shared lifecycle consumers pass**: Search focus/isolation/cleanup; Friends settled profile Back, zero-layout restoration120px, subsequent user scroll310px, pending dismissal/reopen and locks; nested Reader comments and Share Escape/Back/focus/retained draft; Inbox interrupted close, preexisting inert, visible focus, unmount cleanup and desktop nonmodal behavior. The older nested probe's comments labels were updated to the already-accepted R10 discussion labels; assertions were unchanged.
- Exact-C **frontend build passes** using empty local env configuration; existing large-chunk advisory carries. Product source remained unchanged. All306 legal bindings match; onlyfive frontend bindings differ from the client base, activationAllowed=false, other release fields unchanged. Assembly must merge by path with current backend/mainContentService and any accepted admin bindings.
- Normal and enlarged-text modal screenshots inspected: dark styling, centered X-eyes face, exact copy, usable controls and no horizontal clipping in these browser viewports. Screenshots are browser fixtures, not iPhone renders.

## Boundaries, cleanup and next agent

All failure/mutation/recovery checks used isolated adapters/routes; external requests/WebSockets were blocked. No production fault injection, live social mutation, credential submission, data clear, account switch, native signing change or website/Aesthetic change. Browser contexts and owned4186 fixture server are closed; no collector remains. No shared product files were edited.

Installed phones remain last-reported R10`661e7e18fcdbefe510989743f874a9d2d2e8748c`; prior independent recovery and R10 evidence carries. Old account28/19draft and account30/10draft snapshots are historical, **not fresh installation boundaries**. Physical iPhone native-path observation, software keyboard, touch and accessibility checks remain for the final combined build. No owner retry or availability question is needed while this client is blocked.

**Android resumes next:** fix01–03 in its shared branch and publish complete exact successor with targeted regressions. iMac rechecks the affected delta carrying this passing evidence. **Server:** do not assemble/install Cea5721e1 as cleared; consume the corrected matching review, retain deployed S3/current backend and website/Aesthetic, merge legal bindings and publish exact combinedR. Client repair needs no new API rollout. Separate admin sourcef22b0225 review556e9a0a remains scoped PASS; this report neither includes nor authorizes its production rollout.

Once matching review and cleared combinedR exist, iMac builds/installs exactR under existing authority at a fresh safe stopping point with fresh account/session/signing/draft/pending inspection, then publishes native bridge/preservation/affected-journey evidence. No private intermediate installation or broad baseline restart.
