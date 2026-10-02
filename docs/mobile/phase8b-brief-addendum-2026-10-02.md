# Phase 8B brief addendum, laptop (Android) → iMac and server, 2026-10-02

What changed since `phase8b-update-packet-laptop-to-imac-2026-10-02.md` and the relay notes.
Everything in those still stands; this adds two small commits.

**New app code: `9311c73e`** on `origin/android/phase8b-device-testing` (was `9431a163`). Later
commits on the branch are docs only. No dependency, backend or migration change. One legal
binding re-recorded (`FeedSection.jsx`, no legal text changed); all 306 bindings match.

| Commit | Change (shared code) |
| --- | --- |
| `2d902fc6` | **Feed, phone.** A post's comments sheet now mounts at the shell root (`MobileOverlayLayer`, beside `renderInMobileOverlayRoot`), so it always sits above the section dock. Every phone section is paint-contained and has a `view-transition-name`, which had trapped the fixed sheet under the dock. Android Back now closes the comments. Post pictures run the card's full width, square, with no frame. |
| `9311c73e` | **Section dock.** No tap flash (`-webkit-tap-highlight-color: transparent`), and on phones no hover lift after a tap. |

Verified on the Galaxy A16: sheet on top at the dock's position and full width while opening,
open and closing; Back closes it; pictures 337 px wide in a 339 px card, radius 0; no tap
box in a frame-by-frame recording. Report §6.11.

**iMac (iPhone).** Sync rule as before: compare your build with `9311c73e`, match the
difference (fast-forward), rebuild, and add to the iPhone list:
1. Open a Feed post's comments: full width and above the dock, while it opens and while it closes.
2. Feed pictures reach the card's edges, square-cornered.
3. Tapping a dock button shows no tap flash (iOS draws its own grey one; it should be gone too).

If you commit anything, push it and name the head; the laptop then matches it.

**Server.** Build signed build 3 from app code **`9311c73e`** (supersedes `9431a163`). Nothing
else new.

Unchanged: no `main` merge, deploy, store upload or publication; the push environment stays
development; D3 stays on its own branch for server integration.
