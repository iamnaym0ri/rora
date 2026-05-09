# Channel Hub Recipe — Implementation Report

**Date:** 2026-05-08
**Branch:** `phase11ux/chat-community`
**Recipe:** `chat_community / channel_hub`
**Pass scope:** Backend recipe registration + frontend block scaffolds + scoped CSS. First Chat Community recipe.

---

## 1. What landed

### Backend (compiler / manifest)

- **`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`**
  - Added builder schema fields: `recipe` and `recipeStarter` (lowercase-snake pattern).
  - Added block allowlist entries: `chatroomRail`, `channelList`, `channelStage`, `ownerSetup`, `channelEmptyState`.

- **`backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`**
  - Added `recipes.channel_hub` overlay under the `chat_community` archetype with:
    - `regionPolicy.shape = 'four_region_chat'` (5 regions: `topbar`, `rail`, `left`, `center`, `right`).
    - Recipe-bound behavior hints: `chatPresence`, `chatUnread`, `chatInvite`.
    - Three named starters: `cozy_crew`, `topic_network` (default), `staff_and_stage`.
  - Exported `getRecipeDefinition(archetypeId, recipeKey)`.

- **`backend-logic/verseArch/templateCompiler/validator.cjs`**
  - Added `'rail'` to `VALID_REGIONS`, `'chat_hub'` to `VALID_LAYOUTS`.

- **`backend-logic/verseArch/templateCompiler/behaviorContract.cjs`**
  - Registered new `policy` behaviors: `chat.unread`, `chat.invite`. Both have defaults + minimal validators.

- **`backend-logic/verseArch/templateCompiler/compiler.cjs`**
  - Resolves `recipe` + `recipeStarter` from the builder config; unknown recipe ids → warning + base archetype fallback.
  - Stamps `manifest.recipe` with `key`, `label`, `userFacingName`, `starter`, and `starterStructure` (chatrooms + channels frozen at create-time, plus suggestedChannels).
  - `buildRegionPolicy(archetype, recipe)` lets the recipe overlay replace the archetype base.
  - `buildBehaviors` folds `recipe.chatPresence` into `chat.presence`, and emits `chat.unread` / `chat.invite` only when a recipe is in play.
  - New helper `mergeStarterChatrooms(builderRooms, recipeStarter)` merges starter rooms into the legacy `{name, topic, is_private}` payload shape (owner-supplied rooms win on slug/name collision).
  - New `buildMessagesRoute` branch for `recipe.key === 'channel_hub'`: emits `layout.type = 'chat_hub'` with `topbar | rail | left | center | right` regions and the new feature types (`chatroomRail`, `channelList`, `channelStage`, `chatroomMembers`).

### Frontend (blocks / layout / CSS)

- **New layout** in `rora-frontend/src/layout.jsx`: `ChatHubLayout` (5-region grid with topbar across the top and a 4-column body).
- **`Verse.jsx`**: imported `ChatHubLayout`, registered `chat_hub` in the `renderLayout()` switch, imported `verse-channel-hub.css`, and added `chatroomRail`/`channelList`/`channelStage` to `SELF_VERSE_FULL_SURFACE_BLOCKS` so they render without card chrome.
- **New blocks** under `rora-frontend/src/blocks/features/`:
  - `chatroomRailBlock.jsx` — vertical glyph rail of chatrooms; emits `ENTER_CHAT_ROOM`.
  - `channelListBlock.jsx` — channel browser for the active room; emits `SELECT_CHANNEL` with composite `${roomSlug}:${channelSlug}`.
  - `channelStageBlock.jsx` — thin wrapper around `ChatBlock`, forwards composite channelKey.
  - `ownerSetupBlock.jsx` — owner-facing setup card scaffold.
  - `channelEmptyStateBlock.jsx` — empty-state surface with `ui.kind` variants for the recipe's nine empty states.
- **`blockPayload.js`**: registered all five new types.
- **New CSS** at `rora-frontend/src/verse-channel-hub.css`, fully scoped under `[data-region-policy="four_region_chat"]`. Three breakpoints: desktop (`64px / 256px / 1fr / 280px`), tablet (channels collapse), mobile (rail/right hidden, conversation full-width).

---

## 2. Data-model decision: composite channelKey bridge

The blueprint requires a `Verse → chatrooms → channels → messages` hierarchy. The current substrate has `verse_chat_rooms` but no `verse_chat_channels` table; messages are dual-keyed by either `room_id` or `(verseType, channelKey)`.

**Decision (v1):** bridge the channels layer via the composite key `${roomSlug}:${channelSlug}`. The compiler emits this composite into `data.channelKey` / `behavior.channelKey` on the `channelStage` feature, and the existing chat substrate persists/fetches messages keyed off the composite without any schema migration.

**Tradeoff:** real per-channel rows (and per-channel restriction enforcement at the DB layer) require a follow-up migration that promotes channels to a first-class table. v1 enforcement of `writePolicy` / `readPolicy` is presentational only — the manifest declares the policy, the frontend respects it, but the backend write path does not yet reject a forged channelKey from a non-conforming role. This is documented as known-deferred in the QA report.

---

## 3. Predefined safety

- The recipe overlay is gated on `builderConfig.recipe`. With no recipe field, `manifest.recipe` is `null`, `runtime.regionPolicy.shape` stays `three_region`, the messages route layout stays `chat`, and `chat.unread` / `chat.invite` are not emitted. Verified via probe (see QA report).
- All Channel Hub CSS is scoped under `[data-region-policy="four_region_chat"]`, which is only set when the recipe is active. Predefined verses do not match this selector.
- New block types live alongside the existing registry; predefined dispatch tables are untouched.

---

## 4. Behavior posture

| Policy ID       | Default                                     | Owner-mutable via |
|-----------------|---------------------------------------------|-------------------|
| `chat.presence` | `pollMs: 2500`, `heartbeatMs: 30000`        | `behaviorOverrides` |
| `chat.unread`   | `lastReadAt`, per-channel + chatroom + verse mute | `behaviorOverrides` |
| `chat.invite`   | 7-day expiry, owner can toggle never-expire | `behaviorOverrides` |

All three are validator-gated through `behaviorContract.cjs` so unknown ids and bad shapes are rejected at compile time.

---

## 5. Known follow-ups

1. **Channel switching wiring.** `SELECT_CHANNEL` intent is emitted from `channelListBlock`, but the `channelStage` re-render is not yet driven by `routeState.activeChannelKey`. Wire this through the router/intent reducer in the next pass.
2. **Real channel persistence.** Promote the composite channelKey bridge to a `verse_chat_channels` table once owner-rename / owner-add flows ship.
3. **Restriction enforcement at write-path.** Backend should validate the composite channelKey against the manifest's recipe.starterStructure for `writePolicy`.
4. **Owner setup wiring.** `ownerSetupBlock` is presentational only; wire it to the owner control room.
5. **Tablet channel-tab switcher.** CSS hides the channel column at ≤1024px; a tab/drawer surface for channels is still TODO.
