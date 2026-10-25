# logic-a — Command Panel logic: tiers, sections, commands, Home/audience, Insights/Logs/Analytics/Diagnostics, Setup, add-ons, terminal, lifecycle

Investigator: logic-a · 25 Oct 2026 · worktree `C:\rw\verse-s2` (HEAD `23ca4254f`) · investigation only, no product edits.
Paths are under `C:\rw\verse-s2\` unless absolute; `FE` = `rora-frontend\src\`, `BE` = `backend-logic\`.
Evidence tags: **SOURCE** (file:line), **TEST** (a repo test or a probe I ran, output quoted), **HYP** (unproven). No RENDER in this draft (see §7).
Probes (outside the repo, read-only, no network): `C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\019b1254-6430-4ad1-b4d3-c3920015b705\scratchpad\logic-a\probe-inventory.mjs` (runs the server's own `buildCommandPanelCapabilities` + the client providers and section resolver for every recipe × tier; output `inventory.json`, `inventory-commands.txt` beside it) and `probe-telemetry.mjs` (the server metric readers against an in-memory fake db).

> Draft written incrementally (coordinator instruction); all sections 1–7 are complete.

---

## 1. Summary (one screen)

29 logic records (§3), counted by their worst state across recipes and tiers.

The tier model itself is sound and now consistent: the launcher and the panel resolve the same actor (L-17 **FIXED**), and the client authority copy is byte-identical to the server's (parity test passes). What breaks is everything that sits *on top of* a correct tier:

1. **Member "Report this Verse" still dead-ends** in Reader and Channel Hub (L-2 **STILL OPEN**): the row is intercepted as an "embedded surface" in the Moderation section, which a member cannot see; the panel falls back to the member home and prints a success receipt, "The requested control is ready." Showcase members get no report row at all.
2. **Setup's own "Open setup checklist" / "Continue setup (N remaining)" rows are no-ops in Reader and Showcase** (re-enter the section you are on), and **N counts completed steps, not remaining ones** (`runtimeCommands.js:52`).
3. **Channel-Hub-only gauges render as `0` in Reader and Showcase** (Verse Home "Join requests waiting 0"; Insights "Rooms open 0", "Pinned items 0"…) — L-11 **STILL OPEN** for that part; the archived-works over-count is **FIXED**; a Reader *new* work is still never observed as a "publication write" (`/verses/aesthetic/posts/create` fails the runtime-path gate).
4. **Showcase has no host for add-ons** (Analytics and Moderation are both `not_applicable`), so the server-offered services are unreachable there; **moderators cannot leave a Verse from the panel** (Leave lives only on the member page); **Verse Logs** still says "What you and your moderators have done" over a stream that holds no moderator actions (L-13 **STILL OPEN**, copy changed).
5. **Archive** still forgets that it ran on remount and has no Restore in the panel (L-12 **STILL OPEN**); the Setup checklist is now real for Reader and Showcase (L-1 **CHANGED → mostly fixed**); `@`/`#` are no longer advertised on phones (L-7 **CHANGED**); the add-on outcome is only transiently hidden by the reload (L-14 **CHANGED/narrowed**); the member "About" description still reads a field neither Reader nor Showcase edits (L-15 **STILL OPEN**).

| State | Records | IDs |
| --- | --- | --- |
| WORKS (proved) | 1 | TERM-01 (typed-command resolution; Phase 8 contract 408/408) |
| SOURCE-WORKS | 5 | TIER-01, AUD-01, AUD-06, R-HAND-01, S-HAND-01 |
| PARTIAL | 10 | TIER-02, SECT-01, AUD-07, HOME-01, INS-01, ANA-01, DIAG-01, TERM-02, LIFE-01, LIFE-02 |
| MISLEADING (receipt or copy lies) | 5 | AUD-02, HOME-02, HOME-03, LOG-01, SETUP-01 (mods) |
| BROKEN | 1 | AUD-03 (member Report this Verse, also MISLEADING) |
| NO-OP | 4 | AUD-05 (Reader/Showcase), SETUP-02, SETUP-03, TERM-03 |
| UNREACHABLE | 2 | AUD-04 (Leave, for mods), SVC-01 (add-ons, Showcase) |
| NEEDS-DEVICE (as primary) | 1 | TERM-04 |

Plus 10 NEEDS-SERVER questions and 7 NEEDS-DEVICE checks (§5) attached to records above. Fix owners: almost all Track A; server for L-11 (platform metrics `not_applicable`, Reader create observation) and LOG-01 if the two audit streams merge; owner decisions for Showcase hosts (add-ons, Verse report), member "Your resources", invites in Reader/Showcase, and whether "Comments: members only" and Archive belong where they are.

Stage 1 ledger re-check: L-1 CHANGED (mostly fixed) · L-2 STILL OPEN · L-7 CHANGED (phone fixed, desktop open) · L-11 STILL OPEN (partly fixed) · L-12 STILL OPEN · L-13 STILL OPEN (copy changed) · L-14 CHANGED (narrowed) · L-15 STILL OPEN (field moved) · L-17 FIXED. (Bonus: L-3 "Add a reference closes the panel" is FIXED — `verseNav.jsx:3965-3970` hands `add-reference` back to the panel's Resources create form.)

---

## 2. Inventory — every control in this slice, per recipe and tier

Source of truth for "shown": `TEST` probe-inventory (server capability builder + client providers + `resolveCommandPanelSections` / `resolveAudienceCommandPanelSections` + the block's own extra filter at `FE\blocks\features\commandPanelBlock.jsx:279-296` and the native Design injection at `:352-386`). Tiers: O = canonical owner with active owner membership; M = active `mod`; Me = active `member`; V = no membership (visitor).

### 2a. Sections each tier gets (TEST, probe-inventory)

| Recipe | Owner | Mod | Member | Visitor |
| --- | --- | --- | --- | --- |
| Reader | Verse Home, Insights, Verse Logs, Resources, Recipe Controls ("Content and identity" on phones), Analytics, Members, Moderation, Design, Setup, Diagnostics | Verse Home, Resources, Recipe Controls, Analytics, Members, Moderation, Setup, Diagnostics | You & this Verse, Your resources, People | About this Verse |
| Channel Hub | same 11 as Reader | same 8 as Reader | You & this Verse, Your resources, People | About this Verse |
| Showcase | Verse Home, Insights, Verse Logs, Resources, Recipe Controls, Members, Design, Setup, Diagnostics (no Analytics, no Moderation: `diversityCatalog.cjs:2607,2610` `moderation:false, stats:false`) | Verse Home, Resources, Recipe Controls, Members, Setup, Diagnostics | You & this Verse, Your resources, People | About this Verse |

Notes: Design for owners is injected by the block whenever `can(SETTINGS_MANAGE)` (`commandPanelBlock.jsx:345-386`), independent of the recipe's `design` capability. Insights and Verse Logs carry `actorCapability: verse.settings.manage` (owner-exclusive) from the compiled contract (`BE\verseArch\templateCompiler\commandPanelContract.cjs:29-30`); Verse Logs is also injected for stored manifests that pre-date it (`FE\commands\commandPanelContract.js:113-129`).

### 2b. Control matrix (cells: shown? · state). `—` = not shown to that tier.

| Control (section › control) | R·O | R·M | R·Me | R·V | C·O | C·M | C·Me | C·V | S·O | S·M | S·Me | S·V |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Launcher / header toggle → panel tier | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW | ✓ SW |
| Verse Home › gauges + Refresh | ✓ PARTIAL | ✓ PARTIAL | — | — | ✓ SW | ✓ SW | — | — | ✓ PARTIAL | ✓ PARTIAL | — | — |
| Verse Home › Quick Access | ✓ MISL | ✓ PARTIAL | — | — | ✓ SW | ✓ SW | — | — | ✓ MISL | ✓ PARTIAL | — | — |
| Verse Home › Comments: members only | ✓ MISL | — | — | — | ✓ MISL | — | — | — | ✓ MISL | — | — | — |
| You & this Verse › Your Verse profile | — | — | ✓ SW | — | — | — | ✓ SW | — | — | — | ✓ SW | — |
| You & this Verse / About › About this Verse | — | — | ✓ PARTIAL | ✓ PARTIAL | — | — | ✓ PARTIAL | ✓ PARTIAL | — | — | ✓ PARTIAL | ✓ PARTIAL |
| You & this Verse › Your access | — | — | ✓ MISL | — | — | — | ✓ SW | — | — | — | ✓ MISL | — |
| You & this Verse › Report this Verse | — | — | ✓ BROKEN | — | — | — | ✓ BROKEN | — | — | — | — (absent) | — |
| You & this Verse › Leave this Verse | — | — (UNREACH) | ✓ SW | — | — | — (UNREACH) | ✓ SW | — | — | — (UNREACH) | ✓ SW | — |
| Your resources (member) | — | — | ✓ NO-OP | — | — | — | ✓ NEEDS-SERVER | — | — | — | ✓ NO-OP | — |
| People (member roster; actions → logic-b) | — | — | ✓ SW | — | — | — | ✓ SW | — | — | — | ✓ SW | — |
| Insights › window, cards, history | ✓ PARTIAL | — (server allows) | — | — | ✓ SW | — (server allows) | — | — | ✓ PARTIAL | — (server allows) | — | — |
| Verse Logs › list | ✓ MISL | — | — | — | ✓ MISL | — | — | — | ✓ MISL | — | — | — |
| Analytics › totals, breakdown | ✓ PARTIAL | ✓ PARTIAL | — | — | ✓ SW | ✓ SW | — | — | — | — | — | — |
| Diagnostics › health, history, commands run | ✓ PARTIAL | ✓ PARTIAL | — | — | ✓ SW | ✓ SW | — | — | ✓ SW | ✓ SW | — | — |
| Diagnostics › Audit history surface | — | — | — | — | ✓ SW | ✓ disabled (owner-only) | — | — | — | — | — | — |
| Add-ons (Analytics: interpretation; Moderation: moderation pipeline) view | ✓ SW | ✓ SW | — | — | ✓ SW | ✓ SW | — | — | — UNREACH | — UNREACH | — | — |
| Add-ons attach / pause / resume / detach | ✓ SW | — (view only) | — | — | ✓ SW | — (view only) | — | — | — UNREACH | — | — | — |
| Setup › checklist + Open | ✓ SW | ✓ MISL | — | — | ✓ SW | ✓ MISL | — | — | ✓ SW | ✓ MISL | — | — |
| Setup › Open setup checklist / Continue setup (N) | ✓ NO-OP/MISL | — | — | — | ✓ SW (CH row works) / MISL count | — | — | — | ✓ NO-OP/MISL | — | — | — |
| Setup › Pins | ✓ NO-OP | ✓ NO-OP | — | — | ✓ SW | ✓ SW | — | — | ✓ NO-OP | ✓ NO-OP | — | — |
| Setup › Invites | ✓ MISL | ✓ MISL | — | — | ✓ SW | ✓ SW | — | — | ✓ MISL | ✓ MISL | — | — |
| Search / terminal (typed commands, rows) | ✓ WORKS | ✓ WORKS | — | — | ✓ WORKS | ✓ WORKS | — | — | ✓ WORKS | ✓ WORKS | — | — |
| Terminal `@member` | ✓ UNREACH | ✓ UNREACH | — | — | ✓ SW | ✓ SW | — | — | ✓ UNREACH | ✓ UNREACH | — | — |
| Terminal `#channel` | ✓ UNREACH | ✓ UNREACH | — | — | ✓ SW | ✓ SW | — | — | ✓ UNREACH | ✓ UNREACH | — | — |
| Search › Open command help | ✓ NO-OP | ✓ NO-OP | — | — | ✓ NO-OP | ✓ NO-OP | — | — | ✓ NO-OP | ✓ NO-OP | — | — |
| Search › View Verse info | ✓ NEEDS-DEVICE | ✓ ND | — | — | ✓ ND | ✓ ND | — | — | ✓ ND | ✓ ND | — | — |
| Recipe runtime hand-offs (Reader/Showcase rows) | ✓ SW/ND | ✓ SW/ND | — | — | n/a | n/a | — | — | ✓ SW/ND | ✓ SW/ND | — | — |
| Recipe Controls › Archive this Verse | ✓ PARTIAL (L-12) | — | — | — | ✓ PARTIAL | — | — | — | ✓ PARTIAL | — | — | — |
| Exit Verse (index row / header) + dirty-form guard | ✓ PARTIAL | ✓ PARTIAL | ✓ SW | ✓ SW | ✓ PARTIAL | ✓ PARTIAL | ✓ SW | ✓ SW | ✓ PARTIAL | ✓ PARTIAL | ✓ SW | ✓ SW |

Legend: SW = SOURCE-WORKS, MISL = MISLEADING, UNREACH = UNREACHABLE, ND = NEEDS-DEVICE. Members & roles, Moderation queue/forms, Resources library, Design and the per-recipe Recipe Controls rows are logic-b's slice and appear here only as cross-references.

### 2c. Commands each recipe × tier gets (TEST, probe-inventory, verbatim id · group · intent · handler shape)

Owner, Reader (24): `reader:share-archive` nav · READER_RUNTIME_ACTION{share-archive} · runtime-dispatch; `resources:open-library|search|storage-note` (view) and `resources:add|import-pack|add-link|add-text|upload-public-file` (manage) · OPEN_COMMAND_PANEL{resources} · embedded; `reader:add-reference` · READER_RUNTIME_ACTION · runtime-dispatch (re-routed in-panel, `verseNav.jsx:3965`); `reader:new-work`, `reader:feature-work` (CONTENT_PUBLISH), `reader:open-references`, `reader:open-curator`, `reader:edit-profile`, `reader:edit-curator` (SETTINGS_MANAGE) · READER_RUNTIME_ACTION; `reader:report-archive` · OPEN_REPORT_TARGET_SHEET · sheet, **intercepted as surface@moderation**; `reader:stats` · OPEN_COMMAND_PANEL{analytics}; `reader:design` (unbound) or `design:studio` (bound); `runtime:setup-progress`, `reader:view-setup` · OPEN_COMMAND_PANEL{setup}; `verse:info` · OPEN_VERSE_INFO · navigate; `command:help` · OPEN_COMMAND_HELP; `resources:status` (group diagnostics) · OPEN_COMMAND_PANEL{resources}.
Mod, Reader (17): the owner list minus the owner-exclusive rows (publish/feature, identity, design, setup rows). Member, Reader (10): share, resources view ×3 + status, open-references, open-curator, report-archive, verse:info, help. Visitor, Reader (6): share, open-references, open-curator, report-archive, verse:info, help.
Owner, Channel Hub (39): room/channel navigation, `nav:open-rules` (surface@overview), member directory/moderate/report, invite trio (`comms:invite` surface@members, `comms:invite-people` SHARE_VERSE_INVITE, `access:invite-links` surface@members), resources ×8 + status, room/channel create/edit (surface@recipe), `owner:access-requests` (surface@recipe), moderation queue/restricted/report-channel/report-verse (surface@moderation), `stats:channel-activity`, `stats:verse-overview`, `design:customize`+`design:reset` (unbound) or `design:studio`, `runtime:setup-progress`, `setup:open-checklist` (OPEN_OWNER_SETUP), `verse:info`, `command:help`, `diagnostics:recipe`, `audit:history` (surface@diagnostics). Mod (31): no room/channel editing, no design, no setup rows; `diagnostics:recipe` and `audit:history` **disabled with an empty reason** (`channelHubCommands.js:446-480`: `enabled: isOwner` while the capability is held). Member (18), Visitor (12): navigation, composer focus, request-access, view-members, report-channel/verse, and `stats:*` disabled "Owners and mods only." (rows without `requiredCapability` survive the block filter).
Owner, Showcase (20): `showcase:share-wall`, resources ×8 + status, `showcase:add-material`, `showcase:new-work`, `showcase:edit-statement`, `showcase:open-works|open-sets|open-materials`, `runtime:setup-progress`, `showcase:view-setup`, `verse:info`, `command:help`, (+`design:studio` when bound — there is no legacy Showcase design row). Mod (16), Member (10), Visitor (6) as for Reader. **No Showcase row reports the Verse.**
Every intent above is in `PANEL_HANDLERS` (`FE\commands\commandHandlerRegistry.js:106-160`); none is UNREGISTERED (probe column `shape=`). Backend test `verseB6CommandPanelOps.test.mjs` M1 (every Channel Hub intent has a router case; every Showcase action has a host case) passes.

---

## 3. Records

### 3.1 How the panel decides what to show (shared)

#### LG-ALL-TIER-01 — Actor and tier resolution; launcher versus panel (Stage 1 L-17)
- **Control:** the panel's tier (`operator` / `member` / `visitor`) and the launcher/header toggle that opens it. All recipes, all tiers.
- **Client path:** panel actor `FE\blocks\features\commandPanelBlock.jsx:228-238` → `resolveVerseActor({ viewerUserId: verseRuntime.userId, ownerUserId, membership: userSubAccount.membership, role: currentUserRole, customRoles: rawPayload.verse.governance.roles })` → `resolvePanelTier` (`FE\commands\verseAuthority.js:859-865`: visitor unless insider; operator if it holds any capability outside the member bundle). Launcher `FE\blocks\features\selfVerseCommandLauncher.jsx:82-85` reads `verseActor` from context, built at `FE\verseNav.jsx:1191-1197` from `subAccnt.user_id ?? subAccnt.userId`, `verse.owner_user_id`, `subAccnt.membership`, `currentUserRole` (= `subAccnt.membership.role`, `:1175`), `verse.governance.roles`. `verseRuntime.userId` is the same `subAccnt.user_id ?? subAccnt.userId` (`verseNav.jsx:5828-5834`), `ownerUserId = verse.owner_user_id` (`:5821`), and `verse` is `rawPayload.verse` (`:939`). Analytics, Diagnostics, Services and Members read the same context `verseActor`.
- **Server path:** each route resolves its own actor from `verses.owner_user_id` + `fetchActiveMembership` through the byte-identical server copy `BE\verseArch\authority\verseAuthority.js` (e.g. `BE\verseArch\operationalTelemetry\operationalTelemetryRoutes.js:44-57`, `BE\verseArch\moderationRoutes.js:49-69`).
- **Effect / receipt:** none (read).
- **Role filtering:** the tier is derived from capabilities, so it cannot disagree with row gating. The phone header toggles (`ReaderPhoneLayout.jsx:149`, `ShowcasePhoneFrame.jsx:59`, `ChannelHubPhone.jsx`) only emit `OPEN_COMMAND_PANEL`.
- **Tests:** `BE\tests\verseAuthorityParity.mjs` PASS, `verseAuthorityContract.mjs` PASS, `verseAuthorityMatrix.mjs` PASS, `commandPanelPhase6.contract.mjs` 39/39 PASS (with the Windows import shim, §6).
- **State:** SOURCE-WORKS (+TEST for the authority module). **L-17: FIXED** — Stage 1 cited `selfVerseCommandLauncher.jsx:81-84` vs `commandPanelBlock.jsx:211-221` reading different user ids; today every input traces to `subAccnt.user_id ?? subAccnt.userId`.
- **Fix owner:** none.

#### LG-ALL-TIER-02 — The panel removes insider-denied rows instead of dimming them (two rules for one thing)
- **Control:** every command row, all recipes, insider tiers (mod, member).
- **Client path:** `getVerseCommands` → `filterByRole` (`FE\commands\commandNormalize.js:104-127`) keeps an insider-denied row **disabled with a reason**; the block then filters again (`commandPanelBlock.jsx:292-294`) and **drops** every row whose `requiredCapability` the actor lacks. Rows with no `requiredCapability` survive, so the result is mixed: Channel Hub `stats:channel-activity` / `stats:verse-overview` stay for members and visitors as disabled "Owners and mods only." (`channelHubCommands.js:362-394`), and for a mod `diagnostics:recipe` / `audit:history` stay **disabled with an empty reason** because the provider sets `enabled: isOwner` while the mod holds `verse.diagnostics.view` (`channelHubCommands.js:446-480`; TEST probe: `DIS:` with blank reason).
- **Effect:** visible only through search (operators) or a declared surface. Diagnostics › Audit history for a Channel Hub mod renders "You cannot use this control." (`commandPanelControlSurface.jsx:731-760`) — true (`BE\verseArch\moderationRoutes.js:362` refuses non-owners) but it contradicts the capability descriptor, which says `verse.diagnostics.view` covers "auditService … canonical owner or active mod" (`verseAuthority.js:181-189`).
- **State:** PARTIAL. **Fix owner:** Track A (one rule; give the audit rows `requiredRole: owner` + a reason) and server/doc (descriptor text).

#### LG-ALL-SECT-01 — Section resolution from the compiled manifest
- **Control:** the section index (phone) / tab strip (desktop). All recipes, all tiers.
- **Client path:** operators: `resolveCommandPanelSections` (`FE\commands\commandPanelContract.js:138-153`: `status === available`, `audience: insiders`, `actorCapability`, then embedded or "a command supplies a group"), plus native Design (`commandPanelBlock.jsx:352-386`). Audience tiers: fixed `MEMBER_PANEL_SECTIONS` / `VISITOR_PANEL_SECTIONS` (`commandPanelContract.js:34-54`), never the manifest.
- **Server path:** `buildSections` (`BE\verseArch\templateCompiler\commandPanelContract.cjs:977-998`) from each recipe's `commandPanelCapabilities` (Channel Hub `diversityCatalog.cjs:1322`, Reader `:2329`, Showcase `:2601`); a section targeted by a declared surface becomes `embedded`.
- **Effect:** §2a. Findings: (a) **Showcase has no Analytics and no Moderation** section for anyone (`stats:false`, `moderation:false`), which removes the only two hosts of the add-on services (LG-ALL-SVC-01); (b) **mods get Setup** (no `actorCapability`) although every Setup datum is owner-only on the server (LG-ALL-SETUP-01); (c) mods get Recipe Controls where the Reader/Showcase controls name owner-only commands the block has already removed, so they render "Declared command is unavailable in this manifest." (`FE\blocks\features\commandPanelOperationalSections.jsx:6-13`) — wrong cause (role, not manifest); cross-ref logic-b; (d) Insights is owner-only in the client while the server lets mods read the same analytics scope (`operationalTelemetryRoutes.js:121-124`) — harmless, mods have Verse Home and Analytics.
- **Tests:** `commandPanelOperationsIsolation.mjs`, `commandPanelOperationsContract.mjs`, `commandPanelFreeze.contract.mjs` PASS (the `test:command-panel-phase2` prebuild gate); TEST probe-inventory (§2a).
- **State:** WORKS for the resolution (TEST); PARTIAL for what it yields (a–c). **Fix owner:** Track A (owner-only or read-only Setup for mods; role-aware Recipe Controls copy); owner decision on Showcase hosts (SVC-01).

### 3.2 Audience pages (member "You & this Verse", "Your resources", "People"; visitor "About this Verse")

#### LG-ALL-AUD-03 — Member › "Report this Verse" (Stage 1 L-2)
- **Control:** You & this Verse › Membership controls › Report this Verse. Shown to Reader and Channel Hub members; absent for Showcase members (no provider emits a Verse report row — TEST probe).
- **Client path:** `FE\blocks\features\commandPanelAudienceSections.jsx:230-235` picks the first enabled row with `intent === OPEN_REPORT_TARGET_SHEET && payload.target_type === "verse"` (Reader `reader:report-archive`, `readerCommands.js:217-228`; Channel Hub `moderation:report-verse`, `channelHubCommands.js:172-186`) → `onRunCommand` = the block's `runCommand` → `embeddedSurfaceByCommandId.get(command.id)` (`commandPanelBlock.jsx:447-459`, built from **every** declared control regardless of tier) finds a surface in section `moderation` (Reader `diversityCatalog.cjs:2359`, Channel Hub `:1692-1699`) → `applyEmbeddedNavigation({ initialSection: "moderation" })` → member sections are `overview, resources, members` → `effectiveActiveSection` falls back to `overview` (`:388-397`) → `settle(completed({ message: "The requested control is ready." }), { keepOpen: true })` (`:703-710`). The `OPEN_REPORT_TARGET_SHEET` arm (`verseNav.jsx:4192`) is never reached.
- **Server path:** never called (if reached: `POST /verses/:id/moderation/reports` → `createReport`, canonical owner or active membership — logic-b).
- **Effect:** nothing; the member stays on "You & this Verse".
- **Receipt:** terminal receipt, state `completed`, "The requested control is ready." — **false**: no control appears and nothing is filed.
- **TEST (probe-l2.mjs, replays the block's decision steps on the real compiled contract):**
  `reader | tier member | report row: reader:report-archive | intercepted to section: moderation | member sections: overview,resources,members | panel lands on: overview | receipt: "The requested control is ready." (completed)`
  `channel_hub | tier member | report row: moderation:report-verse | intercepted to section: moderation | … | panel lands on: overview | …`
  `showcase_wall | tier member | report row: (none)`
- **State:** BROKEN + MISLEADING (Reader, Channel Hub); UNREACHABLE (Showcase — the server would accept a member's Verse report). **L-2: STILL OPEN** — Stage 1 recorded it as "fixed in the presentation slice"; the interception path is unchanged.
- **Fix owner:** Track A (render the declared report form inside the audience page, or refuse the embedded interception when the destination is not visible to the tier and report `unavailable`); owner decision for Showcase.
- **NEEDS-DEVICE:** A16, account 30 in MyArchive (member): Verse menu › You & this Verse › Report this Verse → expect no form and a "completed / The requested control is ready." receipt.

#### LG-ALL-AUD-04 — Member › "Leave this Verse"
- **Control:** You & this Verse › Leave this Verse. Members of all three recipes. Owners: hidden (correct: server 403 `VERSE_OWNER_CANNOT_LEAVE`). **Mods and custom-role operators: hidden everywhere** — the action exists only in the audience home (`commandPanelAudienceSections.jsx:267-304`, rendered only when `panelTier !== operator`, `commandPanelBlock.jsx:437,1024`).
- **Client path:** `leave()` `commandPanelAudienceSections.jsx:237-260` → requires `actor.hasStanding` → `confirmDestructive(VERSE_LEAVE)` (copy `FE\commands\commandConfirmation.js:207-210`) → `POST /rora/main/verses/leave { verseKey, verseId, reason: "left_from_command_panel" }` → receipt, then `onExitVerse` after 250 ms.
- **Server path:** `BE\roraArch\mainController.js:1505` → `verseHubService.leaveVerse` (`BE\roraArch\services\verseHubService.js:783-…`): 403 owner, 404 not a member, 400 already deactivated, `deactivateSelfVerseIdentity` (membership + subaccount as one unit), then removes the Verse from default / favourite / pinned settings.
- **Effect:** membership and subaccount deactivated; Exit to `/main/verses`.
- **Receipt:** success "You left {name}. Returning to your Verses…" (true once the POST resolved); cancel "No change made."; failure = the server's `message` (true).
- **State:** SOURCE-WORKS for members (write path unproved: needs a disposable-db or device run); **UNREACHABLE for mods / custom-role operators** (server allows). **Fix owner:** Track A (offer Leave to every non-owner insider).
- **NEEDS-SERVER:** the retention window `deactivateSelfVerseIdentity` + the deletion worker apply to a left self-Verse subaccount — is it the 30 days the note and the confirmation promise?

#### LG-ALL-AUD-01 — Member › "Your Verse profile" card
- **Client path:** `commandPanelAudienceSections.jsx:126-168` reads `userSubAccount.profiledata` (name, username, pfp, bio) and `membership.joined_at`; MEMBERSHIP is the literal "Active", PROFILE the literal "This Verse only" (`:159-163`). No request.
- **State:** SOURCE-WORKS (read; "Active" is true by construction because the member tier requires standing). No edit path here. UX is for the UI/UX investigators.

#### LG-ALL-AUD-02 — Member › "Your access" card
- **Client path:** `commandPanelAudienceSections.jsx:170-205` lists `resolveActorCapabilities(actor)` with each descriptor `label` (`verseAuthority.js:90-291`).
- **Truth:** a Reader or Showcase member is told they may **"Post in Verse chat"** (`verse.chat.write` is in the built-in member bundle, `verseAuthority.js:410-415`) although neither recipe has chat (`chat:false`, `diversityCatalog.cjs:2343,2615`); "Read Verse resources" is listed while that member's resource page is permanently empty (AUD-05). For Channel Hub the four labels are true.
- **State:** MISLEADING (Reader, Showcase); SOURCE-WORKS (Channel Hub). **Fix owner:** Track A (filter by the recipe's declared capabilities) or owner decision to drop the card.

#### LG-ALL-AUD-07 — "About this Verse" card (member and visitor) (Stage 1 L-15)
- **Client path:** `verseFacts` `commandPanelAudienceSections.jsx:53-72`: description = first of `verse.description`, `verse.builder_config.description`, `recipe.summary`, `recipe.description`; RUN BY = the owner's row in `rawPayload.verse.members` (hidden when the payload has no members); ACCESS = `verse.visibility`; PEOPLE = `verse.member_count`. No request.
- **What the recipes edit:** Reader "Edit archive identity" writes `builder_config.reader.{displayName, description}` (`FE\blocks\features\reader\useReaderRuntime.js:953-968`); Showcase "Edit wall statement" edits `builder_config.tagline` (`FE\blocks\features\showcase\ShowcaseHost.jsx:506`), projected as `ui.subtitle` (`BE\verseArch\recipes\showcaseRuntimeService.js:405-417`). The card reads neither.
- **State:** PARTIAL. **L-15: STILL OPEN** (CHANGED: Reader moved from `tagline` to `builder_config.reader.description`; Showcase uses `tagline`; the card still reads `description`). "Run by" for a visitor depends on the payload carrying members (HYP).
- **NEEDS-SERVER:** read-only `select verse_id, builder_config->>'description' as d, builder_config->'reader'->>'description' as rd, builder_config->>'tagline' as tl from verses where verse_id in (<MY LIBLARY>, <BroadR>, <MyArchive>, 195, 306, 215, 214, <Another Lay>, <MY HANGOUT SPOT>);` and: does `/verses/enter/:slug` return `verse.description` and `verse.members` to a non-member visitor?
- **Fix owner:** Track A (read the recipe's own description through one helper) + server if the payload lacks it.

#### LG-ALL-AUD-05 — Member › "Your resources"
- **Client path:** `CommandPanelResourcesSection` with `mineOnly` (`commandPanelBlock.jsx:1061-1068`) → `GET /verses/:id/resources` (`commandPanelResourcesSection.jsx:235-262`) → client filter to rows created by the viewer (`:296-304`); empty copy "You haven't added any resources here yet." (`:1060-1080`).
- **Server path:** Resource Core list (active membership); `canCreate: context.isManager` (`BE\verseArch\resources\verseResourceService.js:1270`) — members cannot create through Resource Core.
- **Effect:** in Reader and Showcase no member path creates a resource the member owns, so the page is **always empty** and it hides the shared References / Materials the member may read. Channel Hub members may own rows via chat attachments (HYP; Resources is logic-b's).
- **State:** NO-OP (Reader, Showcase); NEEDS-SERVER (Channel Hub). **Fix owner:** owner decision (show the Verse's shared shelf to members, or drop the page where members cannot add).
- **NEEDS-SERVER:** `select ri.recipe_key, count(*) from verse_resources r join verses v on v.verse_id = r.verse_id join verse_recipe_instances ri on ri.verse_id = v.verse_id and ri.status = 'active' where r.status = 'active' and r.created_by_user_id is distinct from v.owner_user_id group by 1;` — do non-owner rows exist in Reader/Showcase Verses, and from which path?

#### LG-ALL-AUD-06 — Member › "People"
- **Client path:** `CommandPanelMembersSection` → `GET /verses/:id/members` (no `include_historical` for non-owners, `commandPanelMembersSection.jsx:233-255`); also `GET /verses/:id/roles` for every viewer (`:257-283`).
- **Server path:** members route, canonical owner or active membership (`verse.members.view`, granted by standing).
- **State:** SOURCE-WORKS (read). Actions (Report member, member tools) and whether `GET /roles` answers non-owners are logic-b's.

### 3.3 Verse Home, Insights, Verse Logs, Analytics, Diagnostics (operators)

#### LG-ALL-HOME-01 — Verse Home › gauges + Refresh (Stage 1 L-11, part 1)
- **Control:** Verse Home "How your Verse is doing right now" cards + Refresh. Owner and mod, all three recipes (Showcase included: Verse Home reads the analytics scope even though Showcase has no Analytics section).
- **Client path:** `CommandPanelOverviewSection` (`FE\blocks\features\commandPanelInsightsSection.jsx:154-216`) → `useOperationalTelemetry({ scope: "analytics", window: "7d" })` (`FE\commands\useOperationalTelemetry.js:14-54`) → `GET /verses/:id/operational-telemetry?scope=analytics&window=7d` (`FE\commands\operationalTelemetry.js:35-73`); cards = every current `entity.*` row + `platform.members.active`, `moderation.reports.actionable`, `platform.access_requests.pending`, `platform.activity.last_at` (`:22-27`, `:163-171`); `not_applicable` rows are hidden (`commandPanelMetricGrid.js:1-5`).
- **Server path:** `BE\verseArch\operationalTelemetry\operationalTelemetryRoutes.js:112-145` → `resolveAccess` (owner or active member, then `can(ANALYTICS_VIEW)` = owner or mod) → `resolveScope` (active recipe instance, else 409) → `operationalTelemetryService.read` (`operationalTelemetryService.js:963-…`) → `refreshCurrentMetrics` → `readCanonicalMetricSnapshots` (`operationalMetricSources.js:583-623`): recipe entity reader (`:573-581`; Reader/Showcase = `rora_posts.metadata`, Channel Hub = rooms/channels/messages) + `readPlatformMetrics` (`:223-…`) over `verse_memberships`, `rora_posts`, `verse_chat_rooms`, `verse_chat_messages`, `verse_channel_pins`, `verse_channel_access_requests`, `verse_moderation_reports`; rollups persisted and re-read.
- **Effect / truth:** the platform readers run for **every** recipe and return `ok`, so Channel-Hub-only concepts are real zeros in Reader and Showcase. TEST (probe-telemetry.mjs, fake db): Reader and Showcase both get `platform.rooms.active ok 0`, `platform.pins.total ok 0`, `platform.access_requests.total ok 0`, `platform.access_requests.pending ok 0` (none `not_applicable`). Verse Home therefore shows **"Join requests waiting 0"** on every Reader and Showcase home, and Showcase shows **"Reports needing you"** although Showcase has no Moderation section to act on a report. Reader works now exclude archived works (`reader(postRows)` `:362-369` filters `!item.archivedAt`; probe: 2 works, 1 archived → `entity.works.count ok 1`) — the Stage 1 over-count is **fixed**.
- **Receipt:** read-only; load / error / "Not switched on here" states come from the envelopes (`commandPanelTelemetry.jsx:191-244`) — truthful.
- **Tests:** `commandPanelOperationalTelemetry.test.mjs` 17/17 PASS, `analyticsCoordinatesContract.mjs` 43/43 PASS, `commandPanelPhase4.contract.mjs` first 15 checks PASS then aborts on an unrelated Resources source assertion (§6).
- **State:** PARTIAL for Reader and Showcase (zeros for things that do not exist there), SOURCE-WORKS for Channel Hub. **L-11: STILL OPEN** for the Channel-only metrics; **FIXED** for the archived-works over-count.
- **Fix owner:** server (emit `not_applicable` for platform metrics outside a recipe's declared families — the vocabulary already has `isDeclaredCountableEntity`; add the same for platform keys) or Track A (filter the four overview keys by recipe).
- **NEEDS-SERVER:** `select * from verse_operational_rollups where verse_id in (195, 214, 215, 306) and bucket_kind = 'current' and metric_key like 'platform.%';` (table `OPERATIONAL_ROLLUPS_TABLE`, `operationalTelemetryModel.js:4`) — confirms what real Showcase homes display.

#### LG-ALL-HOME-02 — Verse Home › Quick Access
- **Control:** up to five buttons under the gauges. Owner and mod, all recipes.
- **Client path:** `QuickActions` (`commandPanelInsightsSection.jsx:113-149`): the first **enabled** row of each group in sort order, skipping `stats`, `diagnostics`, `support`, `navigation`, max 5 → `runCommand`.
- **Effect (derived from the TEST probe's sorted lists):** Reader owner → "Open resource library", "Publish a new work", **"Report this archive"** (an owner reporting their own Verse), "Customize design" / "Open Design Studio", and **"Continue setup (N remaining)"** with the inverted count (SETUP-02) whenever any step was ever clicked. Showcase owner → resource library, "Add a new work", Design Studio (bound only), the setup row, "View Verse info" (LG-ALL-TERM-04). Channel Hub owner → member directory, resource library, "Create room", "Open moderation queue", design.
- **Receipt:** each row's own (see TERM-02).
- **State:** MISLEADING (Reader, Showcase owners); SOURCE-WORKS (Channel Hub). **Fix owner:** Track A (a declared, per-recipe quick list instead of "first row per group").

#### LG-ALL-HOME-03 — Verse Home › "Comments: members only" (owner)
- **Control:** the checkbox `VerseCommentsSetting` rendered under Verse Home for `actor.role === "owner"` (`commandPanelBlock.jsx:1023`). All three recipes.
- **Client path:** `FE\main\engagement\VerseOwnerControls.jsx:15-65` → `GET /rora/main/verses/:id/engagement-settings` on mount, on window focus and on `rora:verse-settings-updated`; toggle → `PATCH` same path `{ commentsMembersOnly }`.
- **Server path:** `BE\roraArch\mainController.js:1418-1419` (rate limit 20/min) → `verseEngagementService.updateEngagementSettings` (`BE\roraArch\services\verseEngagementService.js:571-608`): `ownedSettingsCard` (owner only) → upsert `verse_engagement_settings.comments_members_only`; 503 if the table is missing.
- **Effect:** who may comment on the Verse's profile post in Main ("one setting per Verse", shared with the profile post sheet, `:563-569`). Nothing on the page says it is about Main, not the Verse's own discussions (Reader discussions / Showcase discussion sheet / Channel Hub chat are not governed by it — HYP from the field's only reader, `:322`).
- **Receipt:** success toast "Saved" (true); **failure toast "Could not confirm the update. Your text is kept."** for every failure, including definite refusals (400/403/429) — wrong for a checkbox ("text") and wrong for a refusal ("could not confirm"); the same pattern as the server's S2-CF-02. The re-read restores the true value.
- **State:** MISLEADING (failure receipt; scope unexplained) — the write path itself is SOURCE-WORKS. **Fix owner:** Track A (copy; distinguish refusals) + owner decision (whether a Main-post setting belongs on Verse Home).
- **NEEDS-SERVER:** `select count(*) from verse_engagement_settings;` and does the table exist live (else every read is 503 and the checkbox stays disabled)?

#### LG-ALL-INS-01 — Insights (owner)
- **Control:** Insights › window picker, "now" cards by family, "Over time" history. Owner only (`actorCapability: verse.settings.manage`; second gate `commandPanelBlock.jsx:486`).
- **Client path:** `CommandPanelInsightsSection` (`commandPanelInsightsSection.jsx:398-450`) → same endpoint, `scope=analytics`, window 24h/7d/30d/all.
- **Server path:** as HOME-01. Mods are allowed by the server (`ANALYTICS_VIEW`) and hidden by the client.
- **Effect / truth:** every current row is rendered by family, so Reader/Showcase owners also see "Rooms open 0", "Pinned items 0", "Requests to join a channel 0", "Join requests waiting 0" (TEST probe-telemetry) and both "Posts" (`platform.posts.total` = every `rora_posts` row of the Verse, archived included — probe: 3) beside "Works" (probe: 1): two different numbers for the same idea. The window changes only which history buckets are listed; gauges stay current (stated on Analytics, not here).
- **State:** PARTIAL (Reader, Showcase); SOURCE-WORKS (Channel Hub). **Fix owner:** as HOME-01; drop or relabel `platform.posts.*` for recipes whose posts are works.

#### LG-ALL-LOG-01 — Verse Logs (owner) (Stage 1 L-13)
- **Control:** Verse Logs list (25 newest). Owner only.
- **Client path:** `CommandPanelVerseLogsSection` (`commandPanelInsightsSection.jsx:337-396`) → `GET /verses/:id/admin/audit?limit=25`; heading **"What you and your moderators have done"** (`:363`), note "Recorded control audit entries for this Verse. Runtime errors, ordinary member activity, and events that were not written to this audit stream are not included."; tag = last segment of `action_type` (`:381`), text = `summary`.
- **Server path:** `BE\verseArch\verseController.js:337` → `verseService.getVerseOwnerAudit` (`verseService.js:18992-19011`, `requireVerseOwner`) → `listOwnerAuditEvents` (`BE\verseArch\controlPlane\ownerAuditService.js:206-243`) over `verse_owner_audit_events`.
- **What the stream holds:** writers are config patch (`verseService.js:18895`, summary "Owner config patch — config:[…]" `:18962`), roles/governance (`verseRolesRoutes.js:208`), lifecycle archive/restore (`verseLifecycleService.js:292,323`), **member joined** (`verseService.js:19499`, `inboxService.js:1813,1957`) and the retired-recipe policies. **No moderation action (mute/kick/ban/report resolution) writes here** — those go to `verse_audit_events` (Diagnostics › Audit history, Channel Hub, owner only).
- **Receipt:** read states truthful; the heading is not: it claims moderators' actions and shows members joining.
- **State:** MISLEADING. **L-13: STILL OPEN** (CHANGED: the heading moved from "owner log" wording to "What you and your moderators have done", and a scope note was added; the scope mismatch remains, in a new direction). Summaries are developer strings ("Owner config patch — config:[reader]").
- **Fix owner:** Track A (heading/copy, readable summaries from `action_type`) or server (merge the two audit streams for the owner's log).
- **NEEDS-SERVER:** `select action_type, count(*) from verse_owner_audit_events where verse_id in (<BroadR>, 195, 306, <Another Lay>) group by 1;` — what an owner's log actually contains; and whether the Config Core route (`submitOwnerConfigMutation`, used when `VITE_VARIANT_CONFIG_CORE_ROUTES` is on) records an owner audit row at all (Reader identity saves go through it when enabled, `useReaderRuntime.js:965-967`).

#### LG-R/C-ANA-01 — Analytics (owner, mod; Reader and Channel Hub only)
- **Control:** Analytics › window picker, "Verse totals", "Broken down by channel" (Channel Hub only), add-ons hosted for `analytics` (interpretation service). Showcase: no section.
- **Client path:** `CommandPanelAnalyticsSection` (`FE\blocks\features\commandPanelTelemetrySections.jsx:49-176`), gated client-side by `can(verseActor, ANALYTICS_VIEW)` (`:52`); Channel Hub "View channel activity" opens `ChannelActivityPage` instead (`commandPanelBlock.jsx:1048-1050`, logic-b/Channel pages).
- **Server path:** as HOME-01; breakdown from `metricDimensions` (Channel Hub only, `diversityCatalog.cjs:1917`).
- **Effect / truth:** same Channel-only zeros as INS-01 for Reader. The note "Values below are current gauges. The history window scopes retained-history presence; it does not turn gauges into window totals." (`:100`) is accurate but developer-worded.
- **Tests:** `analyticsCoordinatesContract.mjs` 43/43 PASS; `interpretationLayerContract.mjs` 35/36 (one scheduler-timer check fails, §6).
- **State:** SOURCE-WORKS (Channel Hub); PARTIAL (Reader: zeros). **Fix owner:** as HOME-01.

#### LG-ALL-DIAG-01 — Diagnostics (owner, mod) (Stage 1 L-11, part 2)
- **Control:** Diagnostics › window picker, health verdict, current checks, automatic check-ins, conditions monitored, check history, "Commands you've run". All three recipes (Channel Hub also gets the Audit history surface, TIER-02).
- **Client path:** `CommandPanelDiagnosticsSection` (`commandPanelTelemetrySections.jsx:183-220`), gated by `can(verseActor, DIAGNOSTICS_VIEW)` → `scope=diagnostics` → `HealthDiagnostics` (`commandPanelDiagnostics.jsx:705-…`).
- **Server path:** same route, `DIAGNOSTICS_VIEW`; rows from the request observer `BE\verseArch\operationalTelemetry\operationalTelemetryObserver.js` (mounted for every `/verses/*` request, `verseController.js:145`) and the probe/coverage readers; health signals declared per recipe (Reader `publication-writes`, `archive-reads`, `reference-dependencies`; Showcase `publication-writes`, `gallery-reads`, `media-dependencies`; Channel Hub `message-writes`, `channel-reads`, `realtime-dependencies`).
- **Effect / truth:** an observation needs both `isRecipeRuntimePath` (`operationalTelemetryObserver.js:139`, markers `operationalTelemetryVocabulary.js:283-293`) and `isRecipeHealthPath`. A Reader **new work** is created through `POST /verses/aesthetic/posts/create` (`useReaderRuntime.js:615`), which contains no `/reader` marker. TEST (probe-telemetry.mjs): `reader /verses/aesthetic/posts/create runtimePath= false writeHealthPath= true`; `reader /verses/12/reader/works/5 runtimePath= true writeHealthPath= true`; `showcase_wall /verses/12/showcase/works runtimePath= true`. So Reader edits/feature/archive/restore count as publication writes, **first publications never do**, and the `aesthetic/posts/(create|update)` pattern in the Reader write list (`:305-309`) is dead. Showcase creates through `/showcase/works` and is observed.
- **Tests:** `commandPanelPhase7.contract.mjs` 8/8, `healthProbes.contract.mjs` 44/44, `healthExtension.contract.mjs` 39/39 PASS.
- **State:** SOURCE-WORKS (Channel Hub, Showcase); PARTIAL (Reader: publication health blind to new works). **L-11 sub-item "Reader publishing never recorded": STILL OPEN** (narrowed to creation).
- **Fix owner:** server (add `/aesthetic/posts/create` with a Reader `meta` to the Reader runtime markers, or route Reader creation through `/reader/works`).
- **NEEDS-SERVER:** `select * from verse_operational_events where verse_id = <BroadR> order by 1 desc limit 200;` (table `OPERATIONAL_EVENTS_TABLE`, `operationalTelemetryModel.js:3`) — confirm that no `publication-writes` health event follows a known first publication.

### 3.4 Setup (Stage 1 L-1)

#### LG-ALL-SETUP-01 — Setup › "Getting set up" checklist and each step's Open
- **Control:** Setup section. Shown to owners and mods (no `actorCapability`), all three recipes.
- **Client path:** `CommandPanelSetupSection` (`FE\blocks\features\commandPanelOperationalSections.jsx:172-283`): tasks = `rawPayload.verse.firstRunTasks` else `manifest.recipe.firstRunTasks` (`:112-117`), merged with `recipeState.setup_progress` rows by key (`:179-182`); done = `setup_progress.done` only for Reader (`usesObservedSetupCompletion`, `FE\commands\providers\recipeProviderRegistry.js:70-73`), union with `setup_tasks` click records for the others (`:156-166`); `done: null` renders "Not checked" (`:217-224`); the step's command is the **declared `commandId` first**, then the intent (`commandForSetupTask`, `:119-141`); Open is disabled when that command is.
- **Server path:** `GET /verses/:id/recipeState` (`BE\verseArch\verseService.js:21075-…`): `setup_tasks` owner-only (`:21249-21252`, rows `{task_key, completed_at}`); `setup_progress` owner-only (`:21296-21313`): Reader → `readerSetupProgress` (`BE\verseArch\recipes\readerRuntimeService.js:412-424`, commandIds `READER_SETUP_TASK_COMMANDS` `:272-279`), Showcase → `showcaseSetupProgress` (`showcaseRuntimeService.js:822-855`, commandIds `:783-791`), Channel Hub → `deriveChannelHubSetupProgress`.
- **Effect per step:** Reader steps open `reader:edit-profile`, `reader:new-work` (×2), `reader:add-reference` (in-panel Resources create, `verseNav.jsx:3965-3970`), `reader:feature-work`, `reader:share-archive` — all `READER_RUNTIME_ACTION`, handled by the mounted Reader (`FE\blocks\features\reader\useReaderRuntime.js:1416-1432`). Showcase steps open `showcase:edit-statement`, `new-work`, `open-works` (for "Add work details" and "Feature one work" this lands on the grid, not on the editor or the feature control), `add-material`, `new-work` (for "Create a series"), `share-wall` — `SHOWCASE_RUNTIME_ACTION`, acknowledged by the wall or reported "The wall isn't open…" (`verseNav.jsx:3988-4012`). Channel Hub steps open declared surfaces in the panel (`owner:create-channel`, `owner:edit-channel`, `comms:invite`…).
- **Receipt:** a runtime hand-off closes the panel and toasts "{label} is open." (TERM-02); an unmounted runtime reports `unavailable` with a true message.
- **Tests:** `channelHubSetupChecklist.contract.mjs` PASS; `verseB6CommandPanelOps.test.mjs` (M1: every Showcase panel action has a host case) PASS.
- **Findings:** (a) **mods see the owner's checklist with every step "To do"** — both data sources are owner-only, so a mod's list is never true; Open appears only on steps whose command a mod may run (Reader/Showcase "Add first reference"/"Add a material"); (b) the panel's step **labels come from the stored `firstRunTasks`**, not the server's corrected copy (`READER_SETUP_TASK_COPY`, `readerRuntimeService.js:283-…`), so an older Reader can still read "Choose topics"; (c) Showcase "Add work details" / "Feature one work" land one tap short.
- **State:** SOURCE-WORKS for owners (write paths are the recipes' own, NEEDS-DEVICE to prove the land); MISLEADING for mods. **L-1: CHANGED — mostly fixed** (Stage 1: intents with no handler, never Done, disagreeing lists; now commandIds resolve, `setup_progress` exists for Reader and Showcase from the same derivation the surfaces show).
- **Fix owner:** Track A (owner-only Setup, or a read-only "set up by the owner" state for mods; take labels from `setup_progress` when present) + server (send the current label with each progress row).
- **NEEDS-SERVER:** `select verse_id, jsonb_path_query_array(compiled_payload, '$.manifest.recipe.firstRunTasks[*].label') from verses where verse_id in (<MY LIBLARY>, <BroadR>, <MyArchive>, 195, 214, 215, 306);` — which stored labels live Verses carry; and the `setup_progress` each returns for its owner.
- **NEEDS-DEVICE:** BroadR (account 30 owns it): Command Panel › Setup › Open on "Add archive description" → the panel closes and the archive identity editor is open in the Reader; Back returns to the archive, not to a half-closed panel.

#### LG-ALL-SETUP-02 — Setup › "Open setup checklist" and "Continue setup (N remaining)" rows (also in Quick Access and search)
- **Control:** the `setup`-group rows listed under the checklist (`commandPanelOperationalSections.jsx:254-256`). Owner, all recipes.
- **Client path:** Reader `reader:view-setup` (`readerCommands.js:128-144`) and Showcase `showcase:view-setup` (`showcaseCommands.js:141-157`) are `OPEN_COMMAND_PANEL { initialSection: "setup" }` → from inside the panel the arm calls `onPanelNavigate` and returns `accepted({ message: "The requested panel section is ready." })` (`verseNav.jsx:3605-3611`) — **the section the owner is already on**. `runtime:setup-progress` (`FE\commands\providers\runtimeCommands.js:50-70`) is the same intent, labelled `Continue setup (${pendingSetup} remaining)` with `pendingSetup = setup_tasks.filter(t => !t.completed && !t.done).length` (`:52`) — but `setup_tasks` rows are `{ task_key, completed_at }` written **only when a step is completed** (`BE\verseArch\verseModel.js:4852-4859`), so every row counts as "remaining": **N = the number of steps already done**, and a Verse with nothing done shows no row. Channel Hub's own row `setup:open-checklist` is `OPEN_OWNER_SETUP` (`channelHubCommands.js:335-347`): it closes the panel, fires `rora:owner-setup:reveal`, and verifies `[data-role="owner-setup-checklist"]` in the DOM (`verseNav.jsx:3637-3675`), which `ChannelHubSetupChecklist` renders beside the phone root (`SwitchboardRuntime.jsx:628`).
- **TEST (probe-inventory, two completed rows in the fixture `setup_tasks`):** Reader, Showcase and Channel Hub owners all receive `runtime:setup-progress` → label "Continue setup (2 remaining)".
- **Receipt:** "The requested panel section is ready." while nothing changes — false as an outcome.
- **State:** NO-OP + MISLEADING (Reader, Showcase rows; the count everywhere); SOURCE-WORKS (Channel Hub `setup:open-checklist`, NEEDS-DEVICE for the reveal on a phone).
- **Fix owner:** Track A (count from the checklist the Setup section already computes; drop the self-referencing rows or make them open the recipe's own checklist like Channel Hub).

#### LG-ALL-SETUP-03 — Setup › "Pins" and "Invites" blocks
- **Client path:** Pins = `recipeState.pins` (`commandPanelOperationalSections.jsx:203,259-269`); Invites = the first enabled row whose id/intent/label contains "invite" (`:196-202,271-280`).
- **Server path:** pins read `verse_channel_pins` for every Verse (`verseService.js:21253-21281`); invites are not read here.
- **Effect:** Reader and Showcase have no pins and no invite row (their `communication:false` removes every `comms:*` row, `commandNormalize.js:139-148`), so they show "Nothing is pinned here yet." forever and **"Invitations cannot be managed here, and the invite list is unavailable."** — the second clause reads like an outage. The server would mint an invite for any Verse to its owner or a mod (`verse.access.manage`, `verseAuthority.js:212-220`): server-allows-but-UI-hides. Channel Hub: pins list (read-only) and the invite row (→ Members invite form) work.
- **State:** NO-OP (Pins, Reader/Showcase); MISLEADING (Invites copy, Reader/Showcase); SOURCE-WORKS (Channel Hub). Stage 1 proposed hiding both for Reader — not done.
- **Fix owner:** Track A (hide per recipe) + owner decision (do Reader/Showcase owners get invites?).

### 3.5 Add-on services (Stage 1 L-14)

#### LG-ALL-SVC-01 — Add-ons: view, Attach, Pause, Resume, Detach
- **Control:** "Add-ons" block inside Analytics (interpretation service, `panelSection: analytics`, `BE\verseArch\interpretationService\interpretationServiceDeclaration.js:189`) and Moderation (moderation pipeline, `moderationServiceDeclaration.js:92`). View: owner + mod (`SERVICES_VIEW`); manage: owner (`SERVICES_MANAGE`, owner-exclusive). Reader and Channel Hub only — **Showcase has neither host section**.
- **Client path:** `CommandPanelServicesForSection` (`FE\blocks\features\commandPanelServices.jsx:402-414`) → `GET /verses/:id/services` (`FE\commands\serviceBindings.js` `readVerseServices`) → per service `AttachedService` / "Available to switch on"; actions → `confirmDestructive` (attach = consent, pause/detach = destructive, resume none) (`:210-251`) → `POST /verses/:id/services/:serviceKey/{attach|pause|resume|detach}` (`changeVerseServiceBinding`) → outcome state → `await reload()`.
- **Server path:** `BE\verseArch\serviceOutlet\serviceOutletRoutes.js:118-190` (`withActor(SERVICES_VIEW)` for the read, `SERVICES_MANAGE` for writes) → service outlet → `apply_verse_service_binding_lifecycle` (service-role). The available list is the whole registry minus attached, **for every recipe** (`serviceOutletService.js:696-720`).
- **Effect:** a standing per-class read is granted / paused / revoked; results appear in the same block.
- **Receipt:** success "{label} is now {state}." (from the returned binding — true); decline "No change made to {label}."; failure "{label}: {server message}" **plus the raw trace id in brackets** (`:347-356`). During the reload the whole block is replaced by "Loading attached services…" (`:288-295`), so the outcome disappears while loading and comes back when the read returns (the hook state survives because `useServiceLifecycle` lives in the same component). It stays hidden if the reload fails (the error state replaces the block) or if, after a detach, the service is in neither list and the block returns `null` (`:322`).
- **Tests:** `serviceBindingContract.mjs` 34/34 PASS; `confirmationBoundary.contract.mjs` PASS (every `confirmDestructive` call awaited); no test asserts `service-lifecycle-outcome` after a reload (searched the repo).
- **State:** SOURCE-WORKS (Reader, Channel Hub; write path unproved — `serviceBindingOutletPgProof.mjs` not run, §7); **UNREACHABLE (Showcase)**. **L-14: CHANGED (narrowed)** — the code at `:285-295` is unchanged since August; the outcome is hidden only during the reload and permanently only on a failed reload or an empty block.
- **Fix owner:** Track A (keep the outcome outside the loading swap; drop the trace id from user copy); owner decision (where Showcase add-ons live — e.g. Diagnostics or a Verse Home row).

### 3.6 Command search and terminal (Stage 1 L-7)

#### LG-ALL-TERM-01 — Search field: which typed commands run
- **Control:** "Search commands" (phone) / "Search or run… @members #channels" (desktop). **Operators only** — member and visitor tiers have no input (`commandPanelBlock.jsx:917-942`).
- **Client path:** typing sets `query` (on phones it also opens the results page, `:928`); rows = `terminalSuggestions` over the actor-filtered `allCommands` (`FE\commands\commandTerminal.js:195-207`); Enter → `runTerminalInput` → `resolveTerminalInput` (`:385-446`): exact id/label, else a unique substring match; several → failed "N commands match …"; none → failed "No command matches … Nothing was run."; disabled → permission refusal with the row's reason; tapping a result passes it as the selected suggestion (`commandPanelBlock.jsx:1150-1153`). Then `runCommand`: embedded-surface interception (`:703-710`), allowlist (`isPanelExecutable`, `:717-730`), confirmation (`:735-747`), `emitIntent` awaited (`:751-765`).
- **What runs:** exactly the rows in §2c for that recipe and tier; a manifest row with an unregistered intent fails visibly ("points at a command this Verse doesn't have").
- **Namespaces:** `@member` needs the `members:open-directory` row, which exists only in Channel Hub — Reader and Showcase declare `communication:false`, and `filterByCapabilities` (`commandNormalize.js:139-148`) drops every `communication` row. `#channel` needs `nav:channel:*` rows (Channel Hub only). TEST (probe-help.mjs): Reader and Showcase `@ada` → "Member lookup is not exposed as a command in this Verse."; `#general` → "No channel command matches …".
- **L-7: CHANGED** — on phones the placeholder is "Search commands" (`:926`) and the footer legend is hidden (`FE\verse-reader-phone.css:159`, scoped to `.rd-command-page`, which `Verse.jsx:599` sets on every phone command page: Reader, Channel Hub, Showcase). On desktop/tablet the placeholder and the footer "… @ member · # channel · Esc close" (`commandPanelBlock.jsx:1204`) still advertise both namespaces in Reader and Showcase, where both are empty.
- **Tests:** `commandPanelPhase8.contract.mjs` 408/408 PASS (parser, completion, suggestions; with the Windows import shim).
- **State:** WORKS for resolution (TEST); UNREACHABLE for `@`/`#` in Reader/Showcase (by design, but advertised on desktop). **Fix owner:** Track A (advertise a namespace only when its row exists).

#### LG-ALL-TERM-02 — What a command reports (receipts)
- **In the panel** (`keepOpen`: failures, cancellations, embedded and direct-API results, `commandTerminal.js:485-495`): `CommandTerminalResult` (`FE\commands\commandTerminalResult.jsx:13-56`) prints `$`, the state word ("completed", "accepted", "failed", "unavailable", "cancelled"), **the raw reason code** in `<code>` (e.g. `permission_denied`, `runtime_not_mounted`), an echo of the typed input, the message, and Clear. Every in-panel section move (e.g. tapping "Open resource library" in results) prints "$ accepted — The requested panel section is ready." (`verseNav.jsx:3605-3611`).
- **Leaving the panel** (sheet, navigate, client-state, runtime-dispatch): `reportCommandResult(…, { announceHandoff: true })` (`FE\commands\commandResultReporter.jsx:69-133`) toasts the message, or the fallback (`commandTerminal.js:448-467`) because most arms return `message: null`: "Publish a new work is open.", "Edit archive identity is open.", "View Verse info completed." Failures after a close are `toast.error`, auto-dismissing with Main's 4-second default (comment `:14-16`).
- **Truth:** states are honest — runtime hand-offs are `accepted` only when the mounted runtime registered a handler (`FE\commands\recipeRuntimeActionRegistry.js:38-55`) or acknowledged the window event (`runtimeEventBridge.js`); `OPEN_OWNER_SETUP` verifies the DOM. The copy is not user language (state words, reason codes, "is open." after the thing visibly opened).
- **Telemetry:** every settled result with an id is posted to `/operational-telemetry/command-results` (`FE\commands\operationalTelemetry.js:76-96`; route always 202, `operationalTelemetryRoutes.js:73-110`) → Diagnostics "Commands you've run".
- **Tests:** `commandPanelExecution.contract.mjs` 145/149 — the failures are `attention states do not auto-dismiss` (expects `duration: Infinity`; the reporter now follows the 4-second contract) and three access-request arm checks (logic-b). These look like baseline drift against deliberate later changes, not regressions in this slice (HYP; no baseline list found).
- **State:** PARTIAL (truthful state, developer receipts, redundant hand-off toasts). **Fix owner:** Track A + owner decision (B5 allows toasts for user-action outcomes; is "X is open." an outcome?).

#### LG-ALL-TERM-03 — "Open command help"
- **Client path:** `command:help` (`FE\commands\providers\globalCommands.js:24-35`) → `OPEN_COMMAND_HELP` → `onPanelNavigate({ initialSection: "overview", initialQuery: "help" })` (`verseNav.jsx:3733-3768`).
- **Effect:** a results page for "help". TEST (probe-help.mjs): Reader, Channel Hub and Showcase owners → `help -> command:help` — **the only result is the help row itself**.
- **Receipt:** "Command help is ready in this panel." — there is no help.
- **State:** NO-OP + MISLEADING. **Fix owner:** Track A (remove, or write the help page).

#### LG-ALL-TERM-04 — "View Verse info"
- **Client path:** `verse:info` → `OPEN_VERSE_INFO` (`verseNav.jsx:3769-3780`) → `nav("settings")` when the manifest has a `settings` route (every self-Verse does: `BE\verseArch\templateCompiler\compiler.cjs:1177-1183`, feature `verseSettings`, `:2806-2821`) → `completed` → panel closes → toast "View Verse info completed."
- **Effect:** navigates the Verse to its legacy settings route; on the Stage 2 phone frames (Reader/Channel Hub/Showcase) what renders there is unknown from source (HYP: the legacy `verseSettings` block).
- **State:** NEEDS-DEVICE. **NEEDS-DEVICE:** in BroadR as owner: Command Panel › search "info" › "View Verse info" → what page shows, and does `<` return to the Verse? Repeat in caser (195) as member — members have no search, so for them this row is unreachable from the panel.

### 3.7 Lifecycle (Stage 1 L-12)

#### LG-ALL-LIFE-01 — "Archive this Verse" (owner)
- **Control:** Recipe Controls ("Content and identity" on phones) › Verse lifecycle › Archive Verse. Canonical owner only (`actor.isCanonicalOwner`, `commandPanelAudienceSections.jsx:331`; mounted `commandPanelBlock.jsx:1071-1073`). All recipes.
- **Client path:** `archive()` `commandPanelAudienceSections.jsx:333-355` → `confirmDestructive(VERSE_ARCHIVE)` ("Archive …? It stops resolving and disappears from active lists. Everything is kept, and you can restore it from your Verse settings.", `commandConfirmation.js:203-206`) → `POST /verses/:id/archive`.
- **Server path:** `BE\verseArch\lifecycle\verseLifecycleRoutes.js:101-114` (rate limit 30/min) → `archiveVerse` (`verseLifecycleService.js:275-297`): `loadForLifecycle` refuses non-owners (`:160-162`, 403-class code), predefined and pinned-legacy Verses; already archived → `ok, changed: false`; else `writeStatus` (`:199-…`) → `verses.status = archived`, owner audit `owner.lifecycle.archived`, member notice fan-out (`:230-262`).
- **Effect:** the Verse leaves active lists for everyone; members are notified; the open session is not closed.
- **Receipt:** success "{name} is archived. Everything is kept; use Exit Verse to return." (true); failure = the server's `error` (true). The `archived` flag is component state (`:330`): **leave the page and come back and the button reads "Archive Verse" again**, enabled; pressing it again returns the same success (the server's `changed: false` is ignored). **No Restore in the panel**; Restore exists in Main (`FE\main\verseSettings\hooks\useOwnedVerseLifecycle.js:46-80` → `POST /verses/:id/restore`, `verseLifecycleRoutes.js:116-129`), so the confirmation's promise is backed.
- **Tests:** `verseLifecycleAuthority.mjs` 34/34 PASS; `verseLifecycleReadPaths.mjs` 13/14 (the failure is a preview read-path source assertion, not archive authority, §6).
- **State:** PARTIAL. **L-12: STILL OPEN.** **Fix owner:** Track A (read `verse.status` for the button state; offer Restore when archived) — owner decision whether Archive belongs under "Content and identity".
- **NEEDS-DEVICE:** archive a disposable test Verse (not a real one) as its owner, then close and reopen the panel → expect "Archive Verse" enabled again; what does the Verse do to the open session (keeps rendering? next request 404s?).

#### LG-ALL-LIFE-02 — "Exit Verse" and the unsaved-form guard
- **Control:** Exit Verse (phone index row `commandPanelBlock.jsx:997-1000`; desktop header `:943-954`). All tiers, all recipes.
- **Client path:** `exitVerse` → `guardPage` (`:211-216`): an open in-page decision (`CommandPageGuard`, `FE\commands\pages\commandPageGuard.js`) is dismissed first; then **on phones only**, if `editedRef` is set, the consent `PANEL_LEAVE` ("Leave this page? You edited this page. Check that you saved any changes you want to keep before leaving.", `commandConfirmation.js:90-96`) → `EXIT_VERSE` (`verseNav.jsx:2322-2368`: from the panel it skips the re-open branch, clears route state, returns to the deep-link origin or `/main/verses`). The same guard runs on Back to the index and on the `>_` close.
- **Truth:** `editedRef` is set by any `input` event inside a `form` or `[data-command-id]` outside the search (`:891-893`) and cleared only after leaving (`:214`): after a **successful save** the next Back or Exit still asks; a field changed and changed back still asks; desktop never asks. Editors handed off to the Reader or Design Studio keep their own guards (outside the panel).
- **State:** PARTIAL (SOURCE). **Fix owner:** Track A (dirty = form value ≠ saved value, reset on save; same guard on desktop).

### 3.8 Recipe hand-offs used by this slice (Setup steps, Quick Access, search)

#### LG-R-HAND-01 — Reader runtime rows (`READER_RUNTIME_ACTION`)
- **Rows:** `reader:new-work`, `reader:feature-work` (owner, `CONTENT_PUBLISH`), `reader:edit-profile`, `reader:edit-curator` (owner, `SETTINGS_MANAGE`), `reader:open-references`, `reader:open-curator`, `reader:share-archive` (anyone), `reader:add-reference` (manage; re-routed to the panel's Resources create, `verseNav.jsx:3965-3970`).
- **Path:** arm `verseNav.jsx:3957-3986` → `dispatchRecipeRuntimeAction` (generation-scoped, `recipeRuntimeActionRegistry.js:38-55`) → handlers `useReaderRuntime.js:1416-1432` (compose, archive list, references, identity editor, curator editor, share). Server writes are the Reader's own (`/verses/aesthetic/posts/create`, `/admin/config` or Config Core, `/reader/notes`, `/reader/curator/me` — overlaps server S2-R-FAV, S2-R-NOTES, S2-CF-02).
- **Receipt:** panel closes, toast "{label} is open."; unmounted → `unavailable` "The Reader archive isn't open, so that couldn't run." (true).
- **Reach:** members and visitors hold "Open the Reference Shelf", "Open the Curator page", "Share this archive" but have no search and no row that shows them (§2c) — unreachable from their panel.
- **State:** SOURCE-WORKS; NEEDS-DEVICE (BroadR owner: search "new" › "Publish a new work" → composer open, Back returns to the archive).

#### LG-S-HAND-01 — Showcase runtime rows (`SHOWCASE_RUNTIME_ACTION`)
- **Rows:** `showcase:new-work` (owner), `showcase:edit-statement` (owner), `showcase:add-material` (manage), `showcase:open-works|open-sets|open-materials`, `showcase:share-wall`.
- **Path:** arm `verseNav.jsx:3988-4012` → `dispatchRuntimeWindowAction("rora:showcase-action")` with acknowledgement; host cases in `ShowcaseHost.jsx:466-467` listener.
- **Tests:** `verseB6CommandPanelOps.test.mjs` M1 PASS (every Showcase panel action has a host case).
- **State:** SOURCE-WORKS (+TEST for coverage); NEEDS-DEVICE (Artwork 306 as member: only open/share rows exist and members have no search — unreachable; as owner of a test wall: "Add a new work" lands in the composer).

---

## 4. Cross-cutting patterns

1. **Tier-blind interception.** `embeddedSurfaceByCommandId` (`commandPanelBlock.jsx:447-459`) maps every declared surface to its section for every tier, and the panel's section fallback (`:388-397`) silently replaces an unreachable destination with the tier's first section, then reports success. This is the whole of L-2 (AUD-03) and it is latent for any other member-visible row whose surface sits in an operator-only rendering path (e.g. Channel Hub `comms:request-access` is declared in `members`, but declared surfaces render only for operators, `:468-471`). One rule fixes the class: if the destination is not visible to this tier, return `unavailable`, never `completed`.
2. **Channel Hub vocabulary leaking into Reader and Showcase.** Channel-only gauges as real zeros (HOME-01, INS-01, ANA-01), "Post in Verse chat" in Your access (AUD-02), Pins and the Invites outage copy in Setup (SETUP-03), `@members #channels` on desktop (TERM-01). The server already has the pattern to say `not_applicable` for undeclared entities; the platform keys and the client cards do not use it.
3. **Owner data on mod pages.** Setup is shown to mods while every Setup datum is owner-only (SETUP-01); Recipe Controls tells a mod "Declared command is unavailable in this manifest" for owner rows (SECT-01 c); the Channel Hub mod sees an Audit history surface that only says "You cannot use this control." (TIER-02). Either gate the section by capability or give each a true "the owner does this" state.
4. **Self-referencing and circular rows.** "Open setup checklist" and "Continue setup" inside Setup (SETUP-02), "Open command help" (TERM-03), and every in-panel section move printing "The requested panel section is ready." — the panel reports navigation as an outcome.
5. **Showcase has fewer hosts than the server offers.** No Analytics and no Moderation section → no add-ons (SVC-01), no Verse report for members (AUD-03), no queue for the "Reports needing you" gauge it still shows (HOME-01). An owner decision, not a bug in any one file.
6. **Honest states, developer receipts.** The result contract is truthful (states are derived from awaited responses or runtime acknowledgements), but receipts print state words, `$`, raw reason codes and trace ids (TERM-02, SVC-01), toast "X is open." after X visibly opened, and use "could not confirm" for definite refusals (HOME-03 — the same pattern as the server's S2-CF-02 for Reader identity).
7. **Durable facts held in component state.** Archive's `archived` flag (LIFE-01) and the dirty flag that never resets after a save (LIFE-02).
8. **Operators lose member actions.** Leave this Verse exists only on the member page, so a mod or custom-role holder cannot leave from the panel (AUD-04).
9. **Contract tests vs today's source.** Several backend contracts cannot run on Windows without a shim (bare `C:\…` dynamic imports), and several assert things deliberately changed since (support row, 4-second toasts, Resources wording). There is no recorded baseline list to compare against (§6).

---

## 5. NEEDS-SERVER and NEEDS-DEVICE

### NEEDS-SERVER (read-only questions for the server agent)
1. **Active recipe instance per Verse** (every telemetry read 409s without one, which Verse Home / Insights / Analytics / Diagnostics show as "no active recipe"): `select verse_id, recipe_key, archetype_key, status from verse_recipe_instances where verse_id in (<MY LIBLARY>, <BroadR>, <MyArchive>, 195, 214, 215, 306, <Another Lay>, <MY HANGOUT SPOT>);`
2. **What Showcase/Reader homes display** (HOME-01): `select * from verse_operational_rollups where verse_id in (195, 214, 215, 306, <BroadR>) and bucket_kind = 'current' and metric_key like 'platform.%';`
3. **Reader first publications in health telemetry** (DIAG-01): `select * from verse_operational_events where verse_id = <BroadR> order by 1 desc limit 200;` — is any `publication-writes` health event present after a known create?
4. **About this Verse description and payload** (AUD-07): `select verse_id, builder_config->>'description' d, builder_config->'reader'->>'description' rd, builder_config->>'tagline' tl from verses where verse_id in (…same list…);` and does `/verses/enter/:slug` return `verse.description` and `verse.members` to a non-member visitor?
5. **Member-owned resources in Reader/Showcase** (AUD-05): `select ri.recipe_key, count(*) from verse_resources r join verses v on v.verse_id = r.verse_id join verse_recipe_instances ri on ri.verse_id = v.verse_id and ri.status = 'active' where r.status = 'active' and r.created_by_user_id is distinct from v.owner_user_id group by 1;`
6. **Owner log contents** (LOG-01): `select verse_id, action_type, count(*) from verse_owner_audit_events where verse_id in (<BroadR>, 195, 306, <Another Lay>) group by 1, 2;` and: when `VITE_VARIANT_CONFIG_CORE_ROUTES` is on, does a Config Core mutation write a `verse_owner_audit_events` row (Reader identity saves would otherwise vanish from Verse Logs)? Is that flag on in the R build?
7. **Stored setup labels and progress** (SETUP-01): `select verse_id, jsonb_path_query_array(compiled_payload, '$.manifest.recipe.firstRunTasks[*].label') from verses where verse_id in (<MY LIBLARY>, <BroadR>, <MyArchive>, 195, 214, 215, 306);` plus the `setup_progress` each returns to its owner.
8. **Comments setting table** (HOME-03): does `verse_engagement_settings` exist live; `select count(*) from verse_engagement_settings;`
9. **Leave retention window** (AUD-04): what retention `deactivateSelfVerseIdentity` + the deletion worker apply to a left self-Verse subaccount — is it the 30 days the panel promises? (Overlaps the server's S2-DEL-01/-02 if those are retention items.)
10. **Services offered per Verse** (SVC-01): `GET /verses/195/services` as the owner — confirm `available` lists both services for a Showcase (source says the whole registry is offered to every recipe, `serviceOutletService.js:696-720`).

### NEEDS-DEVICE (A16; the lead holds the phone)
1. AUD-03: MyArchive as member (account 30) › Verse menu › You & this Verse › Report this Verse → no form, a "completed — The requested control is ready." receipt.
2. SETUP-01: BroadR as owner › Setup › Open on "Add archive description" → panel closes onto the identity editor; Back lands on the archive.
3. SETUP-02: Another Lay / MY HANGOUT SPOT as owner (if account 30 owns one; otherwise a test Verse) › Setup › "Open setup checklist" → floating checklist revealed (not "There's no setup checklist on this screen").
4. TERM-04: BroadR owner › search "info" › View Verse info → what renders; does `<` return?
5. LIFE-01: on a disposable test Verse only — Archive, close and reopen the panel → button enabled again; behaviour of the open session.
6. R-HAND-01 / S-HAND-01: one hand-off each (Publish a new work; Add a new work) lands in the composer and Back returns to the Verse.
7. LIFE-02: type in a Channel Hub "Create room" field, Save successfully, then Back → expect the (false) "Leave this page?" prompt.

---

## 6. Tests run (logic)

Environment: Windows 11, Node v24.21.0, worktree `C:\rw\verse-s2`; nothing installed or updated. Runner and logs in the scratchpad (`…\scratchpad\logic-a\run-tests.sh`, `run-tests2.sh`, `test-results*.txt`). Two environment shims were needed and live **outside the repo**: dummy `SUPABASE_URL=https://logic-a.invalid` / `SUPABASE_SERVICE_ROLE_KEY` (several modules throw at import without them; the host cannot resolve, so nothing reaches a network), and a Node module hook `…\scratchpad\logic-a\loader\hooks-sync.mjs` passed with `--import` that turns bare `C:\…` dynamic-import paths into `file://` URLs (Windows refuses them: `ERR_UNSUPPORTED_ESM_URL_SCHEME`). Without the shims those suites fail before any assertion; that is environment, not product.

| Suite | Result |
| --- | --- |
| `BE\tests\commandPanelOperationsIsolation.mjs` / `commandPanelOperationsContract.mjs` / `commandPanelFreeze.contract.mjs` (prebuild gate) | PASS / PASS / PASS |
| `commandPanelExecution.contract.mjs` | 145/149 — fails: "APPROVE/DENY no longer share an arm", "H09: Deny survives", "H09: refuses locally" (access-request arms, logic-b), "attention states do not auto-dismiss" (expects `duration: Infinity`; reporter now follows the 4-s contract) — stale vs deliberate change (HYP) |
| `commandPanelOperationalTelemetry.test.mjs` | 17/17 PASS |
| `commandPanelPhase4.contract.mjs` | 15 checks PASS, then aborts on a Resources source assertion (`storedBytes: cleanupComplete ? …` regex no longer matches `verseResourceService.js`) — logic-b area, drift |
| `commandPanelPhase6.contract.mjs` | 39/39 PASS |
| `verseAuthorityParity.mjs` / `verseAuthorityContract.mjs` / `verseAuthorityMatrix.mjs` | PASS / PASS / PASS |
| `commandPanelPhase7.contract.mjs` / `healthProbes.contract.mjs` / `healthExtension.contract.mjs` | 8/8 / 44/44 / 39/39 PASS |
| `commandPanelPhase8.contract.mjs` | 408/408 PASS |
| `confirmationBoundary.contract.mjs` | PASS ("esbuild unavailable; the frontend build is the enforcement" for one parse check) |
| `channelHubSetupChecklist.contract.mjs` | PASS |
| `serviceBindingContract.mjs` | 34/34 PASS |
| `analyticsCoordinatesContract.mjs` | 43/43 PASS |
| `interpretationLayerContract.mjs` | 35/36 — "[scheduler] start is idempotent, arms one boot sweep…" fails (timer/system-setting read against the dummy host; HYP environment) |
| `verseLifecycleAuthority.mjs` | 34/34 PASS |
| `verseLifecycleReadPaths.mjs` | 13/14 — one source assertion on `getVersePreview` no longer matches (MAIN-B5 catalog preview branch) — drift, outside this slice |
| `verseMembershipPayload.contract.mjs` | 52/54 — two orbit-card CSS assertions (hex colour vs token) — drift, outside this slice |
| `npx vitest run tests/verseB6CommandPanelOps.test.mjs` | PASS (in-memory tables) |
| `FE\commands\__tests__\commandRegistry.contract.mjs` | 151/154 — three "support status enabled" checks; the support row was removed on purpose (`channelHubCommands.js:437-443`) — stale test |
| `FE\commands\__tests__\designStudioCommand.contract.mjs`, `channelHubDesignAuthorityTransition.contract.mjs` | PASS, PASS |
| `node --test FE\main\contracts\commandLauncherActivation.test.mjs FE\main\contracts\phoneShellMenu.test.mjs` | PASS |
| `node --test rora-frontend\tests\verse-b6-channel-operations.test.mjs verse-b6-showcase-operations.test.mjs` | PASS |

Probes written for this draft (scratchpad, not repo): `probe-inventory.mjs` (sections and commands per recipe × tier, §2), `probe-l2.mjs` (AUD-03), `probe-telemetry.mjs` (HOME-01, DIAG-01), `probe-help.mjs` (TERM-01, TERM-03).
Not run: `serviceBindingOutletPgProof.mjs`, `analyticsCoordinatesPgProof.mjs` and other pgproofs — `disposablePostgres.mjs` drives Docker, and Docker is not installed on this laptop. Baseline comparison: I found no recorded list of known failures for these suites; the failures above are classified by reading the assertion against the current source.

---

## 7. What I could not cover and why

- **No RENDER evidence.** My prompt names no port and the Playwright MCP server disconnected mid-run; I chose source plus executable probes over a browser run. The two claims that most deserve a render (AUD-03, SETUP-02) are proved by probes that replay the block's own functions on the real compiled contract, and are listed as NEEDS-DEVICE.
- **No write path proved end to end.** Leave, Archive, add-on lifecycle, the comments toggle and the Setup hand-offs read right (SOURCE-WORKS) but need a disposable database (Docker absent) or the device.
- **No live data** (rules): which Verses have an active recipe instance, real rollups, real setup progress, real audit contents → §5.
- **Out of slice, cross-referenced only:** Members & roles actions, the Moderation queue and forms, the Resources library, Design / Design Studio, Recipe Controls rows (logic-b); desktop/tablet presentation; retired recipes (Hearth, Open Hours, Collection Atlas, Discovery Loop).
- The server's local Stage 2 fixes (`server/verse-b6-s2`, `4cc22448`) are not in this tree; overlaps noted: S2-CF-02 (HOME-03 receipt pattern), S2-R-FAV / S2-R-NOTES (Reader hand-off writes, R-HAND-01), S2-DEL-01/-02 (possibly AUD-04 retention).
- No temporary file was created in the repo; probes, logs and the import shim live in `C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\019b1254-6430-4ad1-b4d3-c3920015b705\scratchpad\logic-a\`.
