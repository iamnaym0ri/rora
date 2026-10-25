# Command Panel settings audit (VERSE-B6 Stage 2: B6-2.05 to B6-2.08)

Server role, branch `server/verse-b6-s2` (from R `9a2ca7cc`). This file grows each turn: one table per recipe and one for the shared panel.

| Part | ID | State |
|---|---|---|
| Reader | B6-2.05 | **audited (set 1)**: 20 rows; 2 backend defects fixed; 3 client findings |
| Shared panel | B6-2.08 | **audited (set 1)**: 22 rows; L13 closed by a new route; 1 latent backend finding; 2 deletion items for B6-2.11 |
| Channel Hub | B6-2.06 | next turn |
| Showcase | B6-2.07 | next turn |

## Method

1. **Inventory: what the phone panel exposes.** I combined four sources:
   - the provider rows at R (`F/commands/providers/readerCommands.js`, `globalCommands.js`, `runtimeCommands.js`, `resourceCommands.js`);
   - the panel shell's sections (`F/blocks/features/commandPanelBlock.jsx:1010-1095`) and their components;
   - the manifest declarations (`B/verseArch/templateCompiler/diversityCatalog.cjs`, Reader `commandPanelCapabilities` and `setupChecklist`);
   - the frozen inventory (`backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json`): 25 Reader rows (12 recipe, 11 global, 2 runtime) out of 202.

   Controls inside a section (Members actions, Design slots, Resource forms) come from the section component's own HTTP calls.
2. **Trace: control to effect.** For every control I followed client call → route → handler → authority → validation → write → where the effect shows → answer, errors and recovery → privacy and deletion.
3. **Delta rule.** Stage 1 evidence on unchanged code carries by source equality. `git diff dec33f21 9a2ca7cc` does not touch the Reader service, the moderation routes or the visuals handler, apart from the Stage 1 changes already reviewed. Those rows cite the Stage 1 contract and are marked **carried**. Only the new questions were traced afresh: deletion reach, stale references, text screening and position-only saves.

**Status vocabulary:**

| Status | Meaning |
|---|---|
| **PASS** | traced end to end; no defect |
| **FIXED** | backend defect, repaired this turn with tests |
| **CARRIED** | unchanged since a Stage 1 proof; the proof is cited |
| **CLIENT** | the backend is right; the client needs work (finding for the laptop) |
| **LIMIT** | a named limitation |
| **LATENT** | a backend gap on a path that is dormant today |

**Evidence codes:**

| Code | Meaning |
|---|---|
| C | code reading |
| I | isolated test |
| P2 | physical, on the phones (none this turn: the server has no phone) |
| D | documented contract |
| O | owner decision |

`F/` = `rora-frontend/src/`, `B/` = `backend-logic/`.

## 1. Reader (B6-2.05)

| # | Control (command id) | Who: client gate → server authority | Route → handler | Validation | Save path → real effect | Answer, errors, recovery | Privacy, deletion | Status |
|---|---|---|---|---|---|---|---|---|
| R-01 | Publish a new work (`reader:new-work`) | owner, `content.publish` → `resolveReaderRuntimeAuthority` + publication authority | `POST /verses/aesthetic/posts/create` (multipart, `meta.reader`) | metadata normalizer; typed media refusals (SR6-06, Q10) | `rora_posts` row (`metadata.reader`); Joined Feed and Main on the next read | keyed receipt (C6-OP.1): `replayed`, 409/410/503 typed; held-for-review kept | work ID ≠ post ID (C6-ID.1); deleted with the author (`rora_posts.user_id` purge) | CARRIED (I: `verseB6ReaderCreateReplay`, `verseB6ReaderUploadRefusals`) |
| R-02 | Edit a work (works list → Edit) | owner → `requireOwner` | `PATCH /verses/:id/reader/works/:workId` → `mutateReaderWork` → `mutate_reader_work_v1` | exact keys; UUID key; CAS on `expectedUpdatedAt` (microsecond-exact string); body ≤ 250 000; visibility in {public, followers, private}; `screenPostEdit` (422 `content_refused`) | body, visibility, title, excerpt, topic, source label, references; the discussion setting stays locked (L7) | K + C: 409 `READER_STALE_WRITE` keeps the draft; 409 `READER_IDEMPOTENCY_MISMATCH`; a review hold is returned | a held edit is hidden by the trigger in the same transaction | CARRIED (I: `readerWorkMutationPgProof`; C) |
| R-03 | Feature a work (`reader:feature-work` → Feature) | owner | `POST …/works/:workId/feature {featured, expectedUpdatedAt, idempotencyKey}` | `featured` boolean | lifecycle field; the archive's featured strip; setup `feature-work` derives from it | K + C as R-02 | none | CARRIED |
| R-04 | Archive / restore a work | owner | `POST …/archive`, `…/restore` | as R-02 | `metadata.reader.archivedAt`; leaves the member list and the Joined Feed on the next read; the owner still sees it (`lifecycle=archived`) | K + C; 409 `READER_LIFECYCLE_CONFLICT` | archived favourites: see R-12 | CARRIED; the favourites effect is **FIXED** (R-12) |
| R-05 | Delete a work | owner | `DELETE …/works/:workId {expectedUpdatedAt}` → `deleteReaderWork` | exactly one key; CAS | the `rora_posts` row is deleted. FK cascades (catalog metadata, `privacy-tos-recon` 2026-09-06): `rora_comments`, `rora_post_likes`, `rora_post_shares`, `rora_post_views`, `verse_board_items`, `verse_feed_post_features`; `verse_feed_events` is SET NULL. Explicit cleanup: `saved_content` (`reader_work`) and presence. Audit `reader.work_deleted` | C: 409 stale; a repeat answers 404 (read the work: gone). Secondary-cleanup failure is logged, never reported as a failed delete (the row is gone) | a curator favourite keeps the dead ID in the stored document: no longer projected (R-12). A Main-side save of the same work under another content type drops out on read (C6-MAIN Saved) | PASS (C) |
| R-06 | Save / unsave a work (member) | member | `PUT …/works/:workId/save {saved}` | exactly one key | `saved_content` (`reader_work`); Main Saved reads the same row | I (idempotent by value) | purged with the user (`saved_content.user_id`) | CARRIED (I: `feedBatch1ReaderSaved`) |
| R-07 | Reference Shelf: open (`reader:open-references`), add (`reader:add-reference`) | everyone / `resources.manage` → Resource Core: owner, cohost, mod | Resource Core create + attach (`F/api/verseResourcesCore.js`) | Resource Core schemas; media screening | resource row, then placement; the shelf and setup `add-first-reference` | a partial attach is reported distinctly; set 13 moved the in-panel row to Resources/create | `verse_resource_links.created_by_user_id` anonymised | CARRIED (C6-CMD.R, set 13) |
| R-08 | Open the Curator page (`reader:open-curator`) | members | `GET …/reader/profiles/:subaccountId` | blocked users get 404 | read | n/a | allowlisted projection (4 fields); blocked → 404 | CARRIED |
| R-09 | Edit archive identity: display name and description (`reader:edit-profile`) | owner, `settings.manage` → canonical owner | `PATCH /verses/:id/admin/config {builder_config:{reader:{displayName, description}}, idempotencyKey}` | `findFailingVerseIdentityField` screens `reader.displayName` and `reader.description` before the write (400 `CONTENT_MODERATION_FAILED`) | `reader.*` compiles to `ui.archiveDisplayName` / `ui.subtitle`; the archive header; never the Verse name (V5); the `verse.config` broadcast | K (`idempotencyKey`) | public archive text; screened | PASS (C). Client display of a refusal: **CLIENT S2-CF-02** |
| R-10 | Archive notes board (inside R-09's editor) | owner → `requireOwner` | `PUT /verses/:id/reader/notes {notes}` → `updateReaderNotes` | ≤ 7 notes, ≤ 500 characters, exact keys, unique UUIDs. **Before:** no text screen at all, though every member reads the board (`runtime.identity.notes`) | `profiledata.readerNotes` on the owner's Verse subaccount; the archive's notes for every member | I by value. **Now:** a new or changed note passes the same identity-field screen as the archive description; a refusal is `422 content_refused {details:{noteId}}` and writes nothing | purged with the owner's subaccount | **FIXED: S2-R-NOTES** (I 4/4; the negative control on R fails 3/4) |
| R-11 | Edit curator profile: name, bio, links, avatar (`reader:edit-curator`) | owner → `requireOwner` | `PATCH /verses/:id/reader/curator/me`; avatar `POST …/reader/profile/media` (keyed) → `PATCH … {avatar}` | name ≤ 80; bio ≤ 400 (over-long refused, never truncated); ≤ 5 links, http(s) only, re-sanitised on read; avatar must be this Verse's admitted media | the owner's subaccount `profiledata`; the Curator page and the work bylines | I; 409 `READER_CURATOR_PROFILE_UNAVAILABLE`; the staged avatar is kept until a later discard (L5) | the profile writer's hook screens name, bio and links after the write (the established profile-content policy) | CARRIED (L5 per-part reconciliation, Stage 1) |
| R-12 | Curator favourites (inside R-11's editor) | owner | `PUT /verses/:id/reader/curator/favourites {workIds}` | ≤ 3, unique, each an existing non-archived work of this Verse (else 409) | `profiledata.readerFavourites`; the Curator page. **Defect:** archiving or deleting a favourited work left its ID stored and projected. The editor resubmits every projected ID on every curator save (`useReaderRuntime.js:1127`), but shows checkboxes only for live works. So each later save failed its favourites half ("Profile saved. Favourite works could not be confirmed"), and the owner had no row to clear | **Now:** runtime and curator-save answers project only IDs the write accepts (the same predicate), in stored order. The stored document is not rewritten, so restoring the work restores the favourite. A failed check keeps the stored list (never an empty list an editor could save over the real one) | IDs only; nothing private | **FIXED: S2-R-FAV** (I 7/7; the negative control fails 5/7) |
| R-13 | Own member profile (members, in the archive) | member → own subaccount only | `PATCH /verses/:id/reader/profiles/me` | as R-11 | the member persona in this Verse; never the Main profile | I | purged with the subaccount | CARRIED |
| R-14 | Setup checklist (`reader:view-setup`, `runtime:setup-progress`) | owner | `GET …/recipeState` → `setup_progress`; `POST /verses/:id/setupTasks/share-reader/done` | the key must be declared (400 `SETUP_TASK_UNKNOWN`) | completion derived from the Verse itself (L2); `done: null` = not observed | I (upsert) | `verse_setup_tasks.user_id` purged | CARRIED (I: `verseB6ReaderSetupWiring` 28/28) |
| R-15 | Share this archive (`reader:share-archive`) | everyone | client share; after a real share or copy, `POST …/setupTasks/share-reader/done` (owner) | — | public link `runtime.share` (F4: never a WebView origin) | no false "shared" on cancel (L3) | the link reveals only what the public preview allows | CARRIED |
| R-16 | Customize design, legacy (`reader:design`, unbound archives only) | owner → canonical owner | `PATCH /verses/:id/admin/config {builder_config:{designProfile}}` | accent only shown (L10); hidden stored values resubmitted unchanged | `--rora-accent` on the archive | K | none | CARRIED (set 14) |
| R-17 | Open Design Studio (`design:studio`, bound archives) | owner with the exact binding | Studio dry-run/apply (revision + key) | descriptor and revision | binding revision; `recipeState.presentation` | K + C; revision conflict → reload | none | CARRIED (C6-DS: V1/V2/legacy) |
| R-18 | Open archive analytics (`reader:stats`) | `analytics.view` (owner, mod) → `can(actor, …)` | `GET /verses/:id/operational-telemetry` | scope | read | read | counts only | PASS (C) |
| R-19 | Report this archive (`reader:report-archive`) | members, owner → active membership or canonical owner; 10 per hour | `POST /verses/:id/moderation/reports {target_type:"verse"}` | target and reason | a report row; platform moderation. Reader declares no owner review queue (D: don't invent one) | sequential repeat → `200 duplicate`; 503s file nothing; no auto-resend until the SR6-04 index is live | `reporter_user_id` anonymised | CARRIED (R1/R2, D-RECOVERY-01) |
| R-20 | Exit Verse (frame and panel) | everyone | navigation (stored Main origin, else the Verses hub) | — | — | — | — | CARRIED (C6-FRAME-01) |

**Not in the Reader panel** (recorded so the absence is a fact, not a gap):
- **Verse-level access** (visibility, join policy): edited in Main's Verse settings (`PATCH /verses/:id/admin/config` privacy; `F/main/verseSettings/…`). The Reader panel's only access-shaped setting is S-02, "Comments: members only".
- **Discussion on/off per work:** chosen when the work is published, then locked (L7).

## 2. Shared panel sections (B6-2.08)

| # | Section → control | Who: client → server | Route → handler | Validation | Effect | Answer, errors, recovery | Privacy, deletion | Status |
|---|---|---|---|---|---|---|---|---|
| S-01 | Verse Home → overview | owner, operator tier | `GET /verses/:id/operational-telemetry` | — | read | read | counts only | PASS (C) |
| S-02 | Verse Home → "Comments: members only" | owner (client `actor.role === 'owner'`) → `ownedSettingsCard` (owner, else 404) | `GET\|PATCH /rora/main/verses/:verseId/engagement-settings` | boolean, else 400 `invalid_setting` | `verse_engagement_settings.comments_members_only`; Main comment access for non-members becomes counts-only | the saved row is returned; 503 `verse_settings_unavailable` + `Retry-After` if the table is missing; client "Saved" toast only after the 200 | `updated_by` is the owner: see S2-DEL-02 | PASS (C; B5 I carried) |
| S-03 | Members → directory, search | insiders → membership | `GET /verses/:id/members` (`include_historical` owner-only) | — | read | read | B5 anonymity: the owner is hidden from requesters outside the post audience | CARRIED |
| S-04 | Members → roles editor | owner → `verse.members.assign_role` | `PUT /verses/:id/roles` | rejected roles returned | `verses.governance.roles[]` | I (replace) | none | CARRIED |
| S-05 | Members → mute, unmute, kick, ban, unban, set role | `members.moderate`; ban, unban and set role owner-only → the same on the server | `POST /verses/:verseId/members/:subaccountId/moderate` | action set; not self; never the owner | `verse_memberships` status, role, `metadata.muted_until`. A mute now silences Reader and Showcase discussions and Main comments on the Verse's posts (SH-1, owner Q5) | I for mute and role; a repeated kick or ban → 404 (read the list) | `verse_moderation_actions.actor_user_id` anonymised | CARRIED (I: `verseB6MainSeamMute*`) |
| S-06 | Members → owner note | owner → owner (`moderationRoutes.js:390`) | `POST /verses/:id/members/:subaccountId/notes` | `verseMemberNoteSchema` | a `verse_audit_events` row (`member.note`). A failed audit write is reported as failure (no false "saved") | 201 with `auditEventId`; 503 if the audit store is unavailable | **readable by the owner only** (`GET …/audit/events` refuses everyone else). The client placeholder promises moderators: **CLIENT S2-CF-01**. Deletion: S2-DEL-01 | PASS (server); CLIENT copy |
| S-07 | Members → member history | owner | `GET /verses/:id/audit/events` | cursor | read | read | owner-only | PASS (C) |
| S-08 | Members → "+ Invite" | owner, only when a `comms:invite` row exists | — (Reader has none; Channel Hub `POST /verses/:id/invites`, `verse.access.manage`) | — | Reader: the button is hidden (truthful) | — | invite-only non-disclosure kept | CARRIED (L12). Product question in the handoff (a Reader invite surface; the backend supports it) |
| S-09 | Insights | owner, `settings.manage` → `requireVerseOwner` | `GET /verses/:id/admin/audit?limit=25` (≤ 100) | bounded | read | read | owner-only | PASS (C) |
| S-10 | Verse Logs, S-11 Analytics, S-12 Diagnostics / Services | capability → `can(actor, analytics.view \| diagnostics)` | operational telemetry; `GET\|POST services/:key/:action` | scope | reads; service lifecycle | typed | counts and health only | CARRIED (C6-CMD.SH) |
| S-13 | Design → Verse visuals: hero, background, search image | owner, `settings.manage` → canonical owner | `GET\|POST /verses/:id/design/visuals` (multipart `image`, `slot`, `imagePosition`) | slot ∈ {hero, background, search}; image required; media admission | **202 pending**: admitted privately; on release, applied through `updateVerseAdminConfig` as the owner, with CAS on the slot (`applyReleasedVerseDesignVisual`); Overview banner, Library and the Verse surface; `verse.config` broadcast | U: never auto-resent; the client keeps the file and re-reads after an unknown outcome | public bucket path per Verse | CARRIED |
| S-14 | Design → **reposition a live hero or background** (Move) | owner → canonical owner | **new** `PATCH /verses/:id/design/visuals/position {slot, imagePosition, expectedUrl?}` → `updateVerseDesignVisualPosition` | slot hero or background (search has no position → 400 `INVALID_VISUAL_SLOT`); strict `"x% y%"`, each 0–100 (400 `INVALID_IMAGE_POSITION`, never reset to the centre); only these three keys (400 `INVALID_POSITION_REQUEST`); empty slot → 409 `VISUAL_SLOT_EMPTY`; `expectedUrl` ≠ live image → 409 `VISUAL_SLOT_CHANGED {currentUrl}` | `builder_config.showcase.<slot>ImagePosition`, written in process through `updateVerseAdminConfig` as the owner (the same writer a released image uses: owner check, canonical/legacy split, audit, `verse.config`). Every other showcase field is resubmitted unchanged | `200 {ok, slot, imagePosition, changed, verse?}`; the same position again → `changed:false` with no write; the writer's own refusal is relayed with its status and code (e.g. maintenance). Class **I**: resend freely | none | **FIXED: closes L13** (I 6/6; absent on R) |
| S-15 | Design → Open Design Studio | as R-17 | | | | | | CARRIED |
| S-16 | Moderation → services; reports queue | owner, mod | services; `GET\|PATCH /verses/:id/moderation/reports[/:id]` (the queue pages appear only where a provider declares `moderationPage`: Channel Hub) | transition-checked | report status | resolve: read by ID after an unknown outcome (set 18) | reporter anonymised | CARRIED. The Channel Hub pages are audited under B6-2.06 |
| S-17 | Resources → library, search, add (file, link, text), upload, starter packs, edit, archive, delete, attach, detach | `resources.view` / `resources.manage` → Resource Core roles (owner, cohost, mod); members see their own (`mineOnly`) | Resource Core (`verseResourcesClient.*`), resource-packs | Resource Core schemas; media screening | resource rows and links; the Reader shelf and setup | typed, per call | `verse_resource_links.created_by_user_id`, `verse_resource_import_runs.imported_by_user_id` anonymised | CARRIED (C6-CMD.SH) |
| S-18 | Recipe Controls → Archive Verse | owner → lifecycle service (owner) | `POST /verses/:id/archive` | confirmation dialog | the Verse leaves circulation; content, members, settings and design kept for restore (`POST /verses/:id/restore`) | `{status, previousStatus, changed}`; 429 typed | none destroyed | PASS (C) |
| S-19 | Setup section | owner | as R-14 | | | | | CARRIED |
| S-20 | Leave Verse (members) | member → `leaveVerse` (owner → 403 `VERSE_OWNER_CANNOT_LEAVE`) | `POST /rora/main/verses/leave` | verseId or verseKey | the membership ends; the next runtime read is 404; Main drops the card | 404 "not a member"; 400 already deactivated | the persona follows the membership lifecycle | PASS (C) |
| S-21 | Exit Verse | everyone | navigation | — | — | — | — | CARRIED |
| S-22 | Verse Home → "View Verse info" (`verse:info`), command help | everyone | client: `nav("settings")`; the Reader and Channel Hub compilers do emit a `settings` route (compile probe this turn), so the frozen annotation "a route the compiler does not emit" is stale testimony | — | navigation | `unavailable` only if a manifest lacks the route | — | PASS (C). Physical look: the laptop's rounds |

## 3. Backend repairs this turn

**S2-R-NOTES.** `B/verseArch/recipes/readerRuntimeService.js` `updateReaderNotes`:
- a new or changed note goes through `moderateVerseIdentityField` (field `reader.note.<id>`), the screen `PATCH /admin/config` runs for the archive description;
- a refusal throws `422 content_refused {details:{noteId}}` before any write;
- unchanged notes are not re-screened;
- like every caller of that hook, it fails open when the moderation engine errors.

**S2-R-FAV.** `projectLiveFavouriteWorkIds` filters the curator's favourite IDs with the exact predicate `updateReaderFavourites` enforces:
- the predicate: this Verse, a Reader work, not archived;
- it is applied in `getReaderRuntimeProjection` and in the `updateReaderCuratorProfile` answer;
- there is no write and no migration.

**L13 (S-14).** `B/verseArch/verseService.js` adds:
- `planVerseDesignVisualPosition`: pure, strict, CAS on the live image URL;
- `updateVerseDesignVisualPosition`: owner check, then the in-process `updateVerseAdminConfig`;
- the route in `B/verseArch/verseController.js` (rate limit `vdvp`, 30 per minute).

There is no new authority, table or migration.

**Tests** (`B/tests/verseB6S2CommandPanelSettings.test.mjs`, I): **17/17**. Negative control: the same file in `git archive 9a2ca7cc` fails **14/17**. Only its three control assertions pass there:
- the stored list is refused;
- a failed check keeps the stored IDs;
- a member can't write the board.

**Regression:**
- whole backend vitest: 2501/2507 here against 2472/2478 on R;
- the same 6 inherited failing tests;
- no newly failing file;
- neighbouring node contracts identical to R: `readerParticipationContract` 11/14, `readerCommandsContract` 79/86, `verseNativeVisualSettings` 7/7, freeze 9603/9603.

**Legal:** re-bound `verseController.js` and `verseService.js`. `checkLegalRelease` shows its 4 inherited issues; `activationAllowed=false`. Evidence: `stage2/evidence/s2-set1-tests.txt`.

## 4. Findings for the laptop (client; no server change needed)

| ID | Screen and state | Expected | Observed (code) |
|---|---|---|---|
| **S2-CF-01** | Members → a member → "Add owner note" | copy that matches who can read it: the server lets **only the owner** read notes (`GET /verses/:id/audit/events` refuses moderators) | placeholder "A private note for you and your moderators" (`F/blocks/features/commandPanelMembersSection.jsx:857`) |
| **S2-CF-02** | Reader → Edit archive identity → Save, when the server **refuses** text (notes `422 content_refused {details.noteId}`, new; name or description `400 CONTENT_MODERATION_FAILED {field}`) | a definite refusal named as one ("This note wasn't accepted…"), the edit kept, the refused note marked, no resend of the same text | every failure reads "…could not be confirmed; your edits are kept" (`F/blocks/features/reader/useReaderRuntime.js:981-987`). That wording is for unknown outcomes, not refusals |
| **S2-CF-03** | Command Panel → Design → hero or background with no new file | Move + Apply saves the position of the live image through `PATCH /verses/:id/design/visuals/position {slot, imagePosition: "x% y%", expectedUrl: <current url>}` (C6-S2-POS). On 409 `VISUAL_SLOT_CHANGED`, re-read the visuals; resend freely | Apply is disabled without `draft.file` (`F/blocks/features/commandPanelDesignSection.jsx`; L13's Stage 1 restriction) |

## 5. Backend items carried (not fixed this turn)

- **S2-SH-CFGCORE-01 (LATENT).** Config Core's structured owner mutation (`POST /verses/:id/config-core/mutations` → `applyStructuredOwnerMutation`) merges `name`, `tagline`, `description`, `reader` and `showcase` operations without the identity-field screen that `PATCH /admin/config` runs before its write. It is dormant twice:
  - the route is mounted only when `VARIANT_CONFIG_CORE_ROUTES_ENABLED=1`;
  - the client uses it only when built with `VITE_VARIANT_CONFIG_CORE_ROUTES=1`, which no committed env file sets.

  **Owner-run check** (release proposal; the variable name only, never its value): is `VARIANT_CONFIG_CORE_ROUTES_ENABLED` set on the API service? If it is, this gets fixed before anything else. Planned fix: the same screen in the structured path.
- **S2-DEL-01 (for B6-2.11).** Owner member notes (S-06) store `target_user_id`, `target_subaccount_id` and free text about the member in `verse_audit_events.metadata`. The deletion manifest anonymises `actor_user_id` only, so a deleted member's IDs and the notes about them stay in the owner's history.
- **S2-DEL-02 (for B6-2.11).** `verse_engagement_settings.updated_by` holds the owner who saved. After an ownership transfer, a former owner's ID can remain there. It is not in the manifest.

## 6. Contracts published with this audit

C6-S2-POS, C6-S2-RNOTES and C6-S2-RFAV are in `docs/reports/verse-batch6/contracts.md` (Stage 2 section).

## 6. Register reconciliation (revision 2, 25 Oct; S19)

Revision 2 adopts the canonical register (`docs/reports/verse-batch6/stage2/command-panel-register.md` on `android/verse-b6-s2` @ `28178d0a`). This table maps every row above to its canonical ID. Where the A16 contradicts a set-1 status, the device evidence wins and the row is corrected here.

**W-4 (consumed once):** S2-R-FAV, S2-R-NOTES and C6-S2-POS are backend fixes in `4cc22448` (pushed 25 Oct); S2-CF-01, -02 and -03 are client findings for android. None of them is redone.

| Audit row | Canonical ID(s) | Set-1 status → revision-2 reading |
|---|---|---|
| R-01 Publish a new work | LG-R-recipe-01 | CARRIED |
| R-02–R-06 works: edit, feature, archive, delete, save | no register row (the archive's works list, outside the panel) | CARRIED / PASS |
| R-07 Reference Shelf | LG-R-res-11 | CARRIED |
| R-08 Curator page | — | CARRIED |
| R-09 Edit archive identity | LG-R-recipe-02 | server PASS; client display of refusals = **S2-CF-02** (W-4) |
| R-10 Archive notes | LG-R-recipe-02 | **S2-R-NOTES** source-fixed (W-4) |
| R-11/R-12 Curator profile and favourites | LG-R-recipe-03 | **S2-R-FAV** source-fixed (W-4) |
| R-13 Member profile | — | CARRIED |
| R-14 / S-19 Setup | LG-ALL-SETUP-01, -02, -03 | CARRIED; the moderator view (SETUP-01m) and the panel's checklist reveal are client |
| R-15 Share this archive | — | CARRIED |
| R-16 Legacy Customize design | LG-ALL-design-05, -06 | CARRIED |
| R-17 / S-15 Design Studio | LG-ALL-design-04 | CARRIED |
| R-18 / S-10 Analytics | LG-R/C-ANA-01, LG-ALL-INS-01 | PASS (C); recipe vocabulary is CP-06 |
| R-19 Report this archive | LG-ALL-AUD-03, LG-R-mod-06 | server PASS; the dead end is client mechanism 1; no Reader queue = O2 |
| R-20 / S-21 Exit Verse | LG-ALL-LIFE-02 | CARRIED |
| S-01 Verse Home | LG-ALL-HOME-01, -02 | PASS (C) on the read; recipe-blind metrics = CP-06 (L-11) |
| S-02 Comments: members only | LG-ALL-HOME-03 | PASS (C); placement O5/O18 |
| S-03 Members directory | LG-ALL-members-01 | CARRIED; historical rows owner-only (S20) |
| S-04 Roles editor | LG-ALL-members-03, -04, -05 | CARRIED |
| S-05 Member actions | LG-ALL-members-06, **-07** | set-1 "CARRIED" is **corrected**: custom-role assignment is refused by the HTTP schema (S12), reproduced in code; fix in CP-04 |
| S-06 Owner note | LG-ALL-members-08 | server PASS; copy = **S2-CF-01** (W-4) |
| S-07 Member history | LG-ALL-members-09 | PASS (C) |
| S-08 "+ Invite" | LG-ALL-members-11, LG-uxb-09 | CARRIED; Reader invites = O3 |
| S-09 Insights | LG-ALL-INS-01 | PASS (C) |
| S-11/S-12 Diagnostics, services | LG-ALL-DIAG-01, -02, LG-ALL-SVC-01 | CARRIED on the read; the stalled monitoring is S3 (code half in `server/cp-facts-code.md`) |
| S-13 Design images | LG-ALL-design-01, -02 | CARRIED |
| S-14 Move a live image | LG-ALL-design-03 | **C6-S2-POS** source-fixed (W-4); adoption = **S2-CF-03** |
| S-16 Moderation | LG-ALL-mod-01, -08, LG-C-mod-02, -05 | CARRIED on the server; reachability is client mechanism 2 |
| S-17 Resources | LG-ALL-res-01…-10, **-13** | set-1 "CARRIED" is **corrected**: managed images were listed and deletable (res-13) and narrowing left public bytes (res-05). Server halves fixed in revision 2 turn 1 (C6-S2-RES-*) |
| S-18 Archive Verse | LG-ALL-LIFE-01 | PASS (C); after archiving, entry answers 404 to the owner too (S23) |
| S-20 Leave | LG-ALL-AUD-04 | PASS (C); 30-day retention true in code (S10) |
| S-22 "View Verse info" | LG-ALL-TERM-04 | set-1 **PASS is withdrawn** (audit mismatch): the route exists, but it opens the per-viewer settings block, which 404s for an owner of several Verses on one template (S24). Reproduced on the A16 |
| S2-SH-CFGCORE-01 (latent) | no register row | unchanged; owner-run check of `VARIANT_CONFIG_CORE_ROUTES_ENABLED` |
| S2-DEL-01, S2-DEL-02 | W-5 (B6-2.11) | unchanged |
