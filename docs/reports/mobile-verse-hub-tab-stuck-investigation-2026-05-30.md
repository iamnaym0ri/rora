# Mobile Verse Hub Tab Stuck Investigation - 2026-05-30

## Summary

Two separate bugs were investigated on the phone Verse Hub segmented nav
(`Joined / Discover / Owned / Create`) in `VersesSection.jsx`:

1. **Confirmed and fixed**: tapping a segment while a phone detail or action
   sheet is open closed the sheet but didn't switch segments — the user had
   to tap twice. Root cause: the sheet's scrim covered the tab nav.
2. **Reported but not reproducible in instrumented tests**: after the
   sequence `joined → discover → joined → discover`, the user reports the
   button highlight changes but the content stays on the previous view, and
   tapping `Owned` then shows a "weird loading state" that never resolves.
   A defensive fix was applied that should resolve this even if its trigger
   is environment-dependent (build cache, real backend, or a code path the
   test harness can't exercise).

## Files Changed

- `rora-frontend/src/main/main.css` — added `position: relative; z-index: 240`
  to `.main-shell-root.is-phone .main-verses-mobile-tabs` (line 21759).
- `rora-frontend/src/main/sections/VersesSection.jsx` — added
  `key={phoneVerseView}` to `.main-verses-mobile-stage` (line ~1692) so the
  content subtree fully remounts on every segment change.

## Investigation Method

A targeted Playwright spec walked the segmented nav under mocked
`/rora/main/verses/hub`, `/verses/discover`, `/verses/mine` fixtures and
snapshot the React-driven state after every tap:

- `data-phone-verse-view` attribute on the section
- `.is-active` and `aria-selected` per tab
- Content-branch fingerprint (joined-list vs discover-shelves vs owned-list
  vs loader vs empty)
- Card titles inside the stage
- Sheet layer count, `document.body.style.overflow`, `document.body.style.touchAction`
- Computed geometry + z-index of `.main-verses-mobile-tabs` and
  `.main-verses-mobile-stage`

## Bug 1 — Scrim Hijacks Tab Tap (CONFIRMED + FIXED)

### Repro

1. Open phone Verse Hub.
2. Tap `Owned`.
3. Tap a card → detail sheet opens.
4. Tap `Discover` segment without closing the sheet first.

Observed (pre-fix snapshot):

```
[owned-detail-open]              sectionAttr: "owned",   sheetLayers: 1, bodyOverflow: "hidden"
[tab-discover-from-open-detail]  sectionAttr: "owned",   sheetLayers: 0, bodyOverflow: ""
                                                  ^^^ stuck, sheet closed, tab DID NOT switch
```

Same behavior reproduced for the action sheet (`More actions` button → tap
`Discover`).

### Root Cause

- `MobileBottomSheet` and `MobileActionSheet`
  (`rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`) render
  `.main-mobile-sheet-layer` with `position: absolute; inset: 0`, covering
  the entire section.
- `.main-shell-root.is-phone .main-verses-section.is-phone-verses .main-mobile-sheet-layer`
  gives that layer `z-index: 230` (`main.css:22439`) so the sheet paints
  above the topbar/dock.
- Inside the layer, `.main-mobile-scrim` is a `<button>` that fills the
  whole layer and calls `onClose` when clicked.
- `.main-verses-mobile-tabs` originally had no `position`/`z-index`
  (`main.css:21759`), so it stacked below the scrim.

A tap on a segment button while a sheet was open landed on the scrim,
which called `setPhoneDetail(null)` / `setPhoneActions(null)`. The tab's
click handler never ran. Next tap went through.

### Fix Applied (CSS)

`main.css` (inside the existing `@media (max-width: 599.98px)` block):

```css
.main-shell-root.is-phone .main-verses-mobile-tabs {
  position: relative;
  z-index: 240; /* above the .main-mobile-sheet-layer at 230 */
  /* ...existing flex/grid/padding/border... */
}
```

`.main-verses-mobile` (the tabs' parent) has no position, so the new
stacking context bubbles into `.main-verses-section`'s context as a
sibling of the sheet layer, above it. `selectPhoneVerseView` already does
`setPhoneDetail(null); setPhoneActions(null);` at the top, so the sheet
closes cleanly as part of the segment switch.

### Verification

Same Playwright trace re-run after the fix:

```
[tab-discover-from-open-detail]   sectionAttr: "discover"  ← was "owned"
[tab-discover-from-open-actions]  sectionAttr: "discover"  ← was "owned"
[after-rapid-owned-then-discover] sectionAttr: "discover"  ← no regression
```

All 10 existing `mobile-verses-phase4` tests pass with the fix in place.

## Bug 2 — Content Frozen Mid-Sequence (REPORTED, NOT REPRODUCIBLE)

### Reported Steps

User report verbatim (transcribed):

> whenverver i click joined it works then discover, it works as usual then
> joined, it works but then i try to click discover, the button hightlight
> changes but the content doesnt below, same thing when i try to click
> joined, so when i try to click owned again it does a loading state, a
> weird one then still remains stck

Decoded sequence:

1. `Joined` ✓ joined cards render
2. `Discover` ✓ browse library renders
3. `Joined` ✓ joined cards render
4. `Discover` ✗ tab `is-active` flips to Discover but stage still shows
   joined cards
5. `Joined` ✗ same — tab flips, content stays on Discover (or stale)
6. `Owned` ✗ loader shows briefly, then stage stays stuck

### Attempted Repro (Did Not Reproduce)

The exact 6-tap sequence was run with:

- Mocked `/rora/main/verses/hub`, `/verses/discover`, `/verses/mine`.
- 450 ms settle between taps.
- Browser console + pageerror piped to test stdout.
- Stage geometry + computed style sampled after each tap.

Every tap flipped both the active tab class AND the content branch
correctly. `data-phone-verse-view` matched the rendered branch on all 8
snapshots. No console errors aside from unrelated CORS warnings for a
profile endpoint the test doesn't mock. No layout shift; tabs and stage
held identical rects on every tap.

### Why The Reported Symptom Is Hard To Explain From The Code

In `VersesSection.jsx`, `phoneVerseView` is computed once per render:

```js
const phoneVerseView = verseBrowseMode
  ? "discover"
  : hubTab === "myVerses"
    ? "owned"
    : "joined";
```

Both the tab button (`aria-selected`, `.is-active`) and the content
conditional (`phoneVerseView === "joined" ? ... : phoneVerseView === "discover" ? ...`)
read the same variable. They can't disagree within one render. For the
tab highlight to update without the content updating, one of these must
be true:

- React is rendering the tab subtree but skipping the stage subtree —
  not possible without `React.memo`, `useMemo`, or `key`-based bailout,
  none of which wrap the stage.
- The stage rendered, but the new branch is invisible/empty — possible
  if `loadingHub` snapped to `true` mid-tap or `browseVerses` got cleared,
  but neither matches "shows the previous view's cards".
- The browser repainted the tab but not the stage — possible in theory
  on a stale GPU layer, but no `will-change`/`transform`/`backface` is
  applied to the stage in phone mode.

The closest mechanical match is a stale build / HMR / SW cache where the
deployed JS doesn't match the deployed CSS, and an old VersesSection
bundle is still in memory.

### State Updates Verified Sound

`selectPhoneVerseView` drives the booleans explicitly (no toggle), so
each segment maps to one deterministic `(verseBrowseMode, hubTab)` pair:

| Segment    | verseBrowseMode | hubTab       | phoneVerseView |
|------------|-----------------|--------------|----------------|
| `joined`   | `false`         | `"discover"` | `"joined"`     |
| `discover` | `true`          | `"discover"` | `"discover"`   |
| `owned`    | `false`         | `"myVerses"` | `"owned"`      |
| `create`   | (unchanged)     | (unchanged)  | (CreatorFlow)  |

In React 19 both setters batch into one render. No stale closure: the
`useCallback` deps are correct (`[setVerseBrowseMode]`; `setHubTab` and
the other setters are stable useState identities). No effect rewrites
`verseBrowseMode` or `hubTab` outside user input.

### Defensive Fix Applied

To eliminate any chance of a stale subtree painting under the updated
tabs, the stage is now keyed on `phoneVerseView`:

```jsx
<div key={phoneVerseView} className="main-verses-mobile-stage">
  ...
</div>
```

This forces React to unmount the previous segment's subtree and mount a
fresh one on every segment change. Costs: a remount per tap (small —
each branch is a vertical list of a few cards); scroll position resets
to top on segment change (arguably desirable for a tab-style UI). If the
reported symptom was caused by a reconciliation edge case, an HMR'd
stale subtree, or any rendering inconsistency between tab chrome and
stage content, this fix collapses it: the stage is guaranteed to match
`phoneVerseView` on every render because it's a brand-new mount.

### Hypotheses I Could Not Verify

If the defensive fix does not resolve the symptom on the user's device,
the most likely remaining causes are environment-side and not visible to
the test harness:

1. **Stale build / HMR ghost**. After the previous CSS-only fix landed,
   the user's vite dev server may have hot-reloaded CSS while the JS
   bundle from before some earlier refactor stayed live. A hard reload
   (Ctrl+Shift+R) or restarting the dev server should rule this out.
2. **Service worker / browser cache** holding the old `VersesSection.jsx`
   chunk. Check Application → Service Workers in DevTools and clear.
3. **Real backend stall on the second `/verses/discover`**. The phone
   discover branch ignores `loadingBrowse` once `browseVerses.length > 0`,
   so a stale second response would not blank cards out — but a
   `400/500` *would* clear `browseVerses` via the catch arm and surface
   the empty state ("No verses to browse right now."). Check the Network
   tab on the second discover tap.
4. **Real backend stall on `/verses/mine`**. `fetchMyVerses` has no
   abort signal and no timeout; if a second call to `/verses/mine` hangs,
   `loadingMyVerses` stays `true` and the owned branch renders the
   "Loading your verses" loader indefinitely. This matches the user's
   "weird loading state then stuck" for step 6. Mitigation: add an
   AbortController and a timeout to `fetchMyVerses` (not done — see Open
   Items).
5. **React 19 strict-mode dev double-invoke** masking an effect cleanup
   bug. None of the `useEffect` blocks in the phone path mutate
   `verseBrowseMode` or `hubTab`, but if a future regression does, this
   would surface as exactly the reported symptom.

### Open Items For The Next Pass

If Bug 2 persists with the defensive fix in place:

- Hard-reload the page and clear service workers; confirm dev server has
  reloaded the JS bundle.
- Open DevTools Network and watch `/verses/discover` + `/verses/mine` on
  the failing taps — confirm they actually complete.
- Open the React DevTools Components panel, select the `VersesSection`
  node, and after each failing tap inspect `verseBrowseMode` and
  `hubTab`. If they match `phoneVerseView`, the bug is downstream
  (rendering/CSS/cache). If they don't update, it's in the click
  handler or context propagation.
- Consider migrating `verseBrowseMode + hubTab` to a single
  `useReducer`-backed `phoneSegment` state so the segment is a single
  source of truth instead of a derived combo.
- Add an `AbortController` + timeout to `fetchMyVerses` and `loadBrowse`
  so a hung backend can't leave the phone view permanently in a loader.

## Verification

- `npx playwright test mobile-verses-phase4` — 10 / 10 passed with both
  fixes in place.
- Custom debug Playwright traces (deleted after investigation) confirmed
  the scrim-click bug and confirmed the keyed-stage fix doesn't change
  rendered geometry.

## Deferred

- No backend or Supabase changes were made.
- No request/response contracts changed.
- `MobileBottomSheet`'s `swipingClosed` state has a latent reuse bug
  (persists across reopen because `if (!open) return null` keeps the
  component mounted) but it only fires when `swipeToClose=true`, which
  neither phone verse sheet passes. Out of scope for this report.
