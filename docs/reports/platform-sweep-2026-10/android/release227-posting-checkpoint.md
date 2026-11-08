# Round 2.2.7 posting, local identity and Android permission checkpoint

Task android-fix-continue / android-mw7jdb6o-1tux3, causation #2220 (24c7f81a-a36a-4554-b93c-18ea58cc0e82). Parent is 1c224653d77ac5ce8a74be5df0f01df4d157f72c on android/platform-sweep-226. This containing commit is an intermediate client-work checkpoint, with [skip ci]. It is not the complete client-source or an installed release.

## Implemented

- PS-FUNC-APP-119 / client PS-FUNC-WEB-492: image posting now belongs to an account-scoped job above the router. The common Aesthetic/Atlas/Discovery/post-curation hook and native Showcase composer close on submission; the island retains the first image, real upload-byte progress (0–90%) and the final create step. Only a create acknowledgement or confirmed publication removes it and shows the existing animated-check `Posted` toast. No scanner state appears. Text-only handling stays on its existing path.
- The error island survives navigation, uses generic words, and offers Try again and Dismiss. Dismiss removes only presentation/blob URLs. Durable draft/operation metadata remain. Try again retains the exact create key, staged references and frozen metadata. Unknown/expired outcomes cannot create a replacement operation. Final content refusal cannot resend unchanged bytes. Account departure invalidates late UI and journal callbacks.
- Showcase uses the existing upload receipt and native create receipt/capability protocol. A lost create only reads. An explicit retry requires the typed absent receipt and fresh keyed-replay capability before sending the original request. The saved editor is locked while uncertain; matching image reselection and final-refusal editing preserve the original request boundary. The new journal stores canonical IDs, not signed media links or response/transport objects. A later receipt cannot discard newer draft text.
- PS-FUNC-API-120 / client PS-FUNC-WEB-493: temporary local post IDs are stopped before Axios network/CSRF/service-notice work. Feed observers skip them, comments have no server scope, and Aesthetic focus disables reactions/comments/save/share/report/link controls until the canonical create ID replaces the local ID. The author's local post remains viewable. Feed integer identity is kept distinct from native work UUIDs and seed assets.
- New PS-FUNC-ANDROID-491: the Android WebView capture delegate records whether it already requested each OS capture permission. Held OS permissions grant the approved WebView resources silently; denied/revoked permissions cannot cause another OS request and flow to the existing Settings guidance. No Rora pre-prompt or WebView access dialog was added. Origin/resource/lifecycle checks remain. iOS source already uses AVCaptureDevice authorization state; no iOS file was edited.

Server117 was already incorporated in the parent. This turn captured the actual Aesthetic composer's FormData (caption, style/layout, media metadata, source descriptor and stagedMedia object) in Chromium, then replayed those exact fixture bytes through the real backend stage/create handlers with in-memory tables and mocked providers. The create returned one canonical post and did not enter the text-only receipt route. No production account or media was used.

## Evidence and verification

All evidence is source/isolated fixture. There is no physical, live or owner-accepted result here.

| Check | Result |
| --- | --- |
| Focused platform + posting + Showcase + composer contracts | 692 pass, 0 fail, no skips; posting-unit.txt |
| Actual parent hook negative controls | 2 expected failures on exact 1c224653 (unknown/refused errors disappear after unmount); same cases pass here; posting-parent-negative.txt |
| Actual Aesthetic React composer/focus/island in Chromium | 5 scenarios pass: success, explicit same-key retry, final refusal, unknown status, account departure; posting-browser.json |
| Actual Showcase React composer/island in Chromium | 5 scenarios pass with the same boundaries; 320px and doubled error text/48px controls checked; showcase-posting-browser.json |
| Browser network | 0 external requests, 0 page errors, generated one-pixel colour image only, no real camera/RTC or social writes |
| Real backend Aesthetic stage/create from captured client payload | 1 Vitest proof passes with mocked storage/provider and in-memory tables; aesthetic-real-create.txt |
| Scoped lint | 18 files, 0 errors; 1 inherited feedBlock filtersKey dependency warning; posting-lint.json |
| Guarded Android Java compilation/JVM tests | :app:compileDebugJavaWithJavac and :app:testDebugUnitTest pass; 134 tasks; 9 JVM tests, 0 failures/errors; no APK/install |
| Legal source bindings | 352/357 match, activationAllowed=false. Five intentional intermediate mismatches below. Four unrelated release-selection/prerequisite issues carry. No guard bypass. |

Playwright skill used for the isolated browser workflow. The large-text screenshot was visually inspected: words wrap, controls remain reachable, and no horizontal clipping is present. It is not physical accessibility certification. The first browser fixture run exposed a duplicate global refusal notice; the posting caller now owns its error surface, and the final scenarios pass. A test invocation from the wrong working directory found no Vitest files; the documented root invocation passes. The broader regression harness needed the new job-store dependency, not a weaker assertion.

The inherited 40 dirty status rows were inspected first. The previously content-identical textPostRecovery.test.mjs now intentionally carries the new harness binding and assertions (original working SHA256 ecef84c4c9884d3a7d8575544953dce1e2736955da4eeb8327f219b2177c387e). The remaining inherited files/artifacts were preserved. No reset, clean, workflow, dependency lockfile, backend/admin/shared/iOS or other checkout mutation occurred.

## Remaining work and limits

1. **119 is partial, not closed.** A published staged slot proves a create committed but supplies no canonical post ID. The existing recovery path consumes that journal and leaves a temporary author row until cache expiry. Finish exact author-post reconciliation (never match by caption or infer from absence); the server's new .2 contract says to use the author's posts but does not identify the operation-to-post join. Same-key refusal/edit and reload UX also need final cross-surface coverage. Async post removal must remain a normal author removal notice, never silent disappearance.
2. **Logger/Verse Logs:** the existing backend logger/outcome writer handles server failures/refusals, without this client sending media or text to telemetry. No generic frontend logging service was found; do not misuse command telemetry or forge an owner audit entry for an uncertain network result. Resolve how the owner-requested local transport failure should be recorded. The 122 .1 renderer proof carries, but .2 pagination/unavailability and iMac findings767/768 remain for the corrected server source and integration.
3. **490/118 canonical video:** server0bbc5f5186abc8b6dc76012dfe7c061848ae63d8 was fetched and both contract blobs hashed/read, not merged or treated as deployed. call-answer-2026-11-08.1 adds canonical video to state/history and final typed call refusals. Finish the DM/timeline join path that still supplies false. The contract explicitly says there is no call push or lock-screen Answer implementation; do not turn a DM notification into Answer or build new native push features without coordinator disposition. Direct incoming island source proof carries.
4. **Server review:** #2219 changes-required on97472765:767 non-atomic owner-log dedup,768 SQL Reader parent removal missing the durable log, and incomplete hosted evidence. They are server-owned; none is closed by this client checkpoint. Native766 ba8ca5cab5db41c1da5a667a869930090ed8da57 remains an assembly input, not merged here.
5. Finish the remaining client work, execute the full requested suites, guarded ordinary mobile build and assembleDebug, request one final binding fold, and publish one complete client-source with all required hosted jobs green. No final CI exception applies.

BOUND FILES FINAL: no. The cumulative legal-binding-request.json records current required hashes for axios.jsx, main.jsx, AestheticPhonePostFocus.jsx, composerStages.js and useComposerStages.js. No intermediate binding refresh is requested. The server remains the binding writer.

MAIN UI TOUCHED: the owner-approved 8 Nov global posting island integration at main.jsx and Axios temporary-ID/error ownership; native call permission behavior. Existing Main layouts/copy outside that approved surface are unchanged. SWEEP-SOCIAL ledger delta: 0. No phone access, install/test, call, post, message, production action, deploy, environment change or email.

Historical A16 preservation remains receipt#2205 @57a2d0fc: installed Rf8b758bf, account30, seven drafts/one saved action/zero mutations preserved. No fresh device observation is claimed. Do not replay the saved call intent or Aesthetic drafts.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-posting-checkpoint.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
