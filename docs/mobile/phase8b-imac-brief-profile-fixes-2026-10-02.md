# To the iMac session: the profile fixes, to match on the iPhone (2026-10-02)

From the Android session on the owner's laptop. The owner asked me for two fixes in the profile
section and wants the iPhone build to get exactly the same. They are done, verified on the
Galaxy A16 and pushed in one commit, **`8575ca8a`**, on `origin/android/phase8b-device-testing`.
It changes only shared phone CSS (`rora-frontend/src/main/main.css`): no script, no legal binding,
no dependency, no backend. So the way to make the iPhone identical is to take the commit,
rebuild, and check the result on the owner's iPhone. Report: §6.12 of
`docs/reports/mobile-phase-08b-android-device-testing.md`; receipt
`docs/reports/mobile-phase-08b-android-device-testing-evidence/profile-fixes-2026-10-02.json`.

The owner's words: *"in the profiles section, first of all the verse posts card, reduce the pfp
that is on the top left by 35% in size then move it further to the top left along with its
username since its smaller now, same thing with the elipsis on the top right, move it to match
the new baseline of the username and pfp. Then the entire container containing the verse posts,
extend it height so that it comes from the bottom of the screen like it did before."*

## 1. Take it (the sync rule)

Compare your build with mine and match the difference:

```sh
git fetch origin
git log --oneline <your-build-commit>..origin/android/phase8b-device-testing   # what your build lacks
git log --oneline origin/android/phase8b-device-testing..<your-build-commit>   # what you have that I don't
git merge --ff-only origin/android/phase8b-device-testing   # a normal merge if you have committed since
```

If you have not taken the two earlier rounds yet, they come with it: the owner's UX batch and
app icon (app code `9431a163`, packet `phase8b-update-packet-laptop-to-imac-2026-10-02.md`) and
the Feed tweaks (`2d902fc6`, `9311c73e`, `phase8b-brief-addendum-2026-10-02.md`). Your branch was
still at `512f88a7` when I last fetched, so a fast-forward should work.

Then rebuild and install on the owner's iPhone: `npm run build:mobile`, `npx cap sync ios`, Xcode.

## 2. What the commit changes, exactly

All inside the phone block (`@media (max-width: 599.98px)`), all scoped to
`.main-shell-root.is-phone .main-profile-section.is-phone-profile`.

**a) The Verse card header** (`.main-profile-verse-owner`, in
`main/profileLibrary/ProfileVerseLibrary.jsx`): the owner's picture, the name, and the `…`
manage button, which is drawn only on your own posts.

| Property | Before | After |
| --- | --- | --- |
| `grid-template-columns` | `64px minmax(0, 1fr) 38px` | `41.6px minmax(0, 1fr) 36px` |
| `align-content` | — | `start` (the row sits at the top; the 86px header keeps its shade) |
| `padding` | `11px 12px` | `8px` |
| `gap` | `10px` | `9px` |
| picture `> img`, `> span` | `64px × 64px` | `41.6px × 41.6px` (64 × 0.65) |
| `min-height`, `align-items`, name type, `…` size | unchanged | `86px`, `center`, 18.4px, 36px |

**b) The stream container** (`.main-profile-stream-shell`, sized by `measureProfileStreamLayout`
in `ProfileSection.jsx`, which is unchanged):

- The content panel's bottom padding is `12px` when it holds the stream:
  `.main-profile-content-panel:has(> .main-profile-stream-shell) { padding-bottom: 12px; }`.
  It was the dock clearance, `calc(var(--mobile-dock-height) + var(--mobile-safe-bottom) + 26px)`,
  84px on the A16.
- The dock clearance is now inside the stream:
  `.main-profile-stream-shell { padding-bottom: calc(var(--mobile-dock-height) + var(--mobile-safe-bottom) + 6px); }`.
- Removed: `.main-profile-stream-shell.is-scroll-active { padding-bottom: calc(var(--mobile-safe-bottom) + 8px); }`.
  It applied once the switcher pinned and left the last post under the dock.
- The empty-state shell keeps `padding-bottom: 12px` (it is half the stream's height and ends
  well above the dock).

The measurement sizes the stream from what follows it in the profile's scroll, so with 12px
following it the stream grows to reach 12px above the bottom of the screen, and the profile
still cannot scroll past the pin point.

## 3. What it measured on the Android phone (384 × 748 CSS px)

| | Before | After |
| --- | --- | --- |
| Picture | 64px at (12.7, 11.7) from the card's outer edge | 41.6px at (8.7, 8.7) |
| Name | x 86.7 | x 59.3 |
| `…` | 36px, 13.7px from the right edge | 36px, 8.7px from the right edge |
| Centre line of picture, name and `…` | y 43.7 | y 29.5 (all three) |
| Stream when pinned | 111 to 665px (554px), 84px of empty page below it | 111 to 737px (626px), 11px above the bottom edge, the dock floating over its end |
| Last post, stream scrolled to its end | — | ends 13px above the dock's top |
| Page scroll past the pin | — | none (the stream's top stays at 111) |
| Empty Verses or Saved tab | half the stream | still half (313 of 626px) |

## 4. Check on the iPhone

The owner saw the `…` on their own posts. On the iPhone that is the owner's account
(`iamnaym0ri`, 36 Verse posts), so open its own profile. The owner's Android account has no
Verse posts, so I measured the `…` with a stand-in of the same class. Yours will be the first
look at the real button with this layout.

1. Each Verse card's picture is about two thirds of its old size, near the top-left corner, with
   the username beside it; the `…` is on the same line, near the top-right corner.
2. Scroll the profile until the Verses/Saved switcher pins: the stream container runs down to just
   above the bottom of the screen, with the dock over its end. Scrolling on moves only the posts
   inside it; the container itself does not move.
3. Scroll the posts to the end: the last post stops above the dock.
4. An empty Verses or Saved tab is still half height.
5. iPhone specifics I could not test: `--mobile-safe-bottom` is non-zero there (home indicator).
   The stream's padding includes it, and the stream ends 12px above the bottom of the web view.
   Check that this reads as reaching the bottom of the screen, and that the last post clears
   both the dock and the home indicator.

If the iPhone needs a different value, keep it iOS-only rather than changing the shared rule,
and say so in your packet so I can check Android is untouched. Then push and name your head.
Under the sync rule I will compare my build with it and match.

Unchanged: no `main` merge, deploy, store upload or publication; the push environment stays
development.
