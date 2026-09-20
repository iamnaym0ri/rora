# Rora Main tutorial layer

Date: 2026-09-18 · Scope: Rora Main (`rora-frontend/src/main/**`) and one new
backend endpoint pair (`backend-logic/roraArch`). Verse runtimes are untouched.
Status: **deployed 2026-09-19** (`631a30f1`). Follow-up the same day (see
[Every device, and the tour for an existing account](#follow-up-2026-09-19-every-device-and-the-tour-for-an-existing-account)):
the tour tailored to phones, tablets and desktops, and a way to offer it afresh
to one existing account.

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
- **Placement**: beside the target (below → above → right → left); see the
  follow-up for big targets, phones and short screens.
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

## Follow-up 2026-09-19: every device, and the tour for an existing account

Asked: *activate the tour on the `iamnaym0ri` account, and make sure it works,
tailored, on phones, tablets and desktops — mobile has a different layout and
must adjust to it cleanly.*

### What a device matrix found

`tests/visual/rora-tutorial-devices.spec.ts` walks the whole story on 14
screens — phones 320×568, 360×740, 375×667, 390×844, 430×932; a phone on its
side (844×390, which gets the tablet layout); tablets 768×1024, 820×1180,
1024×768, 1366×1024; desktops 1280×720, 1440×900, 1920×1080, 2560×1440 (root
zoom) — and measures every step: the card is on screen, never covers what it
lights, its words fit without scrolling, its primary action is on screen and
44 px tall on touch, the page never scrolls sideways, and the first-steps list
afterwards covers neither the dock nor a tablet's edge buttons.

Against the deployed build, all four desktops passed and 9 of 9 touch screens
failed:

- **Phones**: the Feed, Overview, Messages and "your Verses" targets are whole
  lists, so the docked card sat on top of them; on 320×568 the card covered the
  Profile's count row; illustrated cards on small phones scrolled their own
  buttons off screen.
- **Tablets**: *Library* had nothing to point at (the tablet hides the top-bar
  *Browse Library*; it lives in a side panel opened by an edge button), so the
  step fell back to a centred card; primary buttons were 40 px; the first-steps
  list sat on the dock.
- **Desktop** (found on the way): a card kept the *previous* step's width — the
  layer measured the card's width, which its own `--tour-card-w` had set — so
  after the 468 px welcome every card was 468 px and big targets fell back to
  "over".

### What changed

- **One layout function** (`tutorialPlacement.js` → `layoutStep`) returns where
  the card goes *and* how much of the target stays lit, with `fit` =
  `whole | clipped | covered | none` (exposed as `data-tour-fit`).
  - *Phones*: the card docks full-width at the bottom (the thumb side), or at
    the top for a target down low (the dock's star). A target in a scroller is
    **scrolled into the strip the card leaves free** (`useTutorialTarget`'s
    `fitBands`; the Profile count row on 320×568). A whole list stays **lit down
    to a gap before the card**, its start kept in the light whenever a useful
    piece fits above a bottom card.
  - *Tablets and desktops*: beside the target as before; when no side has room
    the card takes the target's lower or outer edge and the light ends before
    it (the tablet Feed and hub hero). "Covered" is reported, never silent.
  - Cards are laid out at their **design width** (468/452/440/392, 680 side by
    side); only the height is measured.
- **Per-viewport targets and words** (`targetByViewport`, `bodyByViewport`):
  the phone Overview lights the Subaccounts rail (`overview-switcher`), phone
  Messages the *Direct messages · Look Into* tabs (`messages-tabs`), the phone
  hub copy names *Joined* and *Owned* and *Enter*; the tablet *Library* lights
  the edge button (`verse-hub-library` on `.main-verse-rec-tablet-fab`) and says
  to open the panel and choose *Browse Library*. The contract test checks these
  anchors are rendered like any other.
- **The card**: header and actions stay put and only the words scroll (they fit
  on every tested screen); a compact scale below 700 px tall or 360 px wide; on
  phones the chapter bars run as a thin line along the card's top and the count
  sits in the eyebrow (one row fewer); a phone on its side puts an illustrated
  card's art beside its words; every action is 44 px on touch. The target is
  followed frame by frame for 700 ms after it is found (phone sections slide in
  by transform, which neither scroll nor resize events report); safe-area insets
  are counted in the phone geometry.
- **First steps list**: measures the dock and stands above it when they would
  meet (tablets, narrow windows, a phone on its side); on tablets it also stands
  clear of the left edge buttons; touch-sized buttons.

### The tour for an existing account

The tour opens by itself only for accounts created on or after 2026-09-18, and
`iamnaym0ri` (id 28) dates from 2026-03-25, so it never showed there. Rather
than moving the date for everyone, one account can now be **offered the tour
afresh**:

- `offeredAt` on the tutorial record (declared in `mainSettingsSchema.js`); a
  record with no answer and an `offeredAt` is eligible whatever the account's
  age (`isTutorialEligible`). `offerTutorialRecord` clears the answer, the run
  and a hidden first-steps list.
- The client's per-device "already answered" note now stores *when*; a newer
  `offeredAt` outranks it (`isRememberedAnswerCurrent`), and the first builds'
  `"1"` counts as answered long ago — so a device that skipped the tour before
  still gets the welcome.
- `backend-logic/scripts/offerTutorial.mjs --user <username|id> [--apply]`:
  dry-run by default; writes through `settingsModel.updateSettingsDocument`,
  then reads the row back from the database (the model's file fallback must not
  pass for success).

Order matters: the backend that understands `offeredAt` has to be live before
the offer is written — the previous build drops the key on its next write.

### Verification (follow-up)

| Check | Result |
|-------|--------|
| `tests/visual/rora-tutorial-devices.spec.ts` | 14/14 screens, every step: nothing covered, no words scrolling, actions on screen and 44 px on touch, no sideways scroll, the list clear of the dock and edge buttons (deployed build: 4/13) |
| `tests/visual/rora-tutorial.spec.ts` | 17/17 — adds the offer both ways (a device's old answer yields to it; an answer given after it still holds) and the landscape card (art beside words; *Welcome back* words only) |
| `npm run test:onboarding` | backend 34/34 (offer clears the answer, is eligible whatever the account's age, survives into the answer, every record key declared in the settings shape — a deliberately removed key was caught) · frontend 35/35 (placement on phones and big regions, per-viewport anchors rendered, the remembered answer vs a newer offer) |
| `npm run test:settings-writes` | 7/7 |
| ESLint (tutorial module, touched sections) · `vite build` (legal guard) | clean · passes |
| Legal source bindings | re-recorded per commit (`VersesSection.jsx`, then `mainSettingsSchema.js`); each commit checked in a clean worktree: only the 4 known activation issues, no `source_mismatch` |
| `offerTutorial.mjs --user iamnaym0ri` dry run against production | account 28 found; record never answered; opens by itself: false → true after the offer |
| `offerTutorial.mjs --user iamnaym0ri --apply` (2026-09-19 17:52 UTC) | written and read back from the database: `status` none, `offeredAt` set, eligible. Now: settings v3, `onboarding` holds only the tutorial, no explicit privacy choices. The first run's "rest of document unchanged" check said *no*, because it counted creating the `onboarding` section as a change; it now lists changed paths, ignoring key order and that section |

**Activation for `iamnaym0ri`.** The offer is stored; the live backend
(`631a30f1`) ignores `offeredAt`, so the welcome appears once these commits
are deployed. Until then the Settings save and every other settings writer
keep the key; only the old build's tour actions (*Take the tour*, skip,
finish) would drop it, in which case the script is simply run again.

## Follow-up 2026-09-19 (later): the tour looks and speaks like Rora

Asked, after testing the deployed tour: *the step-by-step process is right, but
the presentation looks AI-generated and slapped on. Match the platform's
minimal, premium quality: no generated icons or small widgets; the original
logo; a highlight that is not double-stacked (one clean, sharp, warm glow
line); bigger overlays with cleaner spacing; no bold — a different face for
emphasis; shorter copy with similes, each step leading to the next; on every
device.*

### Where the look comes from

Nothing was invented; every choice is copied from a surface Rora already ships.

| Part | Taken from |
|------|------------|
| Card: near-black, one hairline, 22 px corners, deep soft shadow, 30 px blur | the Verse creator's panel (`verse-generate.css` `.vg-panel`) |
| Titles: Cormorant Garamond 500 | the landing page's display face (`rora-landing`), already loaded by `index.html` |
| Kickers and counts: IBM Plex Mono, tracked capitals | `.main-vmw-kicker`, the Feed's "VERSE POSTS", the corner watermark |
| Body: Sora 400 | the app's UI face |
| Buttons: pills, words only | the hub's *Joined / My Verses*, *Create a Verse*, *Browse Library* |
| *Next*: rose wash, rose hairline, light words | the hub's own **Enter** button (`rgba(255,79,115,.16)` / `.4`) |
| The two filled buttons (*Show me around*, *Show my first steps*) | Rora's other big calls to action (`--vg-primary-accent` / `--mobile-accent` `#ff4f73`) |
| Phone corners (24 px card, 13 px actions) | the shared bottom sheet and `.main-overview-mobile-action` |
| Logo | `assets/RoraSM.png`, shown on its native black as the sign-in page shows it |

### What changed

- **Nothing drawn.** The four illustration widgets (place tiles, the crowd
  diagram, persona chips, the orbit), the star glyph in the eyebrow, the
  chapter progress bars, the progress ring and the arrow icons are gone. The
  tour illustrates with the product: **"This is a Verse" lights a real Verse
  card** (new anchor `verse-card`), *Your places* lights the hub's tabs
  (`verse-hub-tabs`). The only image is the original logo, on the welcome and
  the finale.
- **One highlight line.** The hole is a single element: an inset 1 px warm
  line, a soft rose glow behind it, and the dim — three shadow layers, no
  pseudo-element ring, no pulse. It **traces the target's own shape**: the
  hook reads the element's corner radii (a wrapper takes its filling child's)
  and the light stands 3 px out, the distance Rora's focus rings keep — a
  circle round the dock's star, a pill round *Browse Library*, the card's
  corners round a Verse. Corners on an edge the light was cut at are squared.
  A target whose content spills past its box (Overview's orbit hangs its cards
  over both sides) is measured by what is painted, so nothing is sliced.
- **Bigger, calmer cards.** 452 px beside a target, 540 px standing alone;
  28–40 px padding; mono kicker, serif title, one or two sentences, a mono
  count (`03 / 12`) and the actions. Phones count in the kicker and give the
  footer to two thumb-sized buttons. Words settle in once per step.
- **A Verse card keeps its signed end.** Where the card cannot be shown whole
  (a portrait tablet, a small phone) the coach card sits *above* it, so the
  Verse's name and *Enter* stay lit (`keep: "end"`); lists still keep their
  start.
- **An empty hub is not lit.** With no Verse on screen the step stops waiting
  at once (`missingWhen: ["verse-hub-empty"]`, marked on the hub's empty
  states) and becomes a card of words titled *It all happens in Verses*.
- **The words.** Every step is now a caption, not a lecture: 110–170
  characters (they were 250–400) and a title that names the thing. The first
  rewrite used one family of poetic images (a city, a passport, a keyring);
  on review those still had to be decoded, so each idea is now compared **to
  something people already use, by name**, followed by one plain sentence on
  what Rora does differently:

  | Rora | is like |
  |------|---------|
  | a Verse | a Discord server or a subreddit — but with its own look and layout |
  | the Verse Hub | your server list on Discord |
  | Joined / My Verses | the servers you are in / the ones you own |
  | the Library | browsing subreddits, Discord's server discovery |
  | making a Verse | starting a server or subreddit — you describe it, Rora builds it |
  | a subaccount | a different nickname on each Discord server |
  | the Feed | Reddit's home page |
  | the Profile | your Instagram profile |
  | Overview | switching accounts on Instagram, but side by side |
  | direct messages | DMs, like anywhere else |

  Comparisons stay neutral: they borrow a picture and never put the other
  product down.
- **First steps** follow suit: hairline panel, mono count, serif title, hub
  pills, quiet links; the pill reads *Your first steps | 2/5*. On phones it
  stays the platform's own bottom sheet.
- **Overview is lit whole.** Lighting only the card orbit sliced the page right
  beside its side panel (and ran to the screen edge), so it read as clipped.
  The Overview page is three boxes — the stats row, the orbit, the panel — so
  a target may now be a **group** (`data-tutorial-group="overview-page"`):
  every rendered member is measured as one shape, trimmed to the frames that
  cut it. A whole page is never sliced (`place: "over"`): all of it stays lit
  and the coach card floats over its bottom-right corner (docked at the bottom
  on phones), hiding under a quarter of it on a laptop and about a third on a
  phone. Same on every device; the phone no longer lights only the rail.

### Guards

The contract test now fails the build if any of this quietly regresses: art
other than the original logo (or pictograms/SVG in `TutorialArt.jsx`), a
`font-weight` above 500, a title not in the display face, a pseudo-element or
animation on the hole or anything but three shadow layers, a step over two
paragraphs or 180 characters, a concept step with no comparison to something
familiar (or a poetic image creeping back), a traced hole that does not take
its target's corners, a Verse card that loses its signed end. Both of the mutation checks
tried (a 700 weight, an `::after` ring) were caught.

### Verification (redesign)

Checked, refined and checked again against screenshots of Rora's own surfaces
(hub, inbox, Overview, the Verse creator, the phone menu sheet) until the card
read as one of them; six passes over the device screenshots.

| Check | Result |
|-------|--------|
| `tests/visual/rora-tutorial-devices.spec.ts` | 14/14 screens (five phones, a phone on its side, four tablets, four desktops incl. 2560 root zoom): nothing covered, no words scrolling, actions on screen and ≥ 44 px on touch, no sideways scroll, the list clear of the dock and edge buttons. It now measures the **welcome** too (the longer welcome line had pushed a sideways phone's card into scrolling, unseen) and, for a whole-page step, that every part of the page is inside the light and the card hides under 55% of it |
| `tests/visual/rora-tutorial.spec.ts` | 18/18 — now also: the welcome shows the original logo file; titles are Cormorant at ≤ 500; "This is a Verse" lights a real card and the light takes its corners; the highlight is three shadow layers with no pseudo-element; ideas are words only (no image, no drawn SVG); an empty hub becomes *It all happens in Verses* in under 2.5 s; a phone on its side fits the welcome with its logo |
| `npm run test:onboarding` | backend 34/34 · frontend 43/43 (eight new checks: design, brevity, everyday comparisons, whole-page placement, layout) |
| Light theme | white card under the black logo band, rose wash *Next*, dark scrim (spec) |
| ESLint (tutorial module, `VersesSection.jsx`) · `vite build` (legal guard) | clean · passes |
| Legal source bindings | `VersesSection.jsx` re-recorded (three `data-tutorial-anchor` attributes; nothing about data changes) |

## Follow-up 2026-09-19 (evening): first steps that feel like something

Asked, after walking the redesigned tour: *finishing a first step should feel
like an accomplishment — confetti, a note saying what you did and a call to
action for the next one, premium like the platform; one final celebration when
all of them are done, and then the list disappears for good; every step should
deep-link to the real thing (Create a Verse opens the creator); closing the
list should fold it into a round button in the bottom-left corner that can be
dragged anywhere, with something similar on phones; the list only ever goes
away when it is finished or switched off in Settings (add that switch);
subaccounts were dropped on the user unexplained; and there is too much
Discord / Instagram / Reddit — keep that for the Verse idea and explain the
rest some other way. By the end an average person should know what Rora is,
why it is different and why to try it, in bite-sized pieces, without being
talked down to.*

### A first step done

- **Who decides.** The server already observes each step (section 5); it now
  also remembers which ones were **celebrated** (`tutorial.celebrated`), so a
  step is applauded once, on whichever device sees it first, and never again
  after a reload. `planCelebrations()` (pure, `tutorialModel.js`) compares
  done with celebrated:
  - steps that were already done when the list first appeared are
    acknowledged **silently** (the baseline) — nobody is congratulated for
    something they did last month;
  - each newly finished step gets one celebration, in the list's order;
  - the step that completes the set is folded into the final celebration
    instead of getting a toast of its own: one celebration for one moment.
  A celebration is reported to the server the moment it is on screen
  (`acknowledge-tasks`), never during the tour or a hint (it waits for them).
- **What it looks like** (`TutorialCelebration.jsx`, `tutorialConfetti.js`).
  A card in the tour's own language — hairline panel, mono kicker *First step
  done · 2 of 5*, serif title saying what the person did (*You made a Verse*),
  one sentence on what that gives them, then *Up next* with the next open step
  and its real button. It sits bottom-centre above the dock, stays 11 s (held
  while hovered or focused), and is rendered on `<body>` above every sheet —
  steps are often finished inside one (the invite sheet, the profile editor).
- **The confetti is Rora's.** A dependency-free canvas burst of the logo's
  four-point star, slim ribbons and sparks in the logo's rose-to-violet and
  white — nothing from a party palette. It rises from the card's top edge and
  falls **behind** the card, so the words stay readable; it never takes a
  click; `prefers-reduced-motion` gets no confetti at all (the card carries
  the news). On a light page the white pieces would vanish, so they turn to
  ink there, as the wordmark does; the last bow keeps white over its dark
  scrim (the stylesheet decides, the canvas reads it).
- **The last bow.** When the fifth step falls: the page dims, the original
  logo, *You have made Rora yours*, two corner cannons and a crown from the
  card's top edge, one *Finish*. The list is marked finished on the server
  (`finish-checklist`, accepted only when all five steps are accounted for)
  and never renders again — on any device.

### Every step opens the real thing

| Step | Its button now |
|------|----------------|
| Join a Verse — *Browse the Library* | opens the hub in Library mode |
| Make your own Verse — *Create a Verse* | opens the Verse creator |
| Add a friend — *Find people* | goes to the Feed and puts the cursor in the people search |
| Invite someone to a Verse — *Invite people* | opens Overview and runs the selected Verse's own invite (or share) control |
| Make your profile yours — *Edit my profile* | opens the profile editor on your profile |

Each is a one-shot token in router state that the receiving section consumes
and strips, so Back and reload do not replay it. Only one pointer hint is
left, as a fallback: if the selected Verse offers neither invite nor share
(or Overview has not answered within 4 s) the tour lights where invites live
instead. Sections announce progress the moment it happens
(`announceFirstStepProgress()` after a friend request, a profile save, an
invite sheet closing), so the celebration arrives while the person is still
looking at what they did.

### The list folds into a button

- Closed, the list is a **56 px round button** (48 px on phones): the step
  count inside a rim that fills as steps get done. It starts bottom-left,
  above the dock where they would meet, beside a tablet's drawer handles.
- It can be **dragged anywhere** (a press that travels under 5 px is a tap);
  the place is remembered per account on that device, as an offset from the
  nearest corner, so it survives a window resize. It can never be dropped
  under the phone's top bar or onto the dock (`tutorialFloat.js`, pure and
  pinned by the contract test).
- The list **opens out of the corner the button is in**, moved in only as far
  as it needs to fit, and wherever that is it **never comes down on the
  dock**: from the bottom it stands on it; from the top it moves up to end
  above it, and on a screen too short for that it stops there and scrolls
  inside. On phones the button opens the platform's bottom sheet.
- *Hide this list* is gone. The list leaves in exactly two ways: all five
  steps done, or **Settings → Platform → Show My First Steps**
  (`platform.showFirstSteps`, default on). The list's footer links there.
  Switching it back on brings the list back with its progress intact; nothing
  is celebrated while it is off.

### The words

- **Subaccounts are introduced, then explained.** Two steps on Overview,
  before Overview itself: *This is a subaccount* lights the person's real
  identity block in the selected Verse ("a profile just for that community,
  with its own name, picture and bio"), then *Why a profile per Verse?*
  ("Be a photographer in one Verse and a gamer in the next, and the two never
  have to mix. One Rora account holds them all."). The word is never used
  before the step that defines it (contract-checked). With no subaccount to
  light — nothing selected on Overview, on any layout — the step becomes a
  card of words, *In each Verse, you get a subaccount*, rather than lighting
  a "select a slot" placeholder and calling it one; while a selected one is
  still loading the light holds its panel and moves onto the identity block
  when it arrives.
- **One named comparison.** Discord and the subreddit stay where they earn
  their place — *This is a Verse* — and nowhere else. Everything after is said
  directly, on the real thing it describes; *Built around what it is for*
  shows the difference with three concrete places (a gallery wall, a reading
  room, a set of chat rooms) rather than with another product.
- **The finale says why.** *Communities with a look of their own, a profile
  for each one, and one home for all of it.*

### Backend

`contracts/onboarding.js`: the record gains `celebrated` (null until the
baseline is taken) and `checklistFinishedAt`; two idempotent actions,
`acknowledge-tasks` (a union, order-free) and `finish-checklist`; the payload
reports `checklist: { dismissed, finished, celebrated }`, where `dismissed` is
the Settings switch. `dismiss-checklist` / `restore-checklist` are still
accepted from old tabs and no longer read. `offerTutorial.mjs --celebrate`
re-offers the tour with an empty celebrated list, to preview the celebrations
on an account whose steps are already done.

### Verification (first steps)

Checked against screenshots of every new surface (the celebration, the last
bow, the button at rest and dragged, the list opening from each side, the
phone sheet and button, the light theme) and refined until they sat with
Rora's own; that last pass is what found the list coming down on the dock's
end, the thinned-out confetti on a light page and the lit placeholder.

| Check | Result |
|-------|--------|
| `npm run test:onboarding` | backend 39/39 · frontend 56/56 — new: the celebration plan (baseline, once-only, last step folded into the final), acknowledgement as a union, the finish rule, the Settings switch, the button's geometry (corner memory, dock, phone top bar), the list's anchor from top and bottom, one named comparison, "subaccount" defined before use and never on a placeholder, a sender and a receiver for every deep link, progress announced where it happens, confetti without a package and in the theme's paper |
| `tests/visual/rora-tutorial.spec.ts` | 26/26 — new: each deep link opens the real control; a step done is celebrated once (and not after a reload); steps done beforehand are acknowledged silently; the last bow, then the list is gone for good; drag, reload, corner, dock; the Settings switch off and on; the list's link to it; phone drag and celebration; light theme |
| `tests/visual/rora-tutorial-devices.spec.ts` | 14/14 screens — the story in its new order, and after it the folded button: round, on screen, ≥ 44 px on touch, clear of the dock, the phone's top bar and a tablet's edge buttons |
| `npm run test:settings-writes` · settings contract | 7/7 · 75/76 as before (`appearance.theme`, left alone); `platform.showFirstSteps` has its declared consumer |
| Settings page specs (`mobile-settings-phase5`, `settings-vc-polish`) | 13/14 with the new row; the one failure (`settings-vc-polish`, the danger card's `selectOption("all")` timing out) fails identically with these changes stashed — not caused here |
| ESLint (tutorial module and touched sections) | clean (the two `react-hooks/exhaustive-deps` warnings in `ProfileSection.jsx` / `SettingsPage.jsx` predate this) |
| `vite build` (legal guard) · legal source bindings | passes · re-recorded for the bound files touched |

### Every device (same evening)

Asked whether all of this holds on every device type. The tour, the list and
the button had been walked on all 14 screens; the five deep links and the last
bow had only ever been run at desktop size. They now run on a phone (390×844)
and a tablet (820×1180) too, and both celebrations on seven screens, from a
small phone on its side to a 2560 desktop with root zoom.

- **Deep links: no change needed.** The receivers are layout-independent, and
  the phone's differences were already handled: the Library is the hub's
  `discover` view (derived from the same browse state), the creator is part of
  the phone rail, *Find people* opens the phone's search sheet, the editor is
  its bottom sheet, and the invite pointer docks with a 44 px *Got it*.
- **Fixed: the last bow on a phone held sideways.** At 844×390 *Finish* sat
  40 px below the screen, under the card's inner scroll. The last bow now has
  a compact scale below 520 px of height (80 px logo band, 1.7rem title,
  tighter spacing); at 568×320, the shortest screen it can meet, the logo, the
  words and a full-width *Finish* are all on screen with nothing cut off.
- **Fixed: a line that was not always true.** The profile step completes on a
  picture *or* a bio, so "A face and a few words" could be false; it now reads
  *Anyone who finds you on Rora will know it is you.*

`tests/visual/rora-tutorial.spec.ts` is 37/37 (11 new: every deep link on
phone and tablet, the invite pointer measured once it is ready, both
celebrations on seven screens incl. canvas = viewport under root zoom);
`rora-tutorial-devices.spec.ts` 14/14; contract 56/56 with the compact scale
pinned.

**One unexplained hang, recorded rather than buried.** Once, in one of four
full runs of the device matrix, `desktop-1440x900` timed out waiting for the
list's *Minimise* control half a second after the list had been measured open.
The trace shows no reload, no console or page error, no request and no repaint
after that moment, and no state path in the store closes the list by itself.
It did not recur in 48 further runs of that flow (14 of them on the same
screen). The spec now bounds every press to 20 s and, if the list cannot be
folded, fails with the list's actual state (open or not, its controls, the
page's visibility) instead of running out the clock.

## Deferred / not done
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
- `tests/visual/settings-vc-polish.spec.ts`: the ownership-transfer test times
  out on `selectOption("all")` in the danger card (line 121). Fails identically
  at `74106e0f` with the first-steps work stashed (2026-09-19).
