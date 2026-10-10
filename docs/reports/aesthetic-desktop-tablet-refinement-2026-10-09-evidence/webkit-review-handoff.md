# WebKit review handoff — Aesthetic desktop/tablet refinement (corrected source)

Prepared 2026-10-10. WebKit could not launch in the executor's sandbox (WSL2 without `libmanette`, `libenchant`, `libhyphen`, `libsecret`, `libwoff2dec`, `libGLESv2`, `libx264`, and no privilege to install them; issues ledger L-21). Nothing below has been run in WebKit yet. This file tells a reviewer on a machine where WebKit runs how to produce the same evidence the report gives for Chromium and Firefox, against the exact corrected source.

## What is under review

| Identity | Value |
|---|---|
| Branch | `fable/aesthetic-desktop-tablet-parity` |
| Source commit (last commit that changes anything outside `docs/`) | `1c37a9ed053d366d28723897a6038185245cf548` |
| Frontend tree at that commit | `17418ef8dfb86495a2dc2fb25cdf1c84068dba7f` |
| Base for the phone comparison (untouched R2) | `1605270d40847ee95a9d9c869b7c0fa3496cd683` (frontend tree `21f1ab9f43597c8418f3456e8425e307145f4cd1`) |

Every later commit on the branch changes only `docs/`, so any later head has the same frontend tree. Check it with `git rev-parse HEAD:rora-frontend`.

## Prerequisites

- macOS, or Linux with Playwright WebKit's system libraries (`npx playwright install-deps webkit` needs root).
- Node 24 (the executor used 24.14.1) and the repository's Playwright 1.58.2 (`@playwright/test` in `rora-frontend/package.json`).
- No backend, database, credentials or phone. Every spec mocks the API (`tests/visual/aestheticLargeScreenMock.ts` over the Phase 7 phone mock) and the one live input, the predefined Aesthetic Verse payload, is checked in as `tests/visual/aesthetic-large-screen.fixture.json`.
- Free ports 4195 and 4196. Run nothing else against the same `node_modules/.vite` cache. Two Vite servers on one root stall pages at "Loading" (L-26).

## Steps

```bash
git fetch origin
git worktree add --detach ../rora-aesthetic-review 1c37a9ed053d366d28723897a6038185245cf548   # or any later docs-only head; check the frontend tree
git worktree add --detach ../rora-aesthetic-r2 1605270d40847ee95a9d9c869b7c0fa3496cd683
(cd ../rora-aesthetic-review/rora-frontend && npm ci && npx playwright install webkit)
(cd ../rora-aesthetic-r2/rora-frontend && npm ci)
../rora-aesthetic-review/rora-frontend/scripts/aestheticWebkitReview.sh \
  ../rora-aesthetic-review ../rora-aesthetic-r2 /tmp/aesthetic-webkit-review
```

The script:

1. Records the identities it ran against in `identity.txt`, and refuses to run if the R2 worktree is not at `1605270d`.
2. Copies the harness into the R2 worktree, untracked: the large-screen mock and fixture, the two phone protection specs and the capture matrix, plus the harness config moved to port 4196. R2's source is not modified.
3. Starts one Vite dev server per worktree, on 4195 (branch) and 4196 (R2).
4. Runs in WebKit:
   - `aesthetic-desktop-tablet-parity.spec.ts` on the branch (focused checks);
   - `aesthetic-phone-guard-protection.spec.ts` on both trees (phones held in landscape at 667×375, 800×360, 844×390, 915×412 and 932×430; portrait↔landscape rotations in both directions; page-zoom outcomes and phone user agents; portrait DOM snapshots);
   - `aesthetic-phone-guard-capture.spec.ts` on both trees (60 portrait phone states plus the 844×390 landscape set);
   - `aesthetic-large-screen-capture.spec.ts` on the branch (desktop and tablet surfaces, for review by eye).
5. Compares the trees with `scripts/aestheticProtectionDiff.mjs`, which checks pixels, DOM, markers and stylesheet reach, and with `scripts/aestheticCaptureDiff.mjs`, which checks pixels for the phone guard.

## What a pass looks like

| Output | Expected |
|---|---|
| `parity-webkit.log` | Every test passes. "a tablet keeps the presentation when the keyboard shortens its viewport" may report skipped if WebKit does not emulate `screen` (the test says so in its skip reason). |
| `protect-diff/summary.md` | Every row PRESERVED: identical pixels, identical DOM, no `data-aesthetic-large` on the runtime root or `<body>`, zero elements matched by `verse-aesthetic-large.css`, and the same step notes on both trees. The zoom rows that need a `screen` override exist only if WebKit honours it. |
| `guard-diff/summary.json` | Every phone pair, landscape included, has 0 differing pixels. The landscape profile pair has no image on either side, because R2's tablet branch crashes on the phone-landscape profile and that path is preserved (ledger L-01). |
| `captures/branch/webkit/*.png` | Desktop and tablet surfaces in the phone's design language. Review them by eye against the Chromium pairs in `…-evidence/captures/`. Font rasterisation differs between engines; layout, hierarchy, colour roles and focus rings should not. |

Any PRESERVED row that turns into DIFFERS in WebKit is a protected-boundary failure. Send `protect-diff/` and the two logs to the coordinator rather than relabelling it.

## What to look at by eye in WebKit

These are the surfaces most likely to differ between engines:

- **Glass chrome.** Check the `backdrop-filter: blur(18px) saturate(140%)` on the topbar, the dock and the composer.
- **Container queries.** Check the post-focus stage (`@container (min-width: 620px)` and `(min-width: 1000px)`).
- **Masonry ratios.** Check the feed at 1280, 1440 and 1920 wide.
- **Tablet dock.** Check the dock at 768×1024 and 1180×820, including Arrow/Home/End roving with a hardware keyboard.
- **Discovery drawer on the tablet.** It should be a labelled dialog that takes focus and traps Tab. Escape should close it and return focus to the discovery button.
- **Hide menu on the tablet.** A long press should open a labelled menu. Escape or a tap outside should close it, and the outside tap must not open a post.

## Not covered by this handoff

- **A physical iPad.** Emulation is not a device; portrait, landscape, split view and the on-screen keyboard still need a real iPad. The landscape-keyboard case is modelled only by a `screen` override, in browsers that honour it.
- **The phones.** No phone build is involved. Do not operate the C7 phones for this review.
- **Safari's own page zoom.** WebKit in Playwright has no page-zoom control. The zoom rows model the CSS-pixel outcome instead.
