# Command Panel investigation, file 2 of 2: the logic and the road to the relay (25 Oct 2026)

**What this is.** This is the logic half of the Command Panel investigation. It covers every setting and command the phone Command Panel exposes in the three recipes, for every tier, traced from the client to the server and its effect. Each one gets a state (works, broken, misleading, unproved), a fix owner, and the facts only the server or the database can supply. File 1 is the UI/UX half; its section 0 gives the project context.

- File 1: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation-ui-ux.md`
- File 2 (this file): `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation-logic.md`
- Investigator drafts: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\`

---

## 0. Context for the plan creator: how the work will run

### 0.1 The people and machines

| Who | Where | Runs on | Does |
|---|---|---|---|
| **The owner** | — | — | Decides. Checks the Android phone (Galaxy A16, account 30) with their own eyes; that is the acceptance for UI. Holds every gate: production grants, Backend live, final acceptance. |
| **The Stage 2 lead** | the laptop (JOSH-LAPTOP) | Claude Code | Wrote this file. The only writer of the client (`rora-frontend/src`) in Stage 2. It does Android UI in realtime with the owner (Track A) and coordinates the relay (Track B). It also publishes Android rounds to the relay as the `android` role. |
| **The server** | rora-Server | Claude Code | Backend logic (`backend-logic/`), contracts, tests and migrations (written and proven, applied only at release under the owner's grant). It owns the command freeze. Its context file is `docs/batch6/agent-context/server.md` on its branch. |
| **The iMac** | Mortons-iMac | Codex | iPhone adaptation of each Android round: it builds the iOS composition, installs in place on the iPhone (account 28) and checks the round's delta. It fixes native iOS code and reports client problems back as findings. It resets to a fresh session hourly; its context file is `docs/batch6/agent-context/imac.md`. |

### 0.2 The relay

- **Board:** `C:\Users\Joshua\rora-relay-board`; CLI `node C:\Users\Joshua\rora-relay-board\src\cli.js`. The lead acts as the restricted `coordinator` identity for:
  - approving or deferring dispatches, with notes of at most 1450 characters (`C:\Users\Joshua\rora-coordinator\tools\approve.js`);
  - directives (each 5–1000 characters);
  - the pinboard;
  - fresh sessions.
- **The owner only:** pause/resume, retries, blocker resolution, registering manifests, gates. Agents never use the admin token.
- **Batch `VERSE-B6S2`, revision 1** (base R `9a2ca7cc`):
  - Manifest: `C:\Users\Joshua\rora-coordinator\b6s2\manifests\build.js` → `VERSE-B6S2.json`.
  - Brief: `C:\Users\Joshua\rora-coordinator\b6s2\docs\brief-stage2.md`.
  - Roles:
    - `server`;
    - `imac`;
    - `android`, which is the laptop. It is **publish-only and has no tasks**: it may post `source-ready`, `changes-required` and `informational`.
- **Sources:**
  - `client-round` and `client-candidate` from android;
  - `server-source` and `server-progress` from the server;
  - `ios-source` and `ios-progress` from the iMac.
- **Tasks and their triggers:**

  | Task | Trigger | Purpose |
  |---|---|---|
  | `server-start` | the owner's `brief` | start the server's work |
  | `server-continue` | its own `server-progress` | continue unfinished work |
  | `server-continue-after-source` | its own `server-source` | continue after a source |
  | `server-contract-request` | android `changes-required` satisfying `contract-request`, bound to the latest `server-source` | freeze deltas and contract asks |
  | `server-review-ios` | an iMac `ios-source` | review native changes |
  | `imac-start` | the owner's `brief` | start the iMac's work |
  | `imac-adapt-round` | android `client-round` | adapt each Android round to the iPhone |
  | `imac-continue`, `imac-continue-after-source` | its own handoffs | continue |
  | release tasks | as in Stage 1 | the end of Stage 2 |

  `max_cycles` is about 30 on continue-type tasks; `max_turns_per_role` is 60. Used so far: the server 1 turn; the iMac 6, five of them an idle self-loop on 23 Oct.
- **A contract request** must name the latest server-source commit as its source, or the gate ignores it (`gates.js` `bind_to`).
- **Never `admin start-batch`.** It would replace the custom manifest with a generic workflow. A changed task graph means building a manifest revision and having the owner register it.
- **Dispatch policy:**
  - **Defer is the default for minor inputs**: small progress units, informational notes, reviews of unchanged code, no-change republishes. Approve at real checkpoints.
  - **Cycles are for moderate-to-major increments only**: batch small items, never request cycles.
  - **`blocked` only when the owner must act.**
  - **Delta checks only**: re-check only what changed.
  - **Every approval carries a handover note**, because the server may start fresh on any dispatch.
- **Idle rule (directive #109):** a continue with no new input publishes one informational and stops. This guards against the self-loop seen on 23 Oct.

### 0.3 State of the relay right now (25 Oct)

- **The board is globally paused by the owner.** The relay is waiting for the Command Panel phase.
- **Blocker #72:** the server's SSH key expired, so it cannot fetch or push. Owner action 1, in `C:\Users\Joshua\rora-coordinator\b6s2\owner-actions.md`: one `ssh-add` on rora-Server, then an owner `admin retry` of `server-mvkftxyk-24fz3`, which only pushes and republishes.
  - Behind it sits the server's **first Stage 2 audit turn**, committed locally on `server/verse-b6-s2` (work `4cc22448`, context `3dd4e7cb`).
  - That turn audited B6-2.05 Reader (20 rows) and B6-2.08 shared (22 rows), in `docs/reports/verse-batch6/stage2/cp-settings-audit.md`.
  - It fixed S2-R-FAV, S2-R-NOTES and C6-S2-POS (the L13 position-only API, server side).
  - It raised client findings S2-CF-01..03.
  - Its tests: 17/17 new; backend 2501/2507, with the same 6 inherited failures; freeze 9603.
- **Blocker #73:** the iMac's no-handoff, from its idle loop.
- **The Android branch `android/verse-b6-s2` is not pushed.** Ten realtime rounds (R1–R10, file 1 §0.2) wait for a push and a `client-round` to the iMac.
  - Push rule: no push from a branch without the Vercel deploy guard; one coherent guarded handoff. The memory note: `coordinator-push-hold`.
  - The iPhone has not taken in any Stage 2 change yet.
- **Directive #86 / brief §3: no production SQL or database access through the relay.** Live-catalog facts become owner-run checks or go into the release proposal.
- **Directive #96:** database changes that implement the owner's intent are pre-approved, but applied only at release, under the owner's written grant, in a direct session.
- **Extremely sensitive migrations stop and ask first:** `DROP`, row rewrites, auth/RLS/grants on existing tables, deletion or audit semantics.

### 0.4 What happens after this investigation (owner, 25 Oct)

1. **The owner has an external plan created from these two files.**
2. **The lead refines and adapts the plan to the relay.** That likely means a manifest revision (rev 2, registered by the owner), because the `android` role has no tasks today. The owner wants "logic work and UI/UX work via the relay since it will be a long running task". Two ways to run the Android UI work:
   - keep Android UI realtime with the owner and use the relay for the server and the iMac; or
   - give the laptop's `android` role implementing tasks, triggered by server contracts and iMac findings.

   The plan should pick one. The owner's eyes stay the acceptance for Android UI either way.
3. **The first relay turns gather the missing information.** Every NEEDS-SERVER item below goes to the server first:
   - its unpushed audit (blocker #72);
   - the facts only the database holds;
   - the withheld server items from the Android rounds (§7).

   Then the lead updates this list (works / broken), and adapts the plan.
   - The owner's words: "if some of these tasks need database work then we defer to the relay and move on until we receive the data because if so then the first few turns of using the relay will be for u to complete to gather missing info, update the list of functioning and broken logic and adapt the plan."
   - **Constraint:** live-database reads are not allowed through the relay (#86). Each NEEDS-SERVER item is therefore tagged:
     - **code**: the server can answer from source, tests or a disposable Postgres;
     - **live-read**: it needs a read-only production query. The owner either grants a read-only exception, or runs it in the server's direct session.
4. **Then the work itself:**
   - the Command Panel logic fixes (server and client);
   - the withheld items;
   - the UI/UX rework of the pages: Android first with the owner, then the iPhone through `client-round`s;
   - and at the end, Stage 2's release (brief §4: client-candidate → reviews → server-assemble → owner grant → deploy-verified → installs → batch-verified).

---

## 1. Summary

**What was traced.** Every setting and command the phone Command Panel exposes in Reader, Channel Hub and Showcase, for owner, moderator, member and visitor. Each was traced:

client control → handler arm → request → server route → authorization → service → tables/RPC → effect on the Verse → what the receipt says.

- **87 logic records:**
  - logic-a: 29 records (tiers and sections, Home, audience pages, telemetry, Setup, add-ons, search, lifecycle);
  - logic-b: 48 records (Members & roles, Moderation, Resources, Design, Content and identity);
  - 7 raised by the UI investigators and by the lead's first A16 pass;
  - 3 more from the **owner-side A16 pass** on the owner's own account (§10).
- **Evidence:** executable probes on the real compiled contract, repository tests, fixture renders, and the A16 as a member (account 30) and as the owner of most test Verses (account 28). Nothing touched the live database, and no write was made on the phone.

**State of each control** (the worst state a user meets on it):

| State | Count | What it means here |
|---|---|---|
| WORKS (proved) | **1** | typed-command resolution (Phase 8 contract 408/408) |
| SOURCE-WORKS | 24 | reads right end to end; **no write was proved against a database** (no Docker on the laptop; no live access by rule) |
| PARTIAL | 17 | works for some recipes or tiers, or loses part of its job |
| MISLEADING | 21 | does something, but the copy or receipt tells the user something false |
| BROKEN | 11 | fails: ten proved by TEST or on the A16, and one from source (deleting a managed image), which was not exercised because it is destructive |
| NO-OP | 4 | runs and nothing happens |
| UNREACHABLE | 7 | exists, but nobody can get to it on a phone (or at all) |
| NEEDS-SERVER / unproved | 2 | answer depends on live data |

The **tier model is sound**:
- the launcher and the panel resolve the same actor (Stage 1 L-17 **fixed**);
- the client's authority module is byte-identical to the server's (the parity test passes, 61,440 paired assertions).

What breaks sits on top of a correct tier. **Five shared mechanisms produce most of the defects** (§2.3), so a handful of client fixes clears dozens of records.

**The defects that matter most:**

| # | Defect | Records |
|---|---|---|
| 1 | **A member's "Report this Verse" opens nothing and says "The requested control is ready."** (Reader and Channel Hub; proved by probe and on the A16). Showcase members have no report row at all. | LG-ALL-AUD-03, Stage 1 L-2 still open |
| 2 | **Reports that nobody can read.** Five entry points write reports, but only Channel Hub has a queue. On a Channel Hub phone the moderator can't remove a reported resource. Reader's automatic-review add-on files findings into a queue Reader can't show. Showcase has no Moderation section, yet tells reporters it went "to the verse moderators". | LG-R-mod-06, LG-S-mod-07, LG-ALL-mod-08, L-6 |
| 3 | **Custom roles can be created but never assigned:** the server's schema still allows only `member|mod` (400, TEST). Renaming a role's id silently strips its holders. The roles editor's checkboxes are invisible (device). | LG-ALL-members-03/04/07, L-8 |
| 4 | **Channel Hub's channel activity always shows "Unavailable".** The page reads `data.metrics`; the server sends `data.summary.metrics`. The test fixture mocks the wrong shape, so CI stays green. **On the A16** (Another Lay, owner): Messages, People posting and Pins all "Unavailable". | LG-C-recipe-03 |
| 5 | **Channel Hub's approve/deny/withdraw access page is unreachable** on current-contract Verses. The reachable queue says "cannot grant access" (false since C6-CH-GRANT), ignores the intent's result and says "Done." even when refused. **On the A16:** Another Lay and MY HANGOUT SPOT carry the current contract, and "Open access requests" lands at the top of a 2,826 px Content and identity page with "› access · The requested control is ready." | LG-C-members-12 |
| 6 | **Held uploads are reported as "Resource created."** and vanish from the list. Every stored file is held under `enforce`; PDFs wait for a person, possibly forever. Narrowing a public file to "Members" leaves its permanent public URL world-readable (privacy). | LG-ALL-res-04/05, L-9 |
| 7 | **Channel-Hub-only metrics appear as real numbers in Reader and Showcase**: "Join requests waiting 0", "Rooms open 1" (on BroadR, a Reader, on the A16). Reader's first publications are never observed by health telemetry. | LG-ALL-HOME-01, INS-01, DIAG-01, L-11 |
| 8 | **Production monitoring looks stalled** (A16, BroadR Diagnostics): "287 expected check-ins were missed", longest gap 1,435 minutes, the archive's checks last answered "709 hours ago". | LG-ALL-DIAG-02, NEEDS-SERVER S3 |
| 9 | **"View Verse info" lands on a legacy page with "No subaccount found for verseType"**, and Back from it leaves the Verse (A16). | LG-ALL-TERM-04 |
| 10 | **Showcase "Add a material" from the panel closes it** (Reader's L-3 fix was not applied to Showcase). **On the A16:** caser closes onto `?sw=materials` with no form. Showcase's statement, works, series, materials and share are search-only. Series and featured have no panel control. | LG-S-res-12, LG-S-recipe-02 |
| 11 | **Moderators get owner pages that lie:** Setup says every step is "To do"; Channel Hub binds a step to `audit:history`; recipe pages print "Declared command is unavailable in this manifest."; mods cannot Leave a Verse from the panel at all. | LG-ALL-SETUP-01, LG-C-SET-02, LG-R-recipe-04, LG-ALL-AUD-04 |
| 12 | **Receipts that don't read the answer.** Definite refusals (400/422) are worded "could not be confirmed" (Reader identity, curator, the comments setting; server finding S2-CF-02). The in-panel receipt follows the user across pages. | LG-R-recipe-02/03, LG-ALL-recipe-05, LG-ALL-RCPT-07 |
| 13 | **Managed images can be deleted from the Resources library.** Found in the owner pass. These are stored as ordinary library rows: a Showcase work's own picture ("Showcase work image", listed in caser's and shower's libraries), a Verse's Design hero image ("Verse hero image", in MY LIBLARY's library) and Channel Hub profile avatars and banners. Any manager — owner, moderator or a custom role with `resources.manage` — can open one and "Remove from library". `deleteResource` checks only the manager role and then purges the bytes, so the work, the Verse hero or a member's profile loses its image. Not exercised: it is destructive. | LG-ALL-res-13 |
| 14 | **Opening Channel Hub's "Content and identity" raises the keyboard** (A16). The catalog marks the Create room and Create channel name fields `autoFocus` (`diversityCatalog.cjs:1399, 1485`), and all four forms render at once (`commandPanelControlSurface.jsx:300`). | LG-C-recipe-05 |
| 15 | **The owner's Verse Logs are mostly system events.** On the A16, in every Channel Hub and Showcase owned: "Recipe drift detected between starter manifest and live state" (10 of 12 rows in Another Lay), "Starter seeded: 3 room(s), 7 channel(s) (rpc)", "RESOURCE_CREATED resource_created", "User 30 joined…". MY LIBLARY, a Reader, shows "Owner config patch — config:[showcase]" and "Recipe recompile applied — live rooms/channels preserved". | LG-ALL-LOG-02, NEEDS-SERVER S26 |

**Fix owners, roughly:**
- **Track A (client):** about two thirds of the records, mostly shared panel code.
- **Server:** about a quarter (schema, projections, telemetry, audit, resources, media admission, catalog flags).
- **Database migrations:** a few, only if the owner wants new capabilities (per-work view metrics, the multi-image send).
- **Owner decisions:** 18 questions (§6.2) that change what gets built.

---

## 2. How the panel decides what to show

### 2.1 Sections per recipe and tier (TEST: the server's capability builder and the client resolvers run on the compiled catalog)

| Recipe | Owner | Moderator | Member | Visitor |
|---|---|---|---|---|
| Reader | Verse Home, Insights, Verse Logs, Resources, Recipe Controls ("Content and identity" on phones), Analytics, Members, Moderation, Design, Setup, Diagnostics | Verse Home, Resources, Recipe Controls, Analytics, Members, Moderation, Setup, Diagnostics | You & this Verse, Your resources, People | About this Verse |
| Channel Hub | the same 11 | the same 8 | the same 3 | the same 1 |
| Showcase | 9: no Analytics, no Moderation (`diversityCatalog.cjs:2607,2610` `moderation:false, stats:false`) | 6 | the same 3 | the same 1 |

- **Design** is injected for owners whenever they hold `verse.settings.manage`, whatever the recipe's `design` flag says.
- **Insights and Verse Logs** are owner-only on the client. The server lets moderators read the same analytics scope.
- **Setup** has no actor capability, so moderators get it although every Setup datum is owner-only on the server.

### 2.2 Commands per recipe and tier (TEST, probe-inventory)

| | Owner | Moderator | Member | Visitor |
|---|---|---|---|---|
| Reader | 24 | 17 | 10 | 6 |
| Channel Hub | 39 | 31 | 18 | 12 |
| Showcase | 20 | 16 | 10 | 6 |

- Every intent has a handler arm. **No Showcase row reports the Verse.**
- **Members and visitors have no search field.** Rows such as "Open the Reference Shelf" and "Share this archive" exist for them but appear nowhere on their pages.
- Lists: `C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\019b1254-6430-4ad1-b4d3-c3920015b705\scratchpad\logic-a\inventory-commands.txt`.

### 2.3 The five mechanisms behind most defects

1. **Declared-surface interception is tier-blind and swallows the command's own destination.** `commandPanelBlock.jsx:447-459, 698-710` maps every declared surface to its section for every tier. Running the command navigates there and reports "The requested control is ready." If the tier cannot see that section, the panel silently falls back to its first page (`:388-397`). The command's own intent never runs.
   - Causes: the member Report (AUD-03), "+ Invite" (uxb-09), the unreachable ChannelAccessPage (C-members-12), Channel Hub "Report this verse".
   - One rule fixes the class: destination not visible to the tier → `unavailable`, never `completed`; a declared surface never pre-empts a command that owns a page.
2. **The phone task-page rule removes real controls.** `commandPanelBlock.jsx:827-830`: on a Channel Hub phone the Moderation page shows only `ModerationReportsPage`. It hides the add-ons block (`:1055`), the report forms and the declared moderation queue with "Resolve & remove / Restore resource" (`:1069`).
3. **Capability-denied commands are removed, but their declared slots stay.** `commandPanelBlock.jsx:279-296` drops them. What is left:
   - the slots print developer copy: "Declared command is unavailable in this manifest." (`commandPanelOperationalSections.jsx:7-12`) and "This control is not available in the current context." (`commandPanelControlSurface.jsx:738-751`);
   - Setup falls back to the first command with the same intent, so a moderator's step opens `audit:history` (`commandPanelOperationalSections.jsx:119-141`);
   - some rows stay disabled with an empty reason (`channelHubCommands.js:446-480`).
4. **Receipts do not read the answer.**
   - The declared `via:'intent'` path always says "Done." (`commandPanelControlSurface.jsx:568-581`).
   - Reader identity and curator saves word every failure "could not be confirmed" (`useReaderRuntime.js:970-988, 1162-1164`).
   - The comments setting says "Your text is kept" for a checkbox (`VerseOwnerControls.jsx:46-49`).
   - Resource upload says "Resource created." for a held file (`commandPanelResourcesSection.jsx:450`).
   - The terminal receipt prints state words and raw reason codes and is kept across pages (`commandPanelBlock.jsx:196, 619, 1013-1019`).
   - The result *contract* is honest. States come from awaited responses and runtime acknowledgements; only the words are wrong.
5. **Recipe-blind platform vocabulary.**
   - The server reads all 13 platform metrics for every recipe, and returns `ok` with real zeros for rooms, pins and channel requests in Reader and Showcase (`operationalMetricSources.js:19-33, 223-283`).
   - The member bundle grants `verse.chat.write`, shown as "Post in Verse chat", in recipes without chat.
   - The `@`/`#` namespaces are advertised on desktop where they are empty.
   - Setup's Pins and Invites appear where they don't exist.

**Also:**
- **Live manifests may predate the contract** (NEEDS-SERVER S1). The repository's Channel Hub fixture has no `runtime.commandPanel` block, and an old manifest gives the old behaviour (ChannelAccessPage reachable, no declared pages). Which panel the owner actually sees in Another Lay and MY HANGOUT SPOT depends on the stored manifest.
- **The server's Stage 2 branch is not in this tree** (`4cc22448`, unpushed: blocker #72). Its fixes S2-R-FAV, S2-R-NOTES and C6-S2-POS and its findings S2-CF-01..03 overlap records below; they are marked.

---

## 3. The ledger: every setting, per recipe and tier

Full records, with client path, server path, effect, receipt, tests and fix owner:
- `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\logic-a.md` (`LG-…` in §3)
- `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\logic-b.md` (§3)

The UI drafts' dependency records are `ux-a.md` §3.10 and `ux-b.md` §3.5.

- **R / C / S** = Reader / Channel Hub / Showcase.
- **Cell** = state for the tiers that see it.
- **—** = not offered.
- **Dev** = confirmed on the A16.
- **Fix owner:** **A** = Track A (client), **Srv** = server, **DB** = migration, **O** = owner decision (§6.2).

### 3.1 Tiers, sections, search, receipts (shared)

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-TIER-01 | Actor and tier; launcher vs panel | SW | SW | SW | — | L-17 fixed; parity test passes |
| LG-ALL-TIER-02 | Denied rows removed vs dimmed | PARTIAL | PARTIAL | PARTIAL | A, Srv (descriptor text) | Channel Hub mod rows disabled with empty reasons; Audit history "You cannot use this control." |
| LG-ALL-SECT-01 | Section resolution | WORKS (resolution) / PARTIAL (yield) | same | same | A, O1 | mods get Setup and Recipe Controls they can't use; Showcase has no host for add-ons |
| LG-ALL-TERM-01 | Search: typed commands run | WORKS | WORKS | WORKS | A | `@`/`#` empty in R/S, still advertised on desktop (L-7 changed) |
| LG-ALL-TERM-02 | Receipts | PARTIAL | PARTIAL | PARTIAL | A, O17 | truthful states, developer words, "X is open." toasts |
| LG-ALL-RCPT-07 | Receipt kept across pages | BROKEN Dev | BROKEN | BROKEN | A | MyArchive: Report receipt still on People |
| LG-ALL-TERM-03 | "Open command help" | NO-OP | NO-OP | NO-OP | A | the only result is the help row itself |
| **LG-ALL-TERM-04** | "View Verse info" | **BROKEN Dev** | (same route) | (same route) | A, Srv | `/verse/broadr/settings` → "No subaccount found for verseType"; Back exits the Verse to `/main/broadr/preview` |
| LG-ALL-SRCH-06 | Command descriptions | MISLEADING copy | same | same | A | engineer copy naming other recipes |

### 3.2 Member and visitor pages

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-AUD-01 | Your Verse profile | SW | SW | SW | A (UI) | "MEMBERSHIP Active", "PROFILE This Verse only" hard-coded |
| LG-ALL-AUD-02 | Your access | MISLEADING Dev | SW | MISLEADING Dev | A | "Post in Verse chat" in recipes without chat |
| **LG-ALL-AUD-03** | Report this Verse (member) | **BROKEN + MISLEADING Dev** | **BROKEN** | UNREACHABLE (no row) | A, O1 | L-2 still open (Stage 1 called it fixed) |
| LG-ALL-AUD-04 | Leave this Verse | SW (members) / UNREACHABLE (mods) | same | same | A, S10 | mods and custom-role holders cannot leave from the panel |
| LG-ALL-AUD-05 | Your resources (member) | NO-OP (always empty) | NEEDS-SERVER S6 | NO-OP | O4 | hides the shared shelf members may read |
| LG-ALL-AUD-06 | People | SW | SW | SW | — | — |
| LG-ALL-AUD-07 | About this Verse | PARTIAL Dev | PARTIAL | PARTIAL Dev | A (+Srv S5) | reads `description`; Reader edits `builder_config.reader.description`, Showcase `tagline` (L-15 still open) |

### 3.3 Verse Home, Insights, Verse Logs, Analytics, Diagnostics

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-HOME-01 | Home gauges + Refresh | PARTIAL Dev | SW | PARTIAL | Srv (`not_applicable` per recipe) or A | "Join requests waiting 0" in R/S; "Reports needing you" in S, which has no queue |
| LG-ALL-HOME-02 | Quick Access | MISLEADING Dev | SW | MISLEADING | A, O | "first row per group": "Report this archive", "Continue setup (N)" |
| LG-ALL-HOME-02b | Home reads analytics without a capability gate | HYP | HYP | HYP | A | a custom-role operator without `analytics.view` would get an error tile (not rendered) |
| LG-C-HOME-03 | Channel Hub Home declared controls | — | BROKEN (presentation) Dev | — | A | the content caption + "Pinned · Open rules / pinned · Nothing pinned in this channel yet." (A16, Another Lay) |
| LG-ALL-HOME-03 / recipe-05 | "Comments: members only" | MISLEADING | MISLEADING | MISLEADING | A, O5, O18 | write path SW; scope is Main's comments on Verse posts, unexplained; failure copy wrong for refusals |
| LG-ALL-INS-01 | Insights | PARTIAL Dev | SW | PARTIAL | Srv / A | Channel-only tiles; "Posts" vs "Works" two numbers for one idea (Dev: 4 / 4; probe: 3 vs 1 with an archived work) |
| LG-ALL-LOG-01 | Verse Logs | MISLEADING | MISLEADING | MISLEADING | A, Srv | "What you and your moderators have done" over a stream with no moderator actions; developer summaries; raw DB error on failure. Dev: BroadR's log is **empty** although its owner edited the archive (S7: Config Core may not write the owner audit) |
| **LG-ALL-LOG-02** | Verse Logs: system events | MISLEADING Dev | MISLEADING Dev | MISLEADING Dev | Srv (S26), A | the owner's log is filled with "Recipe drift detected between starter manifest and live state" (Another Lay 10 of 12 rows; caser, MY HANGOUT SPOT and MyArchive most rows), "Starter seeded … (rpc)", "RESOURCE_CREATED resource_created", "Verse service binding lifecycle transition"; a Reader (MY LIBLARY) shows "config:[showcase]" and "live rooms/channels preserved" |
| LG-R/C-ANA-01 | Analytics | PARTIAL | SW | — | Srv / A | Reader zeros; Channel Hub breakdown OK |
| LG-ALL-DIAG-01 | Diagnostics | PARTIAL | SW | SW | Srv | Reader first publications (`/verses/aesthetic/posts/create`) fail the runtime-path gate: never a publication write (L-11 sub-item) |
| **LG-ALL-DIAG-02** | Production monitoring coverage | **NEEDS-SERVER Dev** | **NEEDS-SERVER Dev** (Another Lay: the same 287/287, "Checked 710 hours ago") | ? | Srv | BroadR: 287/287 check-ins missed in 24 h, longest gap 1,435 min, probes "709 hours ago", 503 scheduled checks missed. Also the copy contradicts itself ("0 of 287" above "287 … were missed") |

### 3.4 Setup, add-ons, lifecycle

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-SETUP-01 | Checklist + Open (owner) | SW Dev (3 of 6 done) | SW | SW | A, Srv | L-1 mostly fixed; labels come from stored `firstRunTasks`, not the server's corrected copy (A16: MyArchive and MY LIBLARY still read "Choose topics", BroadR "Give a work a topic"); Showcase "Add work details" / "Feature one work" land one tap short |
| LG-ALL-SETUP-01m | Setup (moderator) | MISLEADING | MISLEADING | MISLEADING | A | every step "To do" (owner-only data) |
| LG-C-SET-02 | Mod step bound to the wrong command | — | BROKEN (TEST) | (enabled targets) | A | falls back to intent match → `audit:history` |
| LG-ALL-SETUP-02 | "Open setup checklist" / "Continue setup (N remaining)" | NO-OP + MISLEADING Dev | **NO-OP on phones Dev** (the panel closes; the floating checklist exists in the page but is 0×0 in the phone layout) / count wrong | NO-OP + MISLEADING Dev | A | N counts recorded task completions (`setup_tasks` rows, `runtimeCommands.js:52`), not remaining steps. A16: caser "5 remaining" with 2 left, shower "1 remaining" with 2 left |
| LG-ALL-SETUP-03 | Setup › Pins, Invites | NO-OP / MISLEADING Dev | SW | NO-OP / MISLEADING | A, O3 | "Invitations cannot be managed here, and the invite list is unavailable."; the server would mint invites for any Verse |
| LG-ALL-SVC-01 | Add-ons view / attach / pause / resume / detach | SW | SW (desktop) / UNREACHABLE (phone, Moderation) | UNREACHABLE (no host) | A, O1 | L-14 narrowed; trace id in failure copy |
| LG-ALL-LIFE-01 | Archive this Verse | PARTIAL | PARTIAL | PARTIAL | A, O6 | state resets on remount; no Restore in the panel (Restore exists in Main); confirm names the slug (L-12 still open) |
| LG-ALL-LIFE-02 | Exit Verse + unsaved-form guard | PARTIAL | PARTIAL | PARTIAL | A | dirty flag never resets after a save; desktop never asks |
| LG-R-HAND-01 / LG-S-HAND-01 | Reader and Showcase runtime hand-offs | SW | — | SW | A | toast "X is open."; editors return to the Verse, not the panel |

### 3.5 Members & roles

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-members-01 | Roster, search, refresh | SW | SW | SW | Srv, A | no timeout state projected; owner hidden from some members without a word |
| LG-uxb-01 | Custom role on a roster row | PARTIAL | PARTIAL | PARTIAL | A | `custom_role` sent, not shown |
| LG-ALL-members-02 | Member detail | SW | SW | SW | A (UI) | — |
| LG-ALL-members-03 | Roles editor: create / label / capabilities / save | SW (styling broken Dev) | SW | SW | A | no CSS for the editor: checkboxes invisible on the A16; last write wins |
| LG-ALL-members-04 | Roles editor: edit an id | PARTIAL | PARTIAL | PARTIAL | A (lock id) / Srv (rename) | an id edit = delete + create; holders lose the role (L-8) |
| LG-ALL-members-05 | Delete a role | SW | SW | SW | — | — |
| LG-ALL-members-06 | Timeout / End timeout / Kick / Ban / Unban | SW | SW | SW | Srv, O7 | timeout works in all three recipes; a mod can time out or kick another mod (no rank rule); "End timeout" offered when not timed out |
| **LG-ALL-members-07** | Change role → custom role | **BROKEN (TEST)** | **BROKEN** | **BROKEN** | **Srv** | `channelHubMemberModerationSchema.js:28` `z.enum(["member","mod"])` → 400 before the service that supports custom roles |
| LG-ALL-members-08 | Owner note | MISLEADING | MISLEADING | MISLEADING | A, O8 | placeholder promises moderators; notes are owner-only (S2-CF-01) |
| LG-ALL-members-09 | Member history | PARTIAL | PARTIAL | PARTIAL | Srv / A | the last 100 Verse-wide events, filtered client-side (L-8) |
| LG-ALL-members-10 | Report member | MISLEADING | SW | MISLEADING | O1/O2, A | stored, but only Channel Hub can read it; the panel is gone after the sheet; duplicates not said |
| LG-ALL-members-11 | "+ Invite" / invite form | hidden | SW (form) | hidden | A, O3 | Stage 1 dead button fixed (hidden); R/S owners have no invite path at all |
| LG-uxb-09 | "+ Invite" button (Channel Hub) | — | BROKEN (render + Dev) | — | A | prints "$ COMPLETED › Invite members · The requested control is ready."; focus lands on Clear; the page stays at the top |
| LG-C-members-12 | Access requests: queue and ChannelAccessPage | — | MISLEADING + UNREACHABLE Dev | — | A, O9 | the queue's copy contradicts the approve route; "Done." ignores refusals; mods see a queue that holds only their own requests |
| LG-C-members-13 | Channel access request form in Members | — | MISLEADING | — | A, Srv S15 | shown to moderators, not to the members who need it; stale copy |

### 3.6 Moderation

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-mod-01 | Report form in the panel | MISLEADING Dev (owner self-report) | UNREACHABLE on phone | — | O2, A | — |
| LG-C-mod-02 | Reports queue | — | SW / PARTIAL | — | Srv, A | rows don't say what or who was reported |
| LG-C-mod-03 | Report decisions | — | SW | — | — | honest, recoverable |
| LG-C-mod-04 | Restricted channels | — | SW | — | A (UI) | read-only dead end |
| LG-C-mod-05 | Resolve & remove / Restore resource | — | UNREACHABLE on phone | — | A | desktop shows two queues stacked |
| LG-R-mod-06 | Reader report queue | UNREACHABLE | — | — | A, O2 | the route is recipe-neutral; Reader reports are stored, never shown (L-6) |
| LG-S-mod-07 | Showcase queue | — | — | UNREACHABLE + MISLEADING receipt | O1, Srv (catalog), A | — |
| LG-ALL-mod-08 | Automated review add-on | MISLEADING Dev (MY LIBLARY has it attached: "active … never pulled", filing into a queue Reader cannot show) | UNREACHABLE on phone Dev | absent | A, O1/O2 | — |

### 3.7 Resources

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-res-01 | List, search, filters | PARTIAL | PARTIAL | PARTIAL | A | only the newest 50 ever load; search and filters run over those 50 (L-9) |
| LG-ALL-res-02 | Detail, Open file | SW | SW | SW | A (UI: detail opens off-screen) | — |
| LG-ALL-res-03 | Create link / text | SW | SW | SW | — | — |
| LG-ALL-res-04 | Upload file | MISLEADING | MISLEADING | MISLEADING | A, Srv, O11 | held → "Resource created." then missing; PDFs wait for a human (L-9) |
| LG-ALL-res-05 | Edit incl. visibility | MISLEADING / privacy | same | same | **Srv**, A | a public→members change keeps the permanent public URL (L-9) |
| LG-ALL-res-06 | Archive | SW | SW | SW | A | no un-archive |
| LG-ALL-res-07 | Remove from library | MISLEADING (static note) | same | same | A | the server now purges bytes; the static note says they remain |
| LG-ALL-res-08 | Attach / Detach | PARTIAL | PARTIAL | PARTIAL | A | no `rora:resource-changed`, so shelves go stale (L-9) |
| LG-ALL-res-09 | Report a resource | MISLEADING | SW | MISLEADING | O1/O2 | — |
| LG-ALL-res-10 | Starter packs | PARTIAL | PARTIAL | PARTIAL | A, O10 | no shelf refresh; library-only imports other recipes' kits |
| LG-R-res-11 | Reader "Add a reference" | SW | — | — | — | L-3 fixed |
| **LG-S-res-12** | Showcase "Add a material" | — | — | **BROKEN Dev** | A | the panel closes onto `?sw=materials`, no form; Reader's fix not applied |
| **LG-ALL-res-13** | Managed images in the library (Showcase work images, Design hero/background images, Channel Hub profile avatars and banners) | **BROKEN** (hero listed, Dev) | **BROKEN** (avatars, source) | **BROKEN** (work images listed, Dev) | **Srv**, A | listed, editable and deletable by any manager; `deleteResource` (`verseResourceService.js:1515-1530`) checks only `canManageResource` (`verseResourcePermissions.js:102`, role only) and purges the bytes. Not exercised (destructive) |

### 3.8 Design

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-ALL-design-01 | Hero / background image | MISLEADING | MISLEADING | MISLEADING | A, O12, Srv S16 | drawn only on the preview page and Main cards, never inside a Verse (L-10 changed); 202 pending until screening releases |
| LG-ALL-design-02 | Verse search image | SW | SW | SW | Srv S16 | pending on admission |
| LG-ALL-design-03 | Move a live image | UNREACHABLE | UNREACHABLE | UNREACHABLE | Srv (merge C6-S2-POS) → A | L-10 / L13 / S2-CF-03 |
| LG-ALL-design-04 | Open Design Studio | SW Dev | SW Dev | SW Dev | — | Studio intact; every Verse checked on the A16 is Studio-bound (BroadR, MyArchive, MY LIBLARY, Another Lay, caser, anShow, shower) |
| LG-ALL-design-05 | Legacy "Customize design" | SW | SW | — (no legacy) | A (UI) | L-10 local-save claim fixed |
| LG-ALL-design-06 | Reset design | sheet-local | SW (confirmed) | — | — | the sheet's full-mode Reset bypasses confirmation, but no caller opens full mode (latent) |

### 3.9 Content and identity per recipe

| ID | Control | R | C | S | Fix | Note |
|---|---|---|---|---|---|---|
| LG-R-recipe-01 | Publish a new work | SW | — | — | — | work files are held (res-04) |
| LG-R-recipe-02 | Edit archive identity | PARTIAL + MISLEADING | — | — | A (+Srv) | two non-atomic writes (L-16 changed); refusals worded "could not be confirmed" (S2-CF-02) |
| LG-R-recipe-03 | Edit curator profile | PARTIAL + MISLEADING | — | — | A, Srv (S2-R-FAV) | — |
| LG-R-recipe-04 / LG-uxb-11 | Recipe page for a moderator | MISLEADING (dev copy) | MISLEADING | MISLEADING (render) | A | dead "declared/manifest" cards |
| LG-C-recipe-01 | Rooms and channels: create / edit / archive / permissions | — | SW | — | A (UI) | — |
| **LG-C-recipe-03** | Channel activity | — | **BROKEN Dev** | — | A (+ fixture) | `data.metrics` vs `data.summary.metrics`; A16: all three metrics "Unavailable" |
| **LG-C-recipe-05** | Content and identity raises the keyboard on open | — | **BROKEN Dev** | — | Srv (catalog `autoFocus`), A (ignore on a multi-form page) | the focused field is Create room's empty name ("general" placeholder) |
| LG-C-recipe-04 | Invites (Members) | — | SW | — | — | — |
| LG-S-recipe-01 | Add a new work | — | — | SW | — | a claimed-but-ignored action is latent; images held (W-1) |
| LG-S-recipe-02 | Statement, works, series, materials, share; series and featured management | — | — | UNREACHABLE (search-only) / no control | Srv (declare an identity control), A, O13 | — |

---

## 4. Stage 1 ledger re-check (L-1 … L-17)

The Stage 1 iMac study's ledger (`C:\rw\verse-s2\docs\reports\verse-batch6\investigations\imac\command-panel-presentation.md` §4), checked against today's source, renders and the A16:

| ID | Stage 1 defect | Today | Evidence |
|---|---|---|---|
| L-1 | Setup non-functional for Reader | **CHANGED, mostly fixed** for owners. Moderators see a false checklist; "Continue setup (N)" counts done steps; the self-referencing rows are no-ops. | SETUP-01/02, LG-C-SET-02 |
| L-2 | Member "Report this Verse" dead end | **STILL OPEN.** Stage 1 recorded it as fixed in the presentation slice; it is not. Proved by probe and on the A16. | AUD-03 |
| L-3 | "Add a reference" closes the panel | **FIXED** for Reader; **open** for Showcase "Add a material". | res-11, res-12 |
| L-4 | Keyboard handling | **CHANGED.** Short forms (owner note, report) stay above the keyboard. Long inline forms (Resources create, Create room) put Save 20–207 px under it. | ux-b keyboard probes |
| L-5 | Back and dirty guards | **CHANGED.** The phone guard exists (`PANEL_LEAVE`), but the flag never resets after a save; desktop has none. | LIFE-02 |
| L-6 | Reader has a report form but no queue | **STILL OPEN, widened** to Showcase (no section), Reader's automated review, and Channel Hub phones (forms and add-on hidden). | mod-01/06/07/08 |
| L-7 | `@member`/`#channel` advertised but empty | **CHANGED.** Fixed on phones; open on desktop. | TERM-01 |
| L-8 | Members: Invite no-op; custom role 400; roles editor unstyled; id edit; history window | **CHANGED.** Invite **fixed** (hidden). Custom role 400 **still open** (TEST). Unstyled **still open** (invisible checkboxes on the A16). Id edit **still open**. History window **still open**. | members-03/04/07/09/11 |
| L-9 | Resources: held uploads, no shelf refresh, 50 cap, visibility vs bytes, cross-recipe packs | **STILL OPEN**, all five. Delete changed (now purges; the static note is wrong). | res-01/04/05/07/08/10 |
| L-10 | Design: hero/background, position-only, legacy local save, Reset | **CHANGED.** Local save **fixed**; Reset **fixed** for the row. Hero/background are drawn nowhere inside any recipe. Position-only stays **open** until C6-S2-POS lands. | design-01/03/05/06 |
| L-11 | Channel-only metrics in Reader; over-count; Reader publishing unrecorded | **STILL OPEN** for Channel metrics (on the A16: "Join requests waiting", "Rooms open 1"). Archived-works over-count **fixed**. Reader first publications **still unobserved**. | HOME-01, INS-01, DIAG-01 |
| L-12 | Archive state resets; no Restore in the panel | **STILL OPEN** | LIFE-01 |
| L-13 | Owner log heading overstates scope | **STILL OPEN** (the copy changed, the mismatch remains) | LOG-01 |
| L-14 | Add-on outcome hidden by the reload | **CHANGED, narrowed** (visible after the reload, at the block's foot) | SVC-01 |
| L-15 | About description reads the wrong field | **STILL OPEN** (on the A16: no description in MyArchive or caser) | AUD-07 |
| L-16 | Archive identity: two non-atomic writes | **CHANGED.** Partial success is now tracked; refusal copy is still wrong (S2-CF-02). | R-recipe-02 |
| L-17 | Launcher and panel resolve the actor differently | **FIXED** | TIER-01 |

Presentation items from the same study:
- **P-1** (search autofocus): **FIXED** on phones.
- **P-6** (Exit unconfirmed): **CHANGED** (guarded on phones).
- **P-7** (launcher above Reader dialogs): not re-checked.

---

## 5. NEEDS-SERVER: what the relay's first turns must answer

Merged and de-duplicated from all four drafts and the A16 pass. The full SQL for each item is in the draft named in the "From" column.

- **code** = the server can answer from source, tests or a disposable Postgres.
- **live** = it needs a read-only production read. Directive #86 forbids that through the relay, so each live item needs owner decision **O16**.

| ID | Question | Kind | Decides | From |
|---|---|---|---|---|
| S1 | For every live Reader / Channel Hub / Showcase Verse (the nine named in file 1 §0.1 first): the stored manifest's Command Panel `contractVersion`, `sections`, and which `operationalControls` carry `surfaces`. **Partly answered on the A16:** Another Lay and MY HANGOUT SPOT render the declared surfaces, i.e. the current contract. Other live Channel Hubs are still unknown. | live | which Channel Hub panel the owner actually sees; whether ChannelAccessPage or the declared queue is reachable; whether report forms exist | logic-b Q1, ux-a §5.2, ux-b uxb-1 |
| S2 | The active recipe instance per Verse (`verse_recipe_instances`) | live | telemetry 409 "no active recipe" | logic-a 1 |
| S3 | **Production monitoring:** why BroadR's Diagnostics shows 287/287 check-ins missed and probes 709 hours old. Is the platform heartbeat / probe scheduler deployed and running on Railway? Rollups `platform.%` for 195/214/215/306/BroadR. | live + code | Health page truth; L-11 | lead A16 pass; logic-a 2 |
| S4 | Is any `publication-writes` health event recorded after a Reader first publication? | live (code says no) | DIAG-01 fix | logic-a 3 |
| S5 | Description fields of the nine Verses; does `/verses/enter/:slug` return `description` and `members` to a non-member visitor? | live + code | About this Verse | logic-a 4, ux-a 1 |
| S6 | Member-owned resources per recipe; the `viewer` block of `GET /resources` for an active member; can a member import a pack? | live + code | Your resources (O4) | logic-a 5, ux-a 4 |
| S7 | `verse_owner_audit_events` contents per Verse. Does a Config Core mutation write an owner audit row? Is `VITE_VARIANT_CONFIG_CORE_ROUTES` on in R? Are moderator actions ever written there? (BroadR's log is empty on the A16.) | live + code | Activity log | logic-a 6, ux-a 8 |
| S8 | Stored `firstRunTasks` labels; `setup_progress` each owner gets; what an active Channel Hub mod gets | live + code | Setup | logic-a 7, ux-a 3 |
| S9 | Does `verse_engagement_settings` exist live (else the comments checkbox is a 503 and disabled)? | live | Comments setting | logic-a 8 |
| S10 | The retention window `deactivateSelfVerseIdentity` and the deletion worker apply to a left Verse subaccount: is it the promised 30 days? (May overlap S2-DEL-01/-02.) | code | Leave copy | logic-a 9 |
| S11 | `GET /verses/195/services` as owner: are both services offered to a Showcase? | code | Showcase add-ons (O1) | logic-a 10 |
| S12 | Custom roles in use (`verses.governance->roles`, `metadata.custom_role`); does `4cc22448` change `targetRole`? | live + code | members-07 urgency | logic-b Q2, Q10, ux-b uxb-2 |
| S13 | Reports stored in Reader and Showcase Verses by status | live | the size of the unread-reports problem (O1/O2) | logic-b Q3 |
| S14 | Access requests and channel grants by status | live | whether the unreachable approve page matters today | logic-b Q4 |
| S15 | Is the owner notified of a channel access request? | code | request copy | logic-b Q5 |
| S16 | **Held media:** file resources held by state and stage; human-stage holds and whether any review path releases them; design-image admissions since 24 Oct; **why Showcase works 3485/3486/3487 stay withheld** (W-1); is screening releasing in production? | live + code | Resources and Design receipts, W-1, O11 | logic-b Q6, Q7, W-1 |
| S17 | Design Studio bindings. **Answered on the A16** for BroadR, MyArchive, MY LIBLARY, Another Lay, caser, anShow and shower: all bound. Still open for other live Verses, including any unbound Showcase, where the owner would have no look control. | live / code | Design page per recipe | logic-b Q8, ux-b uxb-4 |
| S18 | On `server/verse-b6-s2`, does `GET /channels/:id/analytics` still answer `{ summary: { metrics }, traceId }`? | code | LG-C-recipe-03 | logic-b Q9 |
| S19 | The overlap with the server's unpushed Stage 2 branch (`4cc22448`): S2-R-FAV, S2-R-NOTES, C6-S2-POS, S2-CF-01..03, the `targetRole` schema | code (needs the push) | which fixes are client-only | logic-b Q10 |
| S20 | Does `GET /members` return banned/left members to a moderator? Can `GET /moderation/reports` return the reported person's display name and a safe excerpt? Can the server project `muted_until` for operators? | code | Members "Restricted", Reports cards | ux-b uxb-5, logic-b members-01 |
| S21 | Which join / request-to-join route a non-member visitor inside a Verse can use, per recipe | code | About this Verse action | ux-a 5 |
| S22 | Is any per-work view, appreciation or save count stored for Reader or Showcase works? | code + live | "Top works" / "Most viewed" (may need a migration) | ux-a 6 |
| S23 | After `POST /verses/:id/archive`, what does `GET /verses/enter/:slug` return to the owner? | code | Archive flow | ux-a 7 |
| S24 | Why `/verse/<slug>/settings` (the legacy `verseSettings` block) fails with "No subaccount found for verseType" for a Reader owner | code | LG-ALL-TERM-04 | lead A16 pass |
| S25 | **Managed-image guard:** should Resource Core list, edit or delete rows owned by a managed-image authority (`gallery_showcase.work`, `channel_hub.profile`, Design visuals)? Read-only: how many live library rows belong to those authorities per Verse? Does anything outside `deleteResource` stop a manager purging them? | code + live | LG-ALL-res-13 (destructive) | owner pass |
| S26 | **The recipe drift detector:** what writes "Recipe drift detected between starter manifest and live state" to the owner audit, why it fires repeatedly (10 times in Another Lay since August), and whether the drift is real. Also: why a Reader (MY LIBLARY) has a "config:[showcase]" patch and a recompile that "preserved live rooms/channels". | code + live | LG-ALL-LOG-02; possibly a real manifest problem | owner pass |
| S27 | Why caser's library holds July starter text notes written for a community ("Owner setup checklist … Invite a co-host. Pin a welcome message", "Community guidelines … moderators are here to help"), and whether they satisfy Setup's "Add a material" | code + live | Showcase starter content, Setup truth | owner pass |

**Also for the server** (proofs the laptop could not run: Docker is absent): `serviceBindingOutletPgProof.mjs`, `analyticsCoordinatesPgProof.mjs`, and the other pgproofs; route-level write proofs for Leave, Archive, add-on lifecycle, the comments toggle, member actions, roles PUT and resource create/visibility.

---

## 6. NEEDS-DEVICE and owner decisions

### 6.1 NEEDS-DEVICE

**Done on the A16 (read-only, preservation exact):**
- the member Report this Verse dead end (BROKEN);
- the receipt kept across pages (BROKEN);
- "View Verse info" (BROKEN, and Back exits the Verse);
- the BroadR roles editor's invisible checkboxes (draft cancelled, nothing saved);
- the window picker is Rora's dropdown (fine);
- BroadR Moderation is a self-report form with no queue;
- BroadR is Design Studio-bound;
- production Diagnostics is stalled (S3).

**Done in the owner-side pass** (owner's account 28; read-only; account 28's 0 drafts, 0 actions and journal `64cd6a43…` exact before and after):
- the Channel Hub phone Moderation page is Reports only (D1);
- channel activity is "Unavailable" (D5);
- Showcase "Add a material" closes the panel (D2);
- "+ Invite" prints a receipt;
- "Open access requests" lands on Content and identity;
- Channel Hub's "Open setup checklist" reveals nothing on a phone;
- Content and identity raises the keyboard;
- the report sheet stays above the keyboard;
- full owner panels: Another Lay and caser;
- chosen pages: MY HANGOUT SPOT, anShow, shower, MyArchive, MY LIBLARY (§10).

**Still open:**
- moderator-tier pages on a real Verse (no moderator account on the phone);
- one write check each, only with the owner's OK to create data: upload a small PDF, assign a custom role (D7); deleting a managed image is **not** to be tried on real data, only on a disposable Postgres (S25);
- archive a **disposable** test Verse and reopen the panel (LIFE-01);
- a successful save then Back (the false "Leave this page?", LIFE-02);
- 130 % / 200 % font size;
- every page on the iPhone (iMac).

### 6.2 Owner decisions (they change what gets built)

| ID | Decision | Why it matters |
|---|---|---|
| O1 | Does **Showcase** get Moderation (a reports queue) and/or Analytics? Today `moderation:false`, `stats:false`. | Without it: no member Report, no queue for reports already filed about Showcase work, no add-ons, a "Reports needing you" tile with nowhere to go |
| O2 | **Reader report queue**: mount the shared Reports page for Reader, and which actions a Reader moderator gets | L-6; reports filed in Reader are stored and unread |
| O3 | **Invites for Reader and Showcase owners** (the server already allows it) | invite-only archives and walls have no invite path in the panel |
| O4 | Members' **"Your resources"**: show the Verse's shared shelf, or drop the page where members cannot add | always empty in Reader and Showcase |
| O5 | Where **"Comments: members only"** lives (it governs Main's comments on Verse posts) | today it sits on Verse Home with no explanation |
| O6 | **Archive in a Danger zone** at the end of the index, Restore inside the panel, exit after archiving | today it is the first thing on the everyday content page |
| O7 | Can a moderator time out or kick another moderator? | no rank rule on client or server |
| O8 | Who reads owner notes: owner only (server today) or moderators too? | the placeholder promises moderators |
| O9 | **Channel access: one tool.** ChannelAccessPage's approve/deny/withdraw (matches the server since C6-CH-GRANT) vs the dismiss-only declared queue | two contradicting tools; the right one is unreachable |
| O10 | Library-only import of **other recipes' starter packs**: allow or hide | an Open Hours kit is offered to a Reader |
| O11 | A **human-review path for held files** (PDFs never get automatic screening), and the Showcase works withheld since 24 Oct (W-1). Releasing or changing held media is the owner's call. | uploads may never appear |
| O12 | **Hero and background images**: draw them in layouts, or show only the slots each recipe draws | today they are offered everywhere and shown only on the preview page and Main cards |
| O13 | **Showcase series and featured management** in the panel, or wall-only | no panel control today |
| O14 | **Diagnostics → "Health"** on phones (verdict + three signals; the rest behind "Technical details") | removes information from the phone page |
| O15 | **Merge Insights and Analytics; rename pages per recipe** ("Your archive", "Rooms & channels", "Your wall", "References", "Studio materials", "Readership/Activity/Audience") | the page set changes per recipe; freeze entries may move |
| O16 | **Read-only production facts for the relay's first turns**: a written read-only exception to #86 for the server (exact queries in §5), or the owner runs them in the server's direct session | 18 of 27 NEEDS-SERVER items are live reads |
| O17 | No toasts for navigation hand-offs ("Edit archive identity is open.") | owner rule: toasts for outcomes of user actions only |
| O18 | **Main components inside the panel.** `VerseCommentsSetting` (`main/engagement/VerseOwnerControls.jsx`) is Main code (V14, frozen). Restyle via a Verse-side control on the same API (no Main change), or an owner Q. | Main is frozen |

---

## 7. Withheld items carried from the Android rounds

These came up during Stage 2's realtime rounds and wait on the server, the owner or native work. The owner: "we will get to the server stuff when doing all logic work for command panel."

| ID | Item | Evidence so far | Needs |
|---|---|---|---|
| W-1 | **Showcase uploads since 24 Oct ~17:50Z show no picture.** anShow works 3485/3486 and shower's "The base" 3487 project `unavailable / media_unavailable`; caser's 17:47 upload is the last that shows. | `describeDelegatedImages` returns only `clean` resources (this Verse's, an image, under the Showcase authority, active). A new upload is stored `removed` with a pending `mediaAdmission` marker and turns `clean` when screening releases it (`resourceMediaAdmission.js`). The likeliest state: screening is not releasing (held or refused). Not confirmed. Log 7.1, 7.2. | server, **live-read**: the `mediaAdmission` state of 3485/3486/3487 and whether the screening worker is running and releasing; then a fix. Releasing or changing held media is the owner's call. |
| W-2 | **Channel Hub multi-image, up to 5 per message** (the owner chose it, 24 Oct). | The client is built behind `CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles = 1` (`main/messages/lib/channelHubAttachmentRelease.js`). Server contract written: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\contract-channel-hub-multi-attachment.md` (stage ordinal 0–15, send 0–5, DB CHECKs, `apply_channel_hub_message_send` with `uuid[]`, receipts). The contract request was not posted: relay paused. | server implementation plus a migration. **Owner gate:** it needs a `DROP FUNCTION` (sensitive). Then the client flips `maxFiles` to 5. |
| W-3 | **Save a picture straight to the phone's Gallery.** | Channel Hub and Main use the same export today ("Share or save a copy" → the share sheet). | Native work: an Android MediaStore write and an iOS Photos write. Owner decision whether to build it. |
| W-4 | **Server client findings, Stage 2 turn 1.** S2-CF-01: the owner-note placeholder says moderators can read it, but the server says owner only. S2-CF-02: the Reader identity save shows definite refusals (422/400) as "could not be confirmed". S2-CF-03: adopt C6-S2-POS for Move on a live image (closes L13). | `C:\Users\Joshua\rora-coordinator\b6s2\state.md` (23 Oct 04:13Z) | The server's push (blocker #72); then Track A. |
| W-5 | **Stage 1 named follow-ups.** A6-RELEASE-HUB-01 (no live Hub smoke on Android); the Main post / legacy Feed 500 on an inspector refusal (a Main change: owner decision); the wider deletion census (about 60 columns, its own track); S2-DEL-01/-02; the Reader owner invite surface (owner question). | Stage 1 final report; state.md | server and owner |
| W-6 | **Rotate every Railway environment variable** after Railway's 21 Oct platform incident (the owner already replaced `BUILD_RAILWAY_TOKEN`). | Stage 1 owner-actions 43 | owner (environment variables are the operator's) |


---

## 8. Proposed order of work (input for the plan, not the plan)

The plan creator decides the plan. This is the lead's reading of the dependencies: what has to happen before what, and who holds each step. B6-2 IDs: the server's B6-2.05–2.08 (Command Panel audit per recipe and shared) and B6-2.11 (close the full Command Panel logic ledger) are this file's §3. The release is B6-2.13.

### Phase 0: unblock (the owner and the lead, before any relay turn)

1. **Owner action 1** (`C:\Users\Joshua\rora-coordinator\b6s2\owner-actions.md`): one `ssh-add` on rora-Server, then `admin retry server server-mvkftxyk-24fz3`. The server pushes its Stage 2 audit (`cp-settings-audit.md`, `4cc22448`); the lead folds it into §3 (S19).
2. **Owner decision O16** (read-only facts path), and the other owner decisions in §6.2 that the plan depends on. O1, O2, O9 and O15 change the page set.
3. **The lead pushes `android/verse-b6-s2`** with the Vercel deploy guard (one coherent guarded handoff). It then publishes the ten realtime rounds as `client-round`(s), so the iPhone catches up **before** Command Panel UI work starts; otherwise the iMac's first adaptation is a huge combined delta. The iMac's context file and hourly fresh sessions apply.
4. **A manifest revision, if the Android UI work moves into the relay** (the owner: "logic work and UI/UX work via the relay since it will be a long running task"). The `android` role gets implementing tasks: for example, triggered by the server's contract sources and the iMac's parity findings. It is built with `b6s2\manifests\build.js` and registered by the owner (never `admin start-batch`). If the Android UI stays realtime with the owner, no revision is needed. Either way, the owner's eyes stay the acceptance for Android UI.
5. **The owner resumes the board.** Then the lead sets directives for this phase (≤1000 chars each). The IDLE RULE (#109) stays.

### Phase 1: fact-gathering (server, 1–2 turns; the lead updates the ledger)

- The server answers S1–S24: code facts from source, tests and pgproofs; live facts through the O16 path.
- It runs the pgproofs and route-level write proofs the laptop could not run.
- It diagnoses S3 (monitoring stalled) and S16/W-1 (media screening not releasing).
- The lead turns SOURCE-WORKS into WORKS or BROKEN, updates §3 and §4 and adapts the plan: the owner's "first few turns of using the relay will be for u to complete to gather missing info, update the list of functioning and broken logic and adapt the plan".

### Phase 2: logic fixes (server first wherever the client depends on a shape)

**Server (`backend-logic`; contracts published; migrations written, proven on a disposable Postgres, applied only at release under the owner's grant):**
- **first, because it can destroy data:** guard managed-image rows (Showcase work images, Design visuals, Channel Hub profile images) from library edit and delete, and from the list (res-13, S25);
- the recipe drift detector writing to the owner's log (S26), and the starter content seeded into Showcase Verses (S27);
- widen `set_role.targetRole` to a role id and let `resolveRoleAssignment` decide (members-07); optionally rename semantics that keep holders (members-04);
- platform metrics `not_applicable` for recipes without those families (L-11); observe Reader first publications (DIAG-01);
- structured owner-audit rows (actor, action, target); decide whether moderator actions join the owner's log; no raw error text in `reason` (LOG-01);
- reports: a safe target summary per row (display name, excerpt, channel, resource title) (mod-02, S20);
- members: project `muted_until` for operators; historical members for mods if a Restricted filter is wanted (members-01, S20);
- resources: list the caller's own pending rows, marked; on a narrowing visibility change, move or re-admit the bytes, or refuse it (res-04/05); a human-review path for held files if O11 says so;
- the catalog: Showcase hosts (O1), a Showcase identity control (`showcase:edit-statement`), Reader invites if O3, a Reader report queue declaration if O2;
- the access-request owner notification (S15); one canonical access tool (O9);
- merge the Stage 2 server fixes already done: C6-S2-POS, S2-R-FAV, S2-R-NOTES;
- **production health:** the monitoring heartbeat and probe scheduler (S3) and media screening (W-1). Any environment or deploy change is the operator's: stop and ask.
- **the freeze** (`commandPanelFreeze`, 9603) and contract requests from Track A, batched.

**Client (Track A; the five mechanisms first, because they clear most records at once):**
1. Tier-aware interception: `unavailable`, never `completed`; a declared surface never pre-empts a command that owns a page (AUD-03, uxb-09, C-members-12, Report this verse).
2. The phone task-page rule keeps add-ons, report forms and resource actions (mod-01/05/08, SVC-01).
3. Hide what the actor can't do; no "declared/manifest" copy; Setup never falls back to an intent match; Setup read-only or hidden for mods; Leave for every non-owner insider (TIER-02, SETUP-01/02, C-SET-02, R/C/S-recipe-04, AUD-04).
4. The receipt rules: definite refusal → what was refused; unknown → unconfirmed; held → being checked; outcomes → Rora toast; errors in place; nothing on cancel; no receipt across pages (TERM-02, RCPT-07, R-recipe-02/03, recipe-05, res-04, the `via:'intent'` result).
5. Recipe-aware vocabulary where the server doesn't already filter: Your access, Setup's Pins and Invites, `@`/`#` advertising (AUD-02, SETUP-03, TERM-01).

Then the single fixes:
- hide managed-image rows from the library until the server guard lands (res-13);
- no `autoFocus` keyboard on a multi-form page (C-recipe-05);
- channel activity `data.summary`, plus its fixture (C-recipe-03);
- Showcase "Add a material" (res-12);
- "View Verse info" (TERM-04);
- Archive state from `verse.status` + Restore + the Verse's name (LIFE-01);
- the dirty flag reset after a save (LIFE-02);
- About's description source (AUD-07);
- resources paging or server-side search (res-01);
- attach/detach/pack events (res-08/10);
- the static Remove note (res-07);
- the owner-note copy (members-08, S2-CF-01);
- the member history window (members-09);
- "+ Invite" to the form (uxb-09);
- Continue-setup count (SETUP-02);
- the "Open command help" row (TERM-03).

**Tests:**
- fix the fixtures that mock shapes the server never sends (channel analytics);
- add a route-level custom-role test;
- refresh the stale assertions (the removed support row, the 4-second toast, Resources wording, the resource test doubles that predate the purge);
- the Windows ESM path shim for two backend contracts (server territory).

### Phase 3: the UI/UX rework of the pages (file 1 §4's page system)

The order that removes the most noise first:
1. **Shared tokens and components:** the type role scale and no monospace or uppercase for sentences, labels or chips (`--cmd-font-meta` and the uppercase rules); grouped-list row and section components with current values; one more page-stack level (list → detail/edit); the feedback rules; the header (keep round 4's "Command Panel" centred; search on the index only).
2. **Member and visitor pages** (every member of every Verse sees them).
3. **Home, Insights (merged with Analytics, recipe-shaped), Health, Activity log.**
4. **Members, the member page, Roles.**
5. **References / Studio materials / Resources.**
6. **Moderation:** Reports, Requests, Invites, Automatic review.
7. **Design** (Studio first, slots per recipe).
8. **Content and identity per recipe:** "Your archive", "Rooms & channels", "Your wall".
9. **Setup; the Danger zone.**

Each Android round: built, installed in place on the A16, the owner's check, committed, logged in `android-realtime-log.md`, then a `client-round` to the iMac (iPhone delta: NR-1 keyboard, safe areas, gestures). Copy and label changes to commands may move freeze entries, so batch them into one contract request per round.

### Phase 4: release (B6-2.13, the Stage 1 pattern)

client-candidate → reviews → server-assemble → the owner's written grant (and Backend live) → deploy-verified → in-place installs on both phones → batch-verified → the owner's acceptance. Rollback = whatever P0 reads at that release (today `9df352ba` behind `5a09f517`).

---

## 9. Tests run and evidence

Nothing touched a live database or the network to production. Backend runs used dummy `SUPABASE_*` values pointing at unresolvable hosts. Two Windows shims (an ESM path hook, dummy env) live outside the repo, in the scratchpad.

| Suite or probe | Result | Bears on |
|---|---|---|
| `backend-logic/tests/commandPanelOperationsIsolation.mjs`, `commandPanelOperationsContract.mjs`, `commandPanelFreeze.contract.mjs` (prebuild gate) | PASS | section resolution, freeze |
| `verseAuthorityParity.mjs` / `verseAuthorityContract.mjs` / `verseAuthorityMatrix.mjs` | PASS (7/7 checks, 61,440 paired assertions) / 51/51 / PASS | tiers |
| `commandPanelExecution.contract.mjs` | 145/149 (access-request arm checks; the "attention states do not auto-dismiss" expectation vs the 4-s toast contract: stale vs deliberate change, HYP) | receipts |
| `commandPanelOperationalTelemetry.test.mjs`, `analyticsCoordinatesContract.mjs`, `commandPanelPhase7`, `healthProbes`, `healthExtension` | 17/17, 43/43, 8/8, 44/44, 39/39 | telemetry |
| `commandPanelPhase8.contract.mjs` | 408/408 | search and terminal |
| `commandPanelPhase6.contract.mjs` | 39/39 with the shim (logic-a); would not start without it (logic-b) | roles model |
| `commandPanelPhase4.contract.mjs` | 15 checks pass, then aborts on a Resources source assertion that predates the purge | members, resources |
| `serviceBindingContract.mjs`, `confirmationBoundary.contract.mjs`, `channelHubSetupChecklist.contract.mjs` | 34/34, PASS, PASS | add-ons, confirmations, setup |
| `verseLifecycleAuthority.mjs` / `verseLifecycleReadPaths.mjs` | 34/34 / 13/14 (one preview source assertion, outside the slice) | archive |
| `interpretationLayerContract.mjs` | 35/36 (scheduler timer vs the dummy host) | add-ons |
| `npx vitest run` channelHubMemberModeration, verseB6CommandPanelOps, verseB6ChannelAccessMembers, mainBatch5R2VerseEngagement | 85/85 (no test sends a custom role id through the route) | members, ops |
| `verseResourcesContract.mjs` / `verseResourceModerationContract.mjs` / `resourcePacksContract.mjs` | 129/131 / 18 of 26 (stale test doubles: `db.rpc` missing since the purge) / 56/56 | resources |
| `rora-frontend` `node --test` verse-b6-channel-operations, verse-b6-showcase-operations, verseEngagement, reportSubmission | 36/36 | ops, comments, reports |
| `src/commands/__tests__/*.contract.mjs` (verseResources 34, resourcePacks 31, verseResourceReporting 29, channelResources 15, designStudioCommand 8, channelHubDesignAuthorityTransition 6, commandRegistry) | all pass, except commandRegistry 151/154 (three stale `support:status` expectations) | client contracts |
| `commandLauncherActivation.test.mjs`, `phoneShellMenu.test.mjs` | PASS | launcher |
| Probe `channelHubMemberModerationSchema.safeParse({action:'set_role', targetRole:'curator'})` | refused: `Invalid option: expected one of "member"\|"mod"` | members-07 proved |
| Probes `probe-inventory`, `probe-l2`, `probe-telemetry`, `probe-help` (scratchpad `logic-a\`) | sections and commands per recipe × tier; the L-2 path; Channel zeros in Reader/Showcase; Reader create unobserved; help self-only | §2, AUD-03, HOME-01, DIAG-01, TERM-03 |
| Playwright fixture renders (ux-a 12/12 matrix + extras; ux-b, all three recipes × 3 tiers + bound) | 156 + 304 screens, 29 measurement files | UI records and several BROKEN states |
| A16, real data (account 30): 93 captures, 43 dumps, 7 checks | preservation exact before, between and after (`pre-cpinv.json`, `post-cpinv.json`, `post-cpinv-2.json`) | Dev marks above |
| A16, real data as the owner (account 28): 228 captures and dumps, 9 checks | preservation exact (`pre-cpinv-owner.json`, `post-cpinv-owner.json`) | §10 and the Dev marks |

**Not run:**
- the pgproofs (`disposablePostgres.mjs` drives Docker; Docker is not installed on this laptop);
- the existing visual specs that cover parts of the slice (read, not run);
- any write against a server.

**There is no recorded baseline list for most of these suites.** Failures were classified by reading each assertion against today's source.

**Evidence paths:**
- Drafts: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\drafts\` (`logic-a.md`, `logic-b.md`, `ux-a.md`, `ux-b.md`)
- Brief: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\BRIEF.md`
- Fixture evidence: `C:\rw\verse-s2\docs\reports\verse-batch6\stage2\command-panel-investigation\evidence\`
- A16 evidence: `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\cpinv\`
- Probes and test logs: `C:\Users\Joshua\AppData\Local\Temp\claude\C--Users-Joshua-projects-rora-android-testing\019b1254-6430-4ad1-b4d3-c3920015b705\scratchpad\logic-a\`

---

## 10. Owner-side pass on the A16 (25 Oct, 18:49–19:57Z)

The owner switched the A16 to their own account, iamnaym0ri (account 28), which owns most test Verses. Everything here was read-only:
- pages opened, scrolled, captured and read;
- a report sheet was opened and cancelled;
- no save, send, invite, report or upload.

Account 28: 0 drafts, 0 actions and journal `64cd6a43…` before and after (`pre-cpinv-owner.json`, `post-cpinv-owner.json`). 228 captures and dumps, `C:\Users\Joshua\rora-coordinator\b6s2\track-a\evidence\cpinv\` (`o-*`, `dev-o-*`).

| Verse (recipe, layout) | Captured | What the owner side showed |
|---|---|---|
| Another Lay (Channel Hub) | all 11 pages | Current contract (declared surfaces render). Home carries the content caption and "Pinned · Nothing pinned in this channel yet."; Quick Access "Create room / owner". Content and identity is 82 lines, 2,706 px, 27 targets under 44 px, and **raises the keyboard on open**. Members has "+ Invite" (a receipt only) and the owner's dead "Request access" card. Moderation is the Reports page only (no add-ons, no forms). Channel activity "Unavailable" ×3. Verse Logs 10 of 12 rows are "Recipe drift detected". Diagnostics 287/287 missed, "710 hours ago". Insights 188 lines, 4,525 px, "Posts 0", "Likes on posts 0". The Analytics breakdown repeats 7 channels × 3 metrics, including "Join requests waiting" per channel. Design Studio bound. |
| MY HANGOUT SPOT (Channel Hub) | Home, Logs, Members, Moderation, Setup, Resources | the same structure; Setup 0 of 5; Verse Logs again mostly "Recipe drift detected" |
| caser (Showcase, Home Rail) | all 9 pages | No Analytics or Moderation. Home: "Reports needing you", "Join requests waiting", Quick Access "Continue setup (5 remaining) / setup" with 2 steps left, and "View Verse info / verse" (the broken route). Insights 240 lines, 5,225 px, "1 Rooms open", "Posts 2". Resources lists **"Showcase work image IMG_0385.png"** (deletable, res-13) and July community starter notes. Content and identity: Archive first, one button. "Add a material" closes the panel onto `?sw=materials`. Verse Logs: "RESOURCE_CREATED resource_created", recipe drift. Studio bound. |
| anShow (Showcase, Cabinet) | Home, Content, Design, Setup, Logs, Resources | **library empty although it has two works**: their images are held (W-1); hero image SET; Setup 2 of 7; Studio bound |
| shower (Showcase, Promenade) | the same | the library shows only the August work image, not "The base" (held, W-1; Verse Logs show its 25 Oct 00:26 `resource_created`); "Continue setup (1 remaining)" with 2 left; Studio bound |
| MyArchive (Reader, Ink Archive) | Home, Logs, Members, Moderation, Setup, Design, Content, Resources | Moderation = add-ons + the owner's self-report form, no queue. Setup has the old label "Choose topics". Home "Last time something happened: Jun 29, 2026", though a member joined on 23 Oct. Verse Logs mostly recipe drift. Studio bound. |
| MY LIBLARY (Reader, Reading Room) | the same | **Automatic review attached** ("active … never pulled") with no queue to show its findings. The library lists **"Verse hero image" as a deletable public file** (res-13). Verse Logs: "Owner config patch — config:[showcase]", "Recipe recompile applied — live rooms/channels preserved", "Verse service binding lifecycle transition". Hero image SET (no Reader layout draws it). "Choose topics". Studio bound. |

**What changed in the ledger:**
- Proved on the device: LG-C-recipe-03, LG-S-res-12, LG-uxb-09, LG-C-members-12, LG-C-HOME-03, LG-ALL-mod-08, LG-ALL-SETUP-02.
- New: LG-ALL-res-13 (BROKEN, destructive), LG-C-recipe-05 (BROKEN), LG-ALL-LOG-02 (MISLEADING), and NEEDS-SERVER S25–S27.
- Answered: S1 for the two Channel Hubs, and S17 for seven Verses.
- Totals: 87 records — 1 WORKS, 24 SOURCE-WORKS, 17 PARTIAL, 21 MISLEADING, 11 BROKEN, 4 NO-OP, 7 UNREACHABLE, 2 NEEDS-SERVER.
