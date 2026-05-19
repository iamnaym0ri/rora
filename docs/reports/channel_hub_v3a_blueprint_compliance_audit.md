# Channel Hub v3A Blueprint Compliance Audit

**Date:** 2026-05-15  
**Auditor:** Codex  
**Scope:** Channel Hub recipe for the Chat Community archetype inside the Self-Verse system  
**Primary blueprint:** `docs/parkingLot.md`  
**Phase reports inspected:** Phase 1, Phase 2, Phase 3 reports under `docs/reports/`  
**Output status:** Audit-only. No product code changed.

---

## 1. Executive Verdict

**Decision: YELLOW — strong progress, but significant blueprint gaps remain.**

Channel Hub is substantially more real than the original broken state described in the v3A blueprint. The repo now has live room/channel serialization, action sheets, room/channel CRUD paths, compiler-side mode/variant/design-profile support, recipe-state tables, pin/read/dismiss/access-request endpoints, and a sizeable mocked Playwright suite.

It does **not** completely match the v3A blueprint yet, and it is **not product-grade**. The Phase 3 report overstates completeness in several areas:

- Full Playwright verification is not green in this audit: **39/40 passed, 1 failed**. The failing gate is the Phase 3 read/unread dot test.
- Live Supabase read-only probe found **8 active channel rows**, but **0 of 26 chat messages have `channel_id IS NOT NULL`**. This may reflect old/live data rather than a fresh post-fix send, but it means live production data does not currently prove the channel-scoped message contract.
- Access requests persist, but approval does not grant channel access or feed a visible owner approval workflow.
- Setup tasks persist server-side, but the rendered setup block still uses `localStorage` as the active done-state source.
- Pins/rules exist as persisted rows, but read access is checked at verse level, not channel policy level, so restricted-channel pins can leak through recipe state/pin endpoints.
- Design Primitive v1 is compiler-tokenized, but not all exposed controls have full renderer meaning. `tabs` is accepted as a navigation skin but there is no real tabs renderer.
- Member rail uses live members when available, but it still injects a current-user row with `presence: "online"` when missing, which contradicts the "do not fake presence" requirement.

**Recommendation:** Continue refining Channel Hub before moving to the next recipe if the next recipe depends on proving the full recipe-system primitive stack. If the next recipe only needs the compiler/design-token foundation, some extraction can begin, but Channel Hub should not be called complete or product-grade.

---

## 2. Methodology

This audit compared:

1. The v3A blueprint requirements in `docs/parkingLot.md`.
2. The older core spec in `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md`.
3. The Phase 1, Phase 2, and Phase 3 reports.
4. Actual backend, compiler, frontend, migration, and test files.
5. Feasible local tests.
6. Read-only live Supabase schema/count probes using backend `.env` credentials.

Statuses:

- **PASS** = implemented and verified.
- **PARTIAL** = present but incomplete, unproven, or missing important behavior.
- **FAIL** = absent, broken, fake, or contradicted by test/source/live evidence.
- **DEFERRED** = explicitly out of scope and acceptable only where the blueprint allows deferral.
- **UNKNOWN** = could not be verified.

---

## 3. Files Inspected

Blueprint/spec/report files:

- `docs/parkingLot.md`
- `docs/parking2.md`
- `docs/reports/channel_hub_phase1_runtime_contract_report.md`
- `docs/reports/channel_hub_phase2_actions_permissions_report.md`
- `docs/reports/channel_hub_phase3_design_modes_maturity_report.md`
- `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md`

Backend/compiler/schema:

- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs`
- `supabase/migrations/20260515000064_channel_hub_phase3_recipe_state.sql`

Frontend/tests:

- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/blocks/features/channelListBlock.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/blocks/features/chatroomRailBlock.jsx`
- `rora-frontend/src/blocks/features/memberListBlock.jsx`
- `rora-frontend/src/blocks/features/ownerSetupBlock.jsx`
- `rora-frontend/src/blocks/features/restrictedComposerBlock.jsx`
- `rora-frontend/src/blocks/features/suggestedChannelsBlock.jsx`
- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx`
- `rora-frontend/src/blocks/features/verseStripBlock.jsx`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/tests/visual/channel-hub.spec.ts`
- `backend-logic/tests/channelHubRuntimeContract.mjs`
- `backend-logic/tests/channelHubPhase2Contracts.mjs`
- `backend-logic/tests/channelHubPhase3Contracts.mjs`

---

## 4. Commands and Results

Backend contract tests:

```txt
node backend-logic/tests/channelHubRuntimeContract.mjs
→ PASS: Channel Hub runtime contract — 7/7 passed

node backend-logic/tests/channelHubPhase2Contracts.mjs
→ PASS: Channel Hub Phase 2 policy contract — 16/16 passed

node backend-logic/tests/channelHubPhase3Contracts.mjs
→ PASS: Channel Hub Phase 3 design/mode/variant contract — 49/49 passed
```

Syntax/build:

```txt
npm --prefix backend-logic run check:syntax
→ PASS

npm run build
cwd: rora-frontend
→ PASS
```

Playwright:

```txt
npx playwright test tests/visual/channel-hub.spec.ts
cwd: rora-frontend
→ FAIL: 39 passed, 1 failed

Failed:
tests/visual/channel-hub.spec.ts:1204
"phase3 — unread dot appears on inactive channel with newer messages and disappears after view"

Failure:
No [data-role="channel-unread-dot"] element rendered.
```

Live Supabase read-only probes:

```txt
Phase 3 persistence tables:
verse_chat_channel_reads: ok, count 0
verse_setup_tasks: ok, count 0
verse_channel_pins: ok, count 0
verse_dismissed_suggestions: ok, count 0
verse_channel_access_requests: ok, count 0

Channel/message counts:
active verse_chat_channels: 8
verse_chat_messages total: 26
messages_with_channel_id: 0
messages_without_channel_id: 26
```

The live DB probe verifies table existence but does not prove live product flows. It also shows the current live DB does not contain any channel-scoped messages.

---

## 5. Blueprint Coverage Matrix

| Area | Expected per blueprint | Evidence inspected | Status | Confidence | Notes / gaps |
|---|---|---|---|---|---|
| Correct recipe positioning | Channel Hub is a recipe under Self-Verse > Recipe Library > Chat Community | `docs/parkingLot.md`, `diversityCatalog.cjs`, compiler recipe lookup | PASS | High | Repo models Channel Hub as `chat_community.recipes.channel_hub`, not a root platform system. |
| Core product contract | Verse -> Chatrooms -> Channels -> Messages | `verseModel.js`, `verseService.js`, creation seeding, serializers | PARTIAL | High | Backend supports the shape, but live DB currently has 0 messages with `channel_id`. |
| Live channels in room payload | `rooms[].channels[]` live IDs on hydrate/room list | `_serializeRoom`, `listVerseRooms`, Phase 1 test | PASS | High | Pure tests pass and source embeds active channels under rooms. |
| Channel-scoped messaging | Fetch/send by `channel_id`, sibling isolation | `chatBlock.jsx`, `getChatMessages`, `sendChatMessage`, tests, live counts | PARTIAL | High | Mocked tests pass. Live DB does not prove this; all current messages are room-only. |
| Legacy predefined Verse preservation | Aesthetic/predefined path not broken | Playwright Aesthetic smoke, `Verse.jsx` token gating | PASS | Medium | Mocked Playwright smoke passed. No live manual Aesthetic retest performed. |
| Action Sheet primitive | Reusable host/registry via overlay | `actionSheetBlock.jsx`, `blockPayload.js`, `verseNav.jsx` | PASS | Medium | Primitive-shaped and mounted through existing overlay. Still one large file, but acceptable for v1. |
| Required sheets | Invite/create/edit/accept/request/design/pinned etc. | Action sheet registry, intent handlers | PARTIAL | High | Core sheets exist. Restrictions/access management/owner activity/message moderation are not complete. |
| Dead visible controls | No silent no-ops for core shell | `rg` intent audit, `verseNav.jsx` | PARTIAL | Medium | Most core intents are wired. Reactions, attachments, status still acknowledged no-ops; acceptable only as Phase 4 deferrals, not complete v3A. |
| Invite flow | Real backend invite, copyable link, permission | Invite sheet + `/verses/:id/invites` | PASS | Medium | Verse-scoped only. Room-scoped/recipient/max-use UI not complete. |
| Room CRUD | Create/edit/archive with backend authority | Routes + sheets + model helpers | PASS | Medium | Implemented owner-only. Visibility limited to public/private. |
| Channel CRUD | Create/edit/archive live channels | Routes + sheets + channel menu | PASS | Medium | Implemented owner-only. Archived slug reuse may be blocked because `getVerseChannelByRoomAndSlug` does not filter active channels. |
| Role model | Admin/support, owner, steward, channel moderator, member, visitor/requester | Role resolver, reports, frontend gating | PARTIAL | High | Owner/mod/member real. Room steward/channel moderator/platform support are absent from recipe runtime. |
| Permission enforcement | Backend authority for reads/writes/CRUD | `_requireVerseOwner`, `checkChannelWriteAllowed`, tests | PARTIAL | High | CRUD/write policies enforced. Pins/recipe-state access are verse-level, not full channel-policy level. Access-request approval does not grant access. |
| Visibility model | public, members-only, invite-only, request-to-join, hidden, archived | Schema/routes/reports | PARTIAL | High | Public/private/archived and channel read/write policies exist. Invite-only/request-to-join/hidden are deferred. |
| Composer restrictions | No writable composer when cannot write | `chatBlock.jsx`, restricted block, tests | PASS | Medium | Owner/mod/member policy reflected for known policies. Slow-mode countdown not implemented. |
| Access requests | Real request + owner queue + approval effect | Migration, routes, RequestAccessSheet, search for UI | PARTIAL | High | Rows persist and owner can theoretically resolve via API, but no visible owner queue found and approval does not alter channel permissions. |
| Setup checklist | Server-backed tasks, localStorage not authority | `ownerSetupBlock.jsx`, setup endpoint, tests | PARTIAL | High | Endpoint/table exist, but rendered block still initializes and writes done state from localStorage. Playwright setup gate soft-passes without asserting a POST. |
| Suggested channels | Accept creates live channel, dismiss persists | Accept/dismiss routes + block | PASS | Medium | Accept and dismiss paths exist. Room-aware behavior depends on active room context; live DB not exercised. |
| Read/unread | Persisted read markers, row dot, room rollup | Migration, route, `channelListBlock`, Playwright failure | FAIL | High | Table/endpoint/code exist, but browser gate failed in this audit. Cannot call read/unread complete. |
| Pins/rules | Real pins/rules data and surfaces | Migration, routes, stage strip, pinned panel | PARTIAL | High | Note/rule pins persist. Message pin UX is incomplete, and pin reads can leak restricted channel pins because checks are verse-level. |
| Member/presence truth | Live membership, no fake presence | `listVerseMembershipsForRail`, `memberListBlock.jsx` | PARTIAL | High | Live members are used, but fallback injects current user with `presence: "online"`. That is fake presence. |
| Mobile/tablet | Live drawer, channel IDs, composer reachable | Drawer block, CSS, Playwright | PASS | Medium | Mocked mobile send test passed. Tablet is responsive CSS/right-column behavior, not a full mode-specific renderer. |
| Whole-Verse boundary | Landing resolves to active chat | Router/defaultSurface, bootstrap, Playwright | PARTIAL | Medium | `/messages` landing works. Direct `/v/{slug}/r/{room}/c/{channel}` style deep links are deferred. |
| Design Primitive v1 | builder_config.designProfile -> allowed controls -> compiler -> runtime tokens -> blocks | compiler, catalog, `Verse.jsx`, CSS, design sheet | PARTIAL | High | End-to-end token path exists. Some exposed controls are shallow or non-rendered, e.g. `tabs`. |
| Design customization UX | Owner can persist design choices | `DesignCustomizeSheet`, `/admin/config` | PARTIAL | Medium | Save path exists through `/admin/config`. Test only verifies sheet options, not persistence/recompile/token refresh. |
| Mode/variant separation | Mode and variant first-class with different defaults | catalog + compiler tests | PASS | High | Compiler tests cover five required variants and mode gating. |
| Per-variant product difference | Structural, visibility, permissions, setup, suggestions, design differ | compiler tests + catalog | PARTIAL | Medium | Starters/suggestions/design differ. Operational visibility/permission defaults are mostly posture metadata, not fully enforced states. |
| Global primitive extraction | Primitives reusable beyond Channel Hub | source architecture | PARTIAL | Medium | Action sheet/design/profile paths are moving toward reusable. Setup/suggestions/read/pins are still Channel Hub-specific shapes. |

---

## 6. Phase Report Claim Verification

### Phase 1

**Claim:** Live channel runtime contract restored.  
**Audit status:** **PARTIAL/PASS.**

Verified in source and tests:

- `_serializeChannel` and `_serializeRoom` exist and preserve `channels[]`.
- `listVerseRooms` attaches active channels to live rooms.
- Phase 1 contract test passed 7/7.
- Playwright live-source and send-body gates passed inside mocked harness.

Important limitation:

- Live Supabase currently has 26 messages and 0 with `channel_id`. This does not prove the current code path is broken, but it disproves the stronger claim that live production data now demonstrates persisted channel-scoped messaging.

### Phase 2

**Claim:** Action sheets, invites, CRUD, permissions, setup, suggestions wired.  
**Audit status:** **PARTIAL/PASS.**

Verified:

- Action sheet block and registry exist.
- Invite, create room, edit room, create channel, edit channel, accept suggested, request access, pinned panel, design customize sheets are registered.
- Room/channel CRUD routes are present.
- Phase 2 policy contract test passed 16/16.
- Most Phase 2 Playwright gates passed.

Gaps:

- Setup test soft-passes even when no POST is observed.
- Access request was only informational in Phase 2 and is still incomplete as a product flow after Phase 3.
- Permission model remains owner/mod/member, not full owner/steward/channel-moderator/member/requester.

### Phase 3

**Claim:** Design Primitive v1, mode/variant separation, read/unread, pins/rules, member truth, mobile maturity, whole-Verse boundary, and persistence gaps closed.  
**Audit status:** **PARTIAL/FAIL in key areas.**

Verified:

- Compiler-side design/mode/variant tests passed 49/49.
- Phase 3 tables exist in live Supabase.
- Frontend build passes.
- Most Phase 3 mocked browser gates pass.

Contradictions:

- The Phase 3 report says Playwright was not run locally and gates were "ready for CI"; this audit did run them and found a failure.
- Read/unread failed the browser gate.
- Setup block still uses localStorage as active state.
- Access requests persist but do not create actual access or visible owner workflow.
- Pins/rules are not fully policy-safe.
- Member rail can still fake presence.

---

## 7. Backend / Schema Audit

### Backend routes

Claimed routes are present in `verseController.js`:

- `GET /verses/:id/recipeState`
- `GET /verses/:id/members`
- `POST /verses/:id/channels/:channelId/read`
- `GET /verses/:id/channels/:channelId/pins`
- `POST /verses/:id/channels/:channelId/pins`
- `DELETE /verses/:id/pins/:pinId`
- `DELETE /verses/:id/channels/:channelId`
- `POST /verses/:id/suggestions/:suggestionSlug/dismiss`
- `POST /verses/:id/channels/:channelId/accessRequests`
- `PATCH /verses/:id/accessRequests/:requestId`
- `PATCH /verses/:id/admin/config`

### Migration completeness

`supabase/migrations/20260515000064_channel_hub_phase3_recipe_state.sql` creates the five Phase 3 tables. Live read-only probe confirms all five tables exist.

Risks:

- The migration enables RLS on `verse_chat_channel_reads` and `verse_setup_tasks` but intentionally does not create policies for fresh dev/staging environments. That is acceptable only if all direct access goes through service-role backend paths; it is not a self-contained migration for a fresh environment.
- `verse_channel_pins` select policy is verse-membership based. Application handlers also check `_userCanReadVerse`, not `isReadAllowedForChannel`, before returning pins. Restricted channel pins can leak to verse members.
- `verse_channel_access_requests` stores request statuses, but approvals are not integrated into channel read/write policy.
- `verse_channel_access_requests_unique_open` is unique on `(channel_id, user_id, status)`, which allows one row per status. It does not model "one currently open pending request" as cleanly as a partial unique index would.

### Backend authority

Strong:

- Room/channel CRUD uses owner checks.
- Channel send/fetch policy enforcement exists for `channel_id` paths.

Weak:

- Recipe-state pins are returned verse-wide, without channel-level read-policy filtering.
- Access requests do not affect permission checks after approval.
- Setup-task completion permits any authenticated readable verse user to complete their own task; the UI is owner-only, but backend does not appear to enforce "owner setup" semantics.

---

## 8. Compiler / Manifest Audit

**Status: PASS for compiler contracts, PARTIAL for product-level semantics.**

Implemented:

- `builder_config.mode`
- `builder_config.variant`
- `builder_config.designProfile`
- `recipe.modes`
- `recipe.variants`
- `recipe.allowedDesignControls`
- `manifest.runtime.designTokens`
- `manifest.recipe.designProfile`
- invalid design controls dropped with warnings
- mode/variant gating with warnings

The pure compiler suite passed 49/49 and covers the five required variants:

- Large / Public Community
- Medium / Private Club
- Large / Creator Fan Hub
- Small / Friend Group
- Medium / Study Project Group

Gaps:

- `visibilityPosture: "invite_only"` is emitted as metadata but the full invite-only/request-to-join/hidden visibility model is not implemented.
- `navigationSkin: "tabs"` is accepted, but CSS/source only shows meaningful rendering for rails and rails-dense. `tabs` does not yet create the top-tabs or bottom-tabs product described in the blueprint.
- Distinct variants differ structurally and visually at compile-time, but only the rails renderer is meaningfully implemented.

---

## 9. Frontend / Runtime Audit

Strong evidence:

- `Verse.jsx` stamps design tokens as CSS custom properties on the verse surface.
- `verseNav.jsx` carries active room/channel state and marks read on `SELECT_CHANNEL`.
- `ChannelListBlock` prefers live channels and tags fallback rows.
- `ChatBlock` uses active channel policy to choose writable composer vs restricted composer.
- Mobile drawer uses live rooms/channels and the mobile send gate passed.

Gaps:

- Read/unread UI failed in Playwright.
- Setup UI does not consume `recipeState.setup_tasks`; it consumes tasks from runtime/manifest and done-state from localStorage unless tasks themselves have `done: true`.
- Member rail injects a current user with `presence: "online"` if not present in live members.
- Design customization sheet test verifies fields only; it does not assert the save path updates builder_config, recompiles, and refreshes visible tokens.
- The per-channel menu opens edit sheet, but a fuller channel menu with restrictions/access/pins/moderation is not present.

---

## 10. UI / Control Surface Audit

| Control surface | Status | Notes |
|---|---|---|
| Invite sheet | PASS | Posts to backend and returns a link in tests. Verse-scoped only. |
| Create room sheet | PASS | Owner-only, backend route exists. |
| Edit room/archive sheet | PASS | Owner-only, backend archive exists. |
| Create channel sheet | PASS | Owner-only, backend route exists. |
| Edit channel sheet/menu | PASS | Owner-only row menu opens edit channel sheet. |
| Channel archive | PASS | Backend soft archive route exists; owner intent wired. |
| Channel restrictions | PARTIAL | Policies editable in channel sheet; no dedicated restrictions/access-management surface. |
| Access management | PARTIAL | Request sheet exists; no visible owner queue or grant integration. |
| Suggested accept/dismiss | PASS | Accept creates channel; dismiss persists. |
| Setup task sheet/action | PARTIAL | Direct completion handler exists; rendered checklist remains localStorage-driven. |
| Owner activity | FAIL/DEFERRED | No owner activity sheet found. |
| Pinned panel | PARTIAL | Panel exists for pins; message pin UX and channel-policy filtering incomplete. |
| Design customization | PARTIAL | Sheet exists and save path is plausible; persistence/refresh not tested. |
| Reactions/attachments/status | DEFERRED | Intent handlers are acknowledged no-ops. Not product-grade. |

---

## 11. Data Persistence Audit

| Data area | Persistence status | Verification |
|---|---|---|
| Rooms | PASS | `verse_chat_rooms` CRUD present. |
| Channels | PASS | `verse_chat_channels` CRUD/archive present. |
| Messages with channel_id | PARTIAL/UNKNOWN | Code path exists; live DB count is 0 messages with channel_id. |
| Invites | PASS | Existing route used. |
| Setup tasks | PARTIAL | Table/helper exists; UI still localStorage-driven. |
| Suggested dismissals | PASS | Table/helper/route exists. |
| Read markers | FAIL/PARTIAL | Table/helper/route exists; browser unread gate failed. |
| Pins/rules | PARTIAL | Table/helper/routes exist; channel-policy filtering and message-pin UX incomplete. |
| Access requests | PARTIAL | Table/helper/routes exist; approval not connected to access. |
| Presence | FAIL/PARTIAL | No live presence source. Fallback can fake `online`. |
| Support state | PARTIAL | Static/default source only; no live health feed. |

---

## 12. Mobile / Tablet Audit

**Status: PASS/PARTIAL.**

Passed:

- Mobile drawer has live rooms/channels in Playwright.
- Mobile channel selection sends with `channel_id` in Playwright.
- Tablet exposes channels access without silent removal in Playwright.

Partial:

- Blueprint asks for mode/variant-driven navigation skins. Current implementation is primarily one rails layout with responsive adaptations.
- Direct room/channel deep-link URLs are deferred.
- Tablet behavior is good enough for current shell, but not proof of multiple navigation renderers.

---

## 13. Design Primitive Audit

**Status: PARTIAL.**

What is real:

- `builder_config.designProfile` is accepted.
- Recipe allow-list exists.
- Compiler validates and emits token maps.
- `Verse.jsx` applies runtime design tokens.
- CSS consumes many `--rora-*` variables.
- Design sheet exposes allowed controls.

What blocks full PASS:

- The design sheet persistence path is not covered by tests.
- Some controls are declared but not fully rendered as product differences.
- `tabs` navigation is accepted as a design/navigation control but only rails/rails-dense have meaningful rendering.
- There is no proof of two live minted Verses visibly changing via persisted `builder_config.designProfile` in a live environment.

---

## 14. Mode / Variant Audit

**Status: PASS/PARTIAL.**

Compiler support is solid:

- Mode/variant definitions exist.
- Invalid mode/variant combinations warn and fall back safely.
- Required variant pairs compile.
- Starter structures and suggestion clusters differ.
- Design defaults differ.

Product/runtime support is partial:

- Variants do not yet enforce full visibility posture like invite-only/request-to-join/hidden.
- Navigation differences are mostly density/skin token differences, not multiple complete renderers.
- Operational permission defaults are not deeply variant-specific beyond existing owner/member/mod policy fields.

---

## 15. Regression Audit for Aesthetic / Predefined Verses

**Status: PASS with medium confidence.**

Evidence:

- Aesthetic smoke test in Playwright passed.
- `Verse.jsx` only applies design tokens when present and in self-verse mode.
- Channel Hub blocks are tied to the four-region chat policy and not rendered in predefined Aesthetic route in the smoke test.

Limitations:

- No live manual Aesthetic retest was performed.
- The worktree has many unrelated modified vault/docs/generated files; this audit did not attempt to classify those unrelated changes.

---

## 16. Required Fixes Before Calling Product-Grade

P0 / blocker fixes:

1. **Fix read/unread browser behavior.** The Phase 3 Playwright unread-dot gate failed.
2. **Prove live channel-scoped messaging.** Add or run a live Supabase round-trip that sends in a Channel Hub channel and verifies `verse_chat_messages.channel_id IS NOT NULL`. Current live DB counts are 0/26.
3. **Make setup checklist server-backed in the rendered UI.** `OwnerSetupBlock` should consume `recipeState.setup_tasks` or a hydrated task-done map, not localStorage as the active source.
4. **Make access requests grant or intentionally not grant access.** If approval is only an owner notification, label it that way. If it is access control, integrate approved requests into read/write checks.
5. **Filter pins/rules by channel policy.** Both recipe-state pins and direct pin listing should enforce channel-level read policy.
6. **Remove fake presence.** Do not inject `presence: "online"` for the current user unless backed by a real presence signal.
7. **Add meaningful tests for setup/access/pins.** Current tests are too mock-driven and one setup gate soft-passes without asserting behavior.

P1 fixes:

1. Implement or hide/defer `tabs` navigation skin honestly.
2. Add real owner access-request queue UI.
3. Add message pinning from actual messages, not only note/rule pins.
4. Add slow-mode countdown UI or remove/disable slow-mode affordances until ready.
5. Add live/staging E2E coverage for create channel, send, read marker, pin, dismiss suggestion, design update, and Aesthetic regression.
6. Tighten channel archive slug behavior if archived channels should not block recreating the same slug.

P2 / Phase 4 candidates:

1. Per-room steward and per-channel moderator roles.
2. Invite-only/request-to-join/hidden visibility states.
3. Member/message moderation.
4. Reactions, attachments, status board.
5. Full alternate navigation renderers: top tabs, bottom tabs, constellation/lobby.
6. Live supportState and live presence pubsub.

---

## 17. Product-Grade Questions

1. **Does Channel Hub match the Claude Design v3A blueprint?**  
   **No.** It matches important slices, but read/unread, access, setup, pins/rules policy, presence, visibility, and navigation-mode maturity are incomplete.

2. **Does it function as a real recipe, not just a repaired UI?**  
   **Partially.** Compiler-side recipe/mode/variant/design support is real. Runtime primitives are still uneven.

3. **Does it prove Self-Verse recipe generation?**  
   **Partially.** It proves a stronger compile and seed path, but not a full live end-to-end recipe lifecycle.

4. **Does it prove Design Primitive v1?**  
   **Partially.** Token compilation and CSS consumption work. Full owner-facing persistence and complete control rendering are not proven.

5. **Does it prove mode/variant separation?**  
   **Mostly yes at compiler level; partially at product level.**

6. **Does it have real backend persistence for core systems?**  
   **Partially.** Tables/routes exist. Several flows are not connected to product authority or verified live.

7. **Does it still preserve Aesthetic/predefined Verse behavior?**  
   **Likely yes.** Mocked Playwright smoke passed; no live manual retest.

8. **Is it ready for manual founder retest?**  
   **Yes, but as a gap-finding retest, not a final acceptance retest.**

9. **Is it ready to call product-grade?**  
   **No.**

10. **What exact gaps block product-grade?**  
   Read/unread failure, no live channel-scoped message proof, setup still localStorage-driven, access requests not connected to access control, pins/rules policy leak risk, fake presence fallback, incomplete Design Primitive/navigation rendering, and insufficient live E2E coverage.

---

## 18. Final Recommendation

Do **not** move on under the assumption that Channel Hub is complete. The next practical step is a focused hardening pass:

1. Fix the failing read/unread Playwright gate.
2. Add a live or staging E2E test that creates/sends/verifies `channel_id`.
3. Rework setup checklist state to consume server recipe state.
4. Make access requests either grant access or clearly become an owner notification primitive.
5. Enforce channel read policy for pins/rules.
6. Remove fake presence.
7. Add tests that fail when those paths regress.

After that, Channel Hub can credibly serve as the baseline for extracting the next recipe.
