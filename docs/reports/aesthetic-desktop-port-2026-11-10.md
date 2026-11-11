# Aesthetic desktop design port

Date: 10 November 2026 (America/Los_Angeles).

## Outcome and scope

Restored the saved Aesthetic desktop presentation from `archive/2026-11-10/server/c7-website-r7-aesthetic` (`deddcfb937bbd2327cf7d319259a76a187b6f057`) over current `main` (`99026d7c267741b6619152052254996a05a04502`). The old branch was not merged or checked out.

The owner permitted tablet changes but required the phone designs and interactions to remain completely frozen. This implementation stays within the existing desktop boundary; tablets also retain their previous presentation. Phone apps, phone web, native shells, dependencies, production configuration and the backend remain unchanged. There was no deployment, installation, commit or push.

The local frontend remains on port 5173. Owner preview: `http://100.70.158.44:5173/verse/aesthetics/feed`. Local HTTP availability was checked; the Windows forwarding hop is the owner's existing arrangement.

## Implementation

All presentation code lives in `rora-frontend/src/desktop/aesthetic/`:

- `aesthetic-desktop.css`: the archived desktop stylesheet, with tablet-only rules omitted and every selector additionally requiring `:root[data-rora-desktop]`. Restores the palette, typography, materials, borders, navigation, feed, discovery rail, room list, tracker, overlays, composer, post focus, Explore, profile, chat and settings treatments.
- `AestheticNavbar.jsx`: current navbar implementation with the archived Aesthetic eyebrow/section-title hierarchy and 40px avatar presentation. Current navigation, search, activity and settings logic retained.
- `AestheticFeed.jsx`: current feed implementation with the archived “For you”/filtered heading, “Find a vibe” action and labelled controls. Current feed data, suppression, filtering and action contracts retained.
- `AestheticExplore.jsx`: current Explore implementation with the restored Explore heading. Current post counts and request/intent behavior retained.
- `AestheticBlock.jsx`: desktop presentation selector and runtime style scope. Scope ownership is reference-counted and removed on unmount; the wrapper adds no layout box.

The only additional shared entry seam is in `src/Verse.jsx`. It lazily selects these three presentation variants for predefined Aesthetic blocks on a desktop viewport. The shared components themselves, `verseNav.jsx`, `AestheticProfile.jsx`, and the legally sealed release files are unchanged. The prior archived media-normalization workaround was not transplanted: today's profile implementation already includes newer media handling and safety behavior.

The entry seam preserves the provider's canonical Verse ID when forwarding props. It recognizes the actual predefined entry format through its subaccount type; it does not require the optional `key`/`slug` aliases that existed in the old test fixture. Self-Verse blocks remain excluded.

Because the phone-facing implementations are frozen, the three desktop variants are copies of today's implementations with presentation-only differences. This avoids reverting four weeks of shared fixes. Future changes to their behavior should be reviewed against the current shared counterparts. `presentation-only.patch` in the evidence folder removes import-path/header noise to show the 184-line presentation delta.

## Phone protection

1. `VITE_MOBILE_BUNDLED === '1'` erases the desktop import, viewport subscription and selection branches from the app build.
2. `VITE_RORA_DESKTOP === '0'` erases the same branches from the frozen web-phone/tablet reference build.
3. Runtime loading requires neither the phone query nor `MAIN_TABLET_MEDIA_QUERY` to match.
4. Additional conservative checks exclude iPhone/iPod user agents, Android Mobile user agents, and touch devices with a screen short side below 600px, including phones requesting a wide desktop site.
5. Styles require both the live desktop root attribute and the Aesthetic runtime marker. Shrinking a desktop window removes the attributes/presentation; leaving Aesthetic removes its runtime marker.

No freeze reference was recorded or altered.

## Verification

- Dedicated browser suite: **14 cases passed** after the final product changes. Covers stylesheet scoping; Feed/Explore at 1280, 1440 and 1920px; composer Escape and focus return; tracker, profile and post focus; messages/settings navigation; production-shaped entry; resize cleanup; tablet exclusion; wide-phone exclusion; and exact phone image comparisons.
- Four matched before/after phone captures: **identical PNG bytes**, hence zero changed pixels for the captured feed view. iPhone 390×844 and 844×390; Android 412×915 and 915×412, using mobile user agents and touch. Before captures were taken before mounting the port; they were not replaced after enabling it. These are Chromium device emulations, not new physical phone installations.
- No desktop file request on the tested portrait/landscape phone contexts or touch tablet. No Aesthetic desktop file request for the wide-phone case.
- The settings capture was additionally strengthened to wait for enabled controls after supplying the current account identity and held-text response contracts in the synthetic fixture; its focused recheck passed (1/1), with the normal settings view captured.
- Focused ESLint: exit 0, no errors. Five navbar hook-dependency warnings are inherited from the unchanged shared navbar; a separate lint of that source confirms the same five warnings.
- `git diff --check`: PASS.
- Final `phone:freeze-check`: **PASS**. App: 152 byte-identical files (`cacdad7a943aa6d5`); web-phone/tablet reference: 192 byte-identical files (`ee650808577419f7`). Native shells and locked dependencies unchanged.
- Final `phone:freeze-gate`: **PASS**. Five desktop output files; none requested at phone/tablet sizes, with desktop code loaded at desktop size. The production website build completed as part of this check.
- Compared the shared navbar/feed/Explore/profile files, `verseNav.jsx`, `phone-freeze.json` and `shared/legal/release.json` directly with HEAD: all unchanged. `HEAD` stays at `99026d7c2`; `origin/prod-pin` stays at `c1e0562f6`.

Browser API reads and writes use synthetic fixtures; no production user content was changed by verification. Source-level inspection of the backend entry projection was read-only. The report makes no new claim about live Create Verse generation; that earlier audit is separate.

## Evidence

Directory: `/home/iamnaym0ri/rora-maintenance/2026-11-10-aesthetic-port/`

- `phone-before.log`, `browser-tests.log`, `settings-recheck.log`.
- `freeze-check.log`, `freeze-gate.log`, `lint.log`, `lint-shared-navbar-reference.log`.
- `phone-pixel-comparison.json`: matching SHA-256 hashes for all four capture pairs.
- `iphone-portrait-before.png`, `iphone-portrait-after.png`, and the corresponding iPhone landscape and Android portrait/landscape pairs.
- `desktop-1280-feed.png`, `desktop-1440-feed.png`, `desktop-1920-feed.png`, corresponding Explore screenshots, and composer/tracker/profile/post-focus/messages/settings captures.
- `source-provenance.json`, `presentation-only.patch`: exact source references, hashes and presentation-only differences.
- `final-verification.json`: consolidated final checks.

Tests: `rora-frontend/tests/aesthetic-desktop.config.ts`, `tests/visual/aesthetic-desktop-port.spec.ts`, with the archived large-screen fixture/mock adapted only for current test contracts.
