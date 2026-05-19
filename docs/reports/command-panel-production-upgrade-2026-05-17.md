# Command Panel Production Upgrade — Implementation Report

Date: 2026-05-17
Source brief: `docs/parking2.md`
Branch: `phase11ux/chat-community`

This pass turns the upgraded Command Panel primitive into a production-grade
Verse control center: every visible/enabled command now resolves to a real
sheet or to an honest unavailable/deferred surface — no silent no-ops left
in the panel.

---

## Fixed

- **`OPEN_DEFERRED_FEATURE` handler** (parking2 §3.1) — `verseNav.jsx` now
  routes the intent to a new `deferredFeature` action sheet that surfaces
  feature label, status, description, recipe key, archetype, role, source
  command, and any extra payload. A `DEFERRED_FEATURES` metadata map
  covers the channel_hub set (`channel_stats`, `verse_stats`,
  `moderation_queue`, `restricted_channels`, `support_status`,
  `recipe_diagnostics`) plus a graceful fallback for unknown keys.
- **`OPEN_MEMBER_LIST` handler** (parking2 §3.2) — new `memberList` sheet
  renders a read-only roster grouped by OWNERS / MODS / MEMBERS using
  the same data the member rail consumes. Owners get the existing
  `+ Invite` shortcut; members never see privileged controls.
- **`runtime.commandPanel.enabled` enforcement** (parking2 §3.3) —
  `getVerseCommands` returns `[]` when the flag is `false`,
  `OPEN_COMMAND_PANEL` / `OPEN_COMMAND_HELP` refuse to open the overlay,
  and `CommandPanelBlock` ships a disabled-state render
  (`data-disabled="true"`) when it does mount. A new `isCommandPanelEnabled`
  helper is exported from `commands/commandRegistry.js`.
- **Manifest-declared command hardening** (parking2 §3.4) —
  `providers/manifestCommands.js` now defines an allowed shape, with
  `validateManifestCommand(cmd)` and `sanitizeManifestCommand(cmd)`
  helpers. Invalid commands are dropped with a `console.warn`, unknown
  groups collapse to `other`, payloads are coerced to plain JSON,
  required-role is whitelisted, and every entry is source-tagged as
  `manifest`. Malformed entries never crash the panel.
- **Real Channel Hub command destinations** (parking2 §3.5) — new sheets:
  - `supportStatus` (live `supportState` view, no fake "ok").
  - `recipeDiagnostics` (owner-only read-only client snapshot — verse id,
    recipe key, archetype, active room/channel, counts, capability flags,
    group config, manifest command count).
  - `verseStats` (rooms / channels / members / pins / pending access /
    setup completion; message volume + active users explicitly marked
    `data-availability="unavailable"`).
  - `moderationQueue` (honest unavailable state — backend not wired).
  - `restrictedChannels` (lists channels with non-public read/write
    policies pulled from already-hydrated rooms; empty state when none).
  Channel Hub commands now point at `OPEN_SUPPORT_STATUS_SHEET`,
  `OPEN_RECIPE_DIAGNOSTICS_SHEET`, `OPEN_VERSE_STATS_SHEET`,
  `OPEN_MODERATION_QUEUE_SHEET`, and `OPEN_RESTRICTED_CHANNELS_SHEET`.
- **Archetype resolver** — extended `resolveArchetype` to also read
  `manifest.runtime.archetype` and `rawPayload.verse.builder_config
  .archetype`, so the compiled fixtures wire the `chat_community`
  archetype provider (which the previous shape silently skipped).

## Partially fixed

- **Stats sheet** — local counts only. Message volume and active-user
  rows render as `unavailable` instead of being faked. Implementing a
  real activity backend remains a future task; flagged inline in the
  sheet body.
- **Moderation queue sheet** — honest unavailable state only. A real
  moderation backend (reports, queue, action history) is out of scope
  for this pass per parking2 §10 ("invent a full moderation backend
  unless existing repo patterns already support it").

## Deferred

- No "ramp" or "removal" date is attached to the still-deferred surfaces
  (moderation reporting, full stats); they are honest unavailable today
  and the sheets explain why.
- `command:help` keeps reusing the panel with a `?search=help` seed
  rather than getting its own dedicated help surface. Acceptable for
  now; revisit when more global commands ship.

## Not implemented

- No backend changes. Per parking2 §10, this pass keeps backend
  contracts untouched.
- No new compiler manifest fields. The existing
  `runtime.commandPanel.{enabled,groups,capabilities,commands}` slot
  is sufficient — only the runtime validation/handling tightened.

## Verification run

- `npm --prefix rora-frontend run build` — **PASS** (vite v6.4.1, 2001
  modules, 13.95 s).
- `npm --prefix backend-logic run check:syntax` — **PASS** (every
  `node --check` returned 0).
- `node rora-frontend/tests/smoke/commandPanel.smoke.mjs` — **PASS**
  (28/28 assertions). Covers Channel Hub owner real-destination set,
  member role disablement, future-recipe + manifest composition,
  validator/sanitizer happy + sad paths, `enabled=false` returns `[]`,
  capability filter drops moderation.
- `npx playwright test tests/visual/channel-hub.spec.ts -g "command
  panel|Cmd\+K|topbar|parking2" --reporter=line` — **PASS** (13/13).
  The 4 pre-existing phase-4 gates plus 9 new parking2 gates:
  - support:status → support-status sheet.
  - diagnostics:recipe → diagnostics sheet (owner only).
  - stats:verse-overview → verse-stats sheet with `message_volume`
    flagged `data-availability="unavailable"`.
  - moderation:queue → honest unavailable sheet.
  - moderation:restricted-channels → restricted-channels sheet.
  - comms:view-members → member-list sheet.
  - manifest capability `moderation=false` hides moderation commands.
  - manifest `commandPanel.enabled=false` renders the disabled notice
    (panel either refuses or mounts with `data-disabled="true"`).
  - Manifest-declared commands render for `future_recipe`, malformed
    entries are dropped, and the surviving entry routes through verseNav
    (proven by `OPEN_INVITE_SHEET` opening the invite sheet).

## Verification not run

- Full Playwright suite — only the focused command-panel slice was run
  per parking2 §8 wording. Other specs were not touched, but the
  action-sheet registry only grew (no existing key changed), and the
  new intents are additive verseNav cases.

## Known risks

- **Sheet density.** The new sheets reuse `v-sheet-*` classes for
  visual consistency but ship a lot of read-only rows. If a future
  recipe ships many manifest-declared diagnostics, the recipe-diagnostics
  sheet could grow tall on mobile. Mitigation: the sheet already caps at
  `maxHeight: 85vh` and scrolls internally.
- **Manifest command shape.** Future recipes can ship arbitrary intents
  via `runtime.commandPanel.commands[]`. The validator gates id/label/
  intent strings, but `verseNav` is still authority for which intent
  strings actually do anything — an unknown intent silently no-ops in
  the verseNav default branch. Recipes are expected to ship intents
  that match a verseNav case.
- **Archetype resolution change.** `resolveArchetype` now also reads
  `manifest.runtime.archetype`. The pre-existing fixtures relied on
  this being absent; the change is additive (older shapes still
  resolved by the first matching slot) but worth noting if a future
  fixture wants to disable archetype commands by clearing the runtime
  field.

---

## Now-live commands (Channel Hub, owner)

- Navigation: `nav:room:<id>`, `nav:channel:<id>`, `nav:open-rules`.
- Communication: `comms:focus-composer`, `comms:invite`,
  `comms:view-members`.
- Owner: `owner:create-room`, `owner:create-channel`, `owner:edit-room`,
  `owner:edit-channel`, `owner:access-requests`.
- Design: `design:customize`, `design:reset`.
- Setup: `setup:open-checklist` (+ runtime badge when pending).
- Support: `support:status` (live `supportState` view).
- Stats: `stats:channel-activity`, `stats:verse-overview` (local counts).
- Moderation: `moderation:queue` (honest unavailable),
  `moderation:restricted-channels` (live).
- Diagnostics: `diagnostics:recipe` (owner read-only snapshot).
- Verse: `verse:info`, `command:help`.

## Honest unavailable / deferred surfaces

- `moderation:queue` → backend not wired; sheet says so.
- `stats:*` → local counts only; activity volume marked `unavailable`.
- Any `OPEN_DEFERRED_FEATURE` payload from a future recipe → routes
  through the generic `deferredFeature` sheet with feature metadata.

## Behavior by recipe/context

- **Channel Hub (owner)** — full destination set above.
- **Channel Hub (member)** — owner-only commands stay visible but render
  disabled with a reason (e.g. "Owner only."). Member can still open
  member list and request channel access.
- **Future recipe** — archetype provider (e.g. `chat_community`) +
  manifest commands compose; channel_hub recipe provider does not run.
- **`commandPanel.enabled === false`** — `getVerseCommands` returns
  `[]`, intents refuse to open, and the panel renders a disabled
  notice if anything slips through.
