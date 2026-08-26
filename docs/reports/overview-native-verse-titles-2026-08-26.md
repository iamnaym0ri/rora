# Overview native Verse titles — implementation report

Date: 2026-08-26

## Outcome

Fixed. Overview subaccounts now render the exact compiled Verse instance name and the Verse's native title typography instead of inheriting one shared Aesthetic-style cursive face.

The same resolver is used by:

- desktop and tablet orbit cards;
- the full subaccount/overflow browser;
- the selected membership widget;
- the tablet selected-subaccount header;
- the phone subaccount switcher and selected card;
- the phone cockpit and actions sheet titles;
- enter-Verse and deactivate prompts.

## Root cause

Two independent leaks combined into the visible issue:

1. `VerseOrbitCard` and `VerseMembershipWidget` explicitly fell back to `main-verse-name-font`, a single Edu/cursive treatment used regardless of Verse identity.
2. Self-created Verses all share the legacy `aesthetic_club` template key. Overview looked up title styling by template metadata, so Reader, Showcase, Channel Hub, Hearth, Open Hours, Collection Atlas, and Discovery Loop could not receive distinct recipe-native fonts. Their exact recipe and compiled font live in the Verse payload, not the shared template registry.

Selected and phone titles also contained an explicit Aesthetic override, while some labels preferred cockpit/template names over the compiled instance name.

## Fixed

### Membership identity projection

`verseMembershipPayloadService` now projects the small scalar display-font coordinates from both supported compiled runtime locations:

- `manifest.runtime.designTokens.fontDisplay`;
- `manifest.runtime.themeTokens.fontDisplay`.

The selected value is exposed additively as `identity.nativeFontFamily`. Existing request and response fields and service signatures are unchanged. The projection remains scalar and does not reintroduce the large full-`compiled_payload` read into the 30-second Overview poll.

### Shared frontend resolution

`verseTitlePresentation` now resolves every Overview title with this priority:

1. a real Verse metadata font class for predefined Verses;
2. a recipe-native class for self-verses and rolling-deploy fallback;
3. the generic Verse font only when neither identity source is available.

The exact compiled `nativeFontFamily` is applied as the per-instance font family. Recipe classes retain native presentation details such as Reader/Hearth italics.

Recipe fallbacks cover Channel Hub, Hearth, Open Hours, Reader, Showcase Wall, Collection Atlas, and Discovery Loop. Founder Verses continue using their own metadata classes.

### Native names

Overview title surfaces now prefer `payload.identity.name`, which is the compiled owner-chosen Verse instance title, before cockpit fallbacks. The former special Aesthetic label decoration no longer rewrites selected, switcher, prompt, or card titles.

### Mobile overlay support

The shared mobile sheet primitives gained optional `titleClassName` and `titleStyle` props. They are backward-compatible and allow Overview's cockpit/action sheet headers to preserve the selected Verse's native identity.

## System mapping

| Change | Producer | Consumers | System effect |
| --- | --- | --- | --- |
| `identity.nativeFontFamily` | Membership payload service | Overview title resolver | Carries per-instance compiled title typography without a full JSON payload read |
| Recipe title fallback | Shared Verse card utility | Orbit card, membership widget, Overview responsive surfaces | Keeps native distinctions during rolling deployment and for legacy payloads |
| Compiled name preference | Membership payload + `verseNameOf` | Selected title, switcher, prompts, cards | Stops template/global labels from replacing owner-chosen Verse titles |
| Mobile title presentation props | Mobile overlay primitive | Overview cockpit and action sheets | Preserves Verse identity in phone overlays without changing other call sites |

## Audit mismatch

Resolved. The removed `main-verse-name-font` block and its comment declared one cursive face to be “A Verse's NAME, wherever it is written in Main.” That implementation rule conflicted with the system's recipe-native and compiled per-instance identity. No active Overview title consumer uses that global class now.

## Partially fixed

None for the requested Overview title path.

## Deferred

- Pixel-level browser/device visual review was not automated in this pass. Static behavior, contracts, lint, and production compilation are verified.
- Native title normalization outside Overview was not broadened beyond the shared mobile primitive support; unrelated Main/Verse surfaces were intentionally left unchanged.

## Database impact

None. No schema, data, policy, or production database changes were required.

## Verification

- `node tests/verseMembershipPayload.contract.mjs` — 53/53 passed.
- Focused ESLint for the five touched frontend JavaScript/JSX modules — passed.
- `node --check roraArch/services/verseMembershipPayloadService.js` — passed.
- `npm run build` in `rora-frontend` — passed, including the Command Panel prebuild contracts and Vite production build.
- `git diff --check` for the touched implementation files — passed.

