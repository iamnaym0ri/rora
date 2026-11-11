# Desktop refinements, Aesthetic design recovery audit, and Create Verse status

Date: 10 November 2026 (America/Los_Angeles). Production configuration observation: 11 November 2026, 02:41 UTC.

## Completed desktop changes

Implemented in `rora-frontend/src/desktop/desktop.css`, behind the existing desktop gate:

- Main profile Verse posts: 24px between stat buttons and 9px between each icon and its value.
- Profile, hub and library stat values: medium weight 500, with slightly stronger opacity, preserving their small size.
- Liked hearts and their values: scarlet `#ff2400`, preserving the existing optimistic interaction and animation.
- Verse Library: filter and Create a Verse controls restored to the left.

The development server responds on port 5173. The owner's viewing address remains `http://100.70.158.44:5173/` through the Windows forwarding arrangement. The local endpoint was checked; that Windows-side network hop was not separately tested from this environment.

Only desktop CSS, desktop browser tests and this report were edited for this request. Earlier local development and desktop UI work remains present and uncommitted. No backend source, phone/tablet component, production setting, dependency, archive ref or deployment was changed. No commit or push was performed.

## Aesthetic redesign: preserved, absent from the accepted baseline

The saved redesign exists on:

- `server/c7-website-r7-aesthetic` at `deddcfb937bbd2327cf7d319259a76a187b6f057`.
- `archive/2026-11-10/server/c7-website-r7-aesthetic`, pointing to that same commit.
- Its review/design twin, `fable/aesthetic-desktop-tablet-parity`, at `cc24e57f671b02949b4aa8d5cb8610b221ad68ee`.

It was not deleted during consolidation. The design branch is not an ancestor of current `main` (`99026d7c267741b6619152052254996a05a04502`). The accepted baseline has no `src/verses/aestheticLarge/` files; the saved branch contains its four implementation files, including a 5,097-line stylesheet. Its original `server-website-alignment.json` records the build with combined release binding and release approval still pending. `PHONE-FREEZE.md` also identifies this design as an unshipped reference.

Current `verseNav.jsx` enters `AestheticPhoneShell` only for the phone layout and retains the older large-screen renderer. There is no current large-screen feature switch that can simply enable the archived implementation.

The saved version also changes five shared components: `verseNav.jsx`, `navBarBlock.jsx`, `aestheticFeedBlock.jsx`, `AestheticProfile.jsx`, and `exploreBlock.jsx`. Comparing it with today's baseline shows intervening access, loading, service-error and native-navigation changes. Replacing those files wholesale would restore older behavior. The saved design also intentionally covers tablets, which are now frozen.

**Disposition:** no branch switch or stale merge. This is missing integration into the accepted baseline, rather than evidence of cleanup deleting the design.

Options:

1. **Recommended:** port the saved desktop presentation into `src/desktop/`, keeping current shared behavior and the phone/tablet gate. Recover the prior layout page by page and run both freeze checks. This reuses the work while avoiding the obsolete shared implementation.
2. Rebuild desktop presentation from the current phone design, using the saved branch as a visual reference. This allows a fresh desktop adaptation but reuses less of the previous implementation.

## Create Verse: enabled entry point; live completion remains unverified

Verified from source and desktop browser tests:

- The library's Create a Verse button is enabled and mounts the existing `VerseGenerateFlow`.
- General creation is not hidden behind an off switch. The separate outreach capability controls the operator outreach workflow only.
- The form validates inputs, checks the address, defaults to invite-only and submits to `POST /verses/generate`.
- Synthetic successful creation displays the assembled result, starting blocks and enabled Enter Verse button; closing restores focus to Create a Verse.
- Synthetic service unavailability displays the intended error, retains the description and permits retry.
- The backend route exists, is authenticated and performs its own validation. This was read only.

Verified by read-only Railway configuration and live health observation:

- The required `OPENAI_API_KEY` is non-empty. No credential values were printed or saved.
- The API still reports release `c1e0562f607591bb36cc0bd63363f01a8894f86e`.

**Not verified:** a new authenticated creation against production, live provider availability, or the active database routing revision. A credential being present does not establish that a paid generation succeeds. All browser creation requests were intercepted with synthetic responses; no real Verse was created and no AI request was made.

The production database is reached through a Railway-private gateway, which does not resolve locally. A read-only attempt to inspect runtime state with Railway SSH could not connect because this machine has no registered Railway SSH key. No key was registered and no environment/network setting was changed.

The configuration audit's `routes` are explicitly **bootstrap-only**, not measured effective routes. Their Anthropic fallback is refused by the current Translation provider boundary; the active database policy can supersede it. Without that policy read, neither a production routing failure nor successful production readiness can be concluded. A runtime policy read and an authenticated assembly proof would close this verification gap.

### Existing issue found; left unchanged

`rora-frontend/src/pages/VerseGenerateFlow.jsx:235` treats every failed address-resolution request as "Available", including an outage or authentication error. Only a genuine not-found response establishes availability. This is a source audit finding, not a claim of a reproduced production outage. The backend rechecks the address during creation.

The issue is in the shared, frozen creator. This task requested a status check and desktop presentation refinements, so it is documented rather than silently changed across phone/tablet surfaces. As a result, Create Verse should not be described as fully verified or issue-free.

## Verification

- Browser suite: ten cases passed on the initial run; the new creation-success case initially used the wrong accessibility selector (`button` instead of the existing `radio`). Correcting the test selector produced a passing focused rerun. All eleven cases now have passing verification; no product change was needed for that test failure.
- Browser assertions cover the scarlet color, medium count weight, profile spacing and left toolbar alignment, plus the previous desktop comments/sharing/layout and phone/tablet isolation behavior.
- Creation browser coverage uses synthetic API responses only.
- Screenshot review: library controls, profile scarlet stats and assembled-result screen.
- Focused ESLint: PASS for `src/desktop`, `src/App.jsx` and `src/main/MainContent.jsx`.
- `git diff --check`: PASS.
- `phone:freeze-check`: PASS. App: 152 byte-identical files (`cacdad7a943aa6d5`); web-phone/tablet reference: 192 byte-identical files (`ee650808577419f7`); native shells and locked dependencies unchanged.
- `phone:freeze-gate`: PASS. Three desktop output files; none requested at phone/tablet sizes, loaded at desktop size. The production website build completed as part of the gate.
- Final local refs: `HEAD` remains `99026d7c267741b6619152052254996a05a04502`; `origin/prod-pin` remains `c1e0562f607591bb36cc0bd63363f01a8894f86e`.

## Evidence

Directory: `/home/iamnaym0ri/rora-maintenance/2026-11-10-desktop-refinements/`

- `browser-tests.log`, `creator-recheck.log`, `lint.log`, `freeze-check.log`, `freeze-gate.log`.
- `profile-scarlet-stats-1440.png`, `hub-scarlet-stats-1440.png`, `library-1440.png`, `library-1920.png`.
- `create-verse-form-1440.png`, `create-verse-result-1440.png` (synthetic fixtures).
- `aesthetic-branch-audit.json`, `aesthetic-original-release-status.json`.
- `creator-production-status.json`: sanitized credential-presence and bootstrap-only configuration results, with scope limitations recorded in the JSON.
- `creator-runtime-status.log`: unavailable Railway SSH access, not a production application error.
- `read-creator-status.mjs`, `read-creator-runtime.py`: read-only inspection scripts. No secret values are written into either script.
