# Command Panel room-edit contract audit — 2026-08-23

> Resolution update: the target-selection and runtime-surface defects identified
> in this audit are fixed. See
> `docs/reports/command-panel-targeting-internal-navigation-fix-2026-08-23.md`
> for implementation evidence and current verification. The original findings
> below are retained as the pre-fix record.

## Outcome

The room and channel write endpoints remain separate, Verse-scoped, and owner-authorized. The command-panel selection experience is not intact.

The visible `Edit room / No room selected` state is caused by the panel mounting every declared control surface even when its matching runtime command was not emitted. Channel Hub only emits `owner:edit-room` when `routeState.activeRoomId` resolves to a live room. The Verse shell only auto-selects the first Channel Hub room on the Messages path, so opening Recipe Controls from another path can legitimately have rooms loaded but no active room target.

The same renderer defect is more misleading for `Edit channel`: the surface has no `subject` gate, so an absent `owner:edit-channel` command still produces empty fields and an apparently enabled Save button. The request binder ultimately refuses the missing `{channelId}` rather than sending to the wrong URL, but the UI offers a control that cannot succeed.

## End-to-end target flow

1. `verseNav.jsx` stores the current room and channel in `routeState.activeRoomId` and `routeState.activeChannelId`. First-room bootstrap is limited to the Messages path.
2. `commandRegistry.js` resolves `activeRoom` only by matching `routeState.activeRoomId` against `verseRooms`. It does not fall back to the first room.
3. `channelHubCommands.js` emits `owner:edit-room` only when `activeRoom` exists. Its payload carries the full selected room. It emits `owner:edit-channel` only when the active channel can also be resolved.
4. The compiled edit-room surface resolves its subject from `command.payload.room.id`, with `route.activeRoomId` as a fallback, and resolves that id against the declared `rooms` source.
5. `CommandPanelRecipeControlsSection` currently iterates all declared surface command ids, not the runtime commands that are actually present. It passes `null` for an absent command.
6. `CommandPanelControlSurface` treats only an existing command with `enabled === false` as disabled. A `null` command falls through to normal rendering.

This explains the screenshot exactly: create-channel reports `Pick a room first` because that command is always emitted in a disabled state; edit-room is absent but its declared surface still mounts; edit-channel is also absent but its declared surface still mounts with default values.

## What each editor can mutate

### Edit room

- Request: `PATCH /verses/{verseId}/rooms/{roomId}`
- Table/model: `verse_chat_rooms`
- Panel fields: `name`, `topic`
- Backend also accepts `sort_index`, but the panel and legacy room editor do not expose it.
- The room editor does not write channel rows or channel policies.
- `is_private` is displayed only during room creation; it is not mutable through the current room PATCH contract.

### Edit channel

- Request: `PATCH /verses/{verseId}/channels/{channelId}`
- Table/model: `verse_chat_channels`
- Panel fields: `name`, `topic`, `write_policy`, `read_policy`, `posting_mode`
- Accepted policy vocabularies are enforced in the model:
  - write/read: `members`, `mod`, `owner`
  - posting: `free`, `announcements`

The room and channel editors therefore do not overlap. Editing a room cannot alter its channels' mutable values.

## Safety and backend contract

The backend boundary remains intact:

- Both routes require authentication.
- Both routes call the canonical Verse-owner check.
- Both load the target row and verify its `verse_id` matches the route Verse before writing.
- Room and channel updates create Verse audit events.
- Unknown channel-policy values are rejected as client errors.
- An unresolved declared path parameter is refused in the frontend before Axios is called, so the empty channel form cannot accidentally PATCH a broader route.

The write transport is therefore safe; the defect is target acquisition, form truthfulness, and runtime contract enforcement in the panel.

## Status classification

### Fixed

- None. This was an inspection request; no production behavior was changed.

### Partially intact

- The declarative surface schema is valid.
- Room and channel request/body mappings match their backend handlers.
- Authorization and Verse-target ownership checks are intact.
- Missing path parameters fail closed.

### Deferred

- Add explicit room selection inside Room and channel controls.
- Make channel selection depend on the chosen room.
- Re-seed/remount edit values when the target id changes so values from one target can never be submitted to another.
- Suppress or replace any declared surface whose runtime command is absent.
- Add browser tests for no target, target selection, target switching, correct request id/body, stale target, and permission denial.

### Audit mismatch

- `test:command-panel-phase2` passed 9,267 frozen checks, but the freeze contexts always seed Channel Hub with an active room and first channel.
- `test:command-panel-phase4` passed 17 command-panel checks and 130 resource checks, but it validates declaration shape and union command supply rather than the no-active-target render state.
- `channelHubRuntimeContract.mjs` passed 7 serializer checks; it confirms room/channel identity fields survive serialization but does not mount the editor.
- `validateCommandPanelSupply` reports the missing room/channel commands when run against a no-target runtime command list, but the live panel does not call that validator or apply equivalent per-surface gating.
- The frozen command inventory lists no known defect for `owner:edit-room` or `owner:edit-channel`; that entry is incomplete with respect to runtime target selection.

## Recommended repair boundary

The complete repair is an explicit, declared target selector rather than silently editing the first room:

1. Add a Room choice sourced from `verseRooms`.
2. Bind edit-room subject identity to that choice.
3. Filter the Channel choice to channels belonging to the selected room.
4. Bind edit-channel path identity and field seeds to the selected channel.
5. Key or reset form state by target identity while preserving in-progress edits for ordinary parent rerenders.
6. Render a clear selection empty state until the target exists; never render an actionable Save or Archive control without one.

This keeps the generic declaration model and existing backend service signatures intact while making the control understandable and usable from every Command Panel entry path.
