# Command Panel channel deep-link fix — 2026-08-23

## Outcome

Command Panel channel navigation is fixed. Selecting a `Go to channel` result
from Verse Home or another non-Messages section now opens the Verse's Messages
route with the requested room and channel active. Closing the Command Panel can
no longer restore the previous channel over the new selection.

The edit-channel experience also uses the newly declared target dropdown. The
selector lists every live channel with its parent room, such as
`Community / questions`. Selecting a target seeds the separate mutable Name,
Topic, read policy, write policy, and posting-mode fields. The Name field is
retained because channel renaming is part of the existing PATCH contract; it is
not used to locate the channel being edited.

Both edit controls now make that distinction explicit. Their live dropdowns
are labeled `Room to edit` and `Channel to edit`, automatically show the
currently active target, and list all available targets. The rename inputs are
labeled `Room name` and `Channel name` so they cannot be mistaken for target
lookup fields.

No endpoint, request body, backend service signature, authorization rule,
Supabase model, or database schema changed.

## Root cause

`SELECT_CHANNEL` previously called only React's `setRouteState`. It did not
write the selected channel to `routeStateRef`, persist it into
`location.state`, or navigate to `/messages`.

Successful client-state commands make the Command Panel close. Its
`CLOSE_OVERLAY` intent then called `patchState`, which merged from the still-old
`routeStateRef`. That second update replaced the newly selected channel with
the channel that was active before the command. The completion toast was real,
but it described only the first transient state update; no destination had
actually taken ownership.

Even without that race, launching the command from Verse Home would have left
the pathname on `/feed`, where the Channel Hub stage cannot render the selected
channel.

## Fixed

- Build the complete next room/channel route state synchronously from
  `routeStateRef.current`.
- Write the next state to both `routeStateRef` and React state before any
  overlay-close work can run.
- For Command Panel launches, remove ephemeral overlay state and navigate to
  `/verse/{verseSlug}/messages` with the selected state.
- Replace rather than add a redundant history entry when the command is
  launched while already on Messages.
- Mark the handler as the owner of the overlay handoff, preventing the panel
  from emitting a second stale `CLOSE_OVERLAY` update.
- Persist ordinary in-page Channel Hub selections into the current router
  entry while preserving their existing read-marker behavior.
- Added browser coverage that starts on Feed, selects `#questions`, checks the
  Messages URL and panel closure, reopens Recipe Controls, and requires the
  channel dropdown to retain channel `2012`.
- Deliberately regenerated the command freeze after review. The intended
  contract delta is `SELECT_CHANNEL`: destination shape changed from
  `client-state` to `navigate`, plus the corresponding handler hashes.

## Contract and safety audit

- The Channel Hub provider still emits the stable command id
  `nav:channel:{channelId}` and the existing `SELECT_CHANNEL` intent.
- The payload still carries the live room and channel records and numeric ids;
  no request/response shape changed.
- Selecting a channel still invokes the existing read-marker write for its
  numeric id.
- Edit channel still sends
  `PATCH /verses/{verseId}/channels/{channelId}` with `name`, `topic`,
  `write_policy`, `read_policy`, and `posting_mode`.
- Target identity comes from the dropdown's live channel record, not typed
  channel text.
- No unrelated backend function was modified.

## Verification

### Passed

- `npx playwright test tests/visual/self-verse-command-launcher.spec.ts --grep "channel hub targets edits"`
  — 1/1 passed in 59.8 seconds.
- `npx eslint src/verseNav.jsx` — zero errors. Two existing exhaustive-deps
  warnings remain elsewhere in the large callback/effect; the new router-state
  helper dependency was added.
- Command Panel operations contract — 18/18 passed.
- Command Panel freeze — 9,267/9,267 passed after deliberate regeneration.
- `npm run build` — passed; Vite transformed 2,432 modules.
- `git diff --check` — passed.

### What the browser proof establishes

1. `#questions` resolves from a non-active room while the current URL is Feed.
2. Executing it changes the URL to the Verse Messages route.
3. The Command Panel unmounts without a second close overwriting route state.
4. Reopening the panel and opening Recipe Controls shows channel `2012` already
   selected as `Community / questions`.
5. The selected channel's live values seed the editable form.
6. Saving that form still issues the expected scoped channel PATCH.

## Partially fixed

None in the reported deep-link, state persistence, or channel-target selection
scope.

## Deferred

- No live production channel mutation was issued. The browser test intercepts
  the request and validates its route id and complete mutable body. Existing
  backend ownership and cross-Verse checks remain unchanged.

## Audit mismatches outside this repair

- Three selected cases in `tests/visual/channel-hub.spec.ts` failed before
  exercising channel selection. Their historical fixture manifest is rejected
  by the current canonical presentation gate and renders `Switchboard is
  temporarily unavailable`; each then times out waiting for the retired
  `four_region_chat`/`.v-chat` readiness marker. The current-contract Command
  Panel browser fixture reaches the runtime and passes the repaired flow.
- The production build still reports the repository's existing large-chunk
  advisory. It is non-fatal and unrelated to routing.
