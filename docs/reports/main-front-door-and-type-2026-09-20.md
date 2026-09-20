# Rora Main: who gets the tour, where people land, and one type system

2026-09-20. Three requests in one message:

1. *Any account that has never taken the tutorial gets it when they log back
   in — every single account, at least once.*
2. *The default page when someone logs back in is their profile. A very-first-
   time user lands on the Verse Hub instead and the tutorial kicks in; after
   that first login the default switches to the profile for good.*
3. *Three fonts do the work in Rora Main — the reading font (messages,
   captions, descriptions…), the display-name font and the logo font, plus the
   username font. Switch everything that uses the display-name font to the
   username font; make all general reading text the same size and the same
   font, bold styling included; leave the logo font alone.*

## 1. Every account that never answered the tour — FIXED

Before: the tour opened by itself only for accounts created on or after
2026-09-18 (`TUTORIAL_AUTO_START_SINCE`, movable by
`RORA_TUTORIAL_AUTO_START_SINCE`), plus single accounts re-offered by script.

Now (`backend-logic/roraArch/contracts/onboarding.js`):

```js
export function isTutorialEligible(record) {
  const { status } = normalizeTutorialRecord(record);
  return status === null || status === "active";
}
```

- No record, or a record with no answer: eligible, however old the account.
- `active` (left part-way): offered again, as before.
- `skipped` / `completed`: never again by itself. An answer is final; the menu
  still has *Take the tour*, and `scripts/offerTutorial.mjs` still re-offers.
- The creation-date constant, its environment override and the
  `rora.created_at` read in `onboardingService.js` are gone — one query fewer
  per `GET /rora/main/onboarding`. `offerTutorial.mjs` no longer prints a
  cutoff.

No migration and no backfill: "never answered" is the absence of an answer, so
existing accounts qualify the moment this deploys. Request/response shape is
unchanged (`tutorial.eligible` was already in the payload).

What an existing account will see: the welcome on its next visit, in the Verse
Hub. If it takes or skips the tour, first steps it had already done are
acknowledged silently; an account with all five done gets the one final bow
and the list is gone.

## 2. The front door — FIXED

`/app` is where sign-in, sign-up, OAuth, the Settings back button and every
"go home" land. It was a redirect to the Verse Hub. It is now
`src/main/components/MainFrontDoor.jsx`, inside `<Protect>`:

| The person | Lands on |
|------------|----------|
| never answered the tour (first visit — or any account from §1) | **Verse Hub**, where the tour opens |
| left the tour part-way | **Verse Hub**, where it offers to resume |
| answered it (finished or skipped) | **their own profile** — from then on |
| answered on this device but the report was lost | profile (the device's note outranks a stale "unseen") |
| server silent for 2.5 s, or an error | profile (the usual door; nobody waits on a spinner) |
| no username to build a profile path | Verse Hub |

The decision is `resolveFrontDoor()` in `tutorialModel.js` (pure, contract-
tested) and reads the same module-level store `<TutorialHost>` uses, so the
door costs no second request. `/main` (index) and the catch-all route now go
through `/app` too; `MAIN_HOME_PATH` stays as the hub's address (the tour's
start and a fallback), but no route lands on it unconditionally.

Not changed on purpose: a `?next=` destination still wins over the door; deep
links to a section or a profile are untouched; the tour still opens only on a
Main section, so someone who arrives on a profile link is not interrupted.

## 3. Type in Rora Main — FIXED for the listed surfaces, see "Left alone"

`src/main/main.css` (36,000 lines, all of Main's styling) had no type tokens:
reading text was declared rule by rule at 17 different sizes between `.61rem`
and `1rem`, several empty states had no size at all and fell back to 16 px, and
names were split between a cursive face and bold Sora. Tokens now sit in
`:root`:

```css
--main-font-name: "Montserrat", "Sora", sans-serif;   /* display names and @usernames */
--main-font-read: "Sora","Space Grotesk","Trebuchet MS",sans-serif;
--main-read-size: .9rem;
--main-read-weight: 400;
```

### Names

- The display-name face was `"Edu AU VIC WA NT Pre"` (cursive), in 22 rules;
  the username face is Montserrat. All 22 now read `var(--main-font-name)`, and
  so do the five existing username rules (one source instead of literals).
- The screenshots showed a second family of display names that never used the
  cursive face — plain Sora at weights 600–740: the sender in a chat row, feed
  and comment authors, the inbox actor, search results, friends rows, Verse
  preview authors, the phone Overview's subaccount name. 29 more rules now use
  the name face, with those heavy weights brought down to 500, so a name looks
  like a name wherever it appears.
- The wordmark (`"Pacifico"`, including the one stack that lists the old face
  as its fallback) is untouched.

### Reading text

103 rules (97 in `main.css`, 6 in `moderation.css`) now take
`font-size: var(--main-read-size); font-weight: var(--main-read-weight)`:
message bodies and reply snippets, thread and Look Into previews, inbox rows,
feed captions and comments, packet bodies, the profile bio and posts, focused
post captions, thread comments, Verse descriptions and taglines, Library card
copy, Overview's bio/tagline/activity text, search result taglines, share-sheet
and modal body copy, the Settings card and row descriptions, and every empty-state and helper
sentence — including the phone-only overrides that had kept their own sizes (`13px` bio, `.68rem`
Library copy, `.82rem` comments). Rules that had declared no size (they
rendered at 16 px while their neighbours sat at 12–15 px) now declare it.
Line-heights were left as they are: they are tuned to each container's clamp.

Measured in the browser after the change, desktop and phone: reading text
computes to Sora 14.4 px / 400 on every surface probed (feed caption, chat
body, thread preview, hero description, section sub-heads, recommendations
copy, profile bio, inbox and empty states); names compute to Montserrat.

### Left alone (deliberately) — say the word and they follow

- **Recipe-skinned serif text** in the Feed (reader excerpts, showcase
  statements, atlas notes — Georgia) and the long-form reader overlay
  (`clamp(.96rem, 1.5vw, 1.12rem)` / 1.82): a Verse's own voice, and long-form
  reading wants its larger size.
- **Titles, labels, kickers, counts, timestamps, badges, button text, inputs**:
  not reading text. Composer notes and call banners (system chrome at
  `.68–.74rem`) were also left.
- **Per-Verse title faces** (`verse-font-*`): a Verse's own voice, not one of
  Main's three roles. See the follow-up below for the Aesthetics Verse.
- **Text styled outside `main.css`**: Overview's native activity widget
  (`src/verse.css`, `13px`), and everything inside a Verse (`verseNav.css`,
  recipes) — a Verse is not Rora Main.
- **Dead CSS** for components nothing mounts (`MessageView.jsx`,
  `SharedPostOverlay.jsx`, `AestheticCockpitSlotWidget` with its two other
  cursive faces).

## Guards

- `npm run test:main-type` (`scripts/checkMainType.mjs`, new): the four tokens
  exist; the cursive face survives only as the wordmark's fallback; Montserrat
  is spelled only as the token; 18 reading surfaces take the reading size and
  weight and declare no size of their own (it caught a phone-only Settings
  description still at `12px` on its first run); six name surfaces use the name
  face.
- `npm run test:theme-dark-parity` (`scripts/verifyDarkUnchanged.mjs`): this
  gate compares Main's stylesheets with the commit before the theme layer,
  character for character, to prove dark colours never moved. A deliberate type
  change trips it, so typography (family, size, weight, the type tokens) is now
  set aside on both sides, in `main.css` and `moderation.css` only — the same
  kind of documented, file-scoped exception the script already had for
  `color-scheme`. It passes, which also proves the converse: **nothing but
  family, size and weight changed in those 36,000 lines.**
- Tutorial contract: `resolveFrontDoor` cases, the three routes that go
  through `/app`, and the model's hub path held equal to `MAIN_HOME_PATH`.
  Backend contract: every never-answered account is eligible; an account's age
  is neither part of the rule nor read for it.

## Verification

| Check | Result |
|-------|--------|
| `backend-logic`: `node tests/onboarding.contract.mjs` | 37/37 |
| Tutorial contract | 57/57 |
| `npm run test:main-type` · `test:theme-dark-parity` · `test:theme-contrast` | OK · 9 files identical · OK (32 pairings) |
| ESLint (front door, routes, tutorial module, both scripts) | clean |
| `rora-tutorial.spec.ts` + `rora-tutorial-devices.spec.ts` | 54/54 — new: coming back opens the profile (and so do `/main` and unknown URLs); a first visit opens the hub with the welcome, and after an answer the profile; a tour left part-way returns to the hub; a silent server opens the profile within the patience window |
| Computed type, desktop 1440×900 and phone 390×844, six surfaces | reading text Sora 14.4 px / 400 everywhere probed; names Montserrat |
| 17 Main visual suites (148 tests) | 122 passed. Of the 26 failures, **22 fail identically on the committed tree** (re-run with this work stashed). The 4 this work caused are fixed: three assertions named the retired cursive face and now name Montserrat; `profile.spec` reached the hub through `/app` and matched "Back from profile" with a loose "Profile" lookup |
| 11 more suites (94 tests): the specs whose entry URL changed, plus Settings | 44 passed; **all 50 failures fail identically on the committed tree** (creator layout selection, Verse Studio, `main-shell` screenshots with no Linux baselines, `settings-vc-polish`'s danger card, three large-display cases) |
| Specs that used `/app` as a shortcut to the hub | pointed at `/main/verses` (13 files): they test the hub, not the door |
| `vite build` (legal guard) · legal bindings | passes · `src/main.jsx` re-recorded (routing only; nothing about data), all 304 match |

## Pre-existing, seen along the way (not caused here, not fixed)

- `signup-redesign.spec.ts`: the 320/375 px "page fits" checks and the *Signup
  Session Expired* heading fail at HEAD too.
- 22 failures across `mobile-overview-phase6`, `mobile-share-phase5`,
  `mobile-verses-phase4` (joined views), `mobile-logic-parity-main`,
  `profile.spec` (six of seven sizes), `profile-preview-mutual-friends`,
  `verses.spec:351` fail identically with this work stashed.
- `.main-profile-username` declares weight 300 but computes to 400 (something
  later overrides it); left as found.


## Follow-up (same day): the Aesthetics Verse keeps its own face — FIXED

The first pass switched `.main-aesthetic-verse-label` to the name face because
it used the display-name script literally. Decision from the owner: that
script is, from now on, **the Aesthetics Verse's designated native font** for
its titles and such.

- New token in `main.css` `:root`:
  `--verse-font-aesthetics: "Edu AU VIC WA NT Pre", "Brush Script MT", "Segoe Script", cursive;`
- `.verse-font-aesthetics` (the Verse's font class from `verseMetadata.js`,
  previously DM Serif Display) and `.main-aesthetic-verse-label` (its title in
  the hub, search, Look Into and recommendation cards) both read the token, and
  so does the Feed's Verse pill when the Verse is Aesthetics
  (`[data-verse="aesthetics"]`).
- People's names stay in the name face everywhere, including inside that Verse's
  posts. `npm run test:main-type` now also fails if the token stops being that
  script, if either selector leaves it, or if any rule that is not the
  Aesthetics Verse's borrows it. The dark-parity gate sets the new token (and a
  rule left empty once its face is set aside) aside like the other type tokens.

Checked in the browser: hub title and feed pill compute to the script; feed
authors to Montserrat. Not changed: the Feed's bundle heading ("Aesthetic
Verse" above a group of posts) is a plain Sora heading for every Verse and was
before this work too.
