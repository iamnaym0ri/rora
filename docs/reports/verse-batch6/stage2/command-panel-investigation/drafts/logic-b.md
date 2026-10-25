# logic-b — Command Panel logic: Members & roles, Moderation, Resources, Design, Content and identity

Investigator: logic-b · 25 Oct 2026 · worktree `C:\rw\verse-s2` (branch `android/verse-b6-s2`, HEAD `23ca4254f`) · investigation only, no product edits.
Paths are relative to `C:\rw\verse-s2\rora-frontend\src\` (FE) or `C:\rw\verse-s2\backend-logic\` (BE) unless absolute.
Evidence tags: SOURCE (read in code), TEST (ran it), RENDER (none in this draft — see §7), HYP (unproven).

> Draft status: complete (written incrementally; all sections filled).

## 1. Summary

48 logic records (plus 2 pointer records) over Members & roles, Moderation, Resources, Design and Content and identity, for Reader (R), Channel Hub (C) and Showcase (S) × owner / mod / member. State = the worst state a phone user meets on that control.

| State | Count | Records |
| --- | --- | --- |
| WORKS (proved) | 0 | — (no write was exercised against a server; see §7) |
| SOURCE-WORKS | 19 | members-01/02/03/05/06/11 · mod-03/04 · res-02/03/06/11 · design-02/04/05/06 · R-recipe-01, C-recipe-01, S-recipe-01 |
| PARTIAL | 6 | members-04/09 · mod-02 · res-01/08/10 |
| BROKEN | 3 | members-07 custom role 400 (TEST) · C-recipe-03 Channel activity always "Unavailable" · res-12 Showcase "Add a material" closes the panel (HYP) |
| MISLEADING | 15 | members-08/10/12/13 · mod-01/08 · res-04/05/07/09 · design-01 · R-recipe-02/03/04 · ALL-recipe-05 |
| UNREACHABLE | 5 | mod-05/06/07 · design-03 · S-recipe-02 |
| NEEDS-SERVER | 10 questions | Q1–Q10 (§5) |
| NEEDS-DEVICE | 7 checks | D1–D7 (§5) |

Stage 1 ledger: **L-3 FIXED** (Reader; same defect now open for Showcase) · **L-6 STILL OPEN** and widened (Showcase has no queue at all; Reader's automated review files into the invisible queue) · **L-8 CHANGED** (Invite FIXED; custom role 400, unstyled editor, id-edit strips holders, 100-event history all STILL OPEN) · **L-9 STILL OPEN** (held uploads, no shelf refresh, 50 cap, visibility vs bytes, cross-recipe packs; delete CHANGED) · **L-10 CHANGED** (local-save claim and unconfirmed Reset FIXED; live-image move STILL OPEN; hero/background are drawn on the preview page, never inside a Verse) · **L-16 CHANGED** (partials tracked; still non-atomic; S2-CF-02 open).

Top five for the plan: (1) one Reports page for all three recipes, with a target summary and the resource actions, reachable on phones (LG-R-mod-06, LG-S-mod-07, LG-C-mod-02/05, LG-ALL-mod-08); (2) widen `targetRole` on the server (LG-ALL-members-07); (3) fix the channel-activity read (`data.summary`) and its fixture (LG-C-recipe-03); (4) one honest receipt rule for definite refusal / unconfirmed / held (LG-ALL-res-04, LG-R-recipe-02/03, LG-C-members-12, LG-ALL-recipe-05); (5) one access page for Channel Hub owners with Approve/Deny/Withdraw (LG-C-members-12).

## 2. Inventory (per recipe × tier)

Cell = shown? + state. `✓` shown on the page · `srch` reachable only through "Search commands" · `–` not shown · `UNR` the control exists but cannot be reached on a phone · state codes **SW** SOURCE-WORKS, **PRT** PARTIAL, **BRK** BROKEN, **MIS** MISLEADING, **UNR** UNREACHABLE, **dev** shows developer copy ("Declared command is unavailable…" / "not available in the current context"). Members see "People" and "Your resources"; they have no Moderation, Design or Content and identity page.

| # | Control (record) | R owner | R mod | R member | C owner | C mod | C member | S owner | S mod | S member |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Roster, search, Refresh (members-01) | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW |
| 2 | Member detail (members-02) | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW |
| 3 | Roles editor: create / label / capabilities / save (members-03) | ✓ SW | – | – | ✓ SW | – | – | ✓ SW | – | – |
| 4 | Roles editor: edit an id (members-04) | ✓ PRT | – | – | ✓ PRT | – | – | ✓ PRT | – | – |
| 5 | Roles editor: delete (members-05) | ✓ SW | – | – | ✓ SW | – | – | ✓ SW | – | – |
| 6 | Timeout / End timeout / Kick (members-06) | ✓ SW | ✓ SW | – | ✓ SW | ✓ SW | – | ✓ SW | ✓ SW | – |
| 7 | Ban / Unban (members-06) | ✓ SW | – | – | ✓ SW | – | – | ✓ SW | – | – |
| 8 | Change role → Member / Mod (members-07) | ✓ SW | – | – | ✓ SW | – | – | ✓ SW | – | – |
| 9 | Change role → custom role (members-07) | ✓ BRK | – | – | ✓ BRK | – | – | ✓ BRK | – | – |
| 10 | Owner note (members-08) | ✓ MIS | – | – | ✓ MIS | – | – | ✓ MIS | – | – |
| 11 | Member history (members-09) | ✓ PRT | – | – | ✓ PRT | – | – | ✓ PRT | – | – |
| 12 | Report member (members-10) | ✓ MIS | ✓ MIS | ✓ MIS | ✓ SW | ✓ SW | ✓ SW | ✓ MIS | ✓ MIS | ✓ MIS |
| 13 | "+ Invite" button (members-11) | – | – | – | ✓ SW | – | – | – | – | – |
| 14 | Invite link form + ledger in Members (members-11) | – | – | – | ✓ SW | ✓ SW | – | – | – | – |
| 15 | Access requests queue, Dismiss (members-12; in Content and identity) | – | – | – | ✓ MIS | ✓ MIS | – | – | – | – |
| 16 | Channel access page: Approve / Deny / Withdraw (members-12) | – | – | – | UNR | – | – | – | – | – |
| 17 | Channel access request form in Members (members-13) | – | – | – | – | ✓ MIS | – | – | – | – |
| 18 | Report form in the panel (mod-01) | ✓ MIS | ✓ MIS | – | UNR | UNR | – | – | – | – |
| 19 | Reports queue (mod-02, -06, -07) | UNR | UNR | – | ✓ PRT | ✓ PRT | – | UNR | UNR | – |
| 20 | Report decisions (mod-03) | – | – | – | ✓ SW | ✓ SW | – | – | – | – |
| 21 | Restricted channels (mod-04) | – | – | – | ✓ SW | – | – | – | – | – |
| 22 | Resolve & remove / Restore resource (mod-05) | – | – | – | UNR | UNR | – | – | – | – |
| 23 | Automated review add-on (mod-08) | ✓ MIS | ✓ MIS (view) | – | UNR | UNR | – | – | – | – |
| 24 | Resources list, search, filters (res-01) | ✓ PRT | ✓ PRT | ✓ PRT (own) | ✓ PRT | ✓ PRT | ✓ PRT (own) | ✓ PRT | ✓ PRT | ✓ PRT (own) |
| 25 | Resource detail, Open file (res-02) | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW |
| 26 | Create link / text (res-03) | ✓ SW | ✓ SW | – | ✓ SW | ✓ SW | – | ✓ SW | ✓ SW | – |
| 27 | Upload file (res-04) | ✓ MIS | ✓ MIS | – | ✓ MIS | ✓ MIS | – | ✓ MIS | ✓ MIS | – |
| 28 | Edit incl. visibility (res-05) | ✓ MIS | ✓ MIS | – | ✓ MIS | ✓ MIS | – | ✓ MIS | ✓ MIS | – |
| 29 | Archive (res-06) | ✓ SW | ✓ SW | – | ✓ SW | ✓ SW | – | ✓ SW | ✓ SW | – |
| 30 | Remove from library (res-07) | ✓ MIS | ✓ MIS | – | ✓ MIS | ✓ MIS | – | ✓ MIS | ✓ MIS | – |
| 31 | Attach / Detach placement (res-08) | ✓ PRT | ✓ PRT | – | ✓ PRT | ✓ PRT | – | ✓ PRT | ✓ PRT | – |
| 32 | Report resource (res-09) | ✓ MIS | ✓ MIS | ✓ MIS | ✓ SW | ✓ SW | ✓ SW | ✓ MIS | ✓ MIS | ✓ MIS |
| 33 | Import starter pack (res-10) | ✓ PRT | ✓ PRT | – | ✓ PRT | ✓ PRT | – | ✓ PRT | ✓ PRT | – |
| 34 | Reader "Add a reference" (res-11) | srch SW | srch SW | – | – | – | – | – | – | – |
| 35 | Showcase "Add a material" (res-12) | – | – | – | – | – | – | srch BRK | srch BRK | – |
| 36 | Hero / background image (design-01) | ✓ MIS | – | – | ✓ MIS | – | – | ✓ MIS | – | – |
| 37 | Verse search image (design-02) | ✓ SW | – | – | ✓ SW | – | – | ✓ SW | – | – |
| 38 | Move the live image (design-03) | UNR | – | – | UNR | – | – | UNR | – | – |
| 39 | Open Design Studio (design-04; when bound, Q8) | ✓ SW | – | – | ✓ SW | – | – | ✓ SW | – | – |
| 40 | Customize design, legacy accent (design-05; unbound only) | ✓ SW | – | – | ✓ SW | – | – | – | – | – |
| 41 | Reset design (design-06) | sheet-local | – | – | ✓ SW (unbound) | – | – | – | – | – |
| 42 | R Publish a new work (R-recipe-01, -04) | ✓ SW | ✓ dev MIS | – | | | | | | |
| 43 | R Edit archive identity (R-recipe-02, -04) | ✓ MIS | ✓ dev MIS | – | | | | | | |
| 44 | R Edit curator profile (R-recipe-03, -04) | ✓ MIS | ✓ dev MIS | – | | | | | | |
| 45 | C Create / edit / archive rooms and channels, permissions (C-recipe-01) | | | | ✓ SW | ✓ dev MIS | – | | | |
| 46 | C View channel activity (C-recipe-03; Analytics page) | | | | srch BRK | srch BRK | – | | | |
| 47 | S Add a new work (S-recipe-01) | | | | | | | ✓ SW | ✓ dev MIS | – |
| 48 | S Edit statement · works · series · materials · share (S-recipe-02) | | | | | | | srch UNR | srch (open rows) | – |
| 49 | S Series / featured management (S-recipe-02) | | | | | | | – (wall only) | – | – |
| 50 | Comments: members only (ALL-recipe-05; Verse Home) | ✓ MIS | – | – | ✓ MIS | – | – | ✓ MIS | – | – |

Blank cells: the control does not exist in that recipe.

## 3. Records

### 3.0 How a control reaches the page (shared facts every record below relies on)

- **Which sections exist.** Server `BE verseArch/templateCompiler/commandPanelContract.cjs:27-40` (`SECTION_DEFINITIONS`) + per-recipe `commandPanelCapabilities` in `BE verseArch/templateCompiler/diversityCatalog.cjs` (Channel Hub `:1318-1400`, Reader `:2329-2365`, Showcase `:2601-2636`). Reader and Channel Hub declare `moderation:true`; **Showcase declares `moderation:false`, so Showcase has no Moderation section at all** (`:2607`). All three declare `resources`, `design`, `recipe`. `members` has no capability key, audience `insiders` → shown to every operator; members get it as "People" (`commands/commandPanelContract.js:34-38`, needs `verse.members.view`).
- **What a section renders.** `blocks/features/commandPanelBlock.jsx:434-490` and `:1020-1102`: Members → `CommandPanelMembersSection` (+ declared control surfaces for that section when the tier is operator, `:468-471`); Resources → `CommandPanelResourcesSection` (`mineOnly` for members, `:1061-1068`); Design → native `CommandPanelDesignSection` only when `SETTINGS_MANAGE` (`:345-386`, owner only); Moderation → add-ons + `ModerationReportsPage`/`ChannelAccessPage` only when some command carries `payload.moderationPage` (Channel Hub only, `:1055-1060`) + declared surfaces; `recipe` ("Content and identity" on phones) → lifecycle control (logic-a) + `CommandPanelRecipeControlsSection` (declared `operationalControls` with `section: recipe`).
- **Phone task-page rule (new finding).** `commandPanelBlock.jsx:827-830`: on a phone, when the Moderation section is open and any command has `payload.moderationPage` (Channel Hub), `phoneTaskPage` is true. That hides the search field, the terminal receipt, the **add-ons block** (`:1055`) and **all declared control surfaces of that section** (`:1069`). So on a Channel Hub phone the Moderation page is *only* `ModerationReportsPage`. Desktop shows all three stacked (two report queues).
- **Commands an actor cannot use are removed, not disabled.** `commandPanelBlock.jsx:279-296` filters `allCommands` by `can(actor, requiredCapability)`. A declared control whose command was filtered out renders the developer string "Declared command is unavailable in this manifest." (`blocks/features/commandPanelOperationalSections.jsx:7-12`) or, for a surface, "This control is not available in the current context." (`commandPanelControlSurface.jsx:738-751`). This is what a **moderator** sees in "Content and identity" (records LG-R-recipe-04, LG-C-recipe-02).
- **Declared surfaces swallow the command's own destination.** `commandPanelBlock.jsx:698-710`: if a command id has a declared surface anywhere, running it (row, search, Setup, "+ Invite") navigates to that surface and reports "The requested control is ready." — the command's own intent/payload is never run. Consequence: `owner:access-requests` (payload `moderationPage:'access'`, `commands/providers/channelHubCommands.js:269-284`) always lands on the declared recipe-section queue, never on `ChannelAccessPage` (record LG-C-members-12).
- **Live manifests.** Everything above that depends on `operationalControls[].surfaces` assumes the Verse's *stored* compiled manifest was compiled after Sheet Elimination (`BE scripts/recompileSelfVerseManifests.js` exists). → NEEDS-SERVER Q1.

### 3.1 Members & roles (`blocks/features/commandPanelMembersSection.jsx`)

#### LG-ALL-members-01 — Roster, search, Refresh
- **Control:** Members › list + "Search people…" + Refresh. Recipes R/C/S. Seen by owner, mod (operator "Members"), member ("People"). Usable by all who see it.
- **Client path:** `commandPanelMembersSection.jsx:231-255` `loadRoster` → `GET /verses/:id/members` (`include_historical=true` for the owner only); seed from `rawPayload.verse.members`; local filter `:359-363` on name/handle/role/status; sort `:354-356` status → role → name.
- **Server path:** `BE verseArch/verseController.js:419` → `verseService.listVerseMembershipsHandler` (`BE verseArch/verseService.js:21835-21893`) → `_userCanReadVerse` → `verseModel.listVerseMembershipsForRail` (`BE verseArch/verseModel.js:~5105-5170`, table `verse_memberships` + subaccount `profiledata`; `custom_role` read from `metadata.custom_role`). Historical rows (`left`, `banned`) only for the owner. No row limit.
- **Effect:** read only.
- **Receipt:** loading "Loading people…", error "The member directory is unavailable." + Retry, stale "Showing the last available directory; refresh failed just now." True.
- **Errors / role filtering:** when the owner is hidden from a member (`ownerHiddenFromRequester`, `verseService.js:21876-21889`) the owner row comes back with `id:null` and the client drops it (`normalizeMember` returns null on `id == null`, `:84`) — the member sees a roster without the owner; deliberate (Main anonymity rule) but nothing says so. **No timeout state is projected** (mute lives in `metadata.muted_until`, not selected for the rail), so nobody can see who is timed out.
- **Tests:** none specific run (see §6).
- **State:** SOURCE-WORKS (read path; the anonymity drop and the missing timeout state are PARTIAL facts for the UI).
- **Fix owner:** Track A (show timed-out state once server projects it) / server (project `muted_until` for operators).

#### LG-ALL-members-02 — Member detail (tap a row)
- **Control:** Members › member card (banner, avatar, name, @handle or `#id`, role chip, custom-role chip, status chip, Joined, bio, links, "What this person set up for themselves in this Verse. Messaging is deferred and is not exposed here."). All tiers.
- **Client path:** `:740-874`; data from the roster row (no extra read).
- **Effect / receipt:** read only. Raw role words (`owner`, `mod`, `member`, `banned`, `left`) shown as chips; `#<user id>` shown when no handle (developer id).
- **State:** SOURCE-WORKS. UX noise noted for the UI investigators (raw ids, "Messaging is deferred").
- **Fix owner:** Track A.

#### LG-ALL-members-03 — Roles editor: create, rename (label), capabilities, save
- **Control:** Members › Roles (owner only) → draft list, "+ Add role", id + "Display name" inputs, capability checkboxes, "Save roles", Cancel. R/C/S.
- **Client path:** `:535-549` toggle; `:553-716` editor; `saveRoles` `:412-452` → `PUT /verses/:id/roles {roles:[{id,label,capabilities}]}`; roles read on mount for every insider `GET /verses/:id/roles` `:257-283`.
- **Server path:** `BE verseArch/governance/verseRolesRoutes.js:131-160` (GET, `verse.members.view`), `:162-232` (PUT, `verse.members.assign_role` = owner-exclusive) → `normalizeCustomRoles` (whole PUT refused with every `rejectedRoles[]` reason) → `verseModel.patchVerseAdminConfig(verseId,{governance})` (column `verses.governance`) → `recordOwnerAuditEvent(GOVERNANCE_CHANGED)`.
- **Effect:** the role bundle exists; a holder's capabilities change immediately on their next authority resolution (all three recipes, everywhere `resolveVerseActor` reads `governance.roles`).
- **Receipt:** "Roles saved." / rejection list "Nothing was saved. Fix these and try again:" with mapped copy (`:30-39`). True. No compare-and-set: two owners' tabs overwrite each other (last write wins) — low risk (one owner).
- **Role filtering:** UI owner-only = server owner-only. ✓
- **Styling:** `.v-command-panel-role-draft*` / `.v-command-panel-role-cap` have **no CSS rule anywhere** (`grep` over `src/**/*.css`: only the parent `.v-command-panel-member-inline-tools` is styled, `verse-channel-hub.css:457-543`). L-8 "roles editor unstyled": STILL OPEN (partly inherited).
- **Tests:** `BE tests/commandPanelPhase6.contract.mjs` (role model/route contract) — run, see §6.
- **State:** SOURCE-WORKS (write path unproved against a live DB).
- **Fix owner:** Track A (CSS, phone page).

#### LG-ALL-members-04 — Roles editor: edit an existing role's id
- **Control:** the `role_id` input on an existing role (`:592-601`) is freely editable.
- **Path:** same PUT. The server diffs ids: the old id is in `removedRoleIds` (`verseRolesRoutes.js:203-205`); holders keep `metadata.custom_role = <old id>` and, per the route's own comment (`:198-202`), their grade collapses to `guest` until reassigned.
- **Receipt:** "Roles saved. <old id> removed — anyone who held one keeps their membership but loses everything that role granted." Literally true, but the owner asked for a rename and the UI never warned before Save (the destructive confirm only exists on the Remove button, `:621-629`).
- **State:** PARTIAL (L-8 "id edit strips holders": **STILL OPEN**).
- **Fix owner:** Track A (lock id after creation, or show "Renaming the id removes this role from N people" before Save) / server optional (`PUT` rename semantics that migrate holders).

#### LG-ALL-members-05 — Roles editor: delete a role
- **Path:** Remove → `confirmDestructive(ROLE_DELETE,{name,holderCount})` (`:621-629`) → removed from draft → effect on Save (same PUT).
- **Receipt:** as above (names removed ids). True.
- **State:** SOURCE-WORKS.

#### LG-ALL-members-06 — Member actions: Timeout, End timeout, Kick, Ban, Unban
- **Control:** member card › "Member controls" select + minutes + note + "Apply action". Owner: `mute, unmute, kick, ban, set_role` (active), `ban` (left), `unban` (banned). Mod: `mute, unmute, kick` on active members only (`:509-515`). Hidden on self and on the owner (`:790`). R/C/S.
- **Client path:** `applyModeration` `:454-487` → `confirmDestructive(MEMBER_MUTE|KICK|BAN|UNBAN|SET_ROLE)` → `POST /verses/:id/members/:subaccountId/moderate {action, note?, durationMinutes?, targetRole?}` → `REFRESH_VERSE_MEMBERS` (`verseNav.jsx:3833-3850`) → reload roster + audit.
- **Server path:** `BE verseArch/verseController.js:646-652` → `verseService.moderateChannelHubMemberHandler` (`verseService.js:7493-7545`, zod `BE verseArch/schemas/channelHubMemberModerationSchema.js`) → `moderateChannelHubMember` (`:7249-7491`): `can(MEMBERS_MODERATE)`; ban/unban/set_role need owner-exclusive capabilities; target must not be self or `verses.owner_user_id` → `verseModel.updateMembershipById` (`verse_memberships.status` / `metadata.muted_until`) → `recordVerseAuditEvent('channel_hub_member.moderated')` (audit failure is logged, not surfaced).
- **Effect:** Kick → status `left`; Ban → `banned`; Unban → `active`; these change membership in all three recipes (membership-gated reads/writes). **Timeout** writes `metadata.muted_until`, which is honoured by Channel Hub chat (`BE verseArch/services/channelHubChatAuthority.js` `resolveMuteState`), Reader and Showcase native discussions (`BE verseArch/recipes/discussionOperation.js:49-67`, VERSE-B6 SH-1) and Main's comment path for that Verse's posts (`BE roraArch/services/verseCommentMute.js`, owner Q5) — so a timeout has an effect in all three recipes (silenced, not ejected).
- **Receipt:** "<Action> applied to <name>. Roster refreshed." / server error text. True for the write. Gaps: "End timeout" is offered and "applied" for a member who is not timed out (server just deletes absent keys and records an audit row); the UI cannot show whether someone is timed out (LG-ALL-members-01).
- **Role filtering:** a **mod can time out or kick another mod** — neither client nor server has a rank guard (`moderateChannelHubMember` only protects self and owner). Owner decision.
- **Tests:** `BE tests/channelHubMemberModeration.test.mjs` (vitest + supertest) — see §6.
- **State:** SOURCE-WORKS (write path unproved against a live DB).
- **Fix owner:** server (project mute state; decide mod-vs-mod rule) / Track A (hide End timeout when not muted).

#### LG-ALL-members-07 — Change role (built-in and custom)
- **Control:** "Change role" (owner) → select of Member, Mod and every custom role "(custom)" (`:406-410`, `:811-824`).
- **Path:** `POST …/moderate {action:'set_role', targetRole}`. The **schema still says `targetRole: z.enum(["member","mod"])`** (`BE verseArch/schemas/channelHubMemberModerationSchema.js:28`) and runs before the service (`verseService.js:7512-7522`), so a custom id is refused with 400 before `resolveRoleAssignment` (`:7395-7409`, which *does* support custom roles) is reached.
- **Receipt:** custom role → HTTP 400 `{reason:'invalid_field', field:'targetRole', message:'Invalid option: expected one of "member"|"mod"'}`; the panel shows that zod string verbatim in the feedback line (`:483`). TEST (§6): `safeParse({action:'set_role',targetRole:'curator'})` fails with exactly that message; `targetRole:'mod'` passes. Built-in member/mod → SOURCE-WORKS.
- **State:** BROKEN for custom roles (L-8 custom role 400: **STILL OPEN**, proved by TEST §6); SOURCE-WORKS for member/mod.
- **Fix owner:** server (widen schema to a string id and let `resolveRoleAssignment` decide).

#### LG-ALL-members-08 — Owner note
- **Control:** "Add owner note" textarea, placeholder **"A private note for you and your moderators"**, "Save note" (owner only, `:849-868`).
- **Path:** `POST /verses/:id/members/:subaccountId/notes {note}` (`:489-507`) → `BE verseArch/moderationRoutes.js:389-440`: owner only (`access.isOwner`), `verseMemberNoteSchema`, rate limit 30/h → `auditService.recordVerseAuditEvent('member.note')`; failure to persist → 503/500 "Member note could not be saved".
- **Effect:** an audit row; readable only through `GET /audit/events`, which is **owner-only** (`moderationRoutes.js:362-363`).
- **Receipt:** "Owner note saved for <name>." — true; but the placeholder promises moderators can read it and they cannot (no mod path at all).
- **State:** MISLEADING (overlaps server finding **S2-CF-01**).
- **Fix owner:** Track A (copy "Only you can see this note") or owner decision (let mods read notes → server).

#### LG-ALL-members-09 — Member history
- **Control:** "Member history" list on the member card (owner only, `:130-168`, `:870`).
- **Path:** `GET /verses/:id/audit/events?limit=100` (`:285-309`) → `moderationRoutes.js:350-383` (owner only) → `auditService.listVerseAuditEvents`; client keeps the events whose metadata targets this member (`eventTargetsMember`, `:118-124`).
- **Effect:** read only. **Window:** only the latest 100 Verse-wide events are read, then filtered — a member's older history silently disappears in an active Verse; copy says "Not a full record of everything they've done", not "last 100 Verse events". No pagination (route supports `cursor`).
- **State:** PARTIAL (L-8 history window: **STILL OPEN**).
- **Fix owner:** server (filter by target in the query) or Track A (paginate by cursor until the member's rows are exhausted).

#### LG-ALL-members-10 — Report member
- **Control:** "Report" on any member card except your own (`:871-873`). All tiers.
- **Path:** `emitIntent(OPEN_REPORT_TARGET_SHEET,{target_type:'user', reported_user_id, contextLabel})` directly (not through the panel's `runCommand`) → `verseNav.jsx:4192-4209` replaces the panel overlay with the legacy `reportTarget` action sheet (`blocks/features/actionSheetBlock.jsx:1360-1465`) → `POST /verses/:id/moderation/reports` → `moderationRoutes.js:97-138` (any active member, 10/h) → `moderationService.createReport` (table `verse_moderation_reports`). Duplicate open report of the same target → 200 `{duplicate:true}`.
- **Effect:** a report row. Who can see it: only Channel Hub operators have a queue (`ModerationReportsPage`). Reader operators have none (L-6) and Showcase has no Moderation section.
- **Receipt:** "Thanks. Your report has been sent to the verse moderators." (also for a duplicate). The panel is gone afterwards (the sheet took the overlay; Close lands in the Verse, not back on the member card).
- **State:** C: SOURCE-WORKS. R and S: MISLEADING — the report is stored but no one in that Verse can ever read it from the app (see LG-R-mod-06, LG-S-mod-07). Duplicate case: receipt does not say it was already reported.
- **Fix owner:** owner decision + server/Track A (queue for Reader and Showcase), Track A (return to the member card; say "You already reported this").

#### LG-ALL-members-11 — "+ Invite" (and "Invite someone" on the empty roster)
- **Control:** `isOwner && inviteAvailable` (`:550`, `:883`); `inviteAvailable` = some command has id `comms:invite` (`commandPanelBlock.jsx:1039`).
- **Per recipe:** Channel Hub supplies `comms:invite` (`commands/providers/channelHubCommands.js:111-124`, intent `OPEN_COMMAND_PANEL` → members, focus `comms:invite`) and the archetype `chat_community` supplies one too (`commands/providers/archetypeCommands.js:43-55`). Reader (`editorial_journal`) and Showcase (`gallery_showcase`) supply none → the button is **hidden**.
- **Path (C):** `onOpenInvite` → `runCommand(comms:invite)` → declared surface `inviteSurface('copy-invite')` in Members (`diversityCatalog.cjs:1628-1636`) → embedded navigation + focus → the declared invite form → `POST /verses/:id/invites` (`verseController.js:~339`, `createVerseInvite`, `resolveInviteAuthority` allows owner and mod).
- **Receipt:** "The requested control is ready." then the invite form's own receipt (link shown, copyable).
- **Role filtering:** mods hold `verse.access.manage` (`commands/verseAuthority.js:389-410`) and the server lets them mint, but the "+ Invite" button is owner-only; mods still get the declared invite surface in Members (operator tier). Inconsistent, not broken.
- **State:** C: SOURCE-WORKS. R/S: hidden (L-8 "+ Invite no-op on Reader": **FIXED** — hidden, not a dead button). Note: Reader and Showcase owners have **no invite path in the panel at all** (only "Share this archive/wall"); for an invite-only Reader or Showcase that is a gap → owner decision.
- **Fix owner:** Track A (show + Invite to mods in C) / owner decision (R/S invites).

#### LG-C-members-12 — Access requests (owner queue) and ChannelAccessPage
- **Control A (what is reachable):** declared surface `owner:access-requests` (control `access-requests`, no `section` → **recipe section**, `diversityCatalog.cjs:1637-1655`): queue of `recipeState.access_requests`, description "This queue records requests; it cannot grant access. To let someone in, send an Invite or change the channel's visibility. Dismissing a request only clears it from this list.", row action "Dismiss request" → `via:'intent'` `DENY_ACCESS_REQUEST`.
  - Client: `commandPanelControlSurface.jsx:568-581`: emits the intent, **ignores the returned result** and always reports `completed("Done.")`. `verseNav.jsx:3805-3818` `DENY_ACCESS_REQUEST` → `resolveChannelAccess` (`commands/pages/channelAccessOperations.js:3-21`) → `PATCH /verses/:id/accessRequests/:requestId {status:'denied'}` → `BE verseService.js:21595-21727` (`_requireVerseOwner`).
  - Role filtering: command needs `verse.access.manage`, which **mods hold**, so a mod sees this queue — but `recipeState.access_requests` is the full list only for the owner; a non-owner gets **only their own requests** (`BE verseService.js:21320-21326`), so a mod's queue reads "No access requests yet." (or shows their own). If a mod does Dismiss a row, the arm refuses non-owners ("Only the owner can change channel access.") and the server is owner-only — but the surface still says "Done.".
  - Copy: "cannot grant access" and "only clears it from this list" are **stale**: since VERSE-B6 C6-CH-GRANT the server approves in one transaction (`approve_channel_access_request_v1`, `verseService.js:21672-21705`), and "Dismiss" actually writes `status='denied'` (the requester is denied, not just hidden).
  - State: **MISLEADING** (receipt ignores failure; copy contradicts the server).
- **Control B (not reachable):** `ChannelAccessPage` (`commands/pages/ChannelAccessPage.jsx`, Approve / Deny / Withdraw grant with reconciliation, "Who has access" list) renders only when `activeSectionPayload.moderationPage === 'access'` (`commandPanelBlock.jsx:1056-1060`). The only producer of that payload is `owner:access-requests` (`channelHubCommands.js:277`), and its run is intercepted by the declared-surface rule (§3.0) → recipe section. Section nav taps never set `moderationPage`. So on a Verse whose stored manifest carries the `access-requests` surface, **Approve and Withdraw are unreachable from the panel**.
  - Server paths for B are present at R: `PATCH /:id/accessRequests/:requestId` (`verseController.js:425`), `DELETE /:id/channels/:channelId/grants/:userId` (`:427`, `revokeVerseChannelGrantHandler` `verseService.js:21732-21766`), both owner-only.
  - State: **UNREACHABLE** (HYP until Q1 confirms the stored manifests carry the surface; if a manifest predates surfaces, the opposite happens: the page is reachable and the declared queue is not).
- **Fix owner:** Track A (one access page: route `owner:access-requests` to `ChannelAccessPage`, drop the declared queue or make its row action read the intent result; show it only to the owner) + server confirmation of Q1.

#### LG-C-members-13 — "Channel access" request form (in Members)
- **Control:** declared surface `comms:request-access` (`diversityCatalog.cjs:1660-1689`), rendered in Members for **operator** tiers only (section surfaces are operator-only, `commandPanelBlock.jsx:468-471`); the command exists only for non-owners with an active channel (`channelHubCommands.js:132-148`). So in practice a **moderator** standing in a channel sees "Send request"; members (who are the people who need it) never see it in the panel.
- **Path:** `POST /verses/:id/channels/:channelId/accessRequests {note}` → `verseService.js:21549-21592` (409 `ACCESS_ALREADY_GRANTED`, 409 `REQUEST_PENDING`).
- **Receipt:** "Request sent. The owner has been notified — they'll need to either invite you or change the channel's visibility before you can post here. We don't auto-grant access." Stale: the owner can now approve a request directly (C6-CH-GRANT). Whether the owner is actually notified → NEEDS-SERVER Q5.
- **State:** MISLEADING (copy) / wrong audience.
- **Fix owner:** Track A (audience + copy), server (Q5).

### 3.2 Moderation (report forms, queues, restricted channels, automated review)

#### LG-ALL-mod-01 — Report form inside the panel
- **Control:** declared `reportSurface` forms (`BE diversityCatalog.cjs:134-172`): Reader "Report this archive" (`reader:report-archive`, Moderation section, `:2358`); Channel Hub "Report this channel" (only with an active channel) + "Report this verse" (`:1690-1700`). Showcase: none (no Moderation section). Tiers: operator only (owner and mod) — members and visitors have no Moderation section in the panel.
- **Client path:** `commandPanelControlSurface.jsx:583-700` → `POST /verses/:id/moderation/reports {target_type, reason, details, channel_id?}`.
- **Server path:** `BE verseArch/moderationRoutes.js:97-138` → `moderationService.createReport` → `verse_moderation_reports`; duplicate → 200.
- **Receipt:** "Thanks. Your report has been sent to the verse moderators." (also on a duplicate).
- **Per recipe / tier:**
  - **Reader:** shown to the owner and mods, who *are* the moderators and have no queue (LG-R-mod-06). An owner reporting their own archive goes nowhere they can see. MISLEADING (Stage 1 already proposed hiding it for owners).
  - **Channel Hub phone:** the forms are **not rendered** (phone task-page rule, §3.0) → UNREACHABLE on phones (desktop only). Members report from the chat/message menu instead (`OPEN_REPORT_TARGET_SHEET`, outside the panel).
- **State:** R: MISLEADING; C: phone UNREACHABLE / desktop SOURCE-WORKS; S: absent.
- **Fix owner:** owner decision (who reports what from the panel) + Track A.

#### LG-C-mod-02 — Reports queue (`commands/pages/ModerationReportsPage.jsx`)
- **Control:** Moderation › Reports with Status filter (open/reviewing/escalated/resolved/dismissed/All), rows "<reason> · <target_type>", "Reported by a member / you / From <service> · <status>", details, resolution note, Load more. Channel Hub only (owner + mod; `MODERATION_REVIEW`).
- **Client path:** `useCommandRead` → `GET /verses/:id/moderation/reports?status&limit=25&cursor` (paged, `:39-67`); reconciliation read `GET …/reports/:id` for a decision whose answer was lost (`:49-65`).
- **Server path:** `moderationRoutes.js:141-179` (owner or mod via `can(MODERATION_REVIEW)`), 503 `REPORTS_READ_FAILED` on a failed read; projection `projectVerseReportForQueue` (`BE verseArch/services/verseModerationService.js:906-935`) withholds the reporter's identity.
- **Effect:** read only.
- **Receipt:** loading / "This page could not be checked. Try again." / "No reports with this status." True.
- **Gap:** a row never says **what** was reported — no message text, no member name (only `reported_user_id`), no channel name, no resource title (`resource_snapshot` is projected but not rendered). The old sheet's "View post"/"View account" were dropped deliberately (`diversityCatalog.cjs:1715-1721`). A moderator decides blind. PARTIAL.
- **Tests:** `tests/visual/verse-b6-channel-integration.spec.ts:~170-179` (decision write body), `verse-b6-channel-recovery.spec.ts` (not run here, §7).
- **State:** SOURCE-WORKS (read) / PARTIAL (row content).
- **Fix owner:** Track A + server (project a target summary: message excerpt, member display name, channel name, resource title).

#### LG-C-mod-03 — Report decisions: Review, Resolve, Dismiss, Escalate
- **Control:** icon buttons per row (transitions `open → reviewing|resolved|dismissed|escalated`, `reviewing → resolved|dismissed|escalated`, `escalated → resolved|dismissed`; escalated rows show no actions to a mod, `:140`) → in-place confirm with optional note.
- **Client path:** `update` `:86-115`: durable pending record (`useCommandOperation`) → `PATCH /verses/:id/moderation/reports/:id {status, resolution_note}` → verifies the echoed status and note.
- **Server path:** `moderationRoutes.js:221-273` → `verseModerationReportPatchSchema` → `moderationService.patchReport` (`verseModerationService.js:~1048-1140`): transition table, 409 on an illegal transition, 403 "Only owner can resolve an escalated report".
- **Effect:** report status only. "The reported content will stay unchanged." — true: this page never sends `resolution_action`.
- **Receipt:** "Report updated. The reported content has not changed." + toast (user-action outcome, allowed); 403 "You no longer have permission…", 409/400 "This report has changed…", unknown "could not be confirmed…". Honest and recoverable.
- **Role filtering:** UI matches server (a mod cannot act on escalated reports).
- **State:** SOURCE-WORKS.

#### LG-C-mod-04 — Restricted channels
- **Control:** Moderation › "Restricted channels" tab (owner only, `ModerationReportsPage.jsx:122`), rows "#name · Reading: <policy>. Posting: <policy>."; also a declared read-list surface (desktop only).
- **Path:** `GET /verses/:id/channels/restricted` → `moderationRoutes.js:299-347` (owner only; predicate "narrower than `members`").
- **Receipt:** "No channels have restricted reading or posting." True. Raw policy words (`mod`, `owner`) shown.
- **State:** SOURCE-WORKS. Read only; no link from a row to editing that channel.

#### LG-C-mod-05 — "Resolve & remove resource" / "Restore resource"
- **Control:** the declared `moderation:queue` surface (`diversityCatalog.cjs:1722-1860`) with Mark reviewing, Dismiss, Escalate, Resolve, **Resolve & remove resource**, **Restore resource**, partial-outcome receipts (H13).
- **Reachability:** desktop only. On a phone the task-page rule hides every declared moderation surface, and `ModerationReportsPage` has no remove/restore action, so on phones a reported resource can only be removed from Resources › Remove from library, which does not resolve the report.
- **Desktop:** two queues stacked in one section (declared surface + `ModerationReportsPage`).
- **State:** phone UNREACHABLE; desktop SOURCE-WORKS (duplicated UI).
- **Fix owner:** Track A (one queue page carrying the resource actions).

#### LG-R-mod-06 — Reader has no report queue (Stage 1 L-6)
- **Fact:** Reader declares `moderation:true` but only the `reporting` control (`diversityCatalog.cjs:2358`); `commands/providers/readerCommands.js` has no `moderationPage` command, so `ModerationReportsPage` never mounts for Reader (`commandPanelBlock.jsx:1056`). The queue route is recipe-neutral (`moderationRoutes.js:141-179`): Reader reports are stored and readable, just never shown.
- **Who files Reader reports:** members ("Report this Verse" in the Verse menu — logic-a), Members › Report, resource Report, Reader work discussion, Main comment reports, and the automated review add-on (LG-ALL-mod-08).
- **State:** **UNREACHABLE** (L-6: **STILL OPEN**).
- **Fix owner:** Track A (mount the same Reports page for Reader; no server change needed to read) + owner decision (which actions a Reader moderator gets).

#### LG-S-mod-07 — Showcase has no Moderation section, so no queue
- **Fact:** `moderation:false` (`diversityCatalog.cjs:2607`) → no section. Reports can still be filed about Showcase content: Members › Report, resource Report, and the native work discussion (`components/discussion/NativeWorkDiscussion.jsx` emits `OPEN_REPORT_TARGET_SHEET`). They land in `verse_moderation_reports` and nobody in the Verse can read or act on them.
- **Receipt to the reporter:** "Thanks. Your report has been sent to the verse moderators." — MISLEADING for Showcase.
- **State:** UNREACHABLE (queue) / MISLEADING (receipt). Widens L-6 to Showcase.
- **Fix owner:** owner decision (does Showcase get Moderation?) → server catalog flag + Track A.

#### LG-ALL-mod-08 — Automated review add-on ("Moderation pipeline")
- **Control:** `CommandPanelServicesForSection section="moderation"` (`blocks/features/commandPanelServices.jsx:402-414`, block `:278-399`): attached services with lifecycle buttons, "Available to switch on" with Attach; manage = `SERVICES_MANAGE` (owner).
- **Declaration:** `BE verseArch/moderationService/moderationServiceDeclaration.js:86-105` — "Reviews content published in this Verse and **files findings into the moderation queue for a human to decide**."
- **Per recipe:**
  - **Reader:** rendered on phone and desktop. Attaching it files findings into a queue Reader cannot show (LG-R-mod-06). MISLEADING by its own summary (L-6: "Reader has a form but no queue" — the add-on makes it worse).
  - **Channel Hub:** desktop SOURCE-WORKS; **phone: hidden** by the task-page rule (`commandPanelBlock.jsx:1055`) → cannot attach, pause or detach on a phone.
  - **Showcase:** no section → absent.
- **Receipt:** add-on lifecycle outcome hidden by the reload (Stage 1 L-14 — logic-a's slice, cross-reference only).
- **State:** R: MISLEADING; C: phone UNREACHABLE; S: absent.
- **Fix owner:** Track A (phone placement) + owner decision (Reader/Showcase queue first).

### 3.3 Resources (`blocks/features/commandPanelResourcesSection.jsx`, `commandPanelResourcePacksPanel.jsx`, `BE verseArch/resources/`, `BE verseArch/resourcePacks/`)

Shared facts: client `api/verseResourcesCore.js:195-349` (`createVerseResourcesClient`); routes `BE verseArch/resources/verseResourceRoutes.js:16-52`; service `verseResourceService.js`; permissions `verseResourcePermissions.js` (manager = owner, mod, or a custom role with `verse.resources.manage`; member = view `members`+`public`). Tables `verse_resources`, `verse_resource_links`. Operators see "Resources"; members see "Your resources" (`mineOnly`, filtered client-side to rows they created, `:296-304`). Same component in all three recipes; what the recipe shows of it is the Reader **Reference Shelf**, the Showcase **Materials** shelf, and Channel Hub channel resources.

#### LG-ALL-res-01 — Library list, search, type / visibility / status filters
- **Client path:** `loadResources` `:235-263` → `GET /verses/:id/resources` (`includeArchived` when the status filter is Archived); **no `limit`, no `cursor`**; search and type/visibility filters are client-side over what was loaded (`:353-372`). Quiet refresh on focus, visibility change and every 60 s (`:270-278`).
- **Server path:** `verseResourceService.listResources` `:443-505`: `pageSize = filters.limit || 50`, returns `nextCursor`; `applyResourceVisibilityFilter` excludes `deleted` and moderation-`removed` rows for everyone (`verseResourcePermissions.js:201-226`).
- **Effect:** read only. **Only the newest 50 resources ever load**; search/filters then run over those 50, so an older item cannot be found at all; nothing says the list is partial (`meta.countKind:'loaded'` is ignored).
- **Receipt:** "Loading resources...", unavailable/error with Retry, empty "Nothing here yet." True apart from the cap.
- **State:** PARTIAL (L-9 "list stops at 50": **STILL OPEN**).
- **Fix owner:** Track A (follow `nextCursor`, or send `q`/`resource_type`/`visibility` to the server which already supports them, `api/verseResourcesCore.js:100-117`).

#### LG-ALL-res-02 — Resource detail
- **Control:** tap a row → detail: title, "<Type> · <Visibility>", public/private file warning, description, link host, File/MIME/Size/Storage key-values, Status, Moderation, Created, Updated, "Where it's used" placements, actions.
- **Path:** `GET /verses/:id/resources/:rid` + `GET …/links` (`:312-342`); Open file → `GET …/access` (`:741-761`) → permanent public URL or Rora byte route for private files (`verseResourceService.js:539-627`).
- **Receipt:** "This file could not be opened." / server message. True.
- **State:** SOURCE-WORKS. Noise for the UI pass: raw MIME, raw `moderation` value (`clean`/`pending`/`removed`), raw `status`.

#### LG-ALL-res-03 — Create link / text note
- **Control:** createbar "Link" / "Text" (managers; `viewer.canCreate` from the server, `:207-208`) → form: Title, URL (link) or Body (text), Description, Visibility (Owner only / Members / Public), "Attach to Verse library" (checked) → "Create resource".
- **Client path:** `onCreate` `:405-457` → `POST /verses/:id/resources {title, description, visibility, resource_type, url|body, scope_type:'verse'?}` → reload list → `rora:resource-changed` event (`:42-46`) → select the new row.
- **Server path:** `verseResourceService.createResource` `:1343-1455` (manager only, zod `verseResourceSchemas.js`, row `status:'active'`, `moderation_status:'clean'` for link/text) → optional attach-on-create (partial outcome H14 if the attach fails).
- **Effect:** visible in the panel list and — when attached at `verse` scope — on the recipe's shelf (Reader Reference Shelf listens to `rora:resource-changed`).
- **Receipt:** "Resource created." or the partial "…its requested placement was not attached…". True for link/text.
- **State:** SOURCE-WORKS.

#### LG-ALL-res-04 — Upload a file (file / image / PDF)
- **Control:** createbar "File" → Type (File/Image/PDF), file picker, Description, Visibility, storage notice → "Upload resource".
- **Server path:** `createResource` with a file: MIME/size checks, upload to the public or private bucket by visibility (`:1361-1395`), then **every stored file is created held**: `moderation_status = 'removed'` + `metadata.mediaAdmission = {state:'pending'}` (`buildResourceRow` `:1276-1328`, `resourceMediaAdmission.js:36-58`) and admitted (`admitCreatedResource` `:1330-1341`). Images get automated screening; **PDFs and other files have no automated check and wait for a person** (`releasableSlotAdmission` → `hold:{stage:'human', reason:'unsupported_media_class'}`, `BE verseArch/services/verseSlotMediaAdmission.js:55-58`; `resourceMediaAdmission.js:17-20`). Mode defaults to `enforce` (`BE shared/mediaAdmission.js:39-48`). Starter-pack repository assets are exempt (`trustedRepoAsset`).
- **Effect:** until release the file is visible **only to its uploader** (`verseResourcePermissions.js:150-158`), is excluded from every list including the uploader's (`includeRemoved:false`), and does not appear on the Reader Reference Shelf or Showcase Materials. The create response carries `pending:true, _moderation:<owner view>` (`:1446-1448`), which the panel ignores.
- **Receipt:** **"Resource created."** (`:450`). Right after the upload the detail pane does show "Moderation pending" because the new id is selected (uploader can read it), but the row is absent from the list and disappears from view on the next refresh. For a PDF this can mean indefinitely (human review).
- **Media admission:** this is the same withholding the brief notes for Showcase after 24 Oct ~17:50Z; it applies to **every** file resource in all three recipes, including Reader work files uploaded from the work composer (`blocks/features/reader/useReaderRuntime.js:515-545` uses the same resource upload).
- **State:** MISLEADING (L-9 "held uploads reported as Resource created and missing from list": **STILL OPEN**). Live effect NEEDS-SERVER Q6 (how many resources are held, and whether a human-review path exists for PDFs).
- **Fix owner:** Track A (read `pending`/`_moderation`, say "Uploaded — it appears once it has been checked", list the uploader's pending rows from the detail read or a server flag) + server (include the caller's own pending rows in the list, marked) + owner decision (PDF review path).

#### LG-ALL-res-05 — Edit (title, description, visibility)
- **Control:** detail › pencil → form → Save (icon).
- **Path:** `PATCH /verses/:id/resources/:rid {title, description, visibility}` (`:459-479`) → `updateResource` `:1472-1498` (manager) → `updateResourceRow`; emits `rora:resource-changed`.
- **Effect / defect:** visibility is a row field only — **`storage_access_mode` is never changed**. A file uploaded as Public lives at a permanent public-bucket URL; changing it to "Members" or "Owner only" leaves that URL world-readable (`getResourceAccess` keeps returning the public URL while `storage_access_mode != 'private'`, `:556-575`). The detail and the list tag keep saying "public file" (they read the storage mode), but the edit form gives no warning at the moment of choosing.
- **Receipt:** none on success (the form closes). No success line.
- **State:** MISLEADING / privacy (L-9 "visibility change doesn't move stored bytes": **STILL OPEN**).
- **Fix owner:** server (move or re-admit bytes on a narrowing change, or refuse it) + Track A (warn in the form; show a success receipt).

#### LG-ALL-res-06 — Archive
- **Path:** confirm `RESOURCE_ARCHIVE` → `POST …/archive` → `archiveResource` `:1500-1513`; reload + `rora:resource-changed`.
- **Receipt:** none (detail updates to status `archived`). No restore control in the panel (an archived row can only be seen with the Archived filter; un-archive = PATCH `status`, not offered).
- **State:** SOURCE-WORKS (no un-archive: PARTIAL for the UI).

#### LG-ALL-res-07 — Remove from library
- **Path:** confirm `RESOURCE_DELETE` → `DELETE /verses/:id/resources/:rid` → `deleteResource` `:1515-1536`: soft-delete row, then **runs the media-removal task immediately** (`runMediaRemovalTask`) which deletes bytes and placement links (`completeResourceMediaRemoval` `:1538-1557`).
- **Receipt:** typed by `removal.storedBytes` / `placementLinks` (`:513-525`) — e.g. "Removed from the library and its placements. Its stored file was deleted. This panel has no restore control." Accurate.
- **Contradiction:** the static note under the actions still says **"'Remove from library' soft-deletes the resource row. Stored bytes and placement links remain, and this panel has no restore control."** (`:925-929`) — false since the purge was added.
- **State:** CHANGED vs Stage 1 (server now purges); static copy MISLEADING.
- **Fix owner:** Track A (copy).

#### LG-ALL-res-08 — Attach / Detach a placement
- **Control:** detail › "Attach Verse" (all three recipes; Channel Hub also "Attach Current Channel" when a channel is open) and "Detach" per placement.
- **Path:** attach `attachDeclaredScope` → `POST …/links` (`:536-559`); detach confirm `RESOURCE_DETACH` → `DELETE …/links/:linkId` (`:561-574`) → `attachResource` / `detachResource` (`verseResourceService.js:1631-1665`).
- **Effect:** placement on the recipe's shelf. **Neither attach nor detach dispatches `rora:resource-changed`**, so the Reader Reference Shelf / Showcase Materials keep showing the old state until their own refresh.
- **Receipt:** none on success (the placements list updates).
- **State:** PARTIAL (L-9 "attach/detach don't refresh the shelf": **STILL OPEN**).
- **Fix owner:** Track A (one line each).

#### LG-ALL-res-09 — Report a resource
- **Path:** flag button → `OPEN_REPORT_TARGET_SHEET` with `buildResourceReportPayload` (`:580-591`) → legacy report sheet (panel closes) → `POST …/moderation/reports {target_type:'resource', context}`.
- **Receipt:** "Thanks. Your report has been sent to the verse moderators." Same visibility problem as LG-ALL-members-10: only Channel Hub has a queue, and on a phone the only "remove resource" action from a report is unreachable (LG-C-mod-05).
- **State:** C SOURCE-WORKS; R/S MISLEADING.

#### LG-ALL-res-10 — Import starter pack
- **Control:** createbar "Import starter pack" → pack list (compatible/incompatible, imported) → preview (items, placements, warnings, asset availability) → mode Default / Library only → "Import pack".
- **Path:** `api/resourcePacks.js` → `BE verseArch/resourcePacks/resourcePackRoutes.js` → `resourcePackService` (compatibility `:308`, `:356-358`: an incompatible pack is blocked in Default and **allowed in Library only**); file items are repository assets verified by digest and not held.
- **Effect:** resources created in the library (and placements in Default). `onImported = loadResources` only (`commandPanelResourcesSection.jsx:1028-1033`) → **no `rora:resource-changed`**, so the Reader/Showcase shelves do not update.
- **Receipt:** "Imported N resources and M placements (K files)." / "Already imported — no duplicates were created." True.
- **State:** PARTIAL (L-9 "pack import doesn't refresh the shelf" and "library-only imports other recipes' kits": **STILL OPEN**, the second by design).
- **Fix owner:** Track A (dispatch the event) + owner decision (allow cross-recipe kits?).

#### LG-R-res-11 — Reader "Add a reference" from the panel (Stage 1 L-3)
- **Path:** `reader:add-reference` → `READER_RUNTIME_ACTION` → `verseNav.jsx:3957-3986`: when it comes from the panel (`onPanelNavigate` present) it re-navigates the mounted panel to `resources` with `resourceAction:'create'` (`:3966-3971`) → `initialMode('create') = 'link'` (`commandPanelResourcesSection.jsx:134-139`, effect `:280-294`) → link form open. `ownsOverlay:true` keeps the panel open.
- **Tests:** `tests/visual/verse-b6-reader-c.spec.ts` "Reader task destination reader:add-reference" expects `[data-role="resource-create-link-form"]` (not run here, §7).
- **State:** SOURCE-WORKS (L-3: **FIXED** in source).

#### LG-S-res-12 — Showcase "Add a material" from the panel
- **Path:** `showcase:add-material` (search only; not a declared control) → `SHOWCASE_RUNTIME_ACTION` → `dispatchRuntimeWindowAction('rora:showcase-action')` (`verseNav.jsx:3988-4015`) → `ShowcaseHost.jsx:459` `openAddMaterial` (`:370-378`) → `goSection('materials')` and **emits a new `OPEN_COMMAND_PANEL`** `{initialSection:'resources', resourceAction:'create'}` from `ShowcaseWallBlock` (not from the panel, so it replaces the overlay with a fresh panel). The wall acknowledges synchronously → the arm returns `accepted({message:null})` without `ownsOverlay` → the originating panel's `settle` sees a `runtime-dispatch` shape and calls `close()` (`commandPanelBlock.jsx:631-640`, `commands/commandTerminal.js:485-495`) → `CLOSE_OVERLAY` lands after the re-open and clears it.
- **Expected outcome:** panel closes; the wall shows Materials with no create form. This is the Reader L-3 defect in Showcase form, and Reader's fix (`onPanelNavigate`) was not applied to the Showcase arm.
- **State:** BROKEN (HYP — source trace only; needs RENDER or NEEDS-DEVICE D2).
- **Fix owner:** Track A (handle `add-material` like Reader's `add-reference` when `onPanelNavigate` is present).

### 3.4 Design (`blocks/features/commandPanelDesignSection.jsx`, `actionSheetBlock.jsx` legacy sheet, Design Studio launch)

Who sees Design: the native section is injected only for `SETTINGS_MANAGE` = owner (`commandPanelBlock.jsx:345-386`). Mods: the compiled `design` section has `supply:'commands'` and every design-group command requires `SETTINGS_MANAGE` or `DESIGN_MANAGE`, so the section is **absent for mods** in all three recipes; members never see it. Server design routes are owner-only, so this matches.

#### LG-ALL-design-01 — Hero image and Background image
- **Control:** two slots, each "Choose image" / "Replace image" → "Add image" / "Apply replacement"; drag-to-position preview while a new file is chosen. Same in R/C/S (the slot list `:21-40` is recipe-neutral).
- **Client path:** `saveSlot` `:220-270` → `POST /verses/:id/design/visuals` (multipart `slot`, `image`, `imagePosition`).
- **Server path:** `BE verseArch/verseController.js:323-335` → `verseService.updateVerseDesignVisual` (`verseService.js:18335-18428`): canonical owner only → `assertVerseMediaAdmissionReady` → upload → `admitVerseVisual` (pending slot, `BE verseArch/services/verseSlotMediaAdmission.js` `verseVisualTarget`) → **202 `{pending:true}`**; on release `applyReleasedVerseDesignVisual` (`:18437-18462`) writes `builder_config.showcase.<field>` through `updateVerseAdminConfig` with compare-and-set on the slot.
- **Effect — where it is seen:** `heroImageUrl` / `backgroundImageUrl` are drawn by the **Verse preview page** (`pages/VersePreviewPage.jsx:286-291, 586-632`) and Main cards (`main/sections/OverviewSection.jsx`, `VersesSection.jsx`, `main/utils/verseVisuals.js`). **No recipe layout inside the Verse draws either** (no consumer under `blocks/features/**` apart from this section). So for members already inside a Verse, both images are invisible in all three recipes.
- **Receipt:** "<Hero image> uploaded. It appears once it has been checked." (`commandPanelDesignPending.js:16-20`) — honest; slot state "Checking image…" / "Waiting for review" / "Not approved" from `pending[slot]`.
- **Copy vs effect:** slot descriptions "The primary image people see when this Verse opens." and "The atmospheric image behind the Verse surface." overstate — they are seen on the preview/join page and on cards, not when the Verse opens.
- **State:** SOURCE-WORKS (write + pending receipt) / MISLEADING (slot copy). L-10 "hero/background never drawn by Reader": **CHANGED** — true for all three recipes inside the Verse; drawn on the preview page and Main cards.
- **NEEDS-SERVER Q7:** are design-image admissions being released in production (worker running, screening available), or are they stuck in `checking` like the Showcase uploads after 24 Oct ~17:50Z?
- **Fix owner:** Track A (copy: "Shown on your Verse's page in Rora and on its cards") / owner decision (should layouts draw them?).

#### LG-ALL-design-02 — Verse search image
- **Control:** third slot "Verse search image" (`browseAnimationUrl`), "Navbar + Verse Library" preview.
- **Path / receipt:** as LG-ALL-design-01; no position.
- **Effect:** navbar search and Verse Library results (Main).
- **State:** SOURCE-WORKS (pending on admission, Q7).

#### LG-ALL-design-03 — Move a live image (position only)
- **Fact:** the preview is draggable **only while a new file is selected** (`editable={Boolean(drafts.hero?.file)}`, `:350, :360`); the saved position is sent only with an upload (`:236-238`). There is no client path to change the position of the current image. The server fix C6-S2-POS (`PATCH /verses/:id/design/visuals/position`, owner only, CAS) is on the server's local branch and **not in this tree** (`grep "visuals/position"` in `BE verseArch` → none).
- **State:** UNREACHABLE (L-10 "position-only change has no save path": **STILL OPEN**; overlaps **S2-CF-03**).
- **Fix owner:** server (merge C6-S2-POS) → Track A (adopt it: drag + Save on the live image).

#### LG-ALL-design-04 — Open Design Studio
- **Control:** "Open Design Studio" under "Verse-specific design tools" (`:389-412`) and in search; command `design:studio` exists only when the server issues an exact descriptor (`commands/providers/runtimeCommands.js:21-45`; bindings for Channel Hub, Showcase and Reader in `main/utils/channelHubDesignAuthority.js:6-70`; descriptor from `recipeState.design_studio`, owner only, `BE verseService.js:21116-21128`). Requires `DESIGN_MANAGE` (active owner membership).
- **Path:** `OPEN_DESIGN_STUDIO` → `verseNav.jsx:3344-3369` → `designStudioRuntime` overlay; panel does not close over it (`ownsOverlay`).
- **Effect / receipt:** Studio owns its own draft → review → apply (out of my slice; Design Studio intact per D-direction).
- **State:** SOURCE-WORKS (launch). Which real Verses are bound → NEEDS-SERVER Q8.

#### LG-ALL-design-05 — "Customize design" (legacy sheet)
- **Control:** shown under "Verse-specific design tools" only while the legacy path is not retired: Reader `reader:design` when the archive is **not** Studio-bound (`commands/providers/readerCommands.js:175-195`), Channel Hub `design:customize` when not bound (`channelHubCommands.js:289-323`); Showcase has no legacy command. Both pass `designControls:['accent']`.
- **Path:** `OPEN_DESIGN_CUSTOMIZE_SHEET` (`verseNav.jsx:3309-3341`, refused for a bound Channel Hub) → `designCustomize` sheet (`actionSheetBlock.jsx:~970-1229`), accent-only mode (`:978`) → Apply → `submitOwnerConfigMutation(designProfile)` or `PATCH /verses/:id/admin/config {builder_config:{designProfile}}`.
- **Effect:** `--rora-accent` on the Verse (Reader: accent is the only live coordinate, per the provider comment `readerCommands.js:160-174`).
- **Receipt:** "Design updated." on success; 404/501 → "Design changes could not be saved. Your choices are still here." The Stage 1 "can claim a local save" path is gone.
- **State:** SOURCE-WORKS. L-10 "legacy sheet mostly no-ops for Reader and can claim a local save": **CHANGED/FIXED** — limited to the one live control, no local-save claim.

#### LG-ALL-design-06 — Reset design
- **Two paths:**
  - Channel Hub row "Reset design to variant default" (`design:reset`) → `RESET_DESIGN_TO_DEFAULT`, registered `requiresConfirmation` with `DESIGN_RESET` (`commands/commandHandlerRegistry.js:155-159`) → the panel boundary confirms (`commandPanelBlock.jsx:735-747`) → `verseNav.jsx:3678-…` awaited write. **Confirmed now.**
  - The legacy sheet's Reset button (`actionSheetBlock.jsx:1097-1108`): in accent-only mode (Reader and Channel Hub — the only callers) it only clears the accent field locally (needs Apply); in full mode it would emit `RESET_DESIGN_TO_DEFAULT` straight to `emitIntent`, bypassing the confirmation — but no caller in the three recipes opens the sheet in full mode.
- **State:** SOURCE-WORKS. L-10 "Reset unconfirmed": **FIXED** for the panel row; the sheet's full-mode bypass is latent.

### 3.5 Content and identity (the `recipe` section) per recipe

What renders: `CommandPanelVerseLifecycleControl` (Archive this Verse — logic-a) + the recipe's declared `operationalControls` with `section: recipe` as buttons or surfaces (`commandPanelOperationalSections.jsx:44-110`). Every other recipe command (feature a work, open references, share, open works/series/materials…) is reachable **only through search**, because a data section suppresses the command-row list (`commandPanelBlock.jsx:1113`). The section is visible to **owner and mod** (no actor capability on the section).

#### LG-R-recipe-01 — Reader › Publish a new work
- **Control:** "Publish a new work" (control `publishing`, `diversityCatalog.cjs:2355`; command `reader:new-work`, `CONTENT_PUBLISH`, owner).
- **Path:** `READER_RUNTIME_ACTION {action:'new-work'}` → `dispatchRecipeRuntimeAction` → `useReaderRuntime.js:1421` `beginCompose(null)` → the Reader's own composer (panel closes: runtime-dispatch, `commandPanelBlock.jsx:640`). Not mounted → `unavailable` "The Reader archive isn't open…" and the panel stays.
- **Effect:** composer → `POST /verses/aesthetic/posts/create` (`useReaderRuntime.js:596-628`) with draft recovery, review-held outcome ("Work published. Its current review status could not be checked." / held notice). Work files go through the resource upload → **held** (LG-ALL-res-04).
- **Tests:** `tests/visual/verse-b6-reader-c.spec.ts:40-42` (button opens the composer) — not run here.
- **State:** SOURCE-WORKS (hand-off). Publication itself belongs to the Reader track.

#### LG-R-recipe-02 — Reader › Edit archive identity (Stage 1 L-16, S2-CF-02)
- **Path:** `reader:edit-profile` (`SETTINGS_MANAGE`) → `openIdentityEditor` (`useReaderRuntime.js:928-936`) → `saveIdentity` `:953-989`: **two independent writes in parallel** — `submitOwnerConfigMutation({reader:{displayName, description}})` or `PATCH /admin/config {builder_config:{reader}}` **and** `PUT /verses/:id/reader/notes {notes}`; each half is remembered (`savedConfig` / `savedNotes`) so a retry sends only the unsaved half; idempotency key per config signature.
- **Effect:** archive display name + description (Reader header, Ink Archive/Broadsheet/Reading Room identity) and archive notes.
- **Receipt:** both → "Archive identity saved."; one → "Name and description saved. Notes could not be confirmed; your edits are kept." (or the reverse); none → "Neither change could be confirmed. Your edits are kept." **Every failure, including a definite 422 `content_refused` or 400, is worded "could not be confirmed"** — the error response is never read (`:970-988`).
- **State:** PARTIAL + MISLEADING. L-16: **CHANGED** — still two non-atomic writes, but partial success is now tracked and reported. **S2-CF-02: STILL OPEN** in this tree.
- **Fix owner:** Track A (map 400/422 to "This wasn't saved: <reason>"), server optional (one endpoint).

#### LG-R-recipe-03 — Reader › Edit curator profile
- **Path:** `reader:edit-curator` → `openCuratorEditor` → `saveCuratorProfile` `:1089-1172`: parallel `PATCH /verses/:id/reader/curator/me {displayName, bio, links, avatar?}` + `PUT /verses/:id/reader/curator/favourites {workIds}`; avatar staged via `POST /reader/profile/media` (managed descriptor; discarded if abandoned).
- **Receipt:** "Curator profile saved." / "Profile saved. Favourite works could not be confirmed…" / reverse / "Neither change could be confirmed…" — same definite-refusal problem. The server's S2-R-FAV fix (an archived/deleted favourite broke saves with 409) is **not in this tree**.
- **State:** PARTIAL + MISLEADING (same pattern as LG-R-recipe-02; overlaps S2-R-FAV, S2-CF-02).
- **Fix owner:** Track A (refusal copy) + server (merge S2-R-FAV).

#### LG-R-recipe-04 — Reader, moderator tier
- **Fact:** a Reader mod sees "Content and identity" with three boxes reading **"Declared command is unavailable in this manifest."** (the three commands need `CONTENT_PUBLISH`/`SETTINGS_MANAGE`, are filtered out, `commandPanelBlock.jsx:292-294` → `CommandButton(null)`, `commandPanelOperationalSections.jsx:7-12`), plus the lifecycle control's own owner-only state.
- **State:** MISLEADING (developer copy; the controls are owner-only, not missing).
- **Fix owner:** Track A (omit controls whose commands the actor lacks, or say "Owner only").

#### LG-C-recipe-01 — Channel Hub › Rooms and channels (create, edit/rename, archive, permissions)
- **Controls:** declared surfaces in control `rooms` (`diversityCatalog.cjs:1386-1620`): Create room (name, topic, private) · Edit room (pick room; name, topic; Archive with `room.archive` confirm) · Create channel (room, name, slug, topic, kind, Who can post, Who can read, Posting mode) · Edit channel (pick channel; name, topic, policies, mode; Archive channel with `channel.archive` confirm). Owner only (`ROOMS_MANAGE`, `requiredRole:'owner'`).
- **Paths:** `POST /verses/:id/rooms`, `PATCH|DELETE /verses/:id/rooms/:roomId`, `POST /verses/:id/rooms/:roomId/channels`, `PATCH|DELETE /verses/:id/channels/:channelId` (generic surface submit `commandPanelControlSurface.jsx:583-700`); server handlers in `BE verseArch/verseService.js` behind `_requireVerseOwner` (e.g. `archiveVerseChannelHandler` `:21770-21810`, which also removes the channel's resource links); `onSuccess.refresh:'verseRooms'` re-reads rooms (`commandPanelBlock.jsx:1086-1090`).
- **Effect:** rooms/channels on the Channel Hub floor, rooms list and channel rail; read/write policy enforced by chat authority; archived items disappear from navigation.
- **Receipt:** declared success messages or "<submit label> — applied."; server `error` text or fallback ("Failed to create channel", `CHANNEL_SLUG_TAKEN` mapped). `available:false` → unavailable. True.
- **Copy:** raw option words "text / announcements / rules / media", "members / mods only / owner only", "free / announcements" (UI pass).
- **Tests:** `tests/verse-b6-channel-operations.test.mjs` (run, §6).
- **State:** SOURCE-WORKS (writes unproved live).
- **Mod tier:** each of the four surfaces renders "This control is not available in the current context." (command filtered out) — MISLEADING (same pattern as LG-R-recipe-04).

#### LG-C-recipe-02 — Channel Hub › Access requests queue
- See **LG-C-members-12** (lives in this section because the control declares no section). MISLEADING; mods see it.

#### LG-C-recipe-03 — Channel Hub › View channel activity (`commands/pages/ChannelActivityPage.jsx`)
- **Control:** `stats:channel-activity` (search / Analytics section with a `channelId`, owner + mod) → Analytics section renders `ChannelActivityPage` with Period 24h/7d/30d and Messages / People posting / Pins.
- **Client path:** `GET /verses/:id/channels/:channelId/analytics?window=` (`ChannelActivityPage.jsx:13-16`) and reads **`data.metrics[key]`** (`:24-27`).
- **Server path:** `BE verseArch/moderationRoutes.js:470-506` → `analyticsService.getChannelAnalyticsSummary` → returns **`res.json({ summary, traceId })`** where `summary = { available, window, metrics: {messages, active_senders, pins} }` (`BE verseArch/services/verseAnalyticsService.js:~266-322`).
- **Defect:** the page reads `data.metrics`, the route sends `data.summary.metrics` → `result.metrics` is undefined → **every metric renders "Unavailable"** against the real server. The Playwright fixture mocks the wrong shape (`tests/visual/verse-b6-channel-integration.spec.ts:183-186` fulfils `{available, metrics}` at top level), so the test passes while production cannot.
- **State:** BROKEN (SOURCE, route vs page; NEEDS-SERVER Q9 to confirm the live response shape on the server branch).
- **Fix owner:** Track A (`data.summary ?? data`) + fix the fixture.

#### LG-C-recipe-04 — Channel Hub › Invites (in Members)
- See **LG-ALL-members-11** (declared `comms:invite` + `access:invite-links` surfaces in Members: mint a link with expiry/max uses, ledger with Revoke). Invite ledger and revoke are logic-a's Setup/Invites cross-reference; the mint path is `POST /verses/:id/invites` (`verseController.js:339`), list `GET …/invites`, revoke `DELETE …/invites/id/:inviteId` (`:344-345`).
- **State:** SOURCE-WORKS.

#### LG-S-recipe-01 — Showcase › Add a new work
- **Control:** "Add a new work" (control `publishing`, `diversityCatalog.cjs:2627`; `showcase:new-work`, `CONTENT_PUBLISH`, owner).
- **Path:** `SHOWCASE_RUNTIME_ACTION` → window event `rora:showcase-action` with a synchronous acknowledgement (`commands/runtimeEventBridge.js:35-48`) → `ShowcaseHost.jsx:455-461` `openCompose(null)` (guards `canPublish`) → claims → panel closes onto the composer. Wall not mounted → "The wall isn't open, so that couldn't run. Open the Showcase and try again." and the panel stays.
- **Effect:** Showcase composer; uploads are **held** by media admission (brief: withheld after 24 Oct ~17:50Z; `describeDelegatedImages` returns only `clean`, `BE verseArch/resources/verseResourceService.js:832-862`) — a new work's image will not show on Home Rail / Cabinet / Promenade until released. Composer receipt "Work saved" or the held notice (`ShowcaseHost.jsx:404-411`).
- **Small defect:** the listener claims the action *after* calling `openCompose`/`openStatement`, which return silently when the viewer lacks the capability (`:213-218`, `:413-417`) — a claimed-but-ignored action. Only owners can run these rows today, so latent.
- **State:** SOURCE-WORKS (hand-off); live image visibility NEEDS-SERVER Q6.

#### LG-S-recipe-02 — Showcase › everything else (statement, works, series, featured, materials, share)
- **Fact:** Showcase declares only `publishing` in `operationalControls`. "Edit wall statement" (`showcase:edit-statement`, owner), "Open the works", "Open series", "Open materials", "Add a material", "Share this wall", "Open setup checklist" exist as commands (`commands/providers/showcaseCommands.js:56-157`) but **appear in the Content and identity page only through search**. Series and featured management are **not exposed** in the panel at all (series is a label set in the work composer; feature is a per-work action on the wall, `ShowcaseHost.jsx:428-430`).
- **State:** UNREACHABLE from the section index (search-only) for statement/works/series/materials/share; series/featured management NO panel control (lives on the wall).
- **Fix owner:** server catalog (declare an `identity` control like Reader's: `showcase:edit-statement`) + Track A; owner decision for series/featured.

#### LG-ALL-recipe-05 — Comments setting ("Comments: members only")
- **Control:** a checkbox on the operator **Verse Home** for the **owner only**, all three recipes (`commandPanelBlock.jsx:1023`, `main/engagement/VerseOwnerControls.jsx:55-65`).
- **Path:** `GET|PATCH /rora/main/verses/:verseId/engagement-settings {commentsMembersOnly}` (`BE roraArch/mainController.js:1418-1419`) → `verseEngagementService.updateEngagementSettings` (`BE roraArch/services/verseEngagementService.js:564-606`, owner-owned card) → upsert `verse_engagement_settings.comments_members_only`.
- **Effect:** who may comment on **this Verse's posts in Main** (the profile Verse post/library card, `commentAccessFor`, `:321-329`) — not inside the Verse. The label does not say where.
- **Receipt:** toast "Saved"; failure toast "**Could not confirm the update. Your text is kept.**" (`VerseOwnerControls.jsx:49`) — wrong for a checkbox, and definite refusals (400 `invalid_setting`, 503 `verse_settings_unavailable`) are worded as uncertain; the control re-reads so the box shows the real state.
- **Tests:** `tests/verseEngagement.test.mjs` (run, §6); `BE tests/mainBatch5R2VerseEngagement.test.mjs`.
- **State:** SOURCE-WORKS (write) / MISLEADING (failure copy, unexplained scope).
- **Fix owner:** Track A (copy: "Who can comment on this Verse's posts in Rora"; failure "Not saved").

### 3.6 Stage 1 ledger re-check (`C:\rw\verse-s2\docs\reports\verse-batch6\investigations\imac\command-panel-presentation.md` §4)

| ID | Stage 1 defect | Today | Evidence | Record |
| --- | --- | --- | --- | --- |
| L-3 | "Add a reference" from the panel closes it | **FIXED** (source; visual test exists) | `verseNav.jsx:3966-3971` navigates the mounted panel to Resources › create link; `tests/visual/verse-b6-reader-c.spec.ts` destination test | LG-R-res-11 |
| L-3′ (new) | the same defect for Showcase "Add a material" | **OPEN** (HYP) | `ShowcaseHost.jsx:370-378` re-opens a new panel, originating panel closes it | LG-S-res-12 |
| L-6 | Reader has a report form but no queue | **STILL OPEN**, and **widened**: Showcase has no Moderation section at all; the automated review add-on on Reader files findings into the invisible queue; on Channel Hub phones the add-on and the report forms are hidden | `diversityCatalog.cjs:2358, 2607`; `commandPanelBlock.jsx:827-830, 1055-1069` | LG-R-mod-06, LG-S-mod-07, LG-ALL-mod-08, LG-ALL-mod-01 |
| L-8 | "+ Invite" no-op on Reader | **FIXED** (hidden when no `comms:invite`; R/S have no invite in the panel at all — owner decision) | `commandPanelBlock.jsx:1039`; `archetypeCommands.js:43-55` | LG-ALL-members-11 |
| L-8 | custom role assignment always 400 | **STILL OPEN** (TEST) | `channelHubMemberModerationSchema.js:28` | LG-ALL-members-07 |
| L-8 | roles editor unstyled | **STILL OPEN** (no CSS for `.v-command-panel-role-draft*`) | `grep` over `src/**/*.css` | LG-ALL-members-03 |
| L-8 | id edit strips holders | **STILL OPEN** | `commandPanelMembersSection.jsx:592-601`; `verseRolesRoutes.js:198-205` | LG-ALL-members-04 |
| L-8 | history limited to last 100 Verse events | **STILL OPEN** | `commandPanelMembersSection.jsx:289-291` | LG-ALL-members-09 |
| L-9 | held uploads reported as "Resource created." and missing from the list | **STILL OPEN** (now broader: every stored file is held under `enforce`; PDFs wait for a person) | `commandPanelResourcesSection.jsx:450`; `verseResourceService.js:1276-1328` | LG-ALL-res-04 |
| L-9 | attach/detach/pack import don't refresh the shelf | **STILL OPEN** | `:536-574`, `:1028-1033` (no `rora:resource-changed`) | LG-ALL-res-08, -10 |
| L-9 | list stops at 50 | **STILL OPEN** | `verseResourceService.js:474`; client never pages | LG-ALL-res-01 |
| L-9 | visibility change doesn't move stored bytes | **STILL OPEN** (privacy: public→members keeps a public URL) | `verseResourceService.js:1472-1498, 556-575` | LG-ALL-res-05 |
| L-9 | library-only packs import other recipes' kits | **STILL OPEN** (by design) | `resourcePackService.js:308, 356-358` | LG-ALL-res-10 |
| L-9 (new) | remove-from-library static note says bytes remain; server now purges | **CHANGED** (receipt right, static copy wrong) | `commandPanelResourcesSection.jsx:925-929` vs `verseResourceService.js:1515-1536` | LG-ALL-res-07 |
| L-10 | hero/background never drawn by Reader | **CHANGED**: not drawn inside any recipe's Verse; drawn on the Verse preview page and Main cards; slot copy overstates | `pages/VersePreviewPage.jsx:286-291` | LG-ALL-design-01 |
| L-10 | position-only change has no save path | **STILL OPEN** (C6-S2-POS not in this tree; S2-CF-03) | `commandPanelDesignSection.jsx:236-238, 350, 360` | LG-ALL-design-03 |
| L-10 | legacy sheet mostly no-ops for Reader and can claim a local save | **FIXED** (accent-only; no local-save claim) | `readerCommands.js:175-195`; `actionSheetBlock.jsx:1053-1095` | LG-ALL-design-05 |
| L-10 | Reset unconfirmed | **FIXED** for the panel row (registry confirmation); sheet Reset is accent-local | `commandHandlerRegistry.js:155-159`; `actionSheetBlock.jsx:1097-1108` | LG-ALL-design-06 |
| L-16 | archive identity save issues two non-atomic writes | **CHANGED**: still two writes, partial success now tracked; definite refusals still worded "could not be confirmed" (S2-CF-02 open) | `useReaderRuntime.js:953-989` | LG-R-recipe-02 |

## 4. Cross-cutting patterns

1. **Receipts that do not read the answer.** The declared-surface `via:'intent'` path reports "Done." whatever the intent returned (`commandPanelControlSurface.jsx:568-581`); Reader identity/curator saves word every failure as "could not be confirmed" (`useReaderRuntime.js:981-983, 1162-1164`); the comments setting says "Your text is kept" for a checkbox; resource upload says "Resource created." for a held file. One rule would fix all four: *definite refusal → say what was refused; unknown → say unconfirmed; held → say it is being checked.*
2. **Reports with nowhere to go.** Five report entry points (Members, Resources, Verse menu, work discussion, automated review) write to one table; only Channel Hub can read it, and on a Channel Hub phone the moderator cannot remove a reported resource. Reader and Showcase owners are told reports reach "the verse moderators" who have no page.
3. **The phone task-page rule removes real controls.** It was added to give Channel Hub moderation a clean page, but it also hides the add-ons, the report forms and the resource-removal queue on phones (`commandPanelBlock.jsx:827-830`).
4. **Two destinations for one command.** `owner:access-requests` (declared queue vs `ChannelAccessPage`), `moderation:queue` (declared queue vs `ModerationReportsPage`). The declared-surface interception (`:698-710`) always wins, which makes the newer B6 pages unreachable (access) or duplicated (desktop moderation).
5. **Owner-only controls shown to mods as "missing".** Filtered commands leave declared slots that print developer copy ("Declared command is unavailable in this manifest.", "This control is not available in the current context.") in Content and identity for Reader, Channel Hub and Showcase mods.
6. **Mod capability vs server owner-only.** `verse.access.manage` is in the mod bundle, but access-request resolution and grant withdrawal are `_requireVerseOwner` on the server; the UI shows mods the queue and lets the dismiss "succeed".
7. **Media admission is now the default for every stored file and design image** (`enforce`): file resources, Reader work files, Showcase works, design images. Panel surfaces disagree on how to say so — Design does it right (`commandPanelDesignPending.js`), Resources does not.
8. **Search-only controls.** Showcase statement, works, series, materials, share; Reader feature, references, curator page, share — none have a row on the "Content and identity" page; only search finds them.
9. **Tests that mock a shape the server never sends.** Channel activity fixture (top-level `metrics`) vs the real `{summary}` wrapper; the role-assignment contract tests `resolveRoleAssignment` but never the route's zod schema in front of it — both let a production defect pass green.

## 5. NEEDS-SERVER and NEEDS-DEVICE

### NEEDS-SERVER (read-only; for the server agent on rora-Server)
- **Q1 — stored manifests carry declared surfaces?** For the nine Verses in the brief (§2) and every live Reader / Channel Hub / Showcase Verse: `select verse_id, name, compiled_payload->'manifest'->'recipe'->>'key' as recipe, jsonb_path_query_array(compiled_payload->'manifest'->'runtime'->'commandPanel'->'capabilities'->'operationalControls', '$[*] ? (exists(@.surfaces)).key') as controls_with_surfaces from verses where compiled_payload->'manifest'->'recipe'->>'key' in ('reader','channel_hub','showcase_wall') order by verse_id;` (if the manifest path differs on the server, the question is: does each live manifest's `operationalControls[]` include `surfaces` for `access-requests`, `moderation-review`, `reporting`, `access`?). Decides LG-C-members-12 (which access page is reachable) and LG-ALL-mod-01.
- **Q2 — custom roles in use?** `select verse_id, jsonb_array_length(governance->'roles') from verses where jsonb_typeof(governance->'roles')='array' and jsonb_array_length(governance->'roles')>0;` and `select verse_id, metadata->>'custom_role' as role, count(*) from verse_memberships where metadata ? 'custom_role' group by 1,2;` — sizes LG-ALL-members-04/07.
- **Q3 — reports nobody can read.** `select v.verse_id, v.name, v.compiled_payload->'manifest'->'recipe'->>'key' as recipe, r.status, r.reporter_type, count(*) from verse_moderation_reports r join verses v on v.verse_id = r.verse_id where v.compiled_payload->'manifest'->'recipe'->>'key' in ('reader','showcase_wall') group by 1,2,3,4,5 order by 1;` — sizes LG-R-mod-06 / LG-S-mod-07.
- **Q4 — access requests and grants waiting.** `select verse_id, status, count(*) from verse_channel_access_requests group by 1,2;` and `select verse_id, status, count(*) from verse_chat_channel_grants group by 1,2;` (table `CHANNEL_GRANT_TABLE`, `BE verseArch/channelHub/access/channelGrants.js:19`; C6-CH-GRANT) — tells whether the unreachable Approve/Withdraw page (LG-C-members-12) matters today.
- **Q5 — is the owner notified of an access request?** Source question: does `verseModel.insertVerseChannelAccessRequest` (or a trigger on the requests table) raise an owner notification/inbox event? The member-facing copy promises it (LG-C-members-13).
- **Q6 — held file resources.** `select v.verse_id, v.name, r.resource_type, r.mime_type, r.metadata->'mediaAdmission'->>'state' as admission, count(*) from verse_resources r join verses v on v.verse_id = r.verse_id where r.moderation_status = 'removed' and r.metadata ? 'mediaAdmission' group by 1,2,3,4,5 order by 1;` plus the admission rows for `subject_type = 'verse_resource'` grouped by state and hold stage (`human` / `unsupported_media_class`), and: is there any operator review path that releases a human-stage hold? (LG-ALL-res-04, LG-S-recipe-01.)
- **Q7 — design images releasing?** Admission rows for Verse design visuals (`verseVisualTarget`, path `showcase.<field>`) since 24 Oct by state; is the media worker releasing image admissions in production? (LG-ALL-design-01/02.)
- **Q8 — Design Studio bindings.** For the nine Verses: does `designStudioService.commandDescriptor` return a descriptor for the owner (i.e. which are Studio-bound, which still show the legacy "Customize design")? (LG-ALL-design-04/05.)
- **Q9 — channel analytics response shape.** On `server/verse-b6-s2`, does `GET /verses/:id/channels/:channelId/analytics` still answer `{ summary: { metrics }, traceId }` (`moderationRoutes.js:470-506` here)? If yes, LG-C-recipe-03 is BROKEN in production.
- **Q10 — overlap with the server's Stage 2 branch.** Does `4cc22448` change `channelHubMemberModerationSchema.targetRole` (L-8), the Reader identity/curator refusal codes (S2-CF-02, S2-R-NOTES, S2-R-FAV), or add `PATCH /design/visuals/position` (C6-S2-POS)? Those decide whether LG-ALL-members-07, LG-R-recipe-02/03 and LG-ALL-design-03 are client-only fixes.

### NEEDS-DEVICE (for the lead; read-only checks unless stated)
- **D1 — Channel Hub phone Moderation page** (an account that owns or mods Another Lay or MY HANGOUT SPOT): open Command Panel › Moderation. Expect: Reports page only; no "Report this channel/verse" form, no Add-ons block, no "Resolve & remove resource". (LG-ALL-mod-01, -05, -08.)
- **D2 — Showcase "Add a material"** (needs an account that owns a Showcase; account 30 is only a member of caser/Artwork/anShow/shower): Command Panel › Search commands › "Add a material" → tap. Expect (HYP): the panel closes and the wall shows Materials without a create form. (LG-S-res-12.)
- **D3 — BroadR (account 30 owns it), Command Panel › Moderation:** expect "Report this archive" form and possibly the Moderation pipeline add-on, no Reports list. (LG-R-mod-06, LG-ALL-mod-08.)
- **D4 — BroadR › Members › Roles:** check whether the editor is styled (row layout, checkbox alignment, 44 px targets) and whether an existing role's id is editable. Do **not** save. (LG-ALL-members-03/04.)
- **D5 — a Channel Hub channel › Command Panel › Search "channel activity":** expect Messages / People posting / Pins all "Unavailable" even in a busy channel. (LG-C-recipe-03.)
- **D6 — BroadR › Resources:** count rows; if the Verse has more than 50 resources, the oldest are missing and search cannot find them. (LG-ALL-res-01.)
- **D7 — owner write checks, only if the owner approves creating data:** upload a small PDF on BroadR's Resources → expect "Resource created.", the row absent after Refresh; assign a custom role (if one exists) → expect `Invalid option: expected one of "member"|"mod"`. (LG-ALL-res-04, LG-ALL-members-07.)

## 6. Tests run (logic)

All from `C:\rw\verse-s2`; no live database (backend runs used `SUPABASE_URL=http://127.0.0.1:9`, `SUPABASE_SERVICE_ROLE_KEY=dummy-not-a-token`; there is no `backend-logic/.env` in this worktree). No disposable Postgres was needed.

| Command | Result | Bears on |
| --- | --- | --- |
| `node -e` probe of `channelHubMemberModerationSchema.safeParse` (inline, no file) | `targetRole:'curator'` → `{reason:'invalid_field', field:'targetRole', message:'Invalid option: expected one of "member"\|"mod"'}`; `'mod'` → OK; missing → `targetRole_required` | LG-ALL-members-07 (L-8 custom role: TEST-proved) |
| `rora-frontend: node --test tests/verse-b6-channel-operations.test.mjs tests/verse-b6-showcase-operations.test.mjs tests/verseEngagement.test.mjs src/main/moderation/reportSubmission.test.mjs` | 36/36 pass | channel ops, Showcase ops, comments setting, report submission |
| `rora-frontend: node src/commands/__tests__/verseResources.contract.mjs` | 34 passed | resource client |
| `… resourcePacks.contract.mjs` | 31 passed | packs client |
| `… verseResourceReporting.contract.mjs` | 29 passed | resource report payload |
| `… channelResources.contract.mjs` | 15 passed | channel placements |
| `… designStudioCommand.contract.mjs` | 8 passed | Studio descriptor gating |
| `… channelHubDesignAuthorityTransition.contract.mjs` | 6 passed | legacy design retirement |
| `… commandRegistry.contract.mjs` | **151 passed, 3 failed** — all three expect `support:status` (Channel Hub, Hearth, Open Hours), which Sheet Elimination removed (`channelHubCommands.js:437-443`): stale assertions, not a product defect | provider inventory |
| `backend-logic: npx vitest run tests/channelHubMemberModeration.test.mjs tests/verseB6CommandPanelOps.test.mjs tests/verseB6ChannelAccessMembers.test.mjs tests/mainBatch5R2VerseEngagement.test.mjs` | 4 files, 85/85 pass. Note: member moderation tests only send `targetRole` `mod`/`member`; no test sends a custom id through the route | members actions, access members, engagement |
| `backend-logic: node tests/verseAuthorityParity.mjs` | 7/7 checks, 61 440 paired assertions | tier/capability parity used by every record |
| `node tests/verseAuthorityContract.mjs` | 51/51 | authority |
| `node tests/resourcePacksContract.mjs` | 56/56 | packs |
| `node tests/verseResourcesContract.mjs` | **129/131** — the two delete cases throw "unexpected RPC": the fake DB predates the media-removal purge now run inside `deleteResource` | confirms LG-ALL-res-07 CHANGED (delete now purges); stale test double |
| `node tests/verseResourceModerationContract.mjs` | **18 passed, 8 failed** — `db.rpc is not a function` (same stale double) | resource moderation; not evidence of a product defect |
| `node tests/commandPanelPhase6.contract.mjs`, `node tests/commandPanelPhase4.contract.mjs` | could not run on Windows: `ERR_UNSUPPORTED_ESM_URL_SCHEME` (test harness imports a `c:` path) | roles model (Phase 6), members/resources (Phase 4) |

Temporary files: test output was written only to my scratchpad (`C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\019b1254-6430-4ad1-b4d3-c3920015b705\scratchpad\`); one early run wrote a transient `/tmp/null_out_*.txt`, deleted in the same command. Nothing was written inside the repo except this draft.

## 7. Not covered, and why

- **No RENDER evidence.** My prompt named no Playwright port or evidence folder, and the brief requires a named port (4173 is held); I did not start a dev server. Every UI-visible claim is SOURCE; LG-S-res-12 stays HYP. The existing visual specs that cover parts of this slice (`tests/visual/verse-b6-reader-c.spec.ts`, `verse-b6-channel-integration.spec.ts`, `verse-b6-channel-recovery.spec.ts`, `self-verse-command-launcher.spec.ts`) were read, not run.
- **Live data:** real roles, reports, held media, resources, access requests and Studio bindings → Q1–Q8.
- **The server's Stage 2 branch** (`4cc22448`) is not in this tree; overlaps are named (S2-CF-01/02/03, S2-R-FAV, S2-R-NOTES, C6-S2-POS), not verified → Q10.
- **Deep Reader publishing / Showcase composer flows** were traced only to the hand-off; their own write paths belong to the recipe tracks.
- **Invite ledger / Setup / add-on lifecycle receipts / Archive this Verse** are logic-a's slice (cross-referenced only).
- **Two backend contract files** could not run on Windows (ESM path), see §6.

