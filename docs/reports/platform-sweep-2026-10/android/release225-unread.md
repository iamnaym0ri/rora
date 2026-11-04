# Release 2.2.5 — W09 unread badges

Source: the commit containing this report on `android/platform-sweep`; exact review base `505a9c78b4b37c39a21739ff72c54f826c4144aa` (#1942). Task `android-fix-continue`, execution `android-mw1mcmj2-ntpo9`. Phase 3 progress, source and isolated fixtures only. Not independently reviewed, installed, physically observed or owner accepted.

## Delivered

W09 now has a red count beside Look Into, a count at the right of each Verse row, counts beside each expanded conversation/channel, a red DM indicator, white unread preview text and the total at the Messages dock's top right. Badges preserve the full number in their accessible label and display 99+ when needed. Expanded choices and rail tabs have 48px minimum targets; the existing Main palette, native Verse typography and navigation remain.

Expanded choices use the exact server-listed conversation or channel coordinate. A group conversation's unread count appears once, rather than attributing the same count to every participant. The active choice is highlighted only within its canonical Verse instance. A one-person DM retains its preferred reply target; a group opens the existing group destination. The conversation's separate reply-recipient control remains. Work-discussion placeholders have no unsupported zero badge. Existing restricted-DM behavior and preview capability checks remain.

The title and dock share one account-scoped summary store, HTTP flight, signal subscription and 90-second fallback timer. Realtime, explicit own-read acknowledgments and visible/native resume request the authoritative summary; they never increment from events. Concurrent signals coalesce and retire a response that predates a queued refresh. Hidden or inactive views do not read. Last-observer cleanup aborts and retires work. Account resets clear the store. A retired native listener cannot resume reads, and failed listener registration leaves the ordinary refresh path available.

Strict nonnegative integer counts preserve real zero. Unavailable or malformed rails retain their last known values. A total is fresh only when both rails are available and its value matches their sum; a partial read keeps the last measured total without mixing different query ages. Transient summary and Look Into list failures preserve known state; existing authorization denial clears it. A read acknowledgment retires older list responses, so they cannot restore a cleared count. Departed account/unmounted acknowledgments cannot update state or announce a read.

## Inputs and contract

The exact client base and server `28ab80dba2165baaa575c8943b4333fc96c62f19` (#1940) were fetched from the HTTPS remote. Ten prior client artifacts match their pinned hashes. The grouped inbox was read once through #1943; #1938/#1940 were considered together. No server source was merged.

The pinned fixture is `walkthrough-2026-11-04.12`, SHA-256 `b43611aa6e808ba6fd98716cece43294b266ab1389bb2769e76ac5cf8d6721f7`. W09's semantics carry from .11: existing authorized listed Hub targets participate in row and aggregate unread counts; Reader/Showcase work-discussion placeholders do not. No new discovery, per-target content fan-out, marker contract, mutation endpoint or database work was added. Summary/list queries remain separate measurements and need not match during a concurrent arrival.

The .12 Verse-like count-failure answer also addresses the first gap in `verse-engagement-count-request.json`: a committed like may return `likeCount:null, countsUnavailable:true`. The existing client already preserves a known count and accepts the liked state. Its 26 focused engagement tests pass unchanged. Other Verse/board total semantics and installed/live proof remain open; this is compatibility evidence, not a deployment claim.

## Verification

All proof below is **I/C — source/isolated fixture**.

- `node --test tests/unreadCounts.test.mjs tests/verseEngagementRefresh.test.mjs`: **53/53**, comprising 27 unread tests and 26 unchanged engagement tests.
- Exact-base executable callback controls: **9 cases, 7 failures and 2 positive controls**, now all pass. They cover native placeholder count validity, distinct Verse IDs, transient list failure, unavailable summary rails, stale list/read acknowledgment ordering and account departure. No assertions were weakened.
- Two additional native listener regressions were caught in the uncommitted development implementation and fixed: retired callback restart and listener-registration rejection. The before source and failing output are retained separately; they are not represented as failures in the committed base.
- Chromium: **15 scenarios**, zero page errors, external requests or live writes. Actual `LookIntoRail`, `ThreadList`, normalizer and shared hook run with mocked Axios and a local signal callback. The parent and dock markup are fixture wrappers, not full `MessagesSection`/`MainShell`. Coverage includes one shared subscription/read, DM/group/Hub choices, unsupported and restricted rows, partial/failed reads, own-read zero, coalesced signals, hidden return, unmount, account change, preserved draft, 390px normal, 360px enlarged text, 768/1440px and reduced motion. Expanded controls measure at least 48px. Screenshots were inspected. Native gesture/IME behavior remains unverified.
- Focused ESLint: **0 errors, 0 product warnings**; three `react-refresh/only-export-components` warnings in the serve-only browser fixture. No suppression added.
- Final ordinary `npm run build`, after `check_go(android-build)` allowed: isolation17, operations18 and freeze9813 pass. Vite stops before transforming modules at the same eight legal binding mismatches. No ordinary artifact exists for this checkpoint.

The own `sweep225-unread` browser and port5218 Vite server were closed. The fixture configuration is serve-only and uses no API proxy. Because the ordinary build did not complete, this report makes no bundle-exclusion claim.

## Register and release state

PS-FUNC-WEB-436: proposed **fixed-unverified**, unread measurements lost on partial failures or overwritten by stale reads. PS-UX-WEB-437: proposed **fixed-unverified**, missing/misattributed W09 indicators and undersized expanded controls. PS-FUNC-WEB-428 remains open for remaining server total semantics and final release proof. PS-3.11 remains **in_progress**. No owner `done` state is proposed.

**MAIN UI TOUCHED:** approved W09 Look Into title/rows/expanded choices, DM unread badge/text, Messages dock total and their refresh ownership. No other Main design changes.

**BOUND FILES FINAL: no.** MainShell.jsx is this turn's only changed bound file. There are still eight cumulative mismatches and 349/357 exact source bindings. `legal-binding-request.json` contains current staged Git-blob hashes, including unbound consumers and helpers; no intermediate fold requested. `activationAllowed=false`, all three Vercel deploy guards remain false, lockfile SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e` is unchanged. Counts and provider-GIF release gates remain false.

No phone access, installation, production action, schema change, environment change, user email or social action occurred. The 16 pre-existing untracked paths are preserved. Protected Photo312/event1917, Video323/event1928 and closed recovery evidence were not touched. SWEEP-SOCIAL ledger delta: zero; no reversal owed. Skill used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`). No phone skill was needed.

## Remaining work

Coordinator review of this W09 delta; then W22 image viewer/save/owner toggle, W24 share capability, W25/26/27 Aesthetic, C733, R222-A4 and unmounted interactions. Reviewed server incorporation and the final binding fold must precede a buildable client-source. W18 call UI stays last. The iMac retains one final physical parity pass, including badge/choice accuracy, enlarged text, read acknowledgment and background return. The www hosting correction and six exact direct-200 JSON association checks remain in the release grant. No new owner action is requested by this source checkpoint.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing source commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-unread.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-unread/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
