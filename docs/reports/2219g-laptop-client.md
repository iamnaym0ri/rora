# 2.2.19g laptop report (16 Nov 2026)

**Owner's requests (16 Nov):**
- Switch Verse creation to the Claude API, and use the right Claude model for each step, chosen by research, for accuracy.
- Upgrade the loading screen: a sentence per step about what is happening, its own animation per step, and an error-aware overall bar.
- Upgrade the completion page: why each decision was made, plus a preview of the Verse with its hero, title and background.
- Error handling that is accurate, honest and friendly, with a draft kept when creation fails.
- Fix the three Verse media problems: the Owned hero, Command Panel image edits, and the Overview panel.
- Make the server's iPhone-failure fix part of this round.

**Branch:** `laptop/2219g-client`, from `main` `0b730fb3`. Server work: `rora-coordinator/sweep/brief-server-2219g.md`.

| Item | State |
|---|---|
| Verse creation on the Claude API | **Partially fixed:** code done (boundary, registry, deep tier, copy). Rollout is the server's: key check, live proof, routing revision, Privacy r15 |
| Best model per step, more accuracy | **Deferred to the server:** recommendation and eval plan in the brief (B2); the eval spend needs the owner's yes |
| Loading screen upgrade | **Fixed (client):** real per-step sentences once the server's progress route ships (B3); until then the paced clock |
| Completion page upgrade | **Fixed (client):** server-written explanations once B4 ships; until then from the existing choices |
| Honest failures, draft kept | **Fixed (client)**; the server half (422 picture refusals, no 502, `userMessage`, log levels) is B5 |
| iPhone failure (banner GIF refused, shown as "connection dropped") | **Fixed (client):** pictures checked before sending. Server half: B5 |
| Owned shows no hero (all 5 of the owner's Verses) | **Fixed** (server code in this branch plus the phone loader); live after the API deploy |
| Overview panel shows the banner, not the hero | **Fixed** (additive server field plus the client); live after the API deploy |
| Command Panel image edits | **Partially fixed:** the panel now watches and refreshes; Miss.3thereal's 404 background is the server's (B7) |

## 1. Verse creation on the Claude API
- **Legal provider boundary** (`intelligenceArch/contract/legalInputBoundary.mjs`, bound): Verse setup (the `translation` workload) may go to `anthropic` only. OpenAI is refused before any request.
- **Registry:** `claude-opus-5-5` is registered: structured outputs; effort low, medium, high, xhigh and max. The live proof comes from the server.
- **Deep tier:** Anthropic's deep tier is now `claude-opus-5-5`, so an activated revision routing `translation` to Anthropic runs on it.
- **The adapter already fits Opus 5.5:** it sends `output_config.format` plus `effort`, never disabled thinking, forced tool choice or temperature, and it handles refusals.
- **Copy:**
  - About AI setup and the operator outreach form now name Anthropic's Claude.
  - The facts come from Anthropic's Commercial Terms, B ("Anthropic may not train models on Customer Content from Services") and its privacy center (API inputs and outputs deleted within 30 days, except Usage Policy enforcement or the law).
  - Opus 5.5 is not one of Anthropic's "Covered Models".
- **Tests:** `release2219gClaudeSetup.test.mjs` 4/4; the boundary tests are flipped; the routing contract is updated.

## 2. Verse media
**Owned:**
- On the A16, `/verses/mine` returned no showcase images for all five owned Verses, while each Verse's design read had all three.
- `get_my_verses` answers the frozen `builder_config.showcase`, which is empty for recipe-assembled Verses.
- `verseService.ownedVisuals` now answers the effective surface, with the compiled hero UI filling gaps (the Library's merge), and projects the media URLs.
- Phone cards draw their art through the protected-media loader (`VerseHeroBackdrop`), so an invite-only Verse's sign-in-only picture loads too.

**Overview:**
- The payload adds `identity.panelHeroUrl` (the Verse's own hero, never template art). The selected panel paints it; the Verse's card above keeps the banner.
- A Verse with no own hero keeps today's visual. The server's `carouselBackground` is unchanged.

**Command Panel:**
- A replacement still being checked shows "Updating…" (the 31 Oct quiet-wording rule stays).
- The panel quietly re-reads every 4 s, for up to 3 min. When the image is live it says "<image> updated." and tells Owned, Overview and the Verse to refresh.

**Miss.3thereal (verse 318):**
- Its background points at its design upload, `verse/318/design/background/<id>.jpg`, which the media route answers **404**. The other 14 images answer 200.
- Server investigation and repair: B7.

**Tests:** `release2219gVerseMedia.test.mjs` 5/5; `overviewMedia` 4/4; `mediaAdmissionClient` 14/14; membership payload contract 54/54.

## 3. Verse assembly, made honest and specific
**Pictures** (`verseImageCheck.js`):
- Each picture is checked the moment it is chosen, and again before Assemble, against the server's own limits:
  - 12 MB;
  - 8,192 px on a side;
  - 33.5 million pixels, with every GIF frame counted;
  - 100 frames;
  - no animated PNG.
- One sentence names the picture and the limit, for example: "The Verse banner has 180 frames. Rora takes GIFs with up to 100 frames, so try a shorter GIF or a still image." Nothing is sent.
- This is the iPhone failure the server found.

**Progress:**
- Each attempt sends an `assemblyId` and reads `GET /verses/generate/progress/:id` quietly about once a second (contract B3). That exact read never raises the connection notice.
- **Steps:** understanding, choosing, designing, writing, building, attaching (only with images), and final checks.
- **Detail:** each step shows the server's sentence for this Verse when there is one.
- **Animation:** each step has its own (writing is new: lines written in one after another).
- **The overall bar** says how the run is going ("Everything's going well", "Taking a little longer", "Trying a step again", or the failure) with its own motion: a moving light while well, amber breathing when slow, still red when stopped.
- **Fallback:** an older server leaves the paced clock, which keeps the rule that nothing claims to be building before 7 s.

**Failures**, said in place, with what happened, whether anything was created (nothing, removed, left behind, or unknown), that the details are saved in Drafts, and two actions: Try again and Change details.
- **Saving:** the form is saved as a draft before anything is sent, and the draft is kept on every failure.
- **A coded JSON answer is a definite answer,** so there's no 30 s "did it finish?" hunt.
- **The server's `userMessage` is shown.** The app deliberately blanks server text on a 5xx.
- **Picture refusals** go back to the pictures.

**Completion:**
- **A preview of the Verse:** its background fills the card, its hero sits in front with the title, and the address and Enter sit on glass, all in Rora's blur, borders and radii.
- **Then the explanations:** what Rora made, what it chose and why, what each section is for, readability changes, and what happens next.
- **Source:** the server's `explanations` when present (contract B4), otherwise its existing choices.

**Tests:**
- `verseCreate2219g.test.mjs` 4/4 (GIF frames, animated PNG, every refusal sentence, explanations);
- `verseCreate2219e.test.mjs` 10/10 (updated for the new steps, server-reported steps, health and failure);
- Playwright `verse-create-2219e.spec.ts` 4/4, including a refused 150-frame GIF, the server's sentences on screen, and a failure card with the details kept;
- `test:mobile` 757 pass / 0 fail / 4 skipped;
- ESLint 0 errors;
- `vite build` OK.

**Older phone spec:** the desktop test in `verse-assembly-overlay.spec.ts` was updated to the new step label and passes. Its phone test was already out of date before this branch (a 250px textarea, a pink Assemble button, and an ambiguous "Back" name), and is untouched.

## 4. Checks not run here
- **Backend vitest on this laptop:** 34 failures in 13 suites also fail on unmodified `main` here (Windows file modes and timing). The server's Linux run and CI are the reference.
- **A16:**
  - The visible changes need the server's API (Owned, Overview, progress, explanations), so the A16 check runs after the server's release, from its tag.
  - The read-only inspection that found the problems is in §2.

## Bound sources re-recorded
- `legalInputBoundary.mjs`;
- `VerseGenerateFlow.jsx`;
- `VersesSection.jsx`;
- `verseService.js`;
- `verseModel.js`;
- `verseMembershipPayloadService.js`;
- `axios.jsx`.

Integrity is OK. The only legal text that changed is About AI setup, matching Privacy r15 (server, B8).
