# CS-6 native Verse post media and removal

Task android-fix-continue; execution android-mvw6d583-9e3l4; causation 749d4823-bb57-42d1-9c74-2e177fba56b1. Base: `667ff366b9fa03f2db914b44882eb1c0cdea07f6` (#1519). Source is the commit containing this report.

## Result and scope

PS-SAFE-API-912: the native Verse post-rendering subset is **fixed-unverified (source and isolated fixture)**. PS-3.26 remains **in_progress**. Criterion: owner CS-6 decision of 31 October 2026, `cs6-send-2026-10-31.3`; WCAG 2.2 for the new exit targets. No independent review, installed observation, live verification or owner acceptance is claimed. Android's 23 finding rows are unchanged; 912 is coordinator-owned.

The phone feed, shared Verse feed, phone post focus and desktop/tablet post focus now retain the row `_moderation` or packet `moderation` projection through normalization. Post IDs and persona IDs remain distinct. Editorial seed branches also preserve an explicit decision. Aesthetic and Tech feed wrappers use the shared feed implementation and need no edits.

Only an explicit automatic publication check receives a quiet media fallback. The existing protected image/video transports still enforce access; the unchanged URL is read again when the projection changes to released. Served author media appears normally. Human, legacy and quarantined holds stay unavailable with a notice. Removed/refused posts render a generic notice instead of stale media, captions, related content and content actions; only the public L2 reason adds the community-guidelines link. The new notice inherits Verse typography and colours and adds no Main chrome or theme.

Focus removal unmounts an open media viewer or comment sheet immediately. Existing durable discussion drafts remain intact. Viewer inert/scroll state is released, and pending tablet single taps and feed long presses cannot resurrect controls after removal. New removal exits have 48px targets. The phone notice sits below the safe-area Close control; screenshot inspection caught and corrected an overlap before this source was published. Related strips filter unavailable rows and use protected post media for the remaining rows.

**MAIN UI TOUCHED: none.** Native Verse surfaces only, within the approved CS-6 consumers. SWEEP-SOCIAL ledger delta: 0. Phone actions: 0. No calls, real uploads, reports, account changes, installs, migrations, deploys or production environment changes.

## Verification

- **P2:** fetched exact input base; all three validated #1519 artifact hashes match. Server211f625c is already incorporated; backend/admin/shared/legal/embed match it. No repeated merge. Exact cs6-send.3 fixture hash verified.
- **I/C:** 204 actual-component Chromium assertions at 412 and 1280. Five render surfaces; held image/video failure, release on the unchanged URL, current caption/media refresh, human hold, generic removal, L2 link, text-only/text-image cards, editorial seeds, safe exits, viewer cleanup and delayed gesture retirement. Comment draft retention ran on the phone layout at both widths and desktop/tablet at their routed 1280 layout. Zero page exceptions, external requests or real API requests. API reads and view events terminate at the fixture adapter, using account999 and generated colour blocks.
- **C:** 27/27 Node tests across three files, including four new tests executing the real normalizers. All four new tests fail on exact BASE (lost moderation projection) and pass on this source. This is a behavioural counterfactual, not a source-pattern assertion.
- **C:** eight-file ESLint: zero errors, two inherited warnings (`filtersKey`, `toggleLike`); both reproduced from exact BASE bodies. Staged diff check passes.
- Three of four saved screenshots inspected: phone removal412, tablet removal1280 and phone feed1280. Browser geometry does not certify physical touch, keyboard or device scrolling.
- `check_go(android-build)` granted the serve-only local fixture. Owned browser `sweepnativepost` and foreground Vite41606 stopped. No ordinary build or release artifact this turn.

Commands and executable receipts are under `evidence/cs6-native-post/`; fixture entry and browser harness are `rora-frontend/tests/fixtures/platform-sweep-cs6-native-post.*`. The only product changes are the four consumers and VersePostNotice. Existing server contracts and both lockfiles are unchanged.

## Bindings and next work

347/349 legal source bindings match this branch. The pending files are the prior FeedSection hash and this turn's AestheticPhonePostFocus hash. `legal-binding-request.json` contains the cumulative 14 files with current required hashes. **BOUND FILES FINAL: no.** No intermediate refresh is requested. `activationAllowed=false`; all three Vercel deploy guards remain false.

Next: Look Into/Verse/Hub terminal `admission.failed` recovery using the incorporated R4 contract, with fresh status, a new operation and a durable replacement receipt before deleting an owned failed copy. Complete remaining bound edits, then ONE FINAL contract request, server fold, guarded ordinary build and combined client-source review/physical parity.

Inbox #1517 accepted the server R4 and restricted-report facets; remaining R3A/B cache findings were server-owned. #1521 advertises correction60d18b34 and a prior binding fold as context. It was not an input authorizing another incorporate in this task and was neither merged nor reviewed here. Carry it into the next authorized incorporation without replaying211f625c. No new owner step is needed for continued client work.

Skills used: Playwright (isolated browser verification); no other skill or subagent. Preserved: 12 inherited untracked entries, phone account/drafts/build, protected records and previous proof receipts.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-native-post.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-native-post/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
