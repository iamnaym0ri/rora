# Rora Main tutorial layer

Date: 2026-09-18 · Scope: Rora Main (`rora-frontend/src/main/**`) and one new
backend endpoint pair (`backend-logic/roraArch`). Verse runtimes are untouched.
Status: **implemented and verified locally; committed on main.** Not pushed, not deployed.

## What was asked

A first-run tutorial for Rora Main: it starts by itself for new people, can be
skipped at any moment, walks section by section through what Rora is — starting
at the heart (what a Verse is) and building to how the Feed, Profile,
subaccounts, Overview and Messages connect back to Verses — and ends by handing
over a task list (make a Verse, add a friend, invite someone, …). It begins in
the Verse Hub, which becomes the page Rora opens on, instead of the feed.

## What existed before

No platform-level tutorial. `grep` for tutorial / onboarding / coachmark / tour
across frontend, backend and SQL found only **per-Verse owner "first-run"
checklists** inside individual recipes (Channel Hub, Reader, Showcase, Atlas,
Discovery Loop, `ownerSetupBlock`). Those teach an owner to set up one Verse;
nothing explained Rora itself.

## Implemented

### 1. Rora opens in the Verse Hub

`/app` (every sign-in, sign-up and OAuth landing), the `/main` index and the
catch-all now redirect to `/main/verses`. The path lives in one constant,
`src/main/utils/mainHome.js` (`MAIN_HOME_PATH`), which also replaces the
hard-coded `/main/feed` "go home" fallbacks in `MainContext` (return from a
profile with no origin), `OwnProfileRedirect`, `InviteAcceptPage` and
`ShareLandingPage`. The Feed is still one tap away in the dock.

### 2. The story (`src/main/tutorial/tutorialStory.js`)

Declarative data: 13 steps in four chapters, written in the approved landing
voice (`rora-landing`: "Find it. Make it. Make yourself at home."; content from
a joined Verse reaches Main *by itself*; one account, a profile for each place).

| # | Step | Where | What it points at |
|---|------|-------|-------------------|
| – | Welcome — "Find your people. Make yourself at home." | Verse Hub | centred card: *Show me around* / *Skip, I'll explore on my own* |
| 1 | Everything on Rora happens in a Verse | Verse Hub | diagram: Showcase Wall · Reader · Room Network |
| 2 | Places, instead of one crowded room (why Rora) | Verse Hub | diagram: one crowded room → places of your own |
| 3 | This is your Verse Hub | Verse Hub | the dock's star ("the star brings you back") |
| 4 | The Verses you are part of (owner vs member) | Verse Hub | joined carousel / phone list |
| 5 | Find new places in the Library | Verse Hub | *Browse Library* / phone *Library* tab |
| 6 | Or make a place of your own (access settings) | Verse Hub | *Create a Verse* / phone *Create* tab |
| 7 | One you, a profile for each place (subaccounts) | Verse Hub | diagram: one account → three Verse profiles |
| 8 | Your Feed brings your Verses to you | Feed | the Joined Verse Feed column |
| 9 | Your Profile is you, across all of Rora | own Profile | the *Subaccounts · Verses · Verse posts* row |
| 10 | Overview: every version of you, at a glance | Overview | the orbit cockpit / phone subaccount stage |
| 11 | Messages keeps your people close (DMs + Look Into) | Messages | the conversation rail |
| 12 | That's Rora → *Show my first steps* | Verse Hub | diagram: Feed/Profile/Overview/Messages orbiting "Your Verses" |

Every claim was checked against the running product: the recipe names are the
`userFacingName`s in `builderPresentationCatalog.cjs`; "subaccount" is spelled
as Profile and Overview spell it; the phone tab is "Library"; "Look Into"
groups the channel, work-discussion and in-Verse threads of joined Verses.

### 3. The first steps (`tutorialTasks.js`, `TutorialChecklist.jsx`)

Join a Verse · Make your own Verse · Add a friend · Invite someone to a Verse
(blocked, with an explanation, until you have a Verse) · Make your profile yours.

**Done-state is observed by the server, never recorded by a click.** Each row
ticks itself when the real thing exists, wherever it happened (see §5). The
list shows after the tour ends (finished *or* skipped), collapses into a pill
("First steps 2/5") bottom-left on desktop/tablet and above the dock on phones
(where it opens as the shared `MobileBottomSheet`), and can be hidden. Buttons:

| Task | Button does |
|------|-------------|
| Join a Verse | opens the Verse Library |
| Make your own Verse | opens Verse Studio (`VerseGenerateFlow`) from any section, via `location.state.openVerseCreator`, consumed once and stripped from history |
| Add a friend | a one-step *hint* spotlights the people search, then focuses it (phone: opens the search sheet) |
| Invite someone | a hint spotlights Overview's **Invite** control (the only invite surface reachable from Main) |
| Make your profile yours | a hint spotlights *Edit profile* (desktop: the profile ⋮ menu) |

### 4. The layer (`TutorialHost.jsx`, `TutorialLayer.jsx`, `useTutorialTarget.js`, `tutorial.css`)

- **Spotlight** = one element whose enormous box-shadow is the dim; moving it
  moves the light (geometry transitions give the glide). A pink ring from the
  Verse Hub star marks the target. Clicks outside the card are swallowed.
- **Anchors are a contract**: sections carry `data-tutorial-anchor="…"`; a step
  lists names most-specific first. Later names wait 700 ms longer each (a dock
  button is always on screen and would otherwise beat a section still fading
  in), a tracked fallback upgrades itself when the preferred anchor appears,
  and a step whose anchors never render becomes a centred card after 3.2 s
  rather than stalling — while still looking (slowly, up to 15 s), so a
  section whose data lands late gets its spotlight anyway.
- **Placement**: beside the target (below → above → right → left), over its
  lower part when it is too big; on phones the card docks full-width to the
  edge away from the target (CSS docks it, so `env(safe-area-inset-*)` applies).
- **Root zoom**: rects go through `toLayoutRect`/`readLayoutViewport`, so the
  spotlight lines up on >1920×1080 displays.
- **State lives outside React** (`tutorialStore.js`): `MainShell` is mounted by
  three route elements and remounts between `/main/*` and `/profile/:username`;
  component state would have restarted the tour at the Profile step.
- **History**: the tour's own section changes *replace* the history entry, so
  Back after the finale does not replay the tour's route. Hints push normally.
- **Keyboard / a11y**: `role="dialog"` + `aria-modal`, focus trap, Esc skips,
  → / ← step, Enter continues, a polite live region announces "Step n of 12".
  Keyboard users land on the primary button; pointer users get the dialog
  focused (no focus ring hopping between buttons). `prefers-reduced-motion`
  removes glides and pulses.
- **Theme**: surfaces/text/lines use the `--rora-*` tokens (light and dark,
  including the wallpaper "glass canvas" rule); the scrim stays dark in both
  themes like every Rora modal scrim. Every rule is scoped under its root class
  because `main.css` resets `.main-shell-root p/h2/button` at (0,1,1).
- **Replay**: *Take the tour* in the phone ⋮ menu, the desktop support rail and
  the tablet action pills; *Replay the tour* in the checklist.

### 5. Backend (`GET/PATCH /rora/main/onboarding`)

- `roraArch/contracts/onboarding.js` — pure decisions (no DB), 31 contract checks.
- `roraArch/services/onboardingService.js` — facts + persistence.
- `roraArch/schemas/onboardingSchema.js` — strict zod body.
- Routes in `mainController.js` (`requireAuth`; PATCH rate-limited 60/min and validated).

**Storage**: `rora_main_settings.settings.onboarding.tutorial`, declared
`serviceOwned` in `mainSettingsSchema.js` — no table, no migration, and a plain
`PATCH /rora/main/settings` cannot rewind it (it answers 400). Writes use the
same optimistic save as the Settings page (`save_main_settings_choices_v1`,
40001 on a stale read) with up to three re-read-and-reapply attempts.

**Lifecycle by run-tagged actions**, not a status field: `start · step · skip ·
complete · dismiss-checklist · restore-checklist`, each tagged with the id of
the tour run it belongs to. A step from an old tab is ignored; `completed` is
never downgraded to `skipped`; a new run needs an explicit `start`.

**Who sees it by itself**: accounts created on or after **2026-09-18** whose
tour is unanswered, plus anyone with a tour left part-way (offered as "Welcome
back — continue the tour?"). Existing accounts are never ambushed; they can
take the tour from the menu. `RORA_TUTORIAL_AUTO_START_SINCE` moves the date
(e.g. set it to 2020-01-01 on a staging box to show it to everyone). It opens
only on a Main section route — someone arriving on an invite, a profile link or
a Verse preview finishes that first — and always starts in the Verse Hub. An
unknown answer (error, empty body) never opens it.

**Task reads only when they can be shown.** The ten fact reads run for a tour
about to open or resume, or a finished tour whose list is still up; everyone
else (most existing accounts) costs two reads per visit. A client showing the
list asks explicitly with `?include=tasks` — which also covers the moment right
after a tour ends, before the server has heard. Measured live (read-only): an
existing unanswered account 372 ms with tasks omitted.

**Task facts** (each read isolated; a failure is "not measured", never "not done"):

| Task | Observed as |
|------|-------------|
| Make your own Verse | a `verses` row owned by you, `active` or `archived` |
| Join a Verse | an active membership in a Verse you do not own that is not the starter, **or** a founder-Verse subaccount other than the starter. The starter Verse every account is placed in at signup (`aesthetics`) never counts |
| Add a friend | a `friends` row, or a `friend_request` you sent |
| Invite someone | a `verse_invites` row you created, or a `verse_referrals` link you made |
| Make your profile yours | a picture other than the enforced default, or a bio other than the placeholder |

### 6. Settings writers no longer erase each other

`rora_main_settings.settings` is one jsonb document that many services edit a
part of. Six of them read it, changed their part and wrote the **whole**
document back blind (`upsertSettingsRow`), so a save landing in between was
silently undone — including a finished tutorial going back to "unseen".
All six now go through `settingsModel.updateSettingsDocument(userId, mutate)`
(`contracts/settingsDocumentUpdate.js`): read, apply the change to a copy, save
with the read's `updated_at` as the expectation (`save_main_settings_choices_v1`
refuses a stale one with 40001), and on refusal re-read and re-apply — so both
writes land. No SQL change: it uses the RPC the Settings page already runs on.

| Writer | Was also… |
|--------|-----------|
| Verse Hub default / pinned Verses (`verseHubService.updateUserSettings`) | — |
| Recommender signals (`recommendationService.recordVerseSignal`) | **wiping settings**: it read through `loadUserSettings`, which answers a *failed* read with an empty shape, then wrote that shape over the account's real settings. A failed read now fails the signal instead |
| Account-name sync (`identityService.syncMainSettingsAccountSnapshot`) | — |
| 2FA flag (`accountSecurityService.setTwoFactorFlag`) | — |
| Email digest marker (`notificationDigestService.sendDigestForUser`) | **re-enabling digests**: it wrote back its minutes-old copy of the digest settings, so turning the digest off while a batch was sending switched it back on. Only `lastSentAt` moves now, on the fresh document |
| Settings-read migration (`settingsService.getSettings`) | could roll a newer save back to the old version; still best-effort |

The signup bootstrap keeps `upsertSettingsRow` (it creates the row before
anything else can write it). A guard fails the build if anything else calls it.
SQL-side writers were already safe (`FOR UPDATE`, or a transform inside the
`UPDATE`). The tutorial's own writer uses the same updater. The per-device
"answered" flag from the first pass stays as a second line of defence.

### 7. "Report a bug" from the Verse Hub starts on Rora Main

The guided support form picked its default origin from the section, and the
Verse Hub defaulted to *Verse* — so the first report a new user made from the
front door started with "pick a Verse". The hub now defaults to *Rora Main*;
a single Verse's preview page (`/main/<slug>/preview`) still defaults to that
Verse (`inferDefaultOriginFromSection(section, { versePreview })`).

## Verification

| Check | Result |
|-------|--------|
| `node backend-logic/tests/onboarding.contract.mjs` | 31/31 |
| `node backend-logic/tests/settingsDocumentUpdate.contract.mjs` (`npm run test:settings-writes`) | 7/7 — including a real interleaving (a digest mid-send, a tour finished meanwhile) that loses the tour with a blind save and keeps both with the updater |
| `node rora-frontend/src/main/tutorial/__tests__/tutorial.contract.mjs` | 29/29 (a deliberately broken anchor was caught, then restored) |
| `npm run test:onboarding` (backend-logic) | runs both suites |
| `npx playwright test rora-tutorial` | 14/14 (see below) |
| Other backend tests touching the writers | recommender V2 integration ok; identity lifecycle 5/5; signup-birthday + OAuth-link vitest 44/44 |
| `vite build` | passes (legal guard included) |
| ESLint, tutorial module + touched support files | clean |
| Legal source bindings (`shared/legal/release.json`) | 7 pinned files re-recorded; `assertLegalArtifactIntegrity()` OK over all 304; `scripts/checkLegalRelease.mjs` reports only the 4 known activation issues, no `source_mismatch` |
| Real `GET` handler against the live database, **read-only** (no PATCH ran) | 200 for three accounts, zero probe failures (every column resolves). Owner account: all five tasks done, `eligible:false` (created before the cutoff). Newest account (holds only the auto-joined `aesthetics` starter, no memberships): all five open — the starter exclusion works on real rows. WSL round-trips 3.3–6.5 s (known WSL↔Supabase latency) |

### Browser (Playwright, mocked API)

`tests/visual/rora-tutorial.spec.ts` — **14/14**: opens in the Verse Hub; *Report a bug* from the hub preselects Rora Main and from a Verse preview preselects Verse; an
unknown or ineligible answer never opens the tour; the full desktop story
(anchors, spotlight geometry, the shell remount at Profile, one run id across
`start`→`step`→`complete`, **no history entries added**); skip from the welcome
card; Esc mid-way; resume; the *Find people* hint hands over a focused search;
*Create a Verse* opens Verse Studio from the Feed; the all-done list; light
theme (white card, dark ink, dark scrim); tablet touch layout; phone docking,
sheet and pill.

### Regression attribution

Existing suites were run on this tree and on a **baseline worktree = HEAD + the
uncommitted light-theme work** (everything except this change), same specs,
serial workers, separate dev server (port 4179).

| Batch | Baseline | This tree | New failures traced to this change | Resolution |
|-------|----------|-----------|------------------------------------|------------|
| main-shell, verses, profile, live-user-search, verse-studio-theme-proof, reader-layout-selection | 14 failed / 31 passed | 14 failed (same set) + 13 | none — the 13 extra (main-shell ×7, profile ×6) were *"A snapshot doesn't exist … writing actual"*: HEAD commits only `-win32` baselines for these specs, so a Linux run can never compare against HEAD. Compared directly with the baseline tree's Linux captures instead: **profile is pixel-identical at all 7 sizes; main-shell differs ~1% at each — exactly the intended landing** (Verse Hub instead of Feed) | written snapshots removed, not committed |
| shell-account-actions, mobile-batch2-quality, mobile-stability-refinement, mobile-verses-phase4, mobile-shell-phase1 | 11 failed / 25 passed | 13 failed | shell-account-actions ×3: the ⋮ menu now has *Take the tour*; two guided-form tests booted at `/main` and relied on it being the Feed (from the hub the form defaults to the Verse origin) | menu row added; after §7 the guided-form tests pass from the hub itself (`/main`) → 4/4 |
| large-display-capture, verse-studio, tablet-layout | 26 failed / 11 passed | 24 failed (+7 skipped after a serial-mode failure) | large-display `capture 1366x768` and tablet `feed-820x1180`: both reached the Feed through `/app` without navigating | both specs now open `/main/feed`: **all 8 large-display captures pass, including the zero-pixel protected ones** (the Feed renders pixel-identically to the committed baselines); tablet `feed-820` passes, `feed-1024` fails as at baseline. Four tablet overview cases fail at baseline and pass here |

The shared failures (reader/showcase creator flows, Verse Studio theme proof,
phone Verse Hub screenshots, phone overlay stack, settings font sizes, profile
tiles) fail identically without this change.

## Also changed

- Specs that encoded "`/app` is the Feed" now say so explicitly:
  `shell-account-actions.spec.ts` (menu row *Take the tour* added; still
  boots at `/main`, the hub), `large-display-capture.spec.ts` (`/main/feed`),
  `tablet-layout.spec.ts` (feed case gets `path: "/main/feed"`).
- The large-display capture spec rewrites its tracked evidence
  (`docs/reports/large-display-scaling-2026-09-11/before/geometry-*.json`) on
  every run. Compared with the baseline tree, the only geometry change at any
  size is the support rail's closed menu (160 → 214 px tall: the new *Take the
  tour* row). The files were restored to HEAD rather than re-recorded.
- Re-recorded legal source bindings for every bound file edited: backend
  `package.json`, `mainController.js`, `mainSettingsSchema.js`,
  `settingsModel.js`, `settingsService.js`, `identityService.js`,
  `recommendationService.js`, `accountSecurityService.js`; frontend
  `main.jsx`, `MainShell.jsx`, `FeedSection.jsx`, `VersesSection.jsx`. None
  changes what data is collected; the precedent is `cdee4300`.
- `settingsContract`'s "an empty period does not advance the digest marker"
  searches for the old write's name, so it can no longer fail; the same guard
  now lives, with the new name, in `settingsDocumentUpdate.contract.mjs`
  (the settings test itself was left untouched on request).

## Deferred / not done

- **Not committed, not deployed.** Backend and frontend ship together: an old
  backend answers the new GET with a 404, which the client treats as "unknown"
  and keeps the tour closed (safe, but the tour never shows).
- The dimmed page is not `inert` for screen-reader virtual cursors (keyboard
  focus is trapped; pointer input is blocked).
- The tutorial ships in the main bundle (~105 KB of heavily commented source,
  ~29 KB gzipped before minification); the layer could be lazy-loaded behind
  the first `run`, leaving only the store and the checklist eager.
- No analytics on step drop-off; English only (as is the rest of Main).
- `main-shell` and most `profile` screenshot specs have only `-win32` baselines
  committed, so on Linux they cannot catch a regression (the first run writes
  and fails). Committing Linux baselines is a separate decision.
- A Verse-runtime tour (inside a Verse) is out of scope; recipes keep their own
  owner first-run checklists.

## Pre-existing issues seen along the way (not caused here, not fixed)

- `npm run test:settings`: 75/76 at HEAD — `appearance.theme` has no
  `CONSUMERS` entry. The script chains with `;`, so its exit code hides this.
- `tests/verseFavouriteChronology.contract.mjs` asserts favourite-ordering
  code in `verseHubService.js` that now lives in the `set_verse_favourite_v1`
  SQL function; `tests/mediaMechanicalMigration.contract.mjs` has 1 failure.
  Both fail identically at HEAD.
- `FeedSection.jsx`: four `no-unused-vars` errors at HEAD
  (`shareTargetsError`, `sharingFriendId`, `loadShareTargets`, `sharePacketToFriend`).
