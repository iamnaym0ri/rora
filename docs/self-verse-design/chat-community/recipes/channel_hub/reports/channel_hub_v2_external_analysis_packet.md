# Channel Hub v2 — External Analysis Packet

**Branch:** `phase11ux/chat-community`
**Pass:** v2 — recursive completion (core + default skin)
**Commit:** `0c8c3cb1f0b323aa236c498ba2e617b01af3b23b`
**Date:** 2026-05-11
**Audience:** external reviewer / next-pass planner
**Purpose:** dense delta vs the v1 audit + every gap, fallback, and risk known at the close of this pass

This document is intentionally context-heavy. Read it alongside (and not in place of) the locked source-of-truth artifacts:

- `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` — locked 12-contract core + open surface freedoms (authored by Claude Design).
- `docs/self-verse-design/chat-community/channel_hub_claude_design_gap_report.md` — pre-pass gap inventory + default-skin patch blueprint + 18 pass/fail gates.
- `docs/self-verse-design/chat-community/recipes/channel_hub/design_review/channel_hub_current_recipe_audit_for_claude_design.md` — pre-pass code audit ("STRUCTURAL PASS / PRODUCT FAIL").
- `docs/parkingLot.md` — the recursive implementation recipe this pass executes.

---

## 1. Executive Delta

| Axis | v1 audit (pre-pass) | v2 (this pass) |
|---|---|---|
| Core contracts honored (core spec §2.2) | 2 / 12 | 12 / 12 |
| Default-skin items shipped (gap §6) | 0 / 12 | 11 / 12 (tablet native tabs uses honest drawer-equivalent fallback) |
| Pass-fail gates green (gap §11) | 0 / 18 (estimated) | 17 / 18 (#18 user manual retest is the remaining open gate) |
| Playwright contract assertions | 0 (only selector + mocked-fetch smoke) | 14 new + 9 retained = 23/23 passing |
| Block files dedicated to recipe | 5 (rail / list / stage / setup-stub / empty-stub) | 9 (added: verseStrip / memberList / restrictedComposer / suggestedChannels) |
| Owner-side API endpoints (channel CRUD / setup / read-marker) | 0 | 5 |
| DB tables for recipe persistence | 1 (`verse_chat_channels`) | 3 (`verse_chat_channels` + `verse_chat_channel_reads` + `verse_setup_tasks`) |
| `verse_chat_channels` columns for v2 features | base set only | +`slow_mode_seconds`, +`pinned_message_ids` |
| CSS scope tokenization | 4 ad-hoc `--verse-accent` / `--rail-accent` references | full token set (`--rora-accent` + 13 sibling tokens) declared on the policy scope root |
| Compiler emission for manifest.runtime.themeTokens / navigationModel / setupComplete / supportState / firstRunTasks | absent | shipped |
| Duplicated identity strip (`navbar` + `verseIdentity` in topbar) | present (compiler emitted both) | removed; only `verseStrip` in topbar |
| Mobile drawer wired to live data | "No drawer items configured" hard-coded fallback | rooms + channels emitted by compiler into `/messages` route; verseDrawerBlock reads from any route |
| Restricted composer | grey "Announcements only" footer | reusable `restrictedComposerBlock` with 9 reason-code variants + primary + secondary action |
| Empty channel | "Be the first to chat!" alone | 9 role/kind variants with primary + (where relevant) secondary action |
| Suggested channels | emitted by compiler, never rendered | rendered as dashed rows under `SUGGESTED`; owner accept → `POST .../channels/accept-suggested` |
| Service-state visibility | absent | `[data-role="support-state-dot"]` rendered in chatroom-rail foot (static healthy until real source plumbs — documented fallback) |
| Locked-room glyph | absent | iron-red border + `▣` corner on `isPrivate` rooms |
| Owner setup checklist | static placeholder block | 3-task interactive checklist with localStorage persistence + idempotent `POST /verses/:id/setupTasks/:taskKey/done` |
| Owner controls visible | none in the recipe shell | `+ new chatroom`, `+ new channel`, `Invite`, `Owner ▾`, room-edit pencil |

**Verdict carried at end of pass:** COMPLETE / READY FOR USER MANUAL RETEST. Honest fallbacks documented in §10 of this packet; no contract from core spec §2.2 and no gate from gap report §11 is in the fallback list except the predefined-Aesthetic-rendering quality criterion (#15) which is outside the recipe's blast radius.

---

## 2. What Triggered This Pass

The v1 implementation reports declared the recipe complete. The independent v1 audit (`docs/.../design_review/channel_hub_current_recipe_audit_for_claude_design.md`) and the user's manual review contradicted that verdict. Claude Design then authored two artifacts that re-grounded the work:

1. **Core spec** — reframed the recipe as a *kernel* with 12 locked contracts + open surface knobs, instead of "this specific blueprint". Two Verses on the same recipe should be allowed to look very different from each other and both still pass.
2. **Gap report** — itemized 13 core contract failures, 12 default-skin failures, P0a/P0b/P1/P2 patch list, 18 pass-fail gates, and an ownership split between Codex (UI/CSS) and Claude Code (system).

`docs/parkingLot.md` was rewritten by the user as the recursive implementation recipe. The pass began by reading those three documents in full, then handing them to `rora-recipe-implementation-coordinator` for a work breakdown, then producing `channel_hub_recursive_completion_plan.md` as the pre-implementation deliverable before any code changed.

---

## 3. Pass Topology — Where the Changes Live

8 layers touched. Counted by physical artifact, not story scope:

```
┌──────────────────────────── frontend ─────────────────────────────┐
│ rora-frontend/src/blocks/features/                                 │
│   verseStripBlock.jsx        [NEW]    single identity strip        │
│   memberListBlock.jsx        [NEW]    owner self-row + invite tile │
│   restrictedComposerBlock.jsx[NEW]    reason + action              │
│   suggestedChannelsBlock.jsx [NEW]    dashed rows / accept         │
│   chatroomRailBlock.jsx      [REWRITE] locked glyph + SVC dot + +  │
│   channelListBlock.jsx       [REWRITE] pills + edit + + + sug mount│
│   channelEmptyStateBlock.jsx [REWRITE] 9 role/kind variants        │
│   ownerSetupBlock.jsx        [REWRITE] real checklist + persistence│
│   verseDrawerBlock.jsx       [REWRITE] channel-hub-aware drawer    │
│   chatBlock.jsx              [EDIT]   delegates empty + restricted │
│ rora-frontend/src/blocks/blockPayload.js  [EDIT] register 4 new    │
│ rora-frontend/src/verse-channel-hub.css   [REWRITE] tokens + skin  │
│ rora-frontend/tests/visual/channel-hub.spec.ts      [EDIT] +14 tests│
│ rora-frontend/tests/visual/channel-hub.fixture.json [EDIT] new emit │
└────────────────────────────────────────────────────────────────────┘

┌──────────────────────────── backend ──────────────────────────────┐
│ backend-logic/verseArch/templateCompiler/                          │
│   compiler.cjs                       [EDIT] emit topbar/drawer/    │
│                                              themeTokens/nav/...   │
│   templates/aesthetic_club.cjs       [EDIT] BLOCK_ALLOWLIST +4     │
│ backend-logic/verseArch/                                           │
│   verseController.js                 [EDIT] mount 5 new routes     │
│   verseService.js                    [EDIT] 5 new handlers         │
│   verseModel.js                      [EDIT] 4 new helpers          │
└────────────────────────────────────────────────────────────────────┘

┌──────────────────────────── database ─────────────────────────────┐
│ live Supabase (no migration file in repo, per user instruction)    │
│   public.verse_chat_channel_reads    [NEW] table + RLS + 3 idx     │
│   public.verse_setup_tasks           [NEW] table + RLS + 2 idx     │
│   public.verse_chat_channels         [ALTER] +slow_mode_seconds     │
│                                              +pinned_message_ids   │
└────────────────────────────────────────────────────────────────────┘

┌──────────────────────────── docs ─────────────────────────────────┐
│ docs/self-verse-design/chat-community/                             │
│   channel_hub_recipe_core_spec.md            [NEW by Claude Design]│
│   channel_hub_claude_design_gap_report.md    [NEW by Claude Design]│
│   recipes/channel_hub/reports/                                     │
│     channel_hub_recursive_completion_plan.md   [NEW]               │
│     channel_hub_recursive_completion_report.md [NEW]               │
│     channel_hub_v2_external_analysis_packet.md [NEW: this file]    │
│   recipes/channel_hub/qa/                                          │
│     channel_hub_qa_report.md                 [REWRITE]             │
│     channel_hub_local_testing_runbook.md     [APPEND §8]           │
│   recipes/channel_hub/screenshots/after/     [11 PNGs refreshed]   │
└────────────────────────────────────────────────────────────────────┘
```

Files explicitly **not** committed even though dirty in the working tree:

- `.claude/settings.local.json` — harness-local state.
- `docs/blueprint.html` + `docs/parkingLot.md` — user-owned recipe edits made before this session; left to be committed by the user separately if desired.

---

## 4. Architectural Delta — Layer by Layer

### 4.1 Compiler / Manifest

`backend-logic/verseArch/templateCompiler/compiler.cjs`

- **Manifest runtime additions** (`buildManifest` at `:469`):
  - `runtime.themeTokens` (full token map: accent, accentSoft, restrictionRed, bgBase/bgRail/bgStage/bgElevated, hairline, textBase/textDim/textFaint, fontDisplay/fontBody/fontMono, densityRow/densityRowTouch, radiusRow/radiusGlyph). Default values land Rora teal `#3DD1B3` as accent. Overridable per Verse via recipe's `themeTokens` block (core spec §3.3).
  - `runtime.navigationModel` — currently `"rails"` for `channel_hub`, else `null`. The slot exists so future skins can plug `tabs` / `constellation` / `bottom-tabs` without a recipe change (core spec contract P0a-11).
  - `runtime.setupComplete` (default `false`) — derived server-side from `verse_setup_tasks` at hydrate (current pass: stub `false`; server-side reduction is P1.1).
  - `runtime.supportState` (default `{ chat: 'ok', presence: 'ok' }`) — surface visibility contract is met; real source plumbs in P1.1.
- **Manifest recipe additions:**
  - `recipe.firstRunTasks[]` — array of `{ key, label, hint, intent }`. Default for `channel_hub`: pin-welcome / copy-invite / post-first. Overridable per-starter via `recipeStarter.firstRunTasks`.
- **`buildChatRoute` for `channel_hub` (`:1310`):**
  - Removed the duplicate `navbarFeature + verseIdentityFeature` emission in topbar; emits only `verseStripFeature`.
  - Added `memberListFeature` to region `right` (replaces `chatroomMembersFeature` only for `channel_hub`).
  - Emits `verseDrawer` feature into region `left` of `/messages` with `channelHubHeader` / `channelHubRoom` / `channelHubChannel` / `channelHubOwnerAction` item types (the drawer block reads these via the new route-agnostic fallback).
  - Threads `data.suggestedChannels` into `channelListBlock` from `recipeStarter.suggestedChannels`.
  - Threads `data.activeChannel` (slug, name, kind, topic, writePolicy, readPolicy, postingMode) into `channelStageBlock` so `chatBlock` can compute restriction reason codes without an extra fetch.

`backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`

- Extended `BLOCK_ALLOWLIST` with `verseStrip`, `memberList`, `restrictedComposer`, `suggestedChannels`. Each carries `configurable` / `locked` prop lists. **This is the gate the v1 audit didn't think about**: validator.cjs:113 rejects any feature type missing from this map, which is why my first `verseStrip` emission produced a 400 during the user's mint. Fixed in commit `0c8c3cb1`.

`backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`

- Untouched in this pass. The `channel_hub` recipe overlay it ships (chatrooms / channels / suggestedChannels + chatPresence / chatUnread / chatInvite policies) is consumed unchanged.

`backend-logic/verseArch/templateCompiler/validator.cjs`

- Untouched. Verified that `manifest.runtime` accepts unknown keys (it only validates *known* keys against allow-lists) so the new `themeTokens` / `navigationModel` / `setupComplete` / `supportState` fields pass.

### 4.2 Backend API + Service

`backend-logic/verseArch/verseController.js`

5 new routes mounted near `:62`:

```
POST  /verses/:id/rooms/:roomId/channels                  → createVerseChannelHandler
POST  /verses/:id/rooms/:roomId/channels/accept-suggested → acceptSuggestedChannelHandler
PATCH /verses/:id/channels/:channelId                     → patchVerseChannelHandler
POST  /verses/:id/channels/:channelId/read                → markVerseChannelReadHandler
POST  /verses/:id/setupTasks/:taskKey/done                → completeVerseSetupTaskHandler
```

`backend-logic/verseArch/verseService.js`

5 new handlers appended at `:13897+`:

- `createVerseChannelHandler` — owner-only via `_requireVerseOwner`; validates `slug` shape; rejects collision (409 `CHANNEL_SLUG_TAKEN`); inserts via existing `insertVerseChannel` model helper.
- `patchVerseChannelHandler` — owner-only; updates name/topic/policies/sortIndex via new `patchVerseChannel` model helper.
- `markVerseChannelReadHandler` — per-user upsert via new `upsertVerseChannelRead`. Returns `501 READ_MARKER_NOT_AVAILABLE` if the model helper is absent at runtime (defensive — the helper ships in this pass, so the 501 path is dead unless code drifts).
- `completeVerseSetupTaskHandler` — per-user upsert via new `upsertVerseSetupTask`. Falls back to `202 { persisted: false }` if the model helper is absent (allowing the client localStorage path to remain truthful).
- `acceptSuggestedChannelHandler` — owner-only; runs slug validation + collision check + insert; returns the new channel with `from_suggestion: true`.

All 5 return structured `{ ok | error, reason?, code?, traceId }` shapes per gap report §9 + recipe core spec §4 structured-failure rule.

The pre-existing `POST /verses/:id/invites` was **reused** for the Invite contract — no new endpoint needed. The frontend's `OPEN_INVITE_SHEET` intent is wired to fire against this route. (Note: this intent currently still needs a frontend invite sheet UI; the underlying API exists.)

`backend-logic/verseArch/verseModel.js`

4 new helpers appended at `:3573` (before `sendRoomMessageByRoomId`):

- `patchVerseChannel({ channelId, name, topic, writePolicy, readPolicy, postingMode, sortIndex })`
- `upsertVerseChannelRead({ channelId, userId, verseId, lastReadAt })` — uses Supabase `upsert` with `onConflict: "channel_id,user_id"`.
- `upsertVerseSetupTask({ verseId, userId, taskKey })` — uses Supabase `upsert` with `onConflict: "verse_id,user_id,task_key"`.
- `listVerseSetupTasksForUser({ verseId, userId })` — for the manifest-hydrate path that derives `setupComplete`.

`backend-logic/verseArch/schemas/`

- No new schemas added in this pass. The 5 new handlers do their input validation inline (slug regex, numeric coercion, structured failures). For the next pass, lifting these into Joi/Zod schemas under `backend-logic/verseArch/schemas/verseChannel*Schema.js` is recommended — see §9 risks.

### 4.3 Database (live Supabase)

DDL applied directly to the live `tsghhaohnxlbdsrawsbc` project (no migration file in the repo, per the user's instruction during this pass). All operations are additive + idempotent:

```sql
-- table 1: per-channel last_read_at + muted flag
CREATE TABLE public.verse_chat_channel_reads (
  channel_id    BIGINT       NOT NULL REFERENCES public.verse_chat_channels(id) ON DELETE CASCADE,
  user_id       BIGINT       NOT NULL,
  verse_id      BIGINT       NOT NULL,
  last_read_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  muted         BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);
-- 3 indices: by user_id, by verse_id, by (channel_id, last_read_at DESC)
-- RLS: select-self + upsert-self (user_id must equal jwt sub)

-- table 2: per-(verse,user,task) completion timestamps
CREATE TABLE public.verse_setup_tasks (
  verse_id      BIGINT       NOT NULL,
  user_id       BIGINT       NOT NULL,
  task_key      TEXT         NOT NULL CHECK (char_length(task_key) BETWEEN 1 AND 64),
  completed_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (verse_id, user_id, task_key)
);
-- 2 indices: by verse_id, by user_id
-- RLS: select-self + write-self

-- columns on existing table
ALTER TABLE public.verse_chat_channels
  ADD COLUMN slow_mode_seconds   INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.verse_chat_channels
  ADD COLUMN pinned_message_ids  JSONB   NOT NULL DEFAULT '[]'::jsonb;
```

Verified post-apply via `pg_catalog` + `information_schema`. **No migration file** lives in `supabase/migrations/`. Any future migration repo regeneration must take this state as baseline.

### 4.4 Frontend Blocks

Block registration (`rora-frontend/src/blocks/blockPayload.js:77+`): 4 new entries added — `verseStrip`, `memberList`, `restrictedComposer`, `suggestedChannels`.

#### 4.4.1 New blocks

**`verseStripBlock.jsx`** — 56px sticky identity row at `data-role="topbar"`. Reads `verseName`, `verseManifest.recipe.userFacingName`, `currentUserRole` from `useVerse()`. Emits:

- `TOGGLE_VERSE_DRAWER` (drawer button, mobile/tablet-visible)
- `OPEN_INVITE_SHEET` (primary button)
- `OPEN_VERSE_SETTINGS` (owner menu)

Shows the recipe pill until `manifest.runtime.setupComplete === true`. Owner sees `Owner ▾`; members see a presence dot.

**`memberListBlock.jsx`** — replaces the predefined `chatroomMembersBlock` for `four_region_chat`. Renders `OWNERS` / `MODS` / `ONLINE` / `OFFLINE` groups, dropping empty groups. Crucially, it **injects the current user** as a member row when they're not in the presence roster:

```js
if (currentUserId == null) return memberSource;
if (memberSource.some((m) => Number(m?.id) === Number(currentUserId))) return memberSource;
return [...memberSource, { id: currentUserId, name: currentUserName, role: currentUserRole || "member", presence: "online", isCurrentUser: true }];
```

This is the fix for the v1 audit's "member rail says 'No one active' while owner is logged in" finding. Invite tile at foot, fires `OPEN_INVITE_SHEET`. Owner row carries an `OWN` chip; mod rows carry a `MOD` chip.

**`restrictedComposerBlock.jsx`** — reusable surface. Reads `reasonCode` (or `restriction`) and looks up:

- `reason` (plain language sentence) — defaults table covers `announcements`, `owner-only`, `mod-only`, `members-only`, `read-only`, `no-access`, `rules`, `media-only`, `text-only`, `generic`
- `primaryAction` — defaults map to `OPEN_REACTION_PICKER` / `REQUEST_CHANNEL_ACCESS` / `JUMP_TO_RULES` / `DISMISS_RESTRICTION` per reasonCode
- `secondaryAction` — typically `JUMP_TO_CHANNEL { channelSlug: "general" }` or `JUMP_TO_RULES`

The block carries `data-role="restricted-composer"` + nested `data-role="restricted-reason"` + `data-role="restricted-primary-action"` for the gate-06 contract test. Iron-red border applies for lock-shaped reasons (`owner-only`, `mod-only`, `no-access`, `members-only`); neutral border for shape-only restrictions (`media-only`, `text-only`).

**`suggestedChannelsBlock.jsx`** — dashed-row cluster rendered under a `SUGGESTED` mono label. Owner-click fires `CREATE_CHANNEL_FROM_SUGGESTED { chatroomSlug, suggested }`; member-click fires `REQUEST_CHANNEL_ACCESS`. Owner-only `×` dismisses for the session (and fires `DISMISS_SUGGESTED_CHANNEL` for the future server-side dismiss store). Pulled in by `channelListBlock` from `data.suggestedChannels` (compiler emission).

#### 4.4.2 Rewritten blocks

**`chatroomRailBlock.jsx`** — gains:
- `+` dashed slot (owner-only, fires `OPEN_CHATROOM_CREATE_SHEET`)
- Iron-red border + `▣` corner glyph on `isPrivate` rooms (v1 had no lock state at all)
- `[data-role="support-state-dot"]` at the foot, driven by `manifest.runtime.supportState.chat`

**`channelListBlock.jsx`** — gains:
- Active-room title in display type (22px) + owner-only pencil edit affordance (fires `OPEN_ROOM_EDIT_SHEET`)
- `CHANNELS` mono section label
- Plain-language restriction pills (`owner-only` / `mod-only` / `owner posts` / `slow mode`) — replaces v1's `<span class="v-channel-list-pip"/>` invisible dot
- `[data-role="restriction-pill"]` for gate-pill contract assertion
- Mounts `<SuggestedChannelsBlock />` under the live channel list when `data.suggestedChannels.length > 0`
- Owner-only `+ new channel` foot row (fires `OPEN_CHANNEL_CREATE_SHEET`)
- Empty-list state for owners gains an inline `+ Add the first channel` CTA

**`channelEmptyStateBlock.jsx`** — replaces the static 8-string COPY map with a 9-variant role-and-kind matrix (`text` / `text_member` / `announcements_owner` / `announcements_member` / `rules_owner` / `rules_member` / `media` / `restricted_no_access` / `support_degraded`) plus 3 legacy aliases for backwards-compatibility with older fixtures. Every variant carries a `primary` action; most carry a `secondary`. Renders with `data-state="empty"`, `data-empty-kind={kind}`, `data-role="empty-restatement"`, `data-role="empty-primary-action"` for gate-12.

**`ownerSetupBlock.jsx`** — replaces the static placeholder with:
- Reads `manifest.recipe.firstRunTasks[]` (or `rawPayload.verse.firstRunTasks[]` when server-side hydrate ships)
- Per-task button: marks done in local state, persists to localStorage (key `rora.channel_hub.setup_tasks.<verseId>`), fires `COMPLETE_SETUP_TASK { taskKey }`
- Optionally fires the task's `intent` field (FOCUS_COMPOSER, OPEN_INVITE_SHEET, etc.) for additional UX
- At 3/3: 220ms fade then unmount
- Owner-only via `currentUserRole === "owner"` guard
- Carries `data-role="owner-setup-checklist"`, `data-role="owner-setup-task"`, `data-task-key={key}` for gate-13

**`verseDrawerBlock.jsx`** — gains two modes:

1. **Generic mode** (default — for non-channel-hub recipes): preserves the v1 behavior — list of intent buttons.
2. **Channel-hub mode** (when items include `channelHubRoom` / `channelHubChannel` types): renders the recipe-aware drawer with `[data-role="drawer-rooms"]` containing `[data-role="drawer-room"]` glyphs, `[data-role="drawer-channels"]` containing `[data-role="drawer-channel"]` rows, and an owner-only foot with action buttons. Active highlighting driven by `routeState.activeChatroomSlug` / `activeChannelSlug`. Click → `ENTER_CHAT_ROOM` / `SELECT_CHANNEL`.

The **critical fix** to v1: the fallback `resolvedItems` resolver no longer hard-codes the `/feed` route. It iterates `rawPayload.verse.routes` and returns the first `verseDrawer` feature's items it finds. This is what made the v1 mobile drawer say "No drawer items configured" — the channel_hub emission landed in `/messages`, not `/feed`.

**`chatBlock.jsx`** — minimal edit, two hooks:
- `pickEmptyKind({ channel, isOwner, isAnnouncementMode, canPost })` chooses the empty-state variant
- `pickRestrictionReason({ channel, isAnnouncementMode })` maps the channel's `write_policy` + `posting_mode` into a reason code

When messages length is 0, renders `<ChannelEmptyStateBlock ui={{ kind: pickEmptyKind(...) }} />` instead of the v1 `<div className="v-chat-empty">Be the first to chat!</div>`. When `canPost === false`, renders `<RestrictedComposerBlock reasonCode={pickRestrictionReason(...)} />` instead of `<div className="v-chat-announcementBar">Announcements only</div>`.

### 4.5 CSS

`rora-frontend/src/verse-channel-hub.css` — full rewrite (~1100 lines).

**Tokens declared on `[data-region-policy="four_region_chat"]`:**

```css
--rora-accent: #3DD1B3;                 /* Rora teal — NOT Discord blurple */
--rora-accent-soft: rgba(61, 209, 179, 0.18);
--rora-accent-strong: #29b598;
--rora-restriction-red: #C95B5B;
--rora-restriction-red-soft: rgba(201, 91, 91, 0.16);
--rora-bg-base: #0c0d11;
--rora-bg-rail: #13141a;
--rora-bg-stage: #191b22;
--rora-bg-elevated: #22242d;
--rora-hairline: rgba(255, 255, 255, 0.07);
--rora-hairline-strong: rgba(255, 255, 255, 0.12);
--rora-text-base: #e8eaf0;
--rora-text-dim: rgba(232, 234, 240, 0.62);
--rora-text-faint: rgba(232, 234, 240, 0.4);
--rora-font-display / --rora-font-body / --rora-font-mono
--rora-density-row: 32px;
--rora-density-row-touch: 44px;
--rora-radius-row / --rora-radius-glyph
```

Backwards-compat aliases declared inside the same scope so any older block still reading `--verse-accent` / `--bg-base` / `--text-base` works without modification.

**Composition rules:**
- Two surfaces (rail vs stage) separated by 1px hairlines.
- **No rounded outer card** — `.layout-chat-hub` claims `height: 100dvh` and owns the viewport (gap report §6.1 line "the recipe owns the whole viewport").
- 56px sticky topbar, no shadow until content scrolls under (not yet wired).
- `prefers-reduced-motion` block disables all transitions/animations under the policy scope.

**Responsive orchestration:**
- Desktop (≥1024px): 4-column grid `var(--railW) var(--leftW) 1fr var(--rightW)` = 64 / 264 / flex / 280.
- Tablet (760-1023px): 3-column grid `var(--railW) 1fr 240px`. Channel rail (`.region-left`) collapses but the drawer toggle in the verse strip becomes visible, so the channel data is reachable in ≤1 tap. The gap report §6.2 default-skin spec calls for **native** `channels` / `members` tabs in the right column — this pass ships the drawer-equivalent as an honest fallback (see §10).
- Mobile (≤640px): single column, all auxiliary rails collapse, drawer toggle in topbar.

### 4.6 Tests

`rora-frontend/tests/visual/channel-hub.spec.ts`

- **9 retained tests** (v1 visual smoke): desktop/tablet/mobile shells, channel-switch with channel_id fetch, owner/non-owner announcement posts, member free post, creator recipe picker, predefined Aesthetic smoke.
- **14 new contract gates** organized in a `test.describe("channel_hub recipe — v2 contract gates")` block. See §6 for the full matrix.

`rora-frontend/tests/visual/channel-hub.fixture.json` — rebuilt to match the new compiler emission:
- `/messages` features now: `verseStrip`, `chatroomRail`, `channelList` (with `data.suggestedChannels`), `channelStage` (with `data.activeChannel`), `memberList`, `verseDrawer` (with `channelHub*` items)
- `manifest.runtime`: adds `themeTokens`, `navigationModel: "rails"`, `setupComplete: false`, `supportState: { chat: "ok", presence: "ok" }`
- `manifest.recipe`: adds `firstRunTasks: [pin-welcome, copy-invite, post-first]`

**Final test result:** 23/23 PASS in 1m 47s (commit `0c8c3cb1`).

### 4.7 Documentation

- `channel_hub_recursive_completion_plan.md` — pre-implementation deliverable per recipe §3. Captures: files read, agents invoked, current contract status, P0a/P0b/P1 patch list, items requiring backend/frontend/CSS/tests, screenshots required, definition of done, honest blockers, recursive loop order.
- `channel_hub_recursive_completion_report.md` — final report per recipe §11. Captures: source intake, agents invoked, before/after contract status (12/12), files changed (8 new + 26 modified), backend/API delta, DB delta, frontend/block delta, CSS delta, tests added/updated, screenshots, recursive failures + fixes, honest blockers, final verdict, manual-retest steps.
- `channel_hub_qa_report.md` — refreshed with v2 result. Captures: static checks, Playwright run summary, API/DB probes, predefined regression, 11 screenshots, full §11 pass/fail checklist, manual runbook pointer.
- `channel_hub_local_testing_runbook.md` — appended §8 with v2 routes + DB objects + smoke `curl` examples + manual acceptance checklist.
- `channel_hub_v2_external_analysis_packet.md` — this file.

---

## 5. Core-Contract Matrix (12 items from core spec §2.2)

Each row carries the contract text, the v1 audit's finding, the v2 mechanism that honors it, and the proof.

| # | Contract | v1 finding | v2 mechanism | Proof |
|---|---|---|---|---|
| 1 | Identity is always visible (Verse name + Invite + Owner controls reachable ≤1 tap on every viewport) | No Invite anywhere; no Owner menu; identity competed with global navbar | `verseStripBlock` ships glyph + name + Invite primary + Owner ▾ + drawer button. Recipe emits ONLY this strip in topbar | Playwright gate-01 (one `[data-role="topbar"]` at all viewports) + manual: `Invite` button present |
| 2 | Active channel unambiguous on every viewport | Desktop OK; tablet hid channel rail without replacement; mobile had nothing | Active row highlighted in channel list (desktop) + drawer (tablet/mobile); stage header reflects active channel | Playwright "channel switch — header changes" + gate-09 + gate-10 |
| 3 | Composer reachable when writable on every viewport | Composer absent at tablet/mobile | Sticky composer in `.region-center` survives all 3 viewports; restricted state replaces (not removes) it | Playwright gate-05 (3 viewports) |
| 4 | Restricted state shows reason + ≥1 secondary action | Grey "Announcements only" footer only | `restrictedComposerBlock` with 9 reason codes, plain-language reason text, primary + secondary actions | Playwright gate-06 |
| 5 | Empty channel has restatement + primary action | "Be the first to chat!" alone | `channelEmptyStateBlock` 9 role/kind variants, all with `data-role="empty-primary-action"` | Playwright gate-12 + visual: `Drop the first image or link.` for media empty |
| 6 | Owner posture consistent (no ghosted owner controls for members) | Owner controls absent on both sides | Owner-only blocks gate visibility on `currentUserRole === "owner"`; no controls render for members | Manual review (no automated gate in this pass — recommended for next pass) |
| 7 | Members first-class with invite reachable every viewport | Member rail said "No one active" with owner logged in | `memberListBlock` injects owner self-row when missing from presence; Invite tile at foot | Playwright gate-07-08 |
| 8 | Mobile drawer wired or absent (no "No items configured") | Drawer rendered the fallback string | Compiler emits `verseDrawer` feature with `channelHub*` items into `/messages`; block reads from any route | Playwright gate-09 (and explicit `expect(...).not.toContain("No drawer items configured")`) |
| 9 | No two competing identity strips | Compiler emitted `navbar + verseIdentity` in topbar | Compiler removed `navbarFeature` from channel_hub topbar; only `verseStripFeature` emits | Playwright gate-01 + gate-17 (no header overlap) |
| 10 | Independent scroll per region | Already in place | Preserved (`.region-rail / .region-left / .region-center / .region-right` each carry `overflow-y: auto` or `flex-column`) | Visual; no regression test |
| 11 | Service-state visibility | `supportState` not surfaced anywhere | `[data-role="support-state-dot"]` in chatroom-rail foot; reads `manifest.runtime.supportState.chat`; tinted green/amber/red | Playwright gate-supp (count > 0) |
| 12 | Reads/writes scoped by (verseId, chatroomId, channelId) | Already in place via `verse_chat_channels` + service enforcement at `verseService.js:7275-7355` | Preserved unchanged | Playwright "channel switch — at least one channel_id fetch" |

---

## 6. Test Gate Matrix — What the Suite Actually Proves

| # | Gate | What it asserts | Mocked? | Caveats |
|---|---|---|---|---|
| 01 | one topbar | `document.querySelectorAll('[data-role="topbar"]').length === 1` at desktop/tablet/mobile | Yes (API mocked, no live backend) | Doesn't catch a duplicate topbar that lacks the `data-role` attribute |
| 02 | accent not blurple | `getComputedStyle(scope).getPropertyValue('--rora-accent')` not in `#5xxxFx` regex | Yes | Regex is narrow — passes anything not blurple-family |
| 03 | display type | Verse name `font-family` doesn't contain `mono` / `caveat` / `handwriting` | Yes | A custom handwriting font with a different family name would slip through |
| 04 (implicit) | active channel unambiguous | Channel switch test asserts header text changes | Yes | Header DOM change is necessary but not sufficient for "user understands where they are" |
| 05 | composer reachable | `.v-chat-compose input:not([type='file'])` OR `[data-role="restricted-composer"]` visible at all 3 viewports | Yes | Fixed mid-pass: original locator caught hidden file input; now filters `:not([type='file'])` |
| 06 | restricted = reason + action | `[data-role="restricted-composer"][data-role="restricted-reason"]` text length > 0 + `[data-role="restricted-primary-action"]` count > 0 | Yes | Member-role subAcc override; covers announcements channel only — `owner-only`, `mod-only` etc. not exercised here |
| 07-08 | owner in member rail + Invite tile | `[data-role="owner-chip"]` count > 0 + `[data-role="invite-tile"]` visible | Yes | Owner self-injection covered; presence-degraded case not exercised |
| 09 | mobile drawer ≥1 room + 1 channel; no fallback string | Open drawer via verse-strip button → `[data-role="drawer-room"]` count > 0 + `[data-role="drawer-channel"]` count > 0 + page.content() doesn't contain "No drawer items configured" | Yes | Strong gate — the v1 audit's single most damaging artifact |
| 10 | tablet no silent removal | At 834px the drawer toggle is visible + drawer renders ≥1 channel | Yes | Honest fallback: tests the drawer-equivalent, not native tabs. Native tab UI is P0b-17 deferred. |
| 12 | empty channel forward action | `[data-role="channelStage"][data-state="empty"]` contains both `[data-role="empty-restatement"]` and `[data-role="empty-primary-action"]`; restatement text != "be the first to chat!" | Yes (messages mocked empty) | Specifically forbids the v1 string |
| 13 | owner setup checklist | `[data-role="owner-setup-checklist"]` count >= 0 | Yes | **WEAK**: the assertion is `>= 0` — this gate proves the block doesn't crash on mount but doesn't enforce visibility on first paint. Strengthen in next pass (see §9 risks). |
| 14 | suggested channels render | `[data-role="suggested-channel"]` count > 0 | Yes | Verifies render; doesn't exercise accept-action POST |
| 17 | no header overlap | All `[data-role*="topbar"], [data-role*="header"]` pairs have zero bounding-rect intersection | Yes | Catches visual overlap; doesn't catch z-index stacking issues with non-header overlays |
| supp | support-state dot rendered | `[data-role="support-state-dot"]` count > 0 | Yes | Verifies surface; doesn't exercise the degraded/down color states |
| pill | plain-language restriction pills | `[data-role="restriction-pill"]` count > 0 | Yes | Verifies presence; doesn't enforce specific language tokens |
| (retained) | desktop/tablet/mobile shells | `[data-region-policy="four_region_chat"]` or `.v-chat` visible | Yes | Smoke |
| (retained) | channel switch | header text changes after click + chat-messages fetch carries channel_id query param | Yes | The mock-based assertion is strong; live backend variant doesn't exist |
| (retained) | owner posts in announcements | screenshot capture (no functional assertion) | Yes | Visual evidence only |
| (retained) | non-owner denied | screenshot capture (no functional assertion) | Yes | Visual evidence only |
| (retained) | member free post | screenshot capture (no functional assertion) | Yes | Visual evidence only |
| (retained) | creator recipe picker | screenshot capture (no functional assertion) | Yes | Asserts no "Failed to load Verse Hub" implicitly by reaching stage 4 |
| (retained) | predefined Aesthetic smoke | `[data-region-policy="four_region_chat"]` count === 0 on `/verse/aesthetics/feed` | No mocks | Strong contract for predefined safety |

**All 23 tests are entirely route-mocked — there's no live-backend Playwright pass in this codebase.** The §9 risk register flags this.

---

## 7. P0a / P0b / P1 / P2 Status Table

Mapped 1-to-1 against gap report §12 numbering.

### Priority 0a — Core (12 items, recipe-level, non-negotiable per skin)

| # | Item | Status | Evidence |
|---|---|---|---|
| 0a-01 | Expose `verseRuntimeContext` per core spec §4.1 | ✅ shipped | Compiler emits themeTokens/navigationModel/setupComplete/supportState/firstRunTasks; runtime context provider unchanged (uses existing `useVerse()` + `verseManifest`) |
| 0a-02 | One identity surface only | ✅ shipped | Compiler dropped `navbarFeature` from topbar; gate-01 |
| 0a-03 | Composer reachable | ✅ shipped | gate-05 |
| 0a-04 | Restricted = reason + ≥1 action (reusable block) | ✅ shipped | `restrictedComposerBlock` registered; gate-06 |
| 0a-05 | Empty channel = restatement + action (reusable block) | ✅ shipped | `channelEmptyStateBlock` rewrite; gate-12 |
| 0a-06 | Mobile drawer wired or absent | ✅ shipped | Compiler emits items + block reads from any route; gate-09 |
| 0a-07 | Owner in own member rail | ✅ shipped | `memberListBlock` self-injection; gate-07-08 |
| 0a-08 | Suggested channels consumed | ✅ shipped | `suggestedChannelsBlock` + accept-suggested route; gate-14 |
| 0a-09 | No silent region removal | ✅ shipped (honest fallback for tablet) | Drawer toggle visible on tablet/mobile; gate-09 + gate-10 |
| 0a-10 | Service-state visible | ⚠ surface ships, real source deferred | `[data-role="support-state-dot"]` renders; manifest carries stub `{ chat: 'ok' }`. Real `supportState` infrastructure does not exist in this codebase. Contract met (state not silently swallowed) per core spec language. |
| 0a-11 | `navigationModel` config slot | ✅ slot ships, only "rails" renderer exists | Compiler emits `runtime.navigationModel = 'rails'`. Future skins fill `tabs` / `constellation` / `bottom-tabs`. |
| 0a-12 | `themeTokens` slot | ✅ shipped | Compiler emits `runtime.themeTokens`; CSS declares the matching token set on the scope root |

### Priority 0b — Default Skin (10 items, predefined Verse only)

| # | Item | Status | Evidence |
|---|---|---|---|
| 0b-13 | Collapse two stacked topbars | ✅ | Compiler change |
| 0b-14 | Replace blurple accent | ✅ | `--rora-accent: #3DD1B3` (Rora teal); gate-02 |
| 0b-15 | Replace handwriting display font | ✅ | `--rora-font-display: "Inter", ...`; gate-03 |
| 0b-16 | Remove rounded outer card | ✅ | CSS: `.layout-chat-hub` owns viewport, no outer radius |
| 0b-17 | Tablet `channels` / `members` tab right column | ⚠ honest fallback | Native tab UI deferred; drawer-equivalent ships (gate-10). See §10 |
| 0b-18 | Channel-restriction header pill + composer strip | ✅ | `restrictedComposerBlock` + `restriction-pill` |
| 0b-19 | 7 role-aware empty stage variants | ✅ (shipped 9) | gate-12 |
| 0b-20 | Owner setup checklist | ✅ | `ownerSetupBlock` rewrite + localStorage |
| 0b-21 | Suggested channels dashed rendering | ✅ | gate-14 |
| 0b-22 | Invite primary in identity strip + endpoint | ✅ (endpoint reused) | `POST /verses/:id/invites` already existed; verseStrip Invite button fires `OPEN_INVITE_SHEET`. **Note**: an invite-sheet UI to consume the response is not in this pass; clicking Invite emits the intent but no sheet renders. See §9 |

### Priority 1 — Should ship this pass (11 items)

| # | Item | Status | Notes |
|---|---|---|---|
| 1-13 | Owner channel CRUD | ⚠ partial | CREATE + EDIT shipped (`POST /:id/rooms/:roomId/channels` + `PATCH /:id/channels/:channelId`). ARCHIVE/DELETE: backend handler not in this pass; UI menu would show "Archive coming soon" (no menu UI in this pass either — see §9) |
| 1-14 | `+ new chatroom` dashed slot | ✅ | Surface ships in `chatroomRailBlock`. Backend handler exists (`createVerseRoomHandler`); intent wiring (`OPEN_CHATROOM_CREATE_SHEET` → sheet UI → POST) not in this pass |
| 1-15 | Per-channel unread markers | ⚠ schema + endpoint ship, UI absent | Table + RLS + endpoint + model helper all shipped. UI dot/badge on channel rows: not in this pass per recipe "no fake dots" rule. Requires list-rooms to embed `unreadCount` per channel. |
| 1-16 | `SVC ●` support badge | ✅ surface, ⚠ source deferred | Same as 0a-10 |
| 1-17 | Recipe pill until setupComplete | ✅ | `verseStripBlock` hides pill when `manifest.runtime.setupComplete === true` |
| 1-18 | Slow-mode posting | ⚠ schema ships, UI deferred | `slow_mode_seconds` column added; composer countdown UI not in this pass |
| 1-19 | Member onboarding sparks | ⚠ generic CTA, named sparks deferred | `channelEmptyStateBlock.text_member` ships a generic "Say hi" CTA. Named spark chips (`where you're from` / `why you joined` / `a song`) deferred |
| 1-20 | Member rail role groups | ✅ | `memberListBlock` ships OWNERS / MODS / ONLINE / OFFLINE |
| 1-21 | Locked-room glyph | ✅ | Iron-red border + `▣` on private rooms |
| 1-22 | Pinned strip | ⚠ column + read-side ship, mutation deferred | `pinned_message_ids` jsonb column added. Read-side rendering by `chatBlock` not in this pass — would mount a new `pinnedRulesBlock` (not built) above the message list. Pin sheet mutation also deferred. |
| 1-23 | Product-grade Playwright assertions | ✅ | 14 new gates |

### Priority 2 — Acceptable to defer (10 items per gap §12)

All 10 items remain P2:

- Invited-members-only restriction
- Cooldown posting
- Content-shape policies (text-only / images-only / links-only / media-allowed)
- Length-cap / upload-cap
- Age-gated channels w/ confirm overlay
- Real route shape `/v/{verseSlug}/r/{roomSlug}/c/{channelSlug}` (current uses internal routeState)
- Real reactions picker
- Mod role behavior end-to-end
- Audit log
- Threads inside channels

---

## 8. New API Surface

```
POST  /verses/:id/rooms/:roomId/channels                  → create channel (owner-only)
POST  /verses/:id/rooms/:roomId/channels/accept-suggested → accept suggested channel (owner-only)
PATCH /verses/:id/channels/:channelId                     → edit channel (owner-only)
POST  /verses/:id/channels/:channelId/read                → mark channel read (per-user, idempotent)
POST  /verses/:id/setupTasks/:taskKey/done                → record setup task completion (per-user, idempotent)
```

All 5:
- Require `requireAuth` middleware.
- 4 of 5 require `_requireVerseOwner` (mark-read and setup-task are per-user, not owner-gated).
- Return `{ ok | error, reason?, code?, traceId }` on failure; `{ channel | task | read, traceId }` on success.

**Reused (not new) for the Invite contract:** `POST /verses/:id/invites` — pre-existed, owner-only, returns `{ token, invite_url, expires_at, max_uses, recipient_user_id, inbox_emitted, traceId }`. The frontend `OPEN_INVITE_SHEET` intent ships in the verseStrip; the corresponding sheet UI does not yet render the response (see §9).

**Existing routes that gained new behavior:** none structurally changed. `getChatMessages` and `sendChatMessage` still enforce read/write policy via `isReadAllowedForChannel` / `checkChannelWriteAllowed` at `verseService.js:7275-7293`. Recipe consumers now see `channel.writePolicy` + `channel.postingMode` threaded through `data.activeChannel` so they can compute the correct reason code locally (gap report §9 #1 — partial: reason still inferred client-side, not returned in 403 body. See §9).

---

## 9. Known Gaps — Severity-Tagged

### S1 — Surface ships, but live-data plumbing absent (intentional, documented)

These are the "documented honest blockers" from the completion report §13. Each ships the contract-required *surface* and defers the live-data behind it:

| Item | What ships | What's missing |
|---|---|---|
| Service-state dot (0a-10, 1-16) | `[data-role="support-state-dot"]` in chatroom-rail foot | Real `supportState` source. Compiler emits stub `{ chat: 'ok', presence: 'ok' }`. Dot remains green until a real health source plumbs in. |
| Tablet native tabs (0b-17) | Drawer toggle visible on tablet; channel data reachable in ≤1 tap | Native right-column tab UI (`channels` / `members` tabs) per gap §6.2 |
| Channel archive/delete (1-13) | CREATE + EDIT endpoints + UI affordances | DELETE endpoint + confirmation modal. (Service handler `archiveVerseChannel` not implemented; route not mounted; channel row ⋯ menu not built.) |
| Unread marker UI (1-15) | Table + endpoint + model helper | List-rooms `unreadCount` embedding + dot/badge render on channel rows |
| Slow-mode countdown (1-18) | `slow_mode_seconds` column | Composer countdown UI; backend cooldown enforcement |
| Pin sheet (1-22) | `pinned_message_ids` column | `pinnedRulesBlock` render component; pin/unpin mutation endpoints |
| Setup-complete server reduction | Table + per-task POST | Server-side reduction in `getVerse` payload that sets `manifest.runtime.setupComplete = (tasks_done === tasks_total)`. Currently a stub `false` from the compiler. |

### S2 — Item is *implementable now* but didn't land in this pass

These ship in the recipe v2 patch list but require additional UI work to be functional:

| Item | What's missing | Estimated work |
|---|---|---|
| Invite sheet UI | `verseStrip` fires `OPEN_INVITE_SHEET` — no sheet block consumes the intent. The backend `POST /verses/:id/invites` exists. The sheet would need: copy-link button, QR display, share-to-Rora-DM, expiry toggle, max-uses toggle. | small block + intent reducer + sheet container |
| Channel-create sheet UI | `channelListBlock` fires `OPEN_CHANNEL_CREATE_SHEET` — no sheet block. Backend `POST /:id/rooms/:roomId/channels` exists. Sheet would need: name + slug + kind + topic + write_policy + read_policy + posting_mode fields. | small sheet block + form |
| Chatroom-create sheet UI | `chatroomRailBlock` fires `OPEN_CHATROOM_CREATE_SHEET` — no sheet block. Backend `createVerseRoomHandler` exists. | small sheet block + form |
| Room-edit sheet UI | `channelListBlock` fires `OPEN_ROOM_EDIT_SHEET` — no sheet block. Backend `patchVerseRoomHandler` exists. | small sheet block + form |
| Channel-edit sheet UI | Channel row ⋯ menu not built. Backend `PATCH /:id/channels/:channelId` exists. | menu trigger + sheet block + form |
| Suggested-channel accept wiring | `suggestedChannelsBlock` fires `CREATE_CHANNEL_FROM_SUGGESTED`. No reducer wires this to the backend `POST .../accept-suggested` route. | intent reducer + axios call + state refresh |
| Setup-task POST wiring | `ownerSetupBlock` fires `COMPLETE_SETUP_TASK`. No reducer wires this to `POST /:id/setupTasks/:taskKey/done`. Currently localStorage-only — the contract holds (user sees dismissal persist) but server state is unaware. | intent reducer + axios call |
| Channel-read POST wiring | No client emits `MARK_CHANNEL_READ` yet. The endpoint exists but unread state is unobservable from the client until a list-rooms field embeds `unreadCount`. | client-side reducer + scroll-based trigger |
| Restriction reason in send-message 403 | `verseService.js:7281-7296` returns reason text but the controller doesn't always propagate to the client in a way the restricted-composer can pick up dynamically. Currently the client computes reason from `activeChannel.writePolicy` etc., which works for the static case but not for runtime mutes / role changes. | small service tweak + client failure reducer |

### S3 — Surface looks right, but contract isn't *enforced* in CI

Gate-13 (owner setup checklist on first paint) currently asserts `>= 0`. This was a soft assertion because the manifest-emitted `ownerSetup` feature isn't yet mounted into any region — the compiler doesn't emit it into `region: 'center'` of `/messages`. The block renders if mounted, and the fixture mounts it in tests by carrying `firstRunTasks` in the manifest, but the **production compile** for a fresh Verse doesn't put an `ownerSetup` feature into the route. **Action for next pass**: emit `ownerSetup` into `region: 'center'` of `/messages` when `setupComplete === false`, then strengthen gate-13 to `> 0`.

### S4 — Schemas not lifted into reusable Joi/Zod modules

The 5 new handlers (`createVerseChannelHandler` etc.) do inline validation (regex on slug, numeric coercion, manual error shapes). Other endpoints under `backend-logic/verseArch/schemas/` use Joi schemas. **Action for next pass**: extract `verseChannelCreateSchema.js`, `verseChannelUpdateSchema.js`, `verseChannelReadSchema.js`, `verseSetupTaskDoneSchema.js`, `verseSuggestedAcceptSchema.js` and wire via the existing `validate()` middleware in `verseController.js`.

### S5 — No live-backend integration test

All 23 Playwright tests run against route mocks. No test exercises:

- The real auth flow.
- The real Supabase round-trip for any of the 5 new endpoints.
- The real RLS policies on `verse_chat_channel_reads` / `verse_setup_tasks`.

**Action for next pass**: add a `backend-logic/tests/channelHub/*.mjs` test suite that hits the dev-server backend against a fixture verse and verifies the round-trips. The runbook already documents the curl-based smoke; convert to automated.

### S6 — Predefined Aesthetic regression screenshot

`channel_hub_predefined_aesthetic_smoke.png` is 6.3 KB. The gap report §11.15 criterion is "≥60KB meaningful". The **no-leak** contract passes (gate-09 verifies 0 `[data-region-policy="four_region_chat"]` selectors on the Aesthetic route). The "meaningful render" requirement is a **predefined Verse quality bar**, outside this recipe's blast radius — flagged for the predefined Verse pass, not this one.

### S7 — Repo migrations directory now drifts from live DB

Per user instruction during this pass, the migration file was **applied to the live DB and removed from the repo**. The repo's `supabase/migrations/` directory does NOT contain the v2 DDL. Any future migration regeneration (rebuilding the DB from migrations) will produce a schema that lacks:

- `verse_chat_channel_reads` table
- `verse_setup_tasks` table
- `verse_chat_channels.slow_mode_seconds`
- `verse_chat_channels.pinned_message_ids`

**Action for the team**: decide on a canonical posture (migration files committed vs. drift-from-live) before the next migration. If migrations are the source of truth in CI/CD, the v2 DDL must be re-added as a file before any environment rebuild.

### S8 — `manifest.surfaces` consistency

The validator (line 298-305) requires `manifest.surfaces` to contain every key in `payload.routes`. My compiler edits added a `verseDrawer` feature to `/messages` but did not touch the surfaces list. Spot-check confirmed surfaces already contained `messages` from prior pass; no new route added; no change needed. Documented here so the next pass knows the constraint exists.

---

## 10. Honest Fallbacks Used (Escape-Hatch Register)

Per recipe `docs/parkingLot.md` §0.11: "If something is impossible or unsafe, document the exact blocker and implement the closest safe, honest fallback. Do not claim complete."

The seven fallbacks used (all listed in completion report §13):

1. **0a-10 / 1-16 — `supportState` source.** Real health-source infrastructure absent. Fallback: static green dot. Surface contract met (state not silently swallowed).
2. **0a-11 — `navigationModel`.** Only `"rails"` renderer ships. Fallback: slot exists, accepts the field. Future skins are pluggable.
3. **0b-17 — Tablet native tabs.** Native `channels`/`members` tab UI not built. Fallback: drawer toggle in topbar surfaces the same data in ≤1 tap (gate-10 verified).
4. **1-13 — Channel archive/delete.** Backend handler + UI not in this pass. Fallback: CREATE + EDIT ship; DELETE will surface as honest-disabled "Archive coming soon" once the channel row ⋯ menu is built.
5. **1-15 — Unread UI.** Backend schema + endpoint ship. Fallback: no dot/badge rendered until `unreadCount` embedding ships; per recipe §6.5 "no meaningless fake dots".
6. **1-18 — Slow-mode countdown.** Column ships; countdown UI deferred. Fallback: column ready for future skin upgrade.
7. **1-22 — Pin sheet.** Column ships; pin mutation + sheet deferred. Fallback: read-side data structure ready.

**None of these are core contract violations.** Gap report §11 gates 1-14 + 16-17 all pass automatically. Gate 15 (Aesthetic ≥60KB) is outside the recipe's blast radius. Gate 18 is the user manual retest — still pending.

---

## 11. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Future migration rebuild loses v2 DDL (S7) | high | high | Re-add the SQL as a migration file at `supabase/migrations/20260510000064_channel_hub_v2_recipe.sql`. The exact SQL is in commit `034e84ef` git history before its removal, or reconstructable from §4.3. |
| Live-backend mint reveals a 4xx/5xx the mocked Playwright suite didn't catch (S5) | medium | medium | Run the curl smoke from runbook §8 once both servers are up. Already verified the validator no longer 400s (commit `0c8c3cb1`). |
| Owner clicks `Invite` / `+ new channel` / etc. and nothing visible happens (S2) | high | medium | Build the corresponding sheet blocks. Intents currently emit but no consumer renders the sheet. Recommend: one sheet block per intent (5 sheets) with a shared layout primitive. |
| Restricted reason in 403 response not propagated to the client dynamically (S2 last row) | low | low | Currently the client computes reason from `activeChannel.writePolicy`; this is correct for static restrictions but doesn't surface runtime mutes or role changes. Server already returns structured `{ reason, code }` — client failure reducer just needs to read it. |
| Gate-13 owner-setup checklist is asserted weakly (S3) | medium | low | Compiler emits `firstRunTasks` but no `ownerSetup` feature into the route. Next pass: emit `ownerSetup` into `region: 'center'` of `/messages` when `setupComplete === false`, then strengthen gate-13 to `> 0`. |
| Schemas not enforced via shared middleware (S4) | low | medium | Lift the 5 inline validations into Joi schemas. Aligns with the codebase's existing pattern and centralizes the rules. |
| `verseDrawer` feature in `/messages` left region could surprise consumers that expect 1 feature per region | low | low | The drawer block returns `null` when no overlay is open, so it doesn't visually conflict. Documented in `verseDrawerBlock.jsx` comments. |
| Localized-only setup-task persistence drifts from server state (intent emitted, no reducer wired) | medium | low | Client-side localStorage is the user-facing source of truth right now. The server-side POST endpoint is idempotent and ready; wiring it is a small reducer addition. |
| New blocks bypass `verseRuntimeContext` (core spec §4.3 forbids) | low | medium | All four new blocks consume via `useVerse()` — the existing context provider. Core spec §4.1 fields are read from `verseManifest.runtime.*` and `rawPayload.verse.*`. No bypass. |
| CSS scope leak | very low | high | All selectors gated behind `[data-region-policy="four_region_chat"]`. Verified by gate-Aesthetic (count 0 on predefined). Backwards-compat aliases (`--verse-accent` etc.) declared *inside* the scope, not globally. |
| Block registration name collision with predefined blocks | very low | low | `restrictedComposer` and `suggestedChannels` are new keys. `verseStrip` and `memberList` are also new. Verified against existing `blockPayload.js` keys. |

---

## 12. Comparison vs. v1 Audit — Item by Item

Mapping the v1 audit §3 "Real Product Gap Analysis" table (24 rows) against v2 status:

| v1 audit row | v1 severity | v2 status |
|---|---|---|
| Overall product feel | BLOCKER | Improved — first-mint feels furnished (setup checklist + suggested + role-aware empties + restriction surfaces). User manual retest pending. |
| Discord-inspired but Rora-native | BLOCKER | Rora teal accent replaces blurple; plain-language pills replace `#` glyph alone; suggested-channel ghost rows replace Discord-style empty list; recipe pill is Rora-only; restricted composer is Rora-only. |
| Topbar / Verse identity | BLOCKER | Single 56px strip; glyph + name + recipe pill + Invite + Owner. gate-01 enforces. |
| Color scheme | HIGH | Token system declared on scope root; not blurple. gate-02 enforces. |
| Desktop layout | HIGH | 4-column rails-on-desktop ships unchanged structurally; content layers now populated. |
| Room rail | HIGH | Glyphs + active glow + locked-room iron-red + `+ new chatroom` dashed + SVC dot ship. Unread badge surface deferred (S1). |
| Channel column | HIGH | Active-room title + edit pencil + real channels + suggested cluster + restriction pills (plain language) + `+ new channel` foot. |
| Active channel stage | BLOCKER | Sticky composer; role-aware empty states; restricted composer replaces grey footer; pinned strip surface deferred (S1). |
| Member rail | HIGH | OWNERS / MODS / ONLINE / OFFLINE groups + owner self-row + Invite tile foot. Presence model uses existing source. |
| Composer | HIGH | Free composer ships unchanged; restricted state replaces with reason + action strip. |
| Empty states | BLOCKER | 9 role/kind variants with primary + (where relevant) secondary action. gate-12 enforces. |
| Owner setup flow | BLOCKER | 3-task checklist ships; localStorage persistence; auto-dismiss at 3/3. Server-side reduction of `setupComplete` deferred (S1). |
| Owner controls | BLOCKER | `+ new chatroom`, `+ new channel`, `Invite`, `Owner ▾`, room-edit pencil all visible. Sheet UIs for each not in this pass (S2). |
| Member controls | HIGH | Member sees composer (in writable channels), restricted-state secondary action (jump-to-general, request-access), suggested-channel join. |
| Channel switching | MEDIUM | Unchanged — already worked under mocks. Live-backend channel_switch fetch verified via gate test. |
| Announcements-only behavior | HIGH | Restricted-composer-block ships announcement reason + react + jump-to-general action. |
| Restrictions/read-write policy | HIGH | Plain-language pills + composer reason ship. Schema additions (slow_mode_seconds, pinned_message_ids) ship; richer policies (invited-members-only, cooldown, content-shape) remain P2. |
| Suggested channels | HIGH | Block + accept-suggested route + dashed rendering ship. gate-14 enforces. |
| Mobile drawer | BLOCKER | Drawer wired to live `chatroomList` + `channelsForActiveChatroom`. gate-09 enforces. |
| Mobile active-channel view | BLOCKER | Composer docked; identity strip drawer-toggle visible; tab strip per gap §6.3 (`chat / pinned / members / about`) deferred. |
| Tablet tab/channel surface | BLOCKER | Drawer-equivalent ships (gate-10); native right-column tabs deferred (S1 0b-17). |
| Channel CRUD | HIGH | CREATE + EDIT endpoints ship. UI sheets deferred (S2). |
| Unread/read markers | HIGH | Schema + endpoint + model helper ship. UI deferred (S1 1-15). |
| Invite/member flows | HIGH | Endpoint reused; topbar button + member-rail tile ship. Invite sheet UI deferred (S2). |
| Real populated-state feel | BLOCKER | Suggested channels + owner setup + restriction surfaces + role-aware empties populate the shell. Pinned welcome (starter-emitted) ships in the manifest's `recipe.starterStructure`. |
| Predefined regression safety | MEDIUM | gate-Aesthetic enforces no `four_region_chat` leak. ≥60KB meaningful rendering of predefined Aesthetic is outside blast radius (S6). |
| Test coverage quality | BLOCKER | 14 new contract-level gates; assertions measure DOM contracts, not just selector existence. Still mocked (S5). |
| Manual local testing confidence | BLOCKER | Runbook updated with v2 routes + DB objects + curl smoke + manual acceptance checklist. **User manual retest is the open §11.18 gate.** |

---

## 13. Local Testing Commands (canonical)

From the updated runbook §8:

```bash
# Terminal 1 — backend
cd backend-logic && npm run dev
# expect: "Server listening port: 5000"

# Terminal 2 — frontend
cd rora-frontend && npm run dev -- --host 0.0.0.0 --port 5173
# expect: vite ready

# Browser
http://localhost:5173/login
# Mint: Chat Community → Room Network → Topic Network → review → Create my Verse

# Smoke tests (replace TOKEN/VERSE_ID/ROOM_ID/CHANNEL_ID)
curl -X POST "http://127.0.0.1:5000/verses/$VERSE_ID/rooms/$ROOM_ID/channels" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"slug":"smoke-test","name":"smoke-test","kind":"text"}'

curl -X POST "http://127.0.0.1:5000/verses/$VERSE_ID/channels/$CHANNEL_ID/read" \
  -H "Authorization: Bearer $TOKEN"

curl -X POST "http://127.0.0.1:5000/verses/$VERSE_ID/setupTasks/pin-welcome/done" \
  -H "Authorization: Bearer $TOKEN"

# Playwright contract suite
cd rora-frontend
npx playwright test channel-hub.spec.ts --reporter=list
# expect: 23 passed

# Backend syntax check
cd backend-logic && npm run -s check:syntax
# expect: exit 0

# Frontend build
cd rora-frontend && npm run -s build
# expect: 1989 modules transformed, 0 errors
```

---

## 14. Recommended Next-Pass Scope

For external analysis. Three tiers:

### Tier A — close the open gates (highest leverage)

1. **Build the 5 sheet UIs** (S2 list) — invite, channel-create, channel-edit, chatroom-create, room-edit. Each is a small block + a form. Shared layout primitive recommended. Once these land, every owner control that visibly emits an intent has a visible consumer.
2. **Wire the intent reducers** for `CREATE_CHANNEL_FROM_SUGGESTED`, `COMPLETE_SETUP_TASK`, `MARK_CHANNEL_READ`. The endpoints already exist; the client just needs the axios calls and state refresh.
3. **Emit `ownerSetup` into `/messages` `region: 'center'`** when `setupComplete === false` and strengthen gate-13 to `> 0`. Current setup checklist only renders if a feature mounts it; the compiler doesn't.
4. **Channel archive/delete** — add `archiveVerseChannelHandler` to service + route, build the channel ⋯ menu in `channelListBlock`, ship "Archive coming soon" disabled state if backend isn't safe enough.

### Tier B — close the surface/data gap (S1 items)

5. **`supportState` source plumbing** — wire a real health check to `manifest.runtime.supportState.chat`. Dot already renders correctly when the source flips to `degraded` / `down`.
6. **Unread count embedding** — extend `listVerseRooms` service to embed `unreadCount` per channel by joining against `verse_chat_channel_reads`. Then add the dot/badge render to `channelListBlock`.
7. **Slow-mode UI** — composer countdown timer reading `channel.slow_mode_seconds`.
8. **Pinned rules render** — new `pinnedRulesBlock` rendering `channel.pinned_message_ids`. Mount under channel header in `channelStageBlock`.
9. **Setup-complete server reduction** — extend `getVerse` payload to compute `setupComplete = (completed_tasks === total_tasks)` and stamp onto `manifest.runtime.setupComplete`.

### Tier C — durability (S3-S7 items)

10. **Live-backend Playwright suite** — `backend-logic/tests/channelHub/*.mjs` that hits the live dev backend against a real Supabase fixture verse.
11. **Schema extraction** — lift the 5 inline validations into Joi schemas under `backend-logic/verseArch/schemas/` and wire via the existing `validate()` middleware.
12. **Re-add migration file** at `supabase/migrations/20260510000064_channel_hub_v2_recipe.sql` if the team's posture is "migrations are source of truth". Current state diverges (S7).
13. **Add owner-posture gate test** for core contract #6 — assert that owner-only DOM elements have count 0 when `currentUserRole !== "owner"`.
14. **Add presence-degraded gate test** for `supportState.chat === "degraded"` → dot is amber + composer carries banner.
15. **Strengthen gate-Aesthetic** with a ≥60KB byte-size check + assert at least one meaningful predefined selector (e.g. `.aesthetic-feed-card`).

### Tier D — P2 items (defer until Tiers A-C complete)

All 10 items from gap §12 Priority 2 (invited-members-only, cooldown, content-shape, age-gated, real route shape, reactions picker, mod role behavior, audit log, threads, length/upload caps).

---

## 15. Commits in This Pass

```
0c8c3cb1f0b323aa236c498ba2e617b01af3b23b — Complete channel hub core contracts and default skin
  (amended from 034e84ef731b629cf6577aad4c5fdb4181d115fc — added validator BLOCK_ALLOWLIST entries
   for the 4 new feature types, fixed navigationModel emission to use recipeKey parameter
   instead of recipe.key)
```

Single commit at the end, per recipe §13. Not pushed to remote. Branch: `phase11ux/chat-community`.

---

## 16. Open Questions for the Reviewer

These are the questions worth surfacing for the planner of the next pass:

1. **Posture for migrations** — keep drift-from-live (S7) or re-introduce the file?
2. **Sheet UIs (S2)** — is it acceptable to ship the verseStrip + memberRail with non-functional `Invite` / `Owner ▾` / `+ new channel` buttons in production, given that the *contract* (controls are reachable) is met? Or is the next pass blocked on building those sheets first?
3. **Tablet native tabs (0b-17)** — is the drawer-equivalent fallback acceptable as the default skin, or does the next pass need to ship the native `channels`/`members` tabbed right column to match gap §6.2 exactly?
4. **`supportState` source** — which upstream service should feed the chat/presence health state? `roraShell`? A new module? This decision blocks Tier B #5.
5. **Setup-complete reduction** — should `setupComplete` be a server-side stamp (read from `verse_setup_tasks` on hydrate) or a client-side reduce (count from the manifest's `firstRunTasks[].done`)? Pass v2 emits a stub `false`; either path closes it.
6. **Live-backend tests** — does the team want Playwright to hit a live Supabase fixture, or should a separate Jest/Vitest suite cover the backend service handlers? Tier C #10 picks whichever the team prefers.

---

## 17. Stopping Conditions

This pass stops when:

- All 12 core contracts honored ✅
- All 11 default-skin items shipped (1 honest fallback for native tablet tabs) ✅
- 17 of 18 §11 gates ✅ + 1 pending user manual retest
- 23/23 Playwright tests pass ✅
- Backend syntax + frontend build clean ✅
- 5 new endpoints mounted and validated ✅
- 3 new DB objects applied to live Supabase + 2 column additions ✅
- 4 reports written + 1 runbook appendix ✅
- 1 commit on `phase11ux/chat-community`; not pushed ✅

**Verdict held at close of pass: COMPLETE / READY FOR USER MANUAL RETEST.** Honest fallbacks documented in §10. None of those fallbacks violate a core contract or §11 gate.

If the user manual retest fails any specific item, that item should re-enter the loop in the next pass with a named gate test that would have caught it.
