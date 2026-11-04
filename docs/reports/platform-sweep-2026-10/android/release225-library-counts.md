# Release 2.2.5 — Profile Verse library and shared card counts

Base: d115f4b3eedde692632f246ee39d0fad1caaad9b (#1932). Source: the commit containing this report. Task android-fix-continue, execution android-mw1kgcum-6trsm. Criteria: PLATFORM-SWEEP r3, owner walkthrough-225.md (3 Nov), W04 and the confirmed-bug rule, directive308. Server fixture walkthrough-2026-11-04.9 at44c3c573ec936a3f4ef67ac913d2cd64fe3f5c02; SHA256cade80299d5b468647038478741deedfa3b0433eeb5f0129f6df7c30e3ec48f7. Its canonical post-count contract is unchanged from.7/.4. Existing Verse publication routes keep their distinct Verse IDs and response shape.

## Implemented and proposed register states

- PS-FUNC-WEB-428 / W04 remains **open, partial**. Ordinary ProfileVerseLibrary and all consumers of the shared VerseEngagementStore now use the existing like ACK immediately. Boolean liked and valid numeric likeCount, including zero, update both duplicate cards before the follow-up read. Null/invalid totals retain the last known count. No Main-post count query is made with a Verse ID. Existing comment/share/settings callbacks still request the authorized engagement read; no invented total or new response contract.
- PS-FUNC-WEB-433 proposed **fixed-unverified**. Transient activity reads used to delete cached totals, and serialized reads alone allowed a pre-mutation response to overwrite newer state. Reads now check mutation generation, subscription lifetime and account disposal. Transient failures retain known counts; quiet refresh does not add an error. Explicit missing rows and401/403/404 still clear cached authority. Count validation does not preserve stale capability flags from a successful authorized response.
- PS-UX-WEB-434 proposed **fixed-unverified**. At360px with200% text the Preview button extended to365.03px beyond the card's345px edge. A small library stylesheet lets the phone action row wrap and bounds the button. It now ends at206.27px, and the normal390px action row stays on one line. No label, icon, handler or font changed.

The shared hook uses the existing30-second background refresh helper (focus, visibility and native resume), instead of an immortal45-second module timer. Polling reads only visible painted controls, accounting for clipping ancestors, hidden/inert state and the document. Identity-only subscriptions get their initial read without ongoing count polling. The open Verse engagement overlay explicitly owns a visible subscription. Duplicate cards coalesce timer tasks within five seconds; mutation callbacks are not throttled. Batches remain capped at50, with a15-second HTTP timeout and abort on account disposal.

An unresolved like keeps one flight through unmount/remount. Its uncertainty is retained; a subsequent check never resends it. Departed views cannot apply their old response or show an obsolete action error. A current remounted subscriber gets a fresh read after the old flight settles. Existing server enforcement, unkeyed-toggle limitations and explicit recovery behavior remain.

## Verification

I/C source and isolated fixtures only:

-35/35 Node tests: `node --test rora-frontend/tests/verseEngagement.test.mjs rora-frontend/tests/verseEngagementRefresh.test.mjs rora-frontend/src/main/profileLibrary/profileVerseCommentResource.test.mjs`.
-26 new cases against the exact base store:20 failures,6 positive controls; all pass against this source. Includes held post-ACK read, stale pre-mutation read, callback refresh invalidation, real zero/null, duplicate/malformed rows, hidden/offscreen/quiet failure,401/403/404 and omission, unmount/remount, account disposal, unresolved-write flight ownership and no resend. Existing tests unchanged.
-12 Chromium scenarios using the actual ProfileVerseLibrary, VerseEngagementActions, hook/store and comment controller with mocked Axios and browser clock. Immediate shared ACK, unsent draft and expanded comments retained, liked state, quiet failure, inert background, scrolling to a different visible Verse,0 count,360large/390/768/1440, reduced motion, unmount and account retirement. One scenario is the Preview negative control: remove only the new stylesheet, observe clipping, restore it and observe the button inside the card. No page errors, external requests or live writes.
-Lint:0 errors/0 warnings. Final diff check clean. No assertions weakened.
-Final ordinary `npm run build`, check_go allowed: CP17 clean; operations18/18; freeze9813/9813. Intact legal guard then exits1 with the same7 coordinated source hashes and0 modules transformed.350/357 bindings exact. None of this chunk's product files are already bound. No artifact or release-fixture-absence claim; final legal fold/build remains required.

The fixture initially omitted the real phone card-placement class and a usage-heartbeat mock; both harness omissions were corrected before final runs. The final screenshots use the existing placement class. Browser viewport/text-size checks do not certify native touch, IME, Back or device accessibility. Native app-state wiring is source-traced through the existing helper, not exercised here. This is a component integration fixture, not the full signed-in ProfileSection or native app.

## Inputs, boundaries and remaining work

Read the checkpoint, brief Part1, standing directives and walkthrough first. Exact base and server44c3c573 fetched via HTTPS;9/9 declared client input hashes verified against Git blobs. Inbox read once through1933, combining1928–1931 and own1932 delivery. No server merge.

The newest server.9 supersedes.8: W09 aggregate is DM-only; native rows/targets mark unreadAvailable=false and rows unreadIncludedInTotal=false. Legacy native numbers must not be badges. W22 persisted content-policy/revision contract and migration37 are source fixtures only. Both client integrations remain upcoming. No new native unread discovery or marker work.

W04 is not complete. Remaining: Aesthetic/native/legacy canonical post consumers and Reader/Showcase discussion surfaces; server-owned Verse/board total semantics. The existing Verse-like server path still derives `Number(count || 0)` without checking the count query error; a client cannot distinguish that zero from a measured zero. `verse-engagement-count-request.json` records this source gap for the server's already scheduled P3 count work, plus the lack of immediate canonical comment/share totals. Do not map these Verse IDs to Main post IDs or invent a newer contract. Canonical-post and provider-GIF release gates stay false. W18 call UI remains last, after every fix and final client-source.

Cumulative legal-binding-request.json carries current hashes, including unbound helpers. **BOUND FILES FINAL: no.** No intermediate fold requested. activationAllowed=false. Package lock unchanged. All three Vercel deploy guards false. No production, migration, deployment, environment, email, phone or install action. Historical phone preservation remains historical; a fresh read is required at the next device step. Own Playwright session and localhost5216 Vite stopped; pre-existing untracked paths preserved.

**MAIN UI TOUCHED:** approved W04 ordinary Profile/Verse-card count behavior and state ownership; Preview action wrapping only when enlarged text exhausts the existing row, under the confirmed-bug rule. No unrelated Main layout or copy.

**SWEEP-SOCIAL ledger delta:**0; no reversal owed. Synthetic900001, Verse7/8 and comment81 exist only in the isolated local fixture. **Skills used:** Playwright, C:/Users/Joshua/.codex/skills/playwright/SKILL.md.

Implemented source and fixture checks are separate from independent review, installed/physical observation and owner acceptance: all three latter states remain unverified. PS-3.11 remains in_progress.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this report's commit.
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-library-counts.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-library-counts/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/verse-engagement-count-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
