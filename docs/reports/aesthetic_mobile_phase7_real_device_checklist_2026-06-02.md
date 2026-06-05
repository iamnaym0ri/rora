# Aesthetic Verse Mobile UI — Phase 7 Real-Device / Manual QA Checklist
**Date:** 2026-06-02
**Phase:** 7 — Final QA / parity / stability
**Owner:** human QA (Aesthetic Verse mobile UI testing pass)
**Executor (this build):** Claude Code (Opus 4.7) — automated coverage only

> **Phase 7 did not run on physical hardware.** Playwright runs the build under headless Chromium in a Linux container. The items below MUST be exercised on real devices before user testing. Mark each row as **Pass / Fail / Needs device** during the human pass.

---

## Test devices

| Device | Browser | Status |
|---|---|---|
| iPhone 15 (Safari, iOS 18) | Safari | Needs device |
| iPhone SE (3rd gen, Safari, iOS 18) | Safari | Needs device |
| Pixel 8 (Chrome) | Chrome | Needs device |
| Android tablet (≥ 600px) — regression: tablet path | Chrome | Needs device |
| Desktop Chrome (≥ 1024px) — regression: desktop path | Chrome | Needs device |
| Chrome mobile emulation (DevTools) at 360 / 390 / 430 | Chrome | Pass (automated equivalent — Phase 7 specs) |

---

## A. Entry + cold-load

| # | Check | Expected | Status |
|---|---|---|---|
| A1 | Tap Aesthetics verse from Main on phone | Phone shell mounts under runtime; Main shell unmounts; no Main dock visible | Needs device |
| A2 | Direct URL `/verse/aesthetics/feed` on a cold phone Safari | Feed loads; no JS error toast; Cormorant Garamond renders if webfont bundled | Needs device |
| A3 | Direct URL `/verse/aesthetics/feed/item?postId=…` on cold load | Post Focus full-screen route mounts; feed/item GET fires; back returns to Feed (history-back) | Needs device |
| A4 | Direct URL `/verse/aesthetics/compose` on cold load | Composer mounts; back/close returns to Feed | Needs device |
| A5 | Direct URL `/verse/aesthetics/activity` on cold load | Activity full-route mounts | Needs device |

## B. Five tab destinations

| # | Check | Expected | Status |
|---|---|---|---|
| B1 | Tap each of Feed / Explore / Compose / Messages / You | All five surfaces load; Compose opens full-screen route rather than a tab body | Needs device |
| B2 | History `back` after multiple tab switches | Returns to entry point in one or two back presses (not unwinding every tab) | Needs device |
| B3 | Bottom tabbar visible during scroll on Feed | Tabbar stays glass + fixed; never obscures last cards | Needs device |

## C. Keyboard + no-zoom

| # | Check | Expected | Status |
|---|---|---|---|
| C1 | Focus the Explore search input | Tabbar hides; input scrolls into view above keyboard; **no page-zoom** (input ≥ 16px) | Needs device |
| C2 | Focus the comments composer inside Post Focus | Composer pinned above keyboard; tabbar hidden; no scrollIntoView jank | Needs device |
| C3 | Focus the messages chat composer (DM detail) | Same as C2 | Needs device |
| C4 | Focus the post composer (Aesthetic Composer caption) | Caption stays visible; media toolbar stays above keyboard | Needs device |
| C5 | Focus any Settings input | No zoom; field visible above keyboard | Needs device |

## D. File pickers

| # | Check | Expected | Status |
|---|---|---|---|
| D1 | Composer "Add media" → native picker | iOS sheet (camera/library); Android intent works | Needs device |
| D2 | Messages attachment sheet → file picker | Native picker works; selected file uploads via multipart | Needs device |
| D3 | Settings profile-media upload | Picker → upload → live preview refreshes | Needs device |

## E. Safe-area + home-indicator

| # | Check | Expected | Status |
|---|---|---|---|
| E1 | Topbar respects iOS top safe-area on a notch device | Status bar background is glass; title does not collide with the notch | Needs device |
| E2 | Tabbar respects iOS bottom safe-area + home indicator | Bottom 20–34px reserved; home indicator never overlaps tab buttons | Needs device |
| E3 | Landscape rotation (v1: portrait-only is allowed per blueprint) | Either honored portrait-lock OR landscape stays usable without horizontal overflow | Needs device |

## F. Media + pinch-zoom

| # | Check | Expected | Status |
|---|---|---|---|
| F1 | Post Focus → tap media → immersive viewer | Viewer mounts; arrows + counter work | Needs device |
| F2 | Inside viewer: pinch-zoom photo | Photo zooms; app chrome does NOT zoom; viewer close ✕ still visible | Needs device |
| F3 | Outside viewer: pinch on any surface | **No zoom anywhere else** (`touch-action: manipulation` on runtime root) | Needs device |
| F4 | Broken media post still openable | Drawer + comments + actions still mount with broken-media slide | Needs device |

## G. Back gestures + hardware back

| # | Check | Expected | Status |
|---|---|---|---|
| G1 | iOS swipe-back from screen edge in PostFocus | Closes top sheet → viewer → route → Feed (one step per swipe) | Needs device |
| G2 | Android hardware back in DM detail | Closes sheet → detail → inbox | Needs device |
| G3 | Hardware back in Activity selection mode | Exits selection before unmounting Activity | Needs device |
| G4 | Hardware back during Composer upload | Either prompts (dirty) or completes safely; no orphan upload | Needs device |

## H. Reload on deep URL

| # | Check | Expected | Status |
|---|---|---|---|
| H1 | Reload while on Post Focus | Same post + media reloads; feed scroll restoration still works on back | Needs device |
| H2 | Reload while on Composer edit (`/compose?postId=…`) | Edit mode reseeds; existing media preserved | Needs device |
| H3 | Reload while on Activity | Activity inbox reloads; unread badge consistent with `/verses/activity/unread-count` | Needs device |

## I. Network resilience

| # | Check | Expected | Status |
|---|---|---|---|
| I1 | Toggle airplane mode on Feed | Surface degrades; error state appears; recovery on reconnect | Needs device |
| I2 | Slow 3G profile, open PostFocus | Loading state visible; broken-media fallback works; back still responsive | Needs device |
| I3 | Slow network, send a DM | Composer shows pending; failure surfaces retry; double-tap-send does NOT duplicate | Needs device |
| I4 | Slow network, Composer publish | Upload-failure UI surfaces per-file retry | Needs device |

## J. Long-content / media-heavy

| # | Check | Expected | Status |
|---|---|---|---|
| J1 | Feed with 40+ media items | Smooth scroll; no app freeze; memory stable | Needs device |
| J2 | Profile with many posts + boards | 3-col grid scrolls smoothly; no white-screen | Needs device |
| J3 | Messages with 100+ messages | Chat scroll virtualization holds; no jank | Needs device |
| J4 | Long captions / long bios / long usernames | Truncation graceful; no horizontal overflow | Needs device |

## K. Privacy / permission

| # | Check | Expected | Status |
|---|---|---|---|
| K1 | Open private profile (other user) | Locked panel; no posts/boards/saved fetched or rendered | Needs device |
| K2 | Pending follow request state | "Requested" shows in CTA; clicking does not re-request | Needs device |
| K3 | Board owner vs viewer | Edit/delete only for owner; viewer sees read-only board detail | Needs device |
| K4 | Activity follow-request Accept / Decline | Action only available to recipient | Needs device |
| K5 | Settings only writable for self | No way to render another user's settings panel | Needs device |

## L. Production polish

| # | Check | Expected | Status |
|---|---|---|---|
| L1 | No "Phase 1 / Phase 2 / … / Phase 6" labels visible anywhere | Confirmed | **Pass** (Phase 7 fix removed last leak) |
| L2 | No "Coming soon" labels visible | Confirmed | **Pass** (audit done) |
| L3 | Activity selection mode confirm + delete prompt | Visible + actionable | Needs device |
| L4 | Settings dirty discard prompt | Appears on back; preserves user input | Needs device |

## M. Regression sanity

| # | Check | Expected | Status |
|---|---|---|---|
| M1 | Tablet (≥600px) entry into Aesthetics | Tablet UI mounts (`body.is-aesthetic-tablet-ui`); phone shell does not | Needs device |
| M2 | Desktop entry | Desktop chrome mounts; phone shell does not | Needs device |
| M3 | Channel Hub phone runtime entry | Channel Hub recipe still mounts; phone Aesthetic CSS does not leak | Needs device |
| M4 | Main mobile entry | Unchanged | Needs device |

---

## Sign-off contract

Phase 7 cannot be certified as "device-tested" until every row above is marked **Pass** by a human running real hardware. The automated specs in this branch — `aesthetic-phone-phase{1..6}` and `aesthetic-phone-phase7-{blueprint-parity,route-backstack,keyboard-overflow,design-compliance,edge-states,production-risk}` — verify the build's contracts under headless Chromium. They do **not** substitute for: real WebKit (Safari) behavior, hardware-accelerated decode, OS-level back gesture, OS keyboard, OS file picker, OS clipboard, OS sharesheet, and physical sensors (orientation, safe-area). Those rows above carry the **Needs device** marker until the human pass completes.

When the human pass completes, append a `Sign-off — Real Device QA` section to the **Final QA Report** (`aesthetic_mobile_phase7_final_qa_report_2026-06-02.md`) with: device + iOS / Android version, browser version, test date, and the per-row outcome.
