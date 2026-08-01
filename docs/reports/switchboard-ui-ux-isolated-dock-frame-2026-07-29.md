# Switchboard UI/UX — Borderless Mast, Framed Workspace, Isolated Dock

**Date:** 2026-07-29  
**Scope:** `chat_community.channel_hub` Switchboard presentation only

## Outcome

The Switchboard now uses a near-black shell canvas with no mast/header border or
shadow. The Floor and selected-channel stage are enclosed by one low-opacity
white hairline, while the context dock sits outside that frame as a detached
island.

On docked desktop layouts, the duplicate close button was removed from the dock
header. The close action in the mast context island is now a properly aligned
30×30 circular control and remains the single visible desktop close owner.

## Implementation

### Fixed

- Removed the mast's full-width bottom border and inset shadow.
- Replaced the mast gradient with `var(--sbw-bg)`, matching the Switchboard
  shell's near-black default canvas.
- Added `--sbw-workspace-frame: rgba(255, 255, 255, 0.12)`.
- Added one pointer-inert pseudo-element frame around `.sbw-body`.
- At the docked `>= 1300px` layout, the frame's right edge stops before the
  `288px` dock plus its two `14px` gutters. This keeps the dock outside the
  Floor/stage enclosure.
- Hid `.sbw-context-close` whenever the context surface is non-modal/docked.
- Changed `.sbw-ctxisland-dismiss` from 28×30 with a small radius to a centered
  30×30 circle.
- Kept focus on the active mast trigger when a desktop dock opens or switches
  concerns.
- Added docked Escape handling at the document level because focus now remains
  on the mast control rather than moving into the visually removed dock close
  control.

### Deliberate responsive exception

The pane-local close button remains present for modal overlays and phone/tablet
bottom sheets. Those layouts make the mast inert while open, so removing the
local close control there would leave touch users without an accessible dismiss
action. It is not shown in the wide desktop dock.

### Deferred

- No stored visual evidence PNGs were re-baselined; this task changed the live
  implementation and relevant interaction assertions only.
- Unrelated Switchboard redesign work already present in the working tree was
  preserved.

### Audit mismatch

- None for the requested behavior.

## Files changed

- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.tokens.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.shell.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.mast.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.context.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.responsive.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardContextPane.jsx`
- `rora-frontend/tests/visual/switchboard-r3a.spec.ts`
- `rora-frontend/tests/visual/switchboard-r6a.spec.ts`
- `rora-frontend/tests/visual/switchboard-r6b.spec.ts`

## Verification

| Check | Result |
| --- | --- |
| Desktop computed-style and interaction preview at 1600px | Pass |
| Phone modal preview at 390px | Pass |
| R6A desktop/phone focused Playwright set | 4 passed |
| R3A desktop single-close-owner Playwright check | 1 passed |
| R6B 60-switch lifecycle stress check | 1 passed |
| `switchboardContextMount.contract.mjs` | 25 passed, 0 failed |
| ESLint for the changed production JSX | Pass |
| `git diff --check` for touched files | Pass |
| `npm run build` | Pass |

The build still reports two unrelated CSS minifier warnings originating from
the existing comment text in `rora-frontend/src/verse-reader.css:43-48`; the
production build completes successfully.

---

## Follow-up refinement — mast hierarchy, dock alignment, and Floor motion

### Fixed

- Aligned the desktop context dock's top edge exactly with the chat/stage
  workspace by removing its former `8px` top margin.
- Reduced the dock corner radius from `14px` to `8px`.
- Removed the generated Verse crest/avatar from the domain mast.
- Increased the Verse title from `15px` to a responsive `24–30px`, switched it
  to the loaded Montserrat display family, and raised its visual weight.
- Increased channel-card titles from `13.5px` to `15px`.
- Increased the selected-channel title to `18px` and its kind icon to `20px`.
- Moved the channel kind/data-type label and policy metadata to the far edge of
  the stage masthead instead of leaving it attached to the title cluster.
- Promoted the wall's “The Floor” label to a centered `18px` title. The
  first-entry Floor title was also raised to a responsive `32–44px`.
- Tightened the default Switchboard surfaces to near-black values and explicitly
  painted the body canvas with the shell background.
- Connected the existing owner banner token (`--rora-banner-url`) to the mast.
  The image remains fully visible at the top and fades continuously into
  `--sbw-bg` at the bottom, without introducing a terminating border.
- Replaced conditional room-list mounting with an animated grid-track enclosure.
  Collapse/expand now transitions height, opacity, and position over 280ms.
- Collapsed room contents remain in the DOM for animation but receive `inert`
  and `aria-hidden`, preventing hidden channel cards from entering keyboard or
  assistive-technology navigation.

### Contract status

- Request/response contracts: unchanged.
- Switchboard service signatures and Supabase architecture: unchanged.
- Banner authority: unchanged; presentation reads the existing Config Core
  design-token projection.

### Additional files changed

- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardDomainMast.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardStage.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardRoomGroup.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboardBits.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.wall.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.stage.css`

### Follow-up verification

| Check | Result |
| --- | --- |
| Requested hierarchy/browser contract at 1440px | Pass |
| Animated collapse and inert-state browser contract | Pass |
| Desktop dock modality/focus regression | Pass |
| Phone modal focus regression | Pass |
| 320px horizontal-overflow regression | Pass |
| Wall roving-tabindex keyboard regression | Pass |
| Focused production JSX ESLint | Pass |
| `switchboardContextMount.contract.mjs` | 25 passed, 0 failed |
| Touched-file `git diff --check` | Pass |
| `npm run build` | Pass |

### Deferred and audit mismatches

- Deferred: stored historical evidence PNGs were not re-baselined.
- Audit mismatch: none for this request.

---

## Follow-up refinement — softer identity, aligned island, neutral composer

### Fixed

- Replaced the formal Montserrat Verse/Floor display treatment with the already
  supported `Delius Swash Caps` family and reduced both headings to `400`
  weight. The wall Floor title remains centered and is now `20px`.
- Increased the mast minimum height from `88px` to `104px`.
- Increased the context-control island width from `288px` to `304px` and added
  more internal padding.
- Bottom-aligned the control island with the top of the chat workspace at the
  desktop breakpoint. The dock itself now starts `8px` below that boundary,
  preserving its detached-island reading.
- Updated the fixed global Command launcher offsets to match the new mast
  height and island width.
- Standardized the control island, chat top-right corner, and context dock to
  `12px` radii. Phone context sheets are inset from the viewport and retain the
  same `12px` radius on all four corners.
- Rebuilt the island dismiss control with flex centering, content-sized width
  and height, `7px` padding, a square aspect ratio, and a `50%` radius.
- Removed the workspace frame's left edge while retaining the low-opacity frame
  around the remaining Floor/chat working surface.
- Converted every default Channel Hub base surface from blue-black/navy values
  to neutral grayscale near-black values. Switchboard still reads the sanctioned
  `--rora-bg-base` owner token, so an explicitly configured owner theme can
  override the neutral default.
- Increased the message field from `42px` to `50px`, reduced the composer
  footer's bottom padding, and kept the send control vertically centered beside
  the field.
- Moved the attachment action inside the field as a centered `34px` circle and
  replaced the paperclip with a Plus icon.
- Kept the send action outside the field as a centered `46px` circle and
  replaced the paper-plane icon with an upward arrow.
- Removed the shared focus rule's radius override so circular controls stay
  circular while keyboard-focused.

### Accessibility and contract status

- The composer field is now a non-label wrapper so it can legally contain both
  the textarea and attachment button. The textarea carries its accessible name
  directly through `aria-label`.
- Send, attachment, retry, draft, and keyboard controller contracts are
  unchanged.
- Request/response contracts, backend functions, Supabase architecture, and
  service signatures are unchanged.
- Desktop continues to expose one close owner in the mast island. Modal
  phone/tablet surfaces retain the pane-local close control because the mast is
  inert while a modal is open.

### Additional files changed

- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/src/selfVerseCommandLauncher.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardComposerFrame.jsx`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.tokens.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.mast.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.context.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.shell.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.wall.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.stage.css`
- `rora-frontend/src/blocks/features/channel-hub/switchboard/switchboard.responsive.css`
- `rora-frontend/switchboard-harness.html`
- `rora-frontend/switchboard-composer-harness.html`
- `rora-frontend/tests/visual/switchboard-r3a.spec.ts`
- `rora-frontend/tests/visual/switchboard-r6a.spec.ts`

### Follow-up verification

| Check | Result |
| --- | --- |
| Typography, island/stage geometry, neutral background, composer-control browser contract | Pass |
| Room collapse animation and hidden-content inert state | Pass |
| Desktop non-modal dock/focus contract | Pass |
| 320px open-context overflow regression | Pass |
| 390×480 constrained-height modal/radius regression | Pass |
| Enter, attachment-only send, and keyboard send regression | 3 passed |
| Production JSX ESLint | Pass |
| Touched-file `git diff --check` | Pass |
| `npm run build` | Pass |

The production build retains two pre-existing CSS-minifier warnings from comment
text in `rora-frontend/src/verse-reader.css`; it completes successfully.

### Deferred and audit mismatches

- Deferred: no deliberate historical screenshot-baseline migration was
  performed. Focused visual tests may refresh their existing evidence outputs.
- Audit mismatch: none for the requested behavior.

---

## Follow-up correction — full Verse canvas and title-aligned controls

### Fixed

- Corrected the background authority at the actual `.verse-surface` runtime
  root instead of relying only on nested Switchboard CSS. This removes the
  blue-black design-token cast from the entire live Verse.
- Established a deliberately restrained grayscale depth sequence:
  - Verse viewport: `#09090a`
  - Switchboard shell/mast: `#0c0c0d`
  - Floor: `#0e0e0f`
  - Stage: `#101011`
- Kept the surfaces distinct enough to explain hierarchy without making any
  layer read as a light panel.
- Superseded the informal Delius display face with the more formal
  `Cormorant Garamond`.
- Increased the Verse title to a responsive `34–42px` at `500` weight. The
  Floor title continues to share the same family at `22px` and `500` weight.
- Removed the context-control island's bottom alignment with the chat. On
  desktop its vertical center now matches the Verse title group's vertical
  center.
- Added `--sbw-control-island-w: 365px`, a rounded 20% increase over the
  previous `304px` control-island measure.
- Kept `--sbw-context-w: 304px` independent, so widening the controls does not
  unnecessarily widen the People/Material/Refer content dock.
- Shifted the global Command launcher to the widened island's new reserved gap,
  preventing launcher/control overlap.

### Runtime and contract status

- Switchboard surface colors are stamped only on the Switchboard presentation
  branch in `Verse.jsx`.
- Owner accent and banner behavior remain intact; only the default Switchboard
  background hierarchy is standardized.
- Request/response contracts, backend behavior, Supabase architecture, and
  service signatures remain unchanged.

### Verification

| Check | Result |
| --- | --- |
| Live Verse root computes to `rgb(9, 9, 10)` | Pass |
| Switchboard shell computes to `rgb(12, 12, 13)` | Pass |
| Shell → Floor → Stage luminance remains ordered and below `rgb(17, 17, 18)` | Pass |
| Cormorant title family, `500` weight, and minimum `34px` size | Pass |
| Island/title center alignment and exact `365px` width | Pass |
| Dock remains `304px` with its existing workspace frame offset | Pass |
| 1024px context-open overflow regression | Pass |
| 320px context-open overflow regression | Pass |
| 390×480 constrained-height regression | Pass |
| Visual inspection of current desktop dock evidence | Pass |

### Deferred and audit mismatches

- Deferred: no deliberate historical screenshot-baseline migration was
  performed. Focused tests may refresh their existing evidence output.
- Audit mismatch: none for this correction.

---

## Follow-up refinement — expanded mast, controls, and composer

### Fixed

- Increased the desktop mast height from `104px` to `124px`.
- Increased the formal Cormorant Verse title from `34–42px` to a responsive
  `40–50px`.
- Promoted the dynamic `/ channel` label from `12px` to `16px`, increased its
  separation from the Verse title, and added a restrained `500` weight.
- Increased the control island padding to `12px 13px 13px`.
- Changed the People, Material, and Refer controls to share the available width
  evenly, increased each control to `34px` high, and raised horizontal padding
  from `6px` to `10px`.
- Increased the gap between island controls from `4px` to `7px`.
- Added a danger-red hover treatment to the mast close control, including red
  icon color, translucent red border, and danger wash background.
- Made the chat workspace's top-right `12px` radius state-aware:
  - `open` and `closing`: `12px`
  - settled `none`: `0px`
- Kept the radius through the short exit animation so the dock does not produce
  a visual snap while leaving.
- Increased the composer field from `50px` to `56px`, raised its internal
  padding to `15px 18px 15px 62px`, and increased its radius from `12px` to
  `16px`.
- Shifted the internal Plus attachment control to preserve balanced spacing
  inside the larger field.
- Re-centered the global Command launcher for the new `124px` mast.

### Verification

| Check | Result |
| --- | --- |
| Mast computes to `124px` | Pass |
| Verse title computes to at least `40px` | Pass |
| Dynamic channel label computes to `16px` | Pass |
| Island padding and `7px` tool gap | Pass |
| Three controls are equal and each at least `90px` wide | Pass |
| Close hover resolves to `rgb(224, 97, 110)` | Pass |
| Open dock chat radius is `12px` | Pass |
| Settled closed chat radius is `0px` | Pass |
| Composer computes to `56px` and `16px` radius | Pass |
| Desktop non-modal context/focus regression | Pass |
| 1024px and 320px overflow regressions | Pass |
| 390×480 constrained-height regression | Pass |
| Current desktop evidence inspected visually | Pass |

### Contract status

- Presentation-only changes; no request/response contract changes.
- No backend, Supabase, moderation, auth, or service-signature changes.

### Deferred and audit mismatches

- Deferred: no deliberate historical screenshot-baseline migration was
  performed. Focused tests may refresh their existing evidence output.
- Audit mismatch: none for this refinement.
