# Main inbox motion and layout refinement

Date: 2026-08-26  
Status: implemented and verified

## Scope

This pass refined the Rora Main inbox overlay's opening and closing motion, content-driven height changes, width, scrolling surfaces, row metadata/actions, destructive states, bulk-selection toolbar, and live row arrival/removal behavior. Inbox event semantics, read-state contracts, API contracts, and backend persistence are unchanged; background list reconciliation is now silent while the panel is already open.

## Findings before the change

- The component returned `null` as soon as `open` became false, so CSS had no mounted element to animate during close.
- A `320px` panel minimum kept a short or empty inbox artificially tall.
- Item removal and filter changes changed the intrinsic panel height immediately, with no transitionable numeric height.
- The desktop panel width was capped at `520px`, causing `Mark all read` to wrap beside the filter rail.
- Both the horizontal filter scrollbar and vertical event scrollbar used the browser's generic `thin` treatment without the narrower WebKit dimensions requested here.
- Completed lists rendered a dedicated `End of inbox` footer and separator.
- Row metadata and row actions were stacked, while the bulk-selection count sat between controls.
- Selection used the global blue accent through `--main-accent`; the request-category edge also carried a blue tint.
- Several inbox controls used rounded rectangles rather than circular icon controls or pill-shaped text controls.

## Fixed

### Motion and adaptive height

- Added a mounted presence phase: the panel now remains mounted for 300ms after close begins, allowing opacity and transform exit transitions to finish.
- Added a two-frame entrance so the hidden and visible states are painted separately instead of snapping directly to the final state.
- Added content measurement with `ResizeObserver`; a numeric panel height now transitions when filters, loading states, selection mode, pagination, or notification dismissal changes the rendered height.
- Removed the fixed minimum panel height. Short and empty inbox states now contract to their actual content, while long inboxes remain bounded and scroll internally.
- Added a reduced-motion rule that collapses the transitions for users who request reduced motion.

### Shape, width, and scrolling

- Increased the desktop target width from 520px to 608px while preserving viewport clamping and the existing narrow-screen override.
- Kept `Mark all read` on one line and made it a pill control.
- Set the filter rail scrollbar to 1px in WebKit and the event list scrollbar to 2px; both retain Firefox's smallest standard `thin` fallback.
- Increased only the outer panel border from the shared 10% border token to 13.5% white opacity and added a very faint inner edge.
- Removed the completed-list footer and `End of inbox` metadata entirely. The compact footer remains only when `Load more` is actionable.

### Row and selection layout

- Added a single row footer: notification metadata stays left and applicable action/dismiss controls align right on the same line.
- Reduced action and selection typography and converted icon controls to circles and text controls to pills.
- Reordered selection mode so the selected-count metadata is left aligned and both `Select all` and `Delete selected` are grouped on the right.
- Made the dismiss button and danger actions use a clear red hover/focus state.
- Replaced all inbox-local blue selection treatments with red: active delete mode, selected rows, and selected check controls.
- Replaced the request bucket's blue-tinted edge with a neutral edge; no blue accent remains in the inbox-specific rules.

### Follow-up alignment and filter motion

- Reordered the title line to `Inbox` followed by the `Rora Main` metadata and aligned both on one baseline.
- Vertically centered the title group and all three circular header actions on the same axis.
- Added a red hover/focus treatment specifically to the close action while retaining the existing red delete-mode treatment.
- Normalized every filter pill and `Mark all read` to a 30px border-box height, fixed line height, and centered flex alignment.
- Reduced the horizontal filter scrollbar from 2px to 1px and the vertical event scrollbar from 3px to 2px in WebKit. Firefox retains its smallest standard `thin` rendering.
- Keyed the inbox list by filter and added a subtle 200ms opacity/vertical entrance, so Requests, Content, Mentions, and Social no longer snap between rendered states. Reduced-motion preferences disable it.

### Follow-up clipping, notification badges, and live row motion

- Removed the desktop filter rail's marginal horizontal overflow entirely. The 608px desktop panel fits all filters and `Mark all read` on one line, while narrow phone layouts wrap filters instead of requiring a horizontal scrollbar.
- Wrapped only the six filter controls in a subtle bordered, translucent pill with a fully rounded outer radius and 16px horizontal inset. `Mark all read` remains a visually separate action outside that pill.
- Reduced the `Rora Main` title metadata to `.57rem`, lowered its contrast, and retained baseline alignment with the 1rem `Inbox` title so the hierarchy is unambiguous.
- Increased notification avatars from 34px to 38px, fixed their layout wrapper at 40px, and moved a smaller 16px event badge to the avatar's exact bottom-right edge.
- Reduced the event glyphs to a consistent 9px box and centered them with CSS grid inside a translucent, subtly blurred badge. This prevents differing Lucide glyph shapes from appearing off-axis or oversized relative to one another.
- Locked the dismiss control to a 22px square/circle with fixed flex dimensions, a centered 11px glyph, and the existing red destructive hover treatment. Shared button rules can no longer stretch it into an oval.
- Added a 220ms row exit phase that fades, translates, and collapses individual or bulk-dismissed notifications before the existing optimistic dismissal runs.
- Added a subtle row entrance animation. Realtime inserts and the 25-second reconciliation poll now refresh the visible inbox silently, so a newly received request/card animates into the current section without replacing the list with skeletons.
- Silent background refresh failures preserve the usable list and current error-free surface; explicit opens, filter changes, refreshes, and retries retain normal loading/error feedback.
- Added reduced-motion coverage for row entrance and dismissal transitions.

### Compression regression correction

- The first dismissal-motion implementation gave the grid animation wrapper `min-height: 0` but left its default flex shrink enabled. With many notifications, the list flexbox compressed every wrapper to fit the list viewport instead of allowing the list to overflow vertically.
- Set every notification motion slot to `flex: 0 0 auto`. Rows now retain their natural content height, the existing vertical list overflow works again, and the same grid track can still collapse to zero during dismissal.

### Notification destination focus

- Shared Verse content notifications now prefer the exact canonical internal path, preserving Verse instance, runtime surface, and the `work`/`focusPostId` coordinate.
- The share service now gives the inbox emitter the backend-derived canonical navigation envelope already stored on the message, not the original client navigation hint.
- Verse lifecycle/platform notices that carry an ID but no slug now open the Verse Hub and focus the matching Verse instance instead of falling through to Feed.
- Verse Hub focus intents now accept Verse id, slug, or legacy template key. ID matching wins so multiple self-Verses built from one template do not collapse to the first card.
- The Hub replaces its current focus when an inbox intent arrives even if the user was already on the Verses section.
- Notifications with no valid destination remain in the inbox after being marked read instead of sending the user to an unrelated Feed section.

## Deferred

- Informational notices such as a removed Verse can intentionally have no navigation target because the destination no longer exists. Those rows are marked read in place rather than pretending there is a valid section to focus.

## Audit mismatches

- The production build retains the repository's existing large-chunk advisory. The build completed successfully.
- No authenticated visual-regression fixture exists for the Main inbox overlay, so verification used focused static checks and the production compilation rather than a golden screenshot comparison.
- `VersesSection.jsx` retains one pre-existing unused local (`subtitleUsername`) and a pre-existing hook advisory around `heroVisualState.current`; focused lint for the notification-focus change disabled those two unrelated rules. The changed focus dependencies themselves are complete.

## Verification

Passed:

- `npx eslint src/main/components/MainInboxOverlay.jsx src/main/components/MainInboxItem.jsx src/main/inbox/useMainInbox.js src/main/MainShell.jsx`
- `npm run build` in `rora-frontend`
  - Command Panel operations contract: 18/18
  - Command Panel freeze: 9400/9400
  - Vite production compilation: successful
- `git diff --check` on the two inbox components and inbox stylesheet
- Inbox-specific color scan: no blue/accent selection rules remain
- `node backend-logic/tests/messageInternalSharing.contract.mjs` — 19/19, including canonical inbox navigation handoff
- `node backend-logic/tests/inboxEventVocabulary.contract.mjs` — 31/31
- `node --check backend-logic/roraArch/services/feedInteractionService.js`

No database or production-data changes were required. The only backend change was the canonical navigation envelope passed to the existing inbox emitter; request/response and persistence contracts are unchanged.
