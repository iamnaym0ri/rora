# Release 2.2.5 W04 Profile count checkpoint

Base: 9a89582003d8aaba9168b15f23156da6e8cd36e6 (#1926). Source: commit containing this report, android/platform-sweep. Task android-fix-continue; execution android-mw1jffkj-y2ce6. This is client-work, not final client-source.

## Implemented

PS-FUNC-WEB-428 remains open/partial. Profile's typed Main-post viewer (own and other profiles), legacy content/tweet views and canonical saved Main-post projections now consume the server's top-level like/root-comment counts. Create, reply, edit and delete consume the supplied total; replies never invent a root-comment increment. A valid zero is authoritative. Null, malformed or wrong-post totals retain known counts; no extra write or automatic retry is introduced. Existing actor flags, authority and mutation routes remain separate from totals. Saved count IDs come from canonical Main action endpoints, never native work IDs. Ordinary ProfileVerseLibrary, native Verse and remaining legacy consumers are still pending.

The existing quiet visible-count hook now retires its reader on profile scope changes. A per-visit model applies count fields only if no newer read or write owns them. It changes totals without replacing actor lists, drafts, focused media, permissions or selection. Quiet requests retain the existing50-ID cap, visibility/account/modal/unmount safeguards and30s interval. Product POST_COUNTS_RELEASE.enabled stays false pending the reviewed combined release and migration36.

PS-FUNC-WEB-431 proposed fixed-unverified: an unsuccessful interaction refresh previously replaced loaded rows with empty data, and late reads/writes could affect the next profile. Transient failures now retain the last successful rows, while401/403/404 still clear protected rows. Read generation and account/profile ownership reject old responses. Policy read state also stays with its visit. No authorization relaxation.

PS-UX-WEB-432 proposed fixed-unverified: screenshot review exposed Next showing2/2 but the first image remaining. Both responsive copies registered under one ref; the hidden desktop copy displaced the phone target. Ref slots now belong to each rendered surface and scrolling chooses the visible viewport. The repeated browser check measures a full-page scroll and shows the green second image. The carousel indicator, actual media position and open draft survive a count refresh.

## Verification and limits

- I/C:49/49 focused Node tests across the new Profile model, executed actual Profile callbacks and existing Feed count suite. Exact base19 actual-callback cases reproduce13 failures;6 positive controls still pass (legacy success, policy refusal, successful read and401/403/404 clearing). No assertions weakened.
- I/C:13 Chromium cases on actual ProfileSection with mocked Axios: typed own/other Main post, canonical zero/null, count update ahead of held or failed interaction reload, editor/comment/carousel/liked-state preservation, profile replacement and unmount, saved canonical-ID selection and legacy tweet endpoint. Viewports390/360/768/1440;360 uses200% root text; reduced motion.0 page errors,0 external requests,0 live writes. Test mutations and background heartbeat are local mocks only. Serve-only Vite transform enables the count gate for these browser tests; the product flag remains false. Screenshots inspected.
- I: lint0 errors/1 warning, exactly the inherited Profile ref-cleanup warning reproduced at the base. Final diff check clean. Focused denial cases and lint ran after the final catch refinement.
- I: check_go allowed the isolated Vite fixture and ordinary npm run build. CP17/operations18/freeze9813 passed; the unchanged legal guard then exited1 on the same7 coordinated source hashes,0 modules transformed.350/357 bindings match. No changed bound-file bytes this chunk; Profile and helper hashes are carried as unbound review inputs in the cumulative request. BOUND FILES FINAL:no. No artifact, release fixture-absence, exact-head CI, independent review, install or owner acceptance claimed.

The initial browser harness used a label that this existing UI does not expose, included hidden responsive duplicates, and did not await the toggle receipt. Those harness checks were corrected against fresh snapshots. The carousel failure was a product defect and was fixed with its own baseline regression. During fixture editing, HMR emitted a createRoot warning; clean-reload final runs have0 page errors. Native touch, IME, hardware Back and OS lifecycle are not certified.

## Inputs and continuation

Eight #1926 hashes verified against the exact remotely fetched base. Inbox read once through1927, combining1924/1925 plus own receipt/start. Server63daa339f214efa6327f5c4c0c7ce210eec253d4 fetched exactly. Its walkthrough-2026-11-04.7 hash04b310a494ced554f2e3e3d8b667d5931202e2a080d19015e14a5adfd0c0f8af is pinned; counts subtree equals499aa21f walkthrough.4. No merge/deployment. Server1924 W09 remains PARTIAL_NOT_RELEASE_READY: shared LookInto discovery may return over10 targets; unavailable aggregates retain known totals. Remaining native discovery/delivery/read-marker work stays with server until consumable source.

Next: W04 ordinary ProfileVerseLibrary and remaining Verse/native/legacy count consumers, then the walkthrough remainder. Keep W18 last, after every fix and final client-source. Server retains the cumulative request for the final fold only. Final combined activation, migration36, full build and ONE physical parity on both phones remain. Website www hosting correction and exact200 JSON checks remain release-grant work; no hosting action this turn.

MAIN UI TOUCHED: approved W04 Profile Main-post count acknowledgments and quiet refresh; transient/stale read preservation and carousel ownership corrected under the confirmed-bug rule. Existing count wording uses canonical totals; no new styles, controls or copy.
SWEEP-SOCIAL ledger delta:0; no reversal owed.
Skills used: Playwright, C:/Users/Joshua/.codex/skills/playwright/SKILL.md.
Preservation: no phone read/install/social/production action, server merge, user email or environment change. Historical R2.2.4 account30/session/drafts evidence carries without a fresh-device claim.16 pre-existing untracked paths preserved. Package lock unchanged;activationAllowed=false;3Vercelguardsfalse;providerGIF/countsgatesfalse. Own browser and Vite5215 stopped.
CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing source commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-profile-counts.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-profile-counts/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
