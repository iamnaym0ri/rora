# Command Panel service-consent modal polish

Date: 2026-08-23

## Outcome

The service-attachment confirmation is now a calm, informative consent step
instead of looking like a destructive warning.

The owner sees:

- a connection icon rather than a warning triangle;
- `Connect “Service name”?` as the concise decision;
- the exact declared data the service can read;
- where the service's results will appear;
- a reminder that the owner can pause or disconnect it at any time;
- `Not now` and `Connect service` actions.

## Scope and behavior

Only `service.attach` receives the new `consent` presentation. Destructive and
consequential operations continue to use their existing presentation, warning
icon, severity, copy, and red treatment where applicable.

The attachment still passes through the same single-flight confirmation
boundary. Declining, pressing Escape, clicking the scrim, or losing the host
still resolves false and performs no write. Accepting still performs the same
service-binding request.

Service consent is internal-only. If the Command Panel dialog host is not
mounted, the request now refuses safely instead of falling back to the browser's
native confirmation UI. Existing native fallback behavior for destructive
actions outside this consent flow is unchanged.

## Accessibility

- Calm consent uses `role="dialog"`.
- Consequential confirmations continue to use `role="alertdialog"`.
- Neither creates a nested `aria-modal` inside the already-modal Command Panel.
- Existing sibling `inert`, focus containment, Escape handling, and exact focus
  restoration are unchanged.
- The title remains the accessible name and the explanatory paragraphs remain
  the accessible description.

## Visual changes

- Increased width, padding, and spacing only for consent presentation.
- Added a restrained green connection glyph and matching write-action border.
- Split the explanation into two short paragraphs with clearer hierarchy.
- Preserved the original geometry and icon treatment for destructive dialogs.
- Added a mobile-specific consent padding adjustment while retaining full-width
  stacked actions at the existing breakpoint.

Visual evidence:

- `rora-frontend/test-results/recipe-era/self-verse-recipe-construction/command-panel-service-connect-confirmation.png`

## Verification

- `node backend-logic/tests/confirmationBoundary.contract.mjs`
  - Passed: 31/31.
  - Confirms service consent cannot reach `window.confirm` while the existing
    destructive fallback remains intact.
- `npx playwright test tests/visual/self-verse-command-launcher.spec.ts --grep "service attachment is explicitly confirmed"`
  - Passed: 1/1 against the real Command Panel and service lifecycle path.
  - Confirms consent presentation, normal dialog semantics, connection icon,
    owner-control copy, action labels, no premature write, and successful attach.
- `npm run build` in `rora-frontend`
  - Passed, including Command Panel operations 18/18 and freeze 9,267/9,267.
- `git diff --check`
  - Passed.

The Vite build retained its existing large-chunk warning; it did not produce a
build failure.

## Status classification

### Fixed

- Service attachment no longer looks or reads like a dangerous operation.
- The modal clearly explains data access, result placement, and owner control.
- Action labels now describe the actual choice.
- Service attachment can only be confirmed in the internal Command Panel modal.
- Destructive confirmation semantics and styling remain intact.

### Partially fixed

- None.

### Deferred

- None.

### Audit mismatch

- The confirmation contract previously required a literal `alertdialog` for
  every confirmation. That was correct for destructive actions but incorrect
  for ordinary service consent. The contract now enforces the conditional role
  while retaining the no-nested-`aria-modal` invariant.
- The previous browser proof covered the mounted internal-modal path but did not
  exercise the no-host browser fallback. That gap is now covered by the contract
  test and the consent path refuses before native confirmation can be called.

## Data and contract impact

- No database changes.
- No service-binding endpoint or payload changes.
- No recipe or telemetry contract changes.
- The presentation metadata remains internal to the shared confirmation
  boundary.
