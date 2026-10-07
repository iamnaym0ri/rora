# Phase 8B: inbox section swipe lost on a section's first load (A16, C5), 6 Oct 2026

Branch `helper/inbox-swipe` (from the C6 preparation `a60312e6`), worktree `C:\rw\swipefix`. The work was done locally only: no phone, no adb, no DevTools to the phone, no live API. Nothing was pushed or merged.

| Item | Status |
|---|---|
| A sideways swipe is lost when the section's first rows land under the finger | **Fixed** in `cfce9716`. Device confirmation still to come (test below). |
| The harness touches below a list that shrank just before the touch (short or empty sections) | **Audit item (harness)**. Not an app defect; the device test tells it apart. |
| Scroll place lost when coming back to a section from a shorter one | **Deferred**. Found while tracing; not a swipe cause; not touched. |

## What the A16 showed

These are the `runs/wa1/3-swipes.json` and `3-swipes-wait3000.json` runs in the product-readiness evidence. With 1.3 s between swipes, the second left swipe (at Unread) and the fifth (at Content) changed nothing. The other ten sideways swipes registered. With 3 s between swipes, all twelve registered.

## Cause

Confidence is high for the mechanism and about 85 % that it explains the A16 misses.

1. **A section never shown before renders loading rows.** In this app session, a section that has not been shown has no remembered rows. `useMainInbox.js:528` finds none, `:155` sets `loading`, and the overlay draws five 72 px `.main-inbox-skeleton-row` (`MainInboxOverlay.jsx:652-657`, `main.css:5680-5692`). They stay until the first `GET /rora/main/inbox/v2?filter=` answer lands (`useMainInbox.js:182`, `:215`). At that point React replaces them with the rows or the empty state. The list element itself stays, because it is keyed by section (`MainInboxOverlay.jsx:644`).
2. **The harness touches a loading row.** The harness puts the finger down at the list's vertical middle. On the 412 px loading list, that point is on the third loading row.
3. **The rest of the touch never reaches the tracker.** The section swipe listens on the inbox surface (`MainInboxOverlay.jsx:397` → `trackSidewaysSwipe`, `swipeGestures.js:57`). A browser sends every later event of a touch to the element the touch began on, even after that element has left the page. From a detached element nothing bubbles to the surface. So when the first answer lands mid-swipe, `touchmove`/`touchend` never reach the tracker:
   - nothing is released, so the section does not change;
   - if the drag had already begun, the list is left part-way across, because its inline `translate` is never cleared.

### Why this fits the A16 pattern

- **Misses happened only on first visits.** Unread and Content were missed. Requests and Mentions were also first visits, but they passed because their answer landed before the finger went down or after it lifted. Every rightward swipe was on a remembered section, which shows at once from memory (`useMainInbox.js:528-538`) and replaces no rows. Every second attempt passed.
- **The 3 s run never tested the timing.** Section memory lasts for the whole app session; only an account switch clears it. The 1.3 s run ended by tapping all six tabs, so in the 3 s run no section loaded at all. Its initial state already shows Social, remembered, with its row.
- **The timing is plausible.** In the 1.3 s run, Social still had no rows about 1.1 s after its first tab tap (`rows: []`). In the 3 s run it had one. This suggests first answers were taking more than a second, unless Social's row only arrived between the two runs. The finger goes down about 1.5 to 2 s after arrival (1.3 s wait, plus a CDP read of the rect, plus `adb shell input` start-up), so an answer landing inside the 180 ms swipe is plausible. This was not measured on the phone, which is why confidence is not higher.

### Evidence

All of this was run locally in headless Chrome 154 through CDP `Input.dispatchTouchEvent`, which is Blink's own touch dispatch, the same engine as the A16 WebView. Files are in the evidence folder.

- **`results/mechanism.txt`:** after the loading rows were replaced, the remaining `touchmove`s and the `touchend` went only to the detached row. The surface and `document` received none.
- **`results/probe.txt`:** the real `MainInboxOverlay` and `main.css` under React 19 at 384 px, with real touches (80 % to 20 % of the width, list middle).
  - On the previous tracker:
    - Unread swipe, rows land after the third move: stays on Unread, list left at `translate: -69px`.
    - Same swipe again: goes to Requests.
    - Requests, rows already in: goes to Content.
    - Content, empty answer lands right after `touchstart`: stays on Content.
    - Same swipe again: goes to Mentions.

    That is the A16 sequence exactly.
  - On the fixed tracker: Unread → Requests, Requests → Content, Content → Mentions.

### Ruled out by code

- **A `startsOnSideways` false positive.** Nothing inside a row or a loading row scrolls sideways or carries `data-swipe-ignore`. The only overflow rules in the inbox are on the overlay, the surface, the list (vertical), the row's inner wrapper, the avatar and the dismiss button.
- **The list element being replaced under the finger.** It is keyed by section, so only a section change replaces it.
- **The scroll-memory restore.** `MainInboxOverlay.jsx:445-451` runs on the switch render and only sets `scrollTop`.
- **The entry animation.** It animates `transform`; the drag moves `translate`.

### A second possibility, in the harness, for short sections

`wa-inbox-swipes.mjs` reads the list rect and only then starts `adb shell input swipe`, which takes a few hundred ms to start. Suppose the first answer lands in that gap and the section is short. Content empty, for example, makes a 152 px list instead of the 412 px loading list. The finger then lands below the list: on the sheet's edge or on the backdrop. No app change can or should accept that, because a person puts the finger on the list they can see. This could explain the Content miss instead of the rows-landing mechanism; the device test tells them apart.

## Fix (`cfce9716`)

All changes are in `rora-frontend/src/main/mobile/swipeGestures.js`.

- **`trackSidewaysSwipe` (`:57-139`).** A tracked touch is now also followed on the element it began on (`follow`, `:114`).
  - That element's listeners take an event only once it is no longer inside the tracker's target (`:108-110`). While it is still inside, every event is handled on the target exactly as before.
  - Following stops at release, when a gesture is let go as vertical, on cancel, at the next touch, and when the tracker is torn down (`unfollow`, `:121`).
- **Swipe-back (`listen`, `:316-319`).** The tracker is shared by four features: inbox sections, swipe-back on `document`, Profile Content/Saved (`ProfileSection.jsx:3486`) and the Verses hub (`VersesSection.jsx:1824`). A page that leaves while the finger is down can now get its release. It only undoes what its drag showed, and never calls `back()` from wherever the app now is.

In all four features, the only behaviour that changes is a gesture whose touched element leaves the page mid-gesture. It now completes or settles back, instead of being lost with the list, pane or page left leaning.

Nothing else changed: the overlay, the section decisions (`inboxSectionSwipe.js`), CSS, requests (no inbox POSTs), the edge guard, select mode and Reduce Motion are all as they were.

## Tests

- **New test file:** `rora-frontend/src/main/contracts/sidewaysSwipeTracker.test.mjs`, 9 tests, using a small fake node tree whose dispatch follows the browser rule.
  - On the previous tracker, 5 fail: rows landing mid-swipe; rows landing before the direction is known; following only while the touch lasts; second finger or cancel after landing; the swipe-back guard.
  - 4 pass on both trackers. These are the unchanged behaviours: a plain swipe, a vertical start let go, each event handled once where it always was, edge starts never followed.
- **`npm run -s test:account-state`:** 224/224 pass (215 existing + 9 new).
- **`npm run -s test:mobile`:** 168 tests: 165 pass, 3 skipped, 0 fail. The 3 skips need macOS with Xcode and existed before.
- **ESLint** on `swipeGestures.js`, the new test and `MainInboxOverlay.jsx`: clean.
- **`backend-logic`:** `node --test tests/legalArtifactGuard.test.mjs` passes 2/2. No file bound in `shared/legal/release.json` was touched.
- **`npm run -s build`:** passes. The only warning is the chunk-size one, which was already there.
- **Local Chrome regression on both trackers** (`results/probe-regress.txt`, `results/vertical.txt`):
  - a right swipe at the first section does not wrap;
  - an edge start at x=8 is ignored;
  - a slow 80 px drag settles back;
  - a vertical swipe scrolls and stays in the same section;
  - a tab tap switches.

  The vertical swipe's final position depends on whether Chrome adds a fling, and that varied from run to run on both builds (previous 258/359/360, fixed 258/350/360). With tracing on, both builds scrolled through identical positions.

## Device test (for the lead, when the phone window allows)

1. **Start clean.** Install a build that contains `cfce9716`. Force-stop and relaunch, so every section is a first visit (section memory is per app session). Open the inbox on All and let it load.
2. **Instrument over CDP before swiping** (with `Runtime.evaluate`):
   - Capture listeners on `window`:
     - for `touchstart`, record the time, `e.target.className`, `!!e.target.closest('.main-inbox-list')` and `!!document.querySelector('.main-inbox-skeleton-list')`;
     - for `touchend`/`touchcancel`, record the time.

     A touch whose element left the page never reaches `window`, so a missing `touchend` is the signature of the rows-landing cause.
   - A `MutationObserver` on `.main-inbox-surface` (`childList`, `subtree`) that records when `.main-inbox-skeleton-list` disappears.
   - `Network.responseReceived` for `GET /rora/main/inbox/v2?filter=…`.
3. **Reproduce on purpose.** Right after arriving on a fresh section (no wait), run `input swipe <80%> <mid> <20%> <mid> 1500` on the loading list, so the answer lands mid-swipe.
   - On C5, expect:
     - no section change;
     - `touchstart` on `.main-inbox-skeleton-row`;
     - the loading rows removed before the finger lifted;
     - no `touchend` at `window`;
     - usually, the list's `style.translate` left non-empty.
   - On the fixed build, expect the section to change.
4. **Re-run the harness.** Run `wa-inbox-swipes.mjs --wait=1300` from a cold start with the logging on. Classify any remaining miss:
   - `touchstart` outside `.main-inbox-list`: harness placement (the harness case above);
   - `touchstart` in the list on a loading row: the rows-landing cause, which should no longer happen on the fixed build.

   For a clean regression run, the harness should wait until `.main-inbox-skeleton-list` is gone before reading the rect.
5. **Check regressions on the fixed build.**
   - Inbox: the `--wait=3000` run, an edge start, a slow short drag (settles back), a vertical swipe (scrolls), select mode (no swipe), Reduce Motion (switches without sliding), tab taps, and inbox POSTs = 0.
   - Because the tracker is shared: swipe-back from a DM thread, from someone's profile and from Settings; the profile Content/Saved swipe; the Verses hub swipe.

## Deferred: scroll place lost coming back from a shorter section

`MainInboxOverlay.jsx:445-451` restores a section's scroll place on the render where the section changes. At that moment two things are stale:

- `loading` still belongs to the previous section, so it is false;
- the list still shows the previous section's rows, because `useMainInbox` puts the remembered rows in only in a later effect.

A remembered place deeper than the previous section can scroll is clamped, and the remembered rows then arrive at the clamped place. In the local harness, All scrolled to 200 → Unread (3 rows) → back to All ends at 0 (`results/scroll-memory.txt`). It is not a swipe cause and was not touched; it needs its own item.

## Evidence folder

`docs/reports/phase8b-inbox-section-swipe-2026-10-06-evidence/` contains:

- `cdp.mjs`: the CDP driver for local Chrome; set `CHROME=` to use another browser.
- `mechanism.mjs`: the touch-target probe.
- `harness/`:
  - `entry.jsx`: the real overlay, with a stand-in for `useMainInbox`'s section switch;
  - `build.mjs`: bundles it twice with the frontend's own esbuild, `fixed` from the checkout and `old` with the tracker at `a60312e6`;
  - `probe*.mjs`: the probes.
- `results/`: the outputs quoted above.

To re-run:

```
node mechanism.mjs
cd harness
node build.mjs
node probe.mjs
node probe-regress.mjs
node probe-scroll-memory.mjs
```

## Files

- `rora-frontend/src/main/mobile/swipeGestures.js` (fix)
- `rora-frontend/src/main/contracts/sidewaysSwipeTracker.test.mjs` (new)
- `docs/reports/phase8b-inbox-section-swipe-2026-10-06.md` (this report) and the evidence folder
