# Verse assembly overlay UI and presentation pass

Date: 2026-08-23

## Outcome

Fixed: the Describe-it overlay now presents Verse creation as assembly from the platform's block architecture. User-facing form, progress, error, completed-state, and reroll copy no longer describe the action as AI generation.

Fixed: the desktop modal is wider, its title hierarchy is centered and larger, the old “New Verse” metadata is gone, and the requested near-black blurred-frame treatment is applied.

Fixed: results and rerolls now have a distinct information hierarchy rather than one long undifferentiated list.

Fixed: backend error text is normalized at the presentation boundary so server messages cannot reintroduce generation terminology into the assembly UI.

Partially retained by design: internal JavaScript names, the `/verses/generate` endpoint, and backend error codes still use “generate/generation.” These are implementation contracts and are not exposed as the product language in the overlay.

Deferred: no backend planning, resolver, recipe, or lifecycle behavior was changed in this presentation-only pass.

Audit mismatch: none identified for the requested UI scope.

## Form presentation

- Increased the panel width from 760px to a 1080px desktop maximum.
- Replaced the split metadata/title header with a centered “Create your new Verse!” heading that scales up to 42px.
- Replaced the subtitle with description-first guidance covering feel, appearance, and purpose, centered across the full form width.
- Renamed the fields to “Verse title / name” and “Verse address.”
- Added the “Appears on browser” metadata badge to desktop only; it is hidden at 760px and below.
- Centered all privacy-option content and the privacy legend.
- Reduced accent focus and selected borders to 0.1 opacity, with an 0.08 selected fill for state recognition.
- Increased the description area and renamed it “Tell us about your Verse.”
- Centered the primary action, renamed it “Assemble my Verse,” and replaced the sparkle icon with the Lucide Blocks icon.

## Surface and responsive treatment

- The panel uses a near-black translucent background, softened border, outer blur shadow, and 30px backdrop blur.
- Desktop content is constrained to a centered 920px reading width inside the wider frame.
- At phone widths the overlay becomes a full-viewport surface, inputs and privacy options stack, desktop metadata disappears, and the CTA becomes full width.
- The block pulse animation is disabled when the user prefers reduced motion.

## Assembly progress

The visible stages now describe architectural assembly:

1. Understanding what the Verse is for.
2. Selecting the right Verse recipe.
3. Fitting the right blocks together.
4. Applying the layout and finish.
5. Assembling the Verse.

The loading screen also uses a Blocks mark and explains that the platform is arranging block architecture around the description.

## Description-field prominence follow-up

Fixed: the main description input now reads as the primary creative surface rather than another equal-weight form control.

- Removed the intermediate card and “Primary assembly brief” badge after visual review; the textarea is now one uninterrupted input surface.
- Increased the desktop writing area to 230px and the phone writing area to 210px.
- Increased textarea padding, type size, and line height for longer-form composition.
- Gave the textarea itself a stronger neutral resting border, direct depth, and hover state while retaining the requested 0.1-opacity accent border on focus.
- Reduced the privacy-choice group to a centered 760px maximum, shortened each option to 52px, and reduced its label and supporting-text sizes.
- Preserved responsive stacking on phone.

## Result and reroll UX

- Added a centered assembly-complete hero with Verse name, address, structure, finish, and tagline.
- Presented kind, layout, and finish as three separate rationale cards under “What we chose and why.”
- Grouped readability refinements and starting blocks into dedicated cards.
- Kept the primary “Enter Verse” action visually dominant.
- Replaced the understated text reroll with an explicit “Assemble a different version” control.
- Placed replacement/address consequences directly beside the reroll control.
- Verified that reroll still removes the prior Verse and returns with the next free address.

## Files

- `rora-frontend/src/pages/VerseGenerateFlow.jsx`
- `rora-frontend/src/pages/verseGenerateLogic.js`
- `rora-frontend/src/verse-generate.css`
- `rora-frontend/src/pages/__tests__/verseGenerateLogic.contract.mjs`
- `rora-frontend/tests/visual/verse-assembly-overlay.spec.ts`

## Verification

- Source contract: 23/23 passed.
- Targeted JSX and contract-test ESLint: passed with no findings.
- Focused Playwright browser suite: 2/2 passed across 1440×1000 desktop and 390×844 phone.
- Browser coverage includes the form, 1080px desktop panel, 0.1 focus border, desktop-only metadata, centered privacy controls, assembly progress, completed result, and repeat assembly to the `-2` address.
- `npm run build`: passed; prebuild contracts passed 18/18 and 9,267/9,267 before Vite built 2,432 modules.
- `git diff --check`: passed.
