# 2.2.5 call lifecycle integration: combined client candidate

Task android-incorporate-server / android-mw30ukiw-qz6qm, causation #2014 a5958005-09f9-4019-8fb3-56472e884d1c. Client base70132ce91ab4231cf6ec973d8f3f53a9342a52be; one merge4daf87ca2 of server9b58627cc71850960661e893f1dcbdde62f55570. Candidate is the containing commit on android/platform-sweep. Owner-approved W18 refinement at1dfda6a9/#2010 and previous client work carry. SOURCE/FIXTURE evidence, not installed/deployed proof.

## Implemented

The client consumes call-lifecycle-2026-11-05.1. Call intent UUID and exact target are saved durably before create. Lost create responses reuse the identity; known sessions read canonical state first. Active-call conflicts offer explicit Join. Confirmed terminal receipts retire only their own intent; unknown/404/503 never rotates identity or creates another call.

The global owner reads state while visible, on reconnect/visibility return and returned deadlines. Ringing/waiting follow server state; there is no client expiry mutation. Confirmed ending closes the exact room and returns to the originating conversation and route state. An empty active lookup is not an ending receipt. Uncertain user exit keeps its session and in-place recovery; retry reads state first and retains provider-cleanup recovery. Group departure can complete without ending the group.

Messages renders CallTimelineCard from authorized history: caller identity, known duration, active/ended state and current join eligibility. Existing authorized conversation identities supply names; unavailable identities stay anonymous. Cards merge for presentation only, never synthetic message/unread/send/delete writes. Paging consumes opaque nextBefore and deduplicates session IDs, including filtered empty pages. Visible refresh backs off on unavailable/rate-limited reads. Denial clears history; transient failure retains known rows with Join disabled. Queries/responses/display are account-bound; departed responses are ignored.

MAIN UI TOUCHED: approved W18 lifecycle/return and authoritative DM/group cards, including shared Verse direct-conversation projection. Owner visual design unchanged. No provider change or recording/capture. E2EE OFF.

## Verification

10/10 supplied artifacts verified after fetching source9b58627c and docs checkpointd3def3967 (inputs.json). Coordinator explicitly authorized merge; no independent iMac server-review verdict invented.

156/156 focused Node tests cover call callbacks/durable intent/exit and carried text-post/composer recovery. Lost create response, same-key ended replay, known-session404/503 no-create, explicit active conflict, stale-session exit and checkpoint failures are included.

22/22 fresh-load Chromium assertions use actual MessagesSection, CallProvider, hooks and cards over isolated HTTP/SDK seams; desktop and390px phone layout. Ringing/waiting, unknown state, minimized expiry, exact return, group leave, history Join without create, cursor paging, denial, transient failure and delayed account response pass. Zero page errors/external requests in recorded runs, no capture. Previous title/route/generated-audio proofs carry unchanged. Development HMR hook-count errors are not fresh-load runtime failures; browser-checks.json/browser-extra.json are the final runs.

Changed product/fixture lint10files0errors0warnings; new Node test separately0/0; diff-check clean. Intact npm run build PASS:17isolation/18operations/9813freeze, legal guard, private-plane94textassets/9657489bytes/0forbidden. After npm exit0/postbuild PASS the Python wrapper console print hit Windows UnicodeEncodeError; build-result.json and build.txt establish successful build. No bypass/guard changes.

357/357 source bindings match;24 cumulative entries current; activationAllowed=false. First build's4raw mismatches were CRLF working bytes in unchanged bound files; restored exact committedLF bytes (checkout-line-endings.json). No Gitdiff to those4files, no legal/server edit or further fold required. BOUND FILES FINAL:yes for this call integration. Three Vercel deploymentEnabled=false guards retained. Lockfiles/workflows/guards unchanged.

Final candidate pushes WITHOUT[skip ci]. All10 required exact-head hosted jobs must pass; the handoff records actual CI verdict/run links for this containing commit. No server-only exception applies. The report does not pre-claim hosted results.

## Findings and remaining work

PS-PRIV-WEB-464 and PS-FUNC-WEB-465 are DEVELOPMENT-ONLY findings corrected before candidate: account-boundary history fetch/display and stale Join after canonical expiry. Actual browser assertions failed during implementation and now pass. Fixed-unverified pending independent/physical review; not claimed deployed/base regressions. PS459 global lifetime and PS463 exact-session exit proofs extended. Older IDs/register entries carry.

PS-FUNC-WEB-461/PS-FUNC-IOS-722 and PS-UX-WEB-462/PS-UX-IOS-742 remain OPEN/partial. Server's call-only contract excludes generic text-only receipt and account28 reconciliation. Existing durable no-resend fence/progress removal carries; full receipt recovery/immediate author admission cannot be certified. Preserve account28/persona1/Verse1 caption [sweep-test] iPhone 225 cold-focus deletion 20261104, uncertain2026-11-04T21:11:14.350054Z. Server read-only reconciliation before retry/cleanup. Do not call2.2.5 releasable until the coordinator resolves that separate chain.

Migration38/API not applied/deployed here. Independent review, physical iMac parity, provider behavior, mobile suspension/navigation, final release-source CI and granted installs remain. Server's unchanged dependency-advisory signal is a coordinator triage item; no blanket upgrade.

## Preservation and next action

A16 untouched. No phone lock/install/account operation, social action, real call, capture, production write/deploy/environment change or user email.16 inherited untracked entries preserved. Own call-lifecycle browser/Vite4246 stopped. Skills:Playwright local simulated browser checks.

Server reviews client delta70132ce9..candidate, excluding carried server-owned merge. iMac runs targeted parity on reviewed correction and carries prior passes. Coordinator schedules722/742 receipt/reconciliation, outstanding server review and release prerequisites separately. ONE client-source after exact-head CI, no board polling.
