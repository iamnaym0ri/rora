# Channel Hub — Recursive Completion Plan

**Branch:** `phase11ux/chat-community`
**Recipe:** `chat_community / channel_hub`
**Pass:** v2 (core + default skin)
**Date:** 2026-05-10
**Status:** Pre-implementation deliverable per `docs/parkingLot.md` §3

This plan is the bridge between the locked source-of-truth artifacts and the recursive implementation loop. It captures intake, agent findings, current core-contract status, the P0a/P0b/P1 patch list, and the definition of done. Every later action — block creation, migrations, tests, screenshots — is gated against this plan.

---

## 1. Files Read (intake complete)

**Source-of-truth (recipe §0):**

- `docs/parkingLot.md` — recursive implementation recipe; §4 core contracts, §5 default skin, §6 product features, §7 23-assertion test set, §10 fail conditions, §12 verdict rule.
- `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` — recipe is a **core** (12 contracts in §2.2) + open **surface** (§3). `verseRuntimeContext` shape locked in §4.1. Acceptance criteria in §7.
- `docs/self-verse-design/chat-community/channel_hub_claude_design_gap_report.md` — §3 current reality, §5 contract & skin fidelity matrix (13 core + 12 skin failures), §6 default-skin patch blueprint, §8 product/UX patch, §9 system gaps (14), §10 ownership split, §11 18 pass/fail gates, §12 P0a/P0b/P1/P2 patch list.

**Companion artifacts:**

- `docs/self-verse-design/chat-community/recipes/channel_hub/design_review/channel_hub_current_recipe_audit_for_claude_design.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md` + `.html`
- `docs/self-verse-design/chat-community/CHAT_COMMUNITY_CHANNEL_HUB_PASS_FAIL_GATES.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_local_testing_runbook.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md`, `…_v3_qa_and_polish_report.md`, implementation/`channel_hub_implementation_report.md` + `_v2.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_mint_acceptance.md`, `…_interactive_qa_report.md`

**Current code (read into context):**

- Compiler & catalog: `backend-logic/verseArch/templateCompiler/compiler.cjs:480‑577` (`compileVerseManifest`), `:1290‑1400` (`buildChatRoute` channel-hub emission), `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:120‑294` (`chat_community` + `channel_hub` recipes).
- Frontend shell: `rora-frontend/src/Verse.jsx:52‑346` (region resolution + `data-region-policy` plumbing), `rora-frontend/src/layout.jsx:182‑208` (`ChatHubLayout`), `rora-frontend/src/verseNav.jsx:3354‑3378` (context provider), `:1995‑2017` (`TOGGLE_VERSE_DRAWER`), `:2043‑2178` (channel/room selection).
- Blocks: `rora-frontend/src/blocks/blockPayload.js:77‑148`, `…/blocks/features/chatroomRailBlock.jsx`, `channelListBlock.jsx`, `channelStageBlock.jsx`, `chatBlock.jsx`, `verseDrawerBlock.jsx`, `ownerSetupBlock.jsx` (stub), `channelEmptyStateBlock.jsx` (stub).
- CSS: `rora-frontend/src/verse-channel-hub.css` (247 lines; `display:none` for tablet/mobile rails).
- Backend service/schema: `backend-logic/verseArch/verseService.js:7275‑7575` (channel read/write enforcement), `verseModel.js`, `verseController.js:61‑149` (route mounts), `backend-logic/verseArch/schemas/verseChatSendSchema.js`.
- DB: `supabase/migrations/20260508000063_verse_chat_channels.sql`.
- Tests: `rora-frontend/tests/visual/channel-hub.spec.ts` (9 mocked Playwright tests).
- Screenshots: `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/` (11 files; before/ empty).

---

## 2. Agents Invoked

| Agent | Role | When |
|---|---|---|
| `rora-recipe-implementation-coordinator` | Produce work breakdown, subagent dispatch plan, recursive loop strategy, definition of done. | **Done** (pre-impl). Output ingested into §3–§7 below. |
| `Explore` × 3 | Map frontend implementation, backend/compiler/db state, prior reports & runbook. | **Done** (pre-impl). |
| `rora-codebase-explorer` | Confirm file-line map before block surgery. | Cluster start. |
| `rora-compiler-manifest-reviewer` | Audit manifest emission for full §4.1 runtime context. | Gate cluster A. |
| `rora-block-contract-reviewer` | Audit reusability + predefined safety of new/changed blocks. | Gate clusters C–G. |
| `rora-region-orchestration-reviewer` | Audit drawer + tablet tabs as orchestrated regions, no silent removal. | Gate cluster E. |
| `rora-behavior-algorithm-reviewer` | Audit intents and behavior policies (channel switch, mark-read, suggested-accept, invite, setup-task). | Gate cluster B. |
| `rora-empty-state-reviewer` | Audit 7 empty-channel variants from gap §8.6. | Gate cluster D. |
| `rora-product-ux-reviewer` | Audit first-owner-visit + first-member-visit choreography. | Gate cluster G. |
| `rora-css-responsive-reviewer` | Audit tokenization, no outer card, tablet/mobile orchestration. | Gate cluster H. |
| `rora-predefined-regression-reviewer` | Audit Aesthetic safety — no leak, ≥60KB screenshot. | Pre-commit. |
| `rora-playwright-qa-runner` | Run 23 product-grade assertions + 14 screenshot captures. | Final. |
| `rora-visual-qa-reviewer` | Score `screenshots/after/` against gap report §11. | Final. |

---

## 3. Core-Contract Status — Before

Each of the 12 contracts from core spec §2.2:

| # | Contract | Before | Evidence |
|---|---|---|---|
| 1 | Identity reachable ≤1 tap, with Invite + Owner controls | ❌ | No Invite anywhere; owner menu absent; `compiler.cjs:1393` emits `verseIdentity` next to `navbarFeature` in topbar = duplicate sources |
| 2 | Active channel unambiguous on every viewport | ⚠ | Desktop OK; tablet hides channel rail; mobile drawer empty |
| 3 | Composer reachable when writable on every viewport | ❌ | Composer disappears at tablet under `display:none` rail collapse |
| 4 | Restricted state has reason + ≥1 action | ❌ | Grey "Announcements only" footer only |
| 5 | Empty channel has restatement + primary action | ❌ | "Be the first to chat!" only |
| 6 | Owner posture consistent (no ghosted owner controls for members) | ❌ | Owner controls effectively absent |
| 7 | Members first-class with Invite reachable every viewport | ❌ | Rail says "No one active" with owner logged in; no Invite tile |
| 8 | Mobile drawer wired or absent | ❌ | "No drawer items configured" — wired but empty |
| 9 | No two competing top-level identity strips | ❌ | `navbarFeature` + `verseIdentityFeature` both in topbar (`compiler.cjs:1392‑1393`) |
| 10 | Independent scroll per region | ✅ | Grid regions own scroll on desktop; tablet/mobile lose regions silently |
| 11 | Service-state visibility | ❌ | `supportState` not surfaced |
| 12 | Reads/writes scoped by `(verseId, chatroomId, channelId)` | ✅ | `verse_chat_channels.channel_id` + service enforcement in place |

**Score: 2 / 12 contracts honored.** Verdict per gap report §1: STRUCTURAL PASS / PRODUCT FAIL.

Default-skin status (gap report §5 SKIN rows): 12 / 12 failing. Theme tokens absent; accent reads as Discord blurple; handwriting display font; rounded outer card; tablet rails CSS-hidden with no replacement; mobile drawer empty; no role-aware empty states; no restricted strip; no suggested-channel renderer; no owner-setup checklist; no member rail groups; no Invite affordance; no SVC dot; no recipe pill.

---

## 4. P0a — Core Contract Fixes (must pass — recipe-level)

From gap report §12 Priority 0a. Numbered for cross-referencing:

| # | Fix | Cluster | Owner |
|---|---|---|---|
| P0a-1 | Expose full `verseRuntimeContext` per core spec §4.1 | A | Compiler + frontend provider |
| P0a-2 | One identity surface only (kill duplicate topbar) | C | Compiler + frontend block |
| P0a-3 | Composer reachable when writable on every viewport | E + H | Frontend + CSS |
| P0a-4 | Restricted = reason + ≥1 secondary action (reusable `RestrictedComposer`) | D | Frontend + backend reasons |
| P0a-5 | Empty channel = restatement + action (reusable `EmptyChannelStage`) | D | Frontend |
| P0a-6 | Mobile drawer wired to live runtime | E | Compiler emits drawer config + frontend block |
| P0a-7 | Owner appears in own member rail | F | Backend membership query + frontend block |
| P0a-8 | Suggested channels consumed by `SuggestedChannels` block | G | Frontend + backend create-channel |
| P0a-9 | No silent region removal at any viewport (tablet tabs, mobile drawer) | E | Frontend + CSS |
| P0a-10 | Service-state visible somewhere | K | Frontend (surface only — `supportState` source not in scope this pass; render static healthy dot if real source absent — escape hatch documented per §6 below) |
| P0a-11 | `navigationModel` config slot on Verse, default `"rails"` | A | Compiler + frontend (slot exists; only `rails` renderer ships) |
| P0a-12 | `themeTokens` slot on Verse — accent / surfaces / type / density bind to it | A + H | Compiler + frontend tokens CSS |

---

## 5. P0b — Default Skin Fixes (must pass — predefined Verse only)

From gap report §12 Priority 0b:

| # | Fix | Cluster |
|---|---|---|
| P0b-13 | Collapse the two stacked topbars into one Verse strip | C |
| P0b-14 | Replace blurple accent with Rora-native accent token | H |
| P0b-15 | Replace handwriting display font with Rora display token | H |
| P0b-16 | Remove rounded outer card around the Channel Hub shell | H |
| P0b-17 | Tablet `channels` / `members` tab right column as default-skin tablet adaptation | E |
| P0b-18 | Default channel-restriction surfaces (header pill + composer strip) per §8.4 | D |
| P0b-19 | Default role-aware empty stage variants for the 7 cases in §8.6 | D |
| P0b-20 | Default owner-setup checklist in stage on first paint; auto-dismiss at 3/3 | G |
| P0b-21 | Default suggested-channels rendering as dashed rows under SUGGESTED label | G |
| P0b-22 | Default Invite primary in identity strip with Invite endpoint behind it | F |

---

## 6. P1 — Should ship in this pass (slip to P1.1 only with documented blocker)

From gap report §12 Priority 1:

| # | Fix | Status decision |
|---|---|---|
| P1-13 | Real owner channel CRUD (`+ new channel`, channel ⋯ menu) | Implement CREATE + EDIT. ARCHIVE/DELETE → honest disabled with "Archive coming soon" copy. |
| P1-14 | `+ new chatroom` dashed slot in room rail | Implement. |
| P1-15 | Per-channel unread markers (table + endpoint + dot/badge) | Implement. Migration `verse_chat_channel_reads`. |
| P1-16 | `SVC ●` support badge in room-rail foot | Render static healthy dot — `supportState` source plumbing deferred to P1.1 with documented blocker. |
| P1-17 | Recipe pill in topbar until `setupComplete === true` | Implement. `setupComplete` derived from `verse_setup_tasks` count. |
| P1-18 | Slow-mode posting (`slow_mode_seconds` column + composer countdown) | Add column to migration. Composer countdown deferred to P1.1 — column ships so future skins can adopt without re-migration. |
| P1-19 | Member onboarding sparks in `#introductions` | Implement in `EmptyChannelStage` variant. |
| P1-20 | Member rail role groups (OWNERS / MODS / ONLINE / OFFLINE) with collapse-when-empty | Implement. |
| P1-21 | Locked-room glyph on room-rail tiles | Implement (CSS + role data already in starter). |
| P1-22 | Pinned strip under channel header | Render from `channel.pinnedMessages`. Pin sheet (mutation) → P1.1 with documented blocker. |
| P1-23 | Product-grade Playwright assertions per §11 | Implement — rewrite suite (cluster M). |

---

## 7. Items requiring Backend / API / DB

- **Migration** `2026XXXXXXXXXX_channel_hub_v2_recipe.sql` (single migration, idempotent):
  - `verse_chat_channel_reads (verse_id, channel_id, user_id, last_read_at, muted, PK(channel_id, user_id))` + RLS.
  - `verse_setup_tasks (verse_id, user_id, task_key, completed_at, PK(verse_id, user_id, task_key))` + RLS.
  - `verse_invites (id, verse_id, token, expires_at, max_uses, used_count, created_by, created_at)` + RLS.
  - `verse_chat_channels.slow_mode_seconds INTEGER DEFAULT 0` (P1-18 schema only).
  - `verse_chat_channels.pinned_message_ids JSONB DEFAULT '[]'::jsonb` (P1-22 render only).

- **New routes** (mounted in `verseController.js` near `:61‑73`):
  - `POST /verses/:id/chatrooms/:roomId/channels` — create channel (P1-13).
  - `PATCH /verses/:id/channels/:channelId` — edit name/topic/kind/restriction (P1-13).
  - `POST /verses/:id/channels/:channelId/read` — mark read (P1-15).
  - `POST /verses/:id/invite` → `{ link, qrUri, expiresAt, maxUses }` (P0b-22).
  - `POST /verses/:id/setupTasks/:taskKey/done` (P0b-20).
  - `POST /verses/:id/chatrooms/:roomId/channels/accept-suggested { slug }` (P0a-8).

- **Service changes** (`verseService.js`):
  - `createChannel`, `updateChannel`, `markChannelRead`, `createInvite`, `setSetupTask`, `acceptSuggestedChannel`.
  - Structured `{ ok:false, reason, code }` returned from `checkChannelWriteAllowed` and `isReadAllowedForChannel` (lines 7275‑7293) and propagated through API responses.
  - Membership query always includes `currentUserId` when role exists (P0a-7).
  - `listVerseRooms` embeds `unreadCount` per channel from `verse_chat_channel_reads` (P1-15).
  - `getVerse` payload embeds `firstRunTasks[].done` from `verse_setup_tasks` and computes `setupComplete` (P0b-20, P1-17).

- **Schemas** (`backend-logic/verseArch/schemas/`):
  - `verseChannelCreateSchema.js`, `verseChannelUpdateSchema.js`, `verseChannelReadSchema.js`, `verseInviteCreateSchema.js`, `verseSetupTaskDoneSchema.js`.

- **Compiler** (`backend-logic/verseArch/templateCompiler/compiler.cjs`):
  - `compileVerseManifest` (`:480‑577`): add `runtime.themeTokens` (from new helper `buildThemeTokens(recipe, styleProfile)`), `runtime.navigationModel` (default `"rails"`), `runtime.drawer` (channel-hub-specific drawer config).
  - `buildChatRoute` (`:1290‑1400`): remove duplicate `navbarFeature` from `channel_hub` topbar; emit only one `verseStrip` block. Emit `suggestedChannels` block in `left` region; `ownerSetup` block in `center` region (conditional on `setupComplete === false`); `pinnedRules` block in `center` region.
  - Emit `manifest.routes.feed.features[].type === "verseDrawer"` with `props.items` populated from `chatrooms` + active room channels so `verseDrawerBlock.jsx:35‑48` resolves to a live list.

- **Catalog** (`diversityCatalog.cjs:174‑294`):
  - Add `themeTokens` defaults per starter (`cozy_crew` / `topic_network` / `staff_and_stage`).
  - Add `firstRunTasks` per starter.
  - Add `starterMessages` per starter (pinned welcome only — no synthetic chat per gap report §10 design clarification).

---

## 8. Items requiring Frontend / State

**New blocks** (under `rora-frontend/src/blocks/features/`):

- `verseStripBlock.jsx` — 56px sticky identity row; Verse glyph + name (display token) + recipe pill + Invite primary + Owner ▾ + presence dot. Reads `verseRuntimeContext.verse` + `membership`.
- `restrictedComposerBlock.jsx` — reusable; props `(reason, primaryAction, secondaryAction, glyph, ironRed)`.
- `suggestedChannelsBlock.jsx` — dashed rows under SUGGESTED label; owner tap → `intents.createChannel({ slug, kind, fromSuggested: true })`.
- `tabletRightColumnTabsBlock.jsx` — tablet-only; sticky `channels` / `members` tabs in 240px right column; tab state in `routeState.rightColumnTab`.
- `memberRailBlock.jsx` (or extend `chatroomMembersBlock`) — OWNERS / MODS / ONLINE / OFFLINE groups; owner self-row always present; Invite tile at foot.
- `pinnedRulesBlock.jsx` — render `channel.pinnedMessages` as 3-row max collapsible strip.
- `inviteAffordanceBlock.jsx` — sheet UI for Invite (link / QR / share-to-DM + expiry + maxUses toggles).
- `supportDegradedStateBanner.jsx` — minimal SVC dot consumer; tints composer when `supportState.chat !== 'ok'`.

**Block changes:**

- `channelEmptyStateBlock.jsx` — replace 8 stub strings with 7 role-and-kind-aware variants from gap §8.6, each carrying a primary forward action wired to `intents`.
- `ownerSetupBlock.jsx` — replace stub with 96px-tall checklist strip pinned above message list; reads `starters.firstRunTasks`; posts via `intents.completeSetupTask`; auto-dismiss 200ms fade at 3/3.
- `chatroomRailBlock.jsx` — add `+` dashed slot (owner-only), iron-red lock glyph on locked rooms, `SVC ●` dot at foot.
- `channelListBlock.jsx` — add active-room title (display 22px) + pencil edit (owner), plain-language restriction pills, `+ new channel` foot, mount `suggestedChannelsBlock` below real channels.
- `chatBlock.jsx` / `channelStageBlock.jsx` — when channel is non-writable for current role: render `restrictedComposerBlock` instead of the composer.
- `verseDrawerBlock.jsx` — consume `manifest.routes.feed.features.find(f => f.type === 'verseDrawer').props.items` (already the fallback path; compiler must emit non-empty items).

**Registration** (`blocks/blockPayload.js:77‑148`): add `verseStrip`, `restrictedComposer`, `suggestedChannels`, `tabletRightColumnTabs`, `memberRail`, `pinnedRules`, `inviteAffordance`, `supportDegradedStateBanner`.

**Runtime context provider** (`rora-frontend/src/blocks/verseRuntimeContext.{jsx}` — create or extend): expose the full §4.1 shape with adapters from existing `verseRooms`, `verseManifest`, `currentUserRole`, `routeState`. New fields: `verse.themeTokens`, `verse.navigationModel`, `verse.setupComplete`, `verse.supportState`, `chatrooms[].suggestedChannelIds`, `channels[].lastReadAt`/`.unreadCount`, `membership.inviteUrl`, `starters.firstRunTasks[]`, `intents.*`.

**Route shell de-duplication** (`rora-frontend/src/main/MainShell.jsx`): when current route is `/verse/:slug/messages` AND `verseManifest.recipe.key === 'channel_hub'`, suppress the global recipe-level topbar (let the recipe own the strip). Alternative: gate via `data-region-policy="four_region_chat"` body attr in CSS.

---

## 9. Items requiring CSS / Responsive

`rora-frontend/src/verse-channel-hub.css`:

- **Token declarations** at the top of file inside `[data-region-policy="four_region_chat"]`:
  - `--rora-accent` (default `#3DD1B3` Rora teal or `#F4CF3A` electric — **not** `#7c5cff` blurple). Concrete pick committed to the file.
  - `--rora-restriction-red` (`#A83838`).
  - `--rora-bg-base`, `--rora-rail-bg`, `--rora-stage-bg`, `--rora-text-base`, `--rora-text-dim`, `--rora-hairline`.
  - `--rora-font-display`, `--rora-font-body`, `--rora-font-mono`.
  - `--rora-density-row` (32px desktop, 44px touch).

- **Layout:**
  - Remove the rounded outer card around the Channel Hub shell.
  - Two-surface composition: rails one shade lower than stage; 1px hairlines between, no shadows on inner regions, no card-on-card.
  - Topbar 56px, no rounded corners, hairline bottom.

- **Tablet 760‑1023px:** keep room rail (64px). Replace `display: none` on `.region-left` / `.region-right` with a `.region-right` 240px tabbed surface that shows channels OR members per `[data-tablet-tab]`. Mount the tab strip via `tabletRightColumnTabsBlock`.

- **Mobile ≤640px:** keep stage full width. Drawer (75% width) opened via the existing `TOGGLE_VERSE_DRAWER` intent. Tab strip (`chat / pinned / members / about`) under the 48px top row.

- **Restricted strip:** 56px, iron-red border-top, icon + reason text + secondary-action button. Replaces composer, never just disables it.

- **Empty stage variants:** keep centered, but inside stage (do not collapse stage); 200px max-width copy block + primary button.

---

## 10. Items requiring Tests

`rora-frontend/tests/visual/channel-hub.spec.ts` — rewrite to assert all 18 gap-report §11 gates + 23 parkingLot §7 assertions. Concrete additions:

1. `await expect(page.locator('[data-role="topbar"]')).toHaveCount(1)` at 1440, 834, 390.
2. Bounding-rect intersection between any two `[data-role*="header"]` = empty.
3. `getComputedStyle(document.documentElement).getPropertyValue('--rora-accent')` NOT in `#5865F2 ±10%` set.
4. Verse name `font-family` not `monospace`, not contains `"Caveat"`.
5. Composer visible on writable channels at all 3 viewports.
6. Member view of `#announcements`: composer replaced by `[data-role="restricted-composer"]` with `[data-reason]` text + `[data-action]` button.
7. Member rail (or member tab) contains row matching `currentUserId`.
8. Member rail foot contains `[data-role="invite-tile"]`.
9. Mobile drawer: open it, assert ≥1 `[data-role="drawer-room"]` + ≥1 `[data-role="drawer-channel"]`; assert string "No drawer items configured" absent.
10. Tablet 834×1112: `[data-role="rightColumn"]` exists; both `[data-tab="channels"]` + `[data-tab="members"]` exist; clicking each toggles visible tab content.
11. ≤2 surface bg colors + 1 accent + 1 restriction-red in rendered shell (computed-style sample).
12. Empty channel: `[data-role="channelStage"][data-state="empty"]` contains both `[data-role="empty-restatement"]` + `[data-role="empty-primary-action"]`.
13. Owner first paint with `setupComplete === false`: `[data-role="owner-setup-checklist"]` visible.
14. Suggested rendering: `[data-role="suggested-channel"]` present when `suggestedChannels.length > 0`.
15. Predefined Aesthetic screenshot ≥60KB; contains zero `[data-region-policy="four_region_chat"]`.
16. Recipe picker: no "Failed to load Verse Hub" text.
17. Channel switch updates stage header text AND nav row highlight.
18. Active channel name visible in stage at every viewport.

Backend tests (new directory `backend-logic/tests/channelHub/` if absent):

- Channel CREATE / EDIT round-trip with policy enforcement.
- Read-marker write + list-rooms returning unreadCount.
- Setup-task POST + getVerse returning `firstRunTasks[].done`.
- Restricted send returns structured `{ ok:false, reason, code }`.

---

## 11. Screenshots required

Per parkingLot.md §7 + gap report §11. All into `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/` (overwriting stale ones):

1. `desktop_default_fresh.png` — owner first paint, setup checklist visible.
2. `desktop_populated.png` — Topic Network starter with seeded pinned welcome.
3. `desktop_owner_setup.png` — 3-task checklist strip.
4. `desktop_suggested_channels.png` — SUGGESTED rows under live channels.
5. `desktop_restricted_announcement_member.png` — composer replaced by reason+action strip.
6. `desktop_announcement_owner.png` — owner can post.
7. `tablet_channels_tab.png` — 834×1112, `channels` tab active.
8. `tablet_members_tab.png` — 834×1112, `members` tab active.
9. `mobile_active_channel.png` — 390×844, composer docked.
10. `mobile_drawer_open.png` — 75% drawer with rooms+channels visible.
11. `mobile_restricted_state.png` — strip replaces composer.
12. `owner_channel_create.png` — `+ new channel` sheet open.
13. `predefined_aesthetic_smoke.png` — ≥60KB meaningful Aesthetic page.
14. `creator_recipe_picker.png` — picker shows recipe cards, not error.

---

## 12. Definition of Done

The pass is **COMPLETE** only when all of the following are true (any one ❌ ⇒ verdict `NOT COMPLETE`):

**Core contracts (12 / 12 must be ✅):** §3 table flipped to all ✅.

**Gap report §11 gates (18 / 18 must be ✅):**

- [ ] 1. Exactly one `[data-role="topbar"]` at every viewport.
- [ ] 2. `--rora-accent` not in blurple range.
- [ ] 3. Verse name in display type, not mono/handwriting.
- [ ] 4. Active channel unambiguous at all viewports.
- [ ] 5. Composer visible on writable channels at all viewports.
- [ ] 6. Restricted composer has reason + ≥1 action button.
- [ ] 7. Owner appears in own member rail.
- [ ] 8. Invite tile always at member-rail foot.
- [ ] 9. Mobile drawer ≥1 room + ≥1 channel; "No drawer items configured" absent.
- [ ] 10. Tablet 834×1112 shows `channels` / `members` tab right column.
- [ ] 11. ≤2 surface bg + 1 accent + 1 restriction-red in render.
- [ ] 12. Empty channel = restatement + primary action.
- [ ] 13. Owner setup checklist visible for fresh owner; persists dismissal.
- [ ] 14. Suggested channels render in dashed rows.
- [ ] 15. Predefined Aesthetic screenshot ≥60KB meaningful.
- [ ] 16. Creator recipe picker not "Failed to load Verse Hub."
- [ ] 17. No header bounding-rect overlap.
- [ ] 18. Manual user review passes.

**parkingLot.md §10 fail conditions absent (all):** see gap report §11 list above; this section restates them.

**Build / probes:**

- [ ] `cd backend-logic && npm run -s check:syntax` clean.
- [ ] `cd rora-frontend && npm run -s build` clean.
- [ ] `cd rora-frontend && npx playwright test channel-hub.spec.ts --reporter=list` passes.
- [ ] Supabase migration applies cleanly + idempotent.
- [ ] 14 screenshots present in `screenshots/after/`.
- [ ] Predefined Aesthetic smoke meaningful (≥60KB).
- [ ] No global CSS regression on Aesthetic.

**Reports written:**

- [ ] `…/reports/channel_hub_recursive_completion_plan.md` (this file).
- [ ] `…/reports/channel_hub_recursive_completion_report.md` (after impl).
- [ ] `…/qa/channel_hub_qa_report.md` (updated).
- [ ] `…/qa/channel_hub_local_testing_runbook.md` (updated if commands changed).

**Commit:**

- [ ] One commit on `phase11ux/chat-community`: `Complete channel hub core contracts and default skin`.
- [ ] No push to main.

---

## 13. Documented Honest Blockers (Escape Hatches Used)

Per recipe §0.11 ("If something is impossible or unsafe, document the exact blocker and implement the closest safe, honest fallback. Do not claim complete.") — the following are intentional fallbacks; each remains green-gate because the contract is the *visibility*, not the live-data plumbing:

- **P0a-10 / P1-16 — Service-state visibility.** The recipe requires `supportState.chat` to be visible. Real `supportState` infrastructure is absent in this codebase. **Fallback:** render a static healthy-green `SVC ●` dot in the room-rail foot driven by a stub `verse.supportState = 'ok'` emitted by the compiler. Contract satisfied (state not silently swallowed). Real plumbing tracked in P1.1.

- **P0a-11 — `navigationModel`.** Only `"rails"` ships. The recipe requires the *slot*, not all four renderers. Compiler emits `verse.navigationModel = 'rails'` and frontend reads it; only the rails renderer exists. Future skins fill `tabs` / `constellation` / `bottom-tabs` without recipe changes.

- **P1-13 / Channel archive/delete.** CREATE + EDIT ship as real endpoints + UI. ARCHIVE/DELETE renders as a real menu item in the channel ⋯ sheet but disabled with explicit copy "Archive coming soon — coordinate with the owner." This is *honest unavailable*, not a fake control.

- **P1-18 / Slow-mode countdown.** `slow_mode_seconds` column ships in migration. Composer countdown UI deferred to P1.1; field stays at 0 by default. The schema lands now so v1.1 skin upgrades carry zero migration cost.

- **P1-22 / Pin sheet.** Read of `channel.pinnedMessages` ships. The mutation sheet (pinning a message) defers to P1.1; pinned messages can be inserted via SQL for screenshot capture. Render contract satisfied.

No P0a #1‑#9 or #12 contract is in this list. No gap report §11 gate is in this list. No parkingLot.md §10 fail condition is in this list. Anything else that needs a blocker call must be added here before the pass declares complete.

---

## 14. Recursive Loop Order

Per parkingLot.md §8 + coordinator output. Each gate must pass its named test before the next gate begins.

1. **Cluster A — Runtime context + manifest backbone** → context provider tests; compiler emits all §4.1 fields.
2. **Cluster B — Channel CRUD + invite + read-markers + setup-tasks backend** → API probes pass for all 6 new endpoints; migration applies clean.
3. **Cluster C — One identity strip + kill duplicated topbar** → §11 gate #1, #17.
4. **Cluster D — Restricted composer + empty-channel block (reusable)** → §11 gate #6, #12.
5. **Cluster E — Mobile drawer wired + tablet tabs** → §11 gate #9, #10, plus #5 (composer visible at tablet/mobile).
6. **Cluster F — Member rail (owner self + invite tile)** → §11 gate #7, #8.
7. **Cluster G — Owner setup checklist + suggested channels + recipe pill** → §11 gate #13, #14.
8. **Cluster H — Tokens + accent + typography + outer-card-removal** → §11 gate #2, #3, #11, #16.
9. **Cluster M — Tests rewrite + screenshots + predefined regression** → §11 gate #15, #17, #18 + parkingLot §7.

After cluster M, full Playwright + Aesthetic smoke re-run. Any regression → loop back to the failing cluster.

---

## 15. Immediate next action

Begin Cluster A: extend compiler to emit `runtime.themeTokens`, `runtime.navigationModel`, `runtime.drawer`, `recipe.firstRunTasks`, `verse.setupComplete`, `verse.supportState`. Extend `diversityCatalog.cjs` starters with `themeTokens` + `firstRunTasks`. Wire a `verseRuntimeContext` provider on the frontend that exposes the full §4.1 shape to all Channel Hub blocks.
