# Release 2.2.5 — W26 rooms and tracker

Base: 77c01c69067a907482308e00057c732771204f74 (#1977). Source: containing commit on android/platform-sweep. Task android-fix-continue, execution android-mw1slvw8-pra7y. Implemented on source; independent review, installation, physical observation and owner acceptance remain pending.

## Scope and implementation

W26 follows walkthrough-2026-11-04.17, fetched and hash-verified from server docs checkpoint5956e8743a3dd8e6ca5ef3faf91a33bddc3275bc, byte-identical to product1411632c32059fc8865cc54895d19303249fed7a. Fixture only; no incorporation. The contract explicitly retains existing rooms and hides creation unless the server supplies canCreateRooms:true. It does not identify Aesthetic from a display name or grant owner authority from a capability.

PS-FUNC-WEB-450: the room rail, discovery form, empty state, Hub command provider, both VerseNav create intents and actual create sheet now require the server capability in addition to their existing owner gate. An explicit false wins over another projection's allowance. Rooms GET retains the capability; missing values fail closed. Sequence/scope guards prevent late room reads replacing a departed Verse. Denied reads clear rows and creation permission; transient reads keep existing rows. Existing room data, entry, channel membership and removal behavior are preserved. The positive frontend CP0607 command fixture now explicitly models canCreateRooms:true; its assertions remain intact.

PS-FUNC-WEB-451: phone, card and overlay use one response/lifecycle hook. Empty responses and stale fallback responses retain the last valid tracker and show an in-place error. Known revisions do not regress. source/stale/revision remain intact; a CAS winner with source:superseded can be fresh. Only a valid fresh explicit phone refresh announces success. Automatic reads are quiet; no automatic mutation resend. Fresh committed snapshots update the current persona context. Other mounted tracker views re-read their own detail level when that revision advances, avoiding mixed old details/new snapshot data.

PS-PRIV-WEB-452: tracker state is scoped to account, subaccount, Verse type and Verse ID, masked immediately on a scope change, and cleared on 401/403/404. Render-scope, sequence and abort checks reject departed/unmounted replies. Concurrent refreshes coalesce. Self-Verse calls retain verseId. Other drafts are untouched.

PS-UX-WEB-453: the styled 360px enlarged-text fixture exposed a 40.375px tracker action and a header track narrower than its button. Tracker-only CSS gives Back/Share/Refresh a 48x48 target, a matching leading grid track, non-overlapping title, and at least48px retry controls. Other routes and Aesthetic colors are unchanged.

## Evidence

- I/C: 89/89 focused Node tests: sweep225Tracker.test.mjs (43) and existing verseCommandPanel.cp0607.test.mjs (46). Includes actual callback extraction, real Hub provider and both real VerseNav create intents for owner/non-owner and missing/false/true capabilities. Six identical room callback assertions against the exact base: five failures and one positive control; all pass now. Tracker lifecycle tests cover coalescing, stale/empty, denied/transient, fresh commit, cancellation and scope departure.
- I: pipelineReconstructionPhase5Frontend.contract.mjs:44 checks pass. Existing projection/formula/identity behavior remains covered.
- I/C:43 core Chromium checks and8 extra checks. Actual phone/card/overlay/room rail/discovery/empty/sheet components with local mock HTTP. Exact-base phone false-success, denied-data retention and rail ignoring false reproduced. Extra checks cover concurrent mounted views, metadata, coalescing, unmount and styled360px enlarged text; exact-base40.375px vs current48px target, title separation. Both runs0pageerrors; core0externalrequests; no live writes. Fixture route/probe is not the complete signed-in runtime. Physical gestures, hardware Back, native export and real tracker events are unverified.
- I: lint0errors/5 inherited warnings on12JS/JSX product files (two existing component warnings and three verseNav warnings). New dependencies were supplied; one inherited refreshVerseRooms dependency warning was also reduced. lint-baseline.json retains exact diagnostics.
- I: check_go allowed the final ordinary npm run build. Isolation17 passes; operations supply stops because the server-owned fixture omits canCreateRooms and references owner:create-room. The prior missing canShare fixture issue remains behind this earlier assertion. Freeze/legal/Vite are not reached; no artifact or bypass. share-capability-contract-request.json carries both allowed/denied/missing fixture additions for server before final build.
- I:349/357 bindings exact, same8 known mismatches. verseNav.jsx is the only changed bound file. The cumulative request contains current Git-blob hashes for bound/unbound changes; BOUND FILES FINAL:no. activationAllowed=false, exact lock hash unchanged, all3 Vercel deployment guardsfalse. Count/GIF gates unchanged. No hosted CI claim; intermediate commit uses[skip ci] under the owner's allowance rule.

## Preservation and next work

All10 supplied input hashes and the server contract hash verified. Start tracked tree was clean with16 inherited untracked paths. Own Playwright session sweep225-tracker closed and own Vite5225 PID35592 stopped; diagnostic YAML removed; prior paths preserved. No phone, install, social action, merge, backend/iOS/legal-binding edit, environment change, production write, deploy or email. SWEEP-SOCIAL ledger delta0. Last installed R2.2.4 receipt carries without a fresh preservation claim. Protected media/recovery records untouched.

MAIN UI TOUCHED:none. Skills used: Playwright (C:/Users/Joshua/.codex/skills/playwright/SKILL.md). No skill-created approval stop.

Next:C733, R222-A4 and unmounted interactions; reviewed server incorporation, final binding fold and ordinary build/client-source; W18 last. Server must add both command capability fixtures. ONE final physical parity on both phones remains. Owner's exhausted November CI allowance is a release-gate constraint, not a reason to weaken CI.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-tracker.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-tracker/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/share-capability-contract-request.json
