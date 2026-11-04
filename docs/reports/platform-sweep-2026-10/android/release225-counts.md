# Release 2.2.5: W04 Feed count integration

Source checkpoint android-fix-continue / android-mw1i4qc6-hcnjx. Base 776784c3d910f576cc0797f22be5415136b89159 (#1916); source is the commit containing this report. PS-FUNC-WEB-428 / W04 remains open (partial), PS-UX-WEB-429 proposed fixed-unverified, PS-3.11 in_progress.

## Changes

Feed likes now acknowledge the returned liked state independently of count availability. A valid canonical count, including zero, replaces the total; counts:null/countsUnavailable preserves the last known total and never retries the successful write. The old-server numeric likeCount response remains supported. Missing/malformed counts cannot become zero. The existing uncertain-write and typed-refusal paths remain.

The shared comment controller forwards the original acknowledgment as an optional third callback argument for root/reply creates, recovery, edits and deletes. Feed consumes the canonical comment count; null keeps the prior count, with no invented delta or mutation retry. Old responses without the addition retain their existing delta and authorized reconciliation read. Reply/recovery metadata travels with delta0. Other consumers can keep their existing callback; their wider W04 integration remains next.

The new quiet reader reuses useBackgroundRefresh at30s. It collects only cards intersecting the Feed scroller and viewport, skips inert/hidden roots, uses exact positive canonical post IDs derived from known Main post actions, and batches at most50 IDs per GET /rora/main/content/counts. Native work/Verse/persona IDs are never guessed from contentId. Server nulls and failed reads preserve totals without a toast, spinner, authority change or resend. Request timeouts, coalescing, abort on teardown, document/native foreground retirement and account ownership protect late responses.

Per-field versions keep older reads from overriding newer action acknowledgments or totals. Quiet responses change only stats, never liked/saved flags, uncertainty or access. An authoritative share total absorbs earlier local share increments; a share acknowledgment advances its field version. Older feed-list reads preserve newer totals. POST_COUNTS_RELEASE.enabled remains false: old R must not call the new endpoint. Its activation requires the reviewed combined server release and migration36. No activation, migration or backend merge occurred here.

While tracing count updates, the existing media tile effect was found to close comments, clear editor state and reset the carousel whenever a total changed. That reset now belongs only to packet identity. Separate effects synchronize liked, like and comment values independently, so a count-only refresh also preserves a locally acknowledged like. Genuine packet replacement still resets its UI.

## Verification

- I/C:29/29 focused Node tests. Actual Feed like/comment/quiet callbacks and shared comment acknowledgment callback executed with injected closure dependencies. Boundaries include canonical ID confusion, null/zero/malformed/wrong-post counts, fresh/recovered root/reply metadata, share offset absorption, per-field mutation/read races, batches50/3, unrequested IDs, hidden/account/offscreen/unmount and503 recovery. Existing packet reconciliation/read tests remain green.
- I/C: exact-base callback/effect reproduction has3 failures and2 unchanged positive controls; the five cases now pass. Effect-body execution is not a full baseline React app. No assertions weakened.
- I/C:16 Chromium scenarios on actual FeedSection, JoinedVerseMediaTile and shared comment controller, plus the actual quiet hook enabled in an isolated wrapper. Mocked like and comment create/edit/delete responses prove the metadata path; real Feed verifies the release gate stays off. Visible-only30s GET, inert/modal suppression, scrolled selection,503 recovery, late unmount, hidden read retirement/resume, carousel/discussion/draft preservation, identity reset and liked-state independence pass. Widths360 with200% root text,390,768,1000 and1440; reduced-motion case.0 page errors,0 external requests,0 live writes. Screenshots inspected. Existing controls/styles unchanged; geometry evidence is not a new48px compliance claim.
- I: lint0 errors/0 warnings, diff check clean. check_go allowed dev fixture server and ordinary build. Port5199 was occupied and left untouched; this turn used its own5213 server. Own browser/Vite stopped.
- I: ordinary npm run build passed CP17, operations18/18 and freeze9813/9813, then the intact legal guard stopped on the same seven coordinated hashes,0 modules transformed.350/357 bindings match. FeedSection is the only changed bound file this turn. Cumulative request current; BOUND FILES FINAL:no. No intermediate fold requested and no new build artifact claimed.

The first carousel script checked before smooth scrolling had settled; waiting for actual scroll position corrected the fixture timing. The foreground test also respects the existing focus/visibility read coalescing interval. Neither was used to weaken a product assertion.

## Inputs and remaining work

Seven #1916 artifact hashes matched the exact remotely fetched base. Grouped1914/1915 updates read once alongside the1916 delivery receipt; no subsequent board polling. Exact server499aa21f18d4b916d74835b251f91a79a5eca7c7 (#1910) and80bbb62441617940252de2aad5a422ecb11ae782 (#1914) fetched. Contract walkthrough-2026-11-04.4 and fixture hashes are computed from those exact Git objects, pinned in server-inputs.json and identical across both. They are fixtures, not merged or deployed contracts. #1914 W05 crawler changes do not alter the counts shape; that review/combined incorporation carries. W07 recipe metadata request remains unanswered.

Next: finish W04 on the other Profile/Verse/legacy consumers against the same contract, then remaining walkthrough. W04 is not fully fixed or live. Final activation needs the reviewed combined release and migration36; new route gate remains off. Final client-source also needs the cumulative legal fold and ordinary build. W18 call UI stays last. Retain ONE final physical parity on both phones, including counts after own and other activity, scrolling, background return and open discussion/carousel preservation.

No physical touch, IME, hardware Back, real native app-state transition, enabled integrated Feed polling in a release artifact, exact-head CI, independent review, installation or owner acceptance is claimed. Device state is historical R2.2.4 and was not freshly read. Backend, iOS, legal bindings, production environment, phone and user email untouched. Three Vercel guardsfalse, activationAllowed=false, package lock unchanged, provider GIF gatefalse.16 pre-existing untracked paths preserved.

MAIN UI TOUCHED: approved W04 Feed count acknowledgment/quiet-refresh behavior and card state preservation; no styling or copy changes.
SWEEP-SOCIAL ledger delta:0; no reversal owed.
Skills used: Playwright, C:/Users/Joshua/.codex/skills/playwright/SKILL.md.
CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing source commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-counts.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-counts/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
