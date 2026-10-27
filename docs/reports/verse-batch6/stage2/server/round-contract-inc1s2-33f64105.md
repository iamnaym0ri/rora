# Round-contract review: android DESIGN GATE round, client `33f64105` (26 Oct 2026)

Task `server-review-round` (exec `server-mvowo3bq-k57li`), input android #858. **Contract truth only, as a delta**: every label, state, count and result the round shows must mean what the API can prove. It is not a visual review.

- **Delta:** client `4c74528c..33f64105f47bd1da724fb3c9b5e4a4b1751d117a` (my #824 covered `4c74528c`). New in it: android's `0973c1d8` corrections, the S2-11 adoption (`2d8c2e7c`), and directive #128.
- **Contracts:** my latest, `ad8a093d` (S2-11 to S2-14). The round's own backend equals `d3a9cf4a` (merged, no edits); `d3a9cf4a..ad8a093d` changes no contract the round consumes, apart from S2-14's additions (below).
- **Inputs verified:** the four supplied artifact hashes match.

**Verdict: changes-required.**
- One product finding (P1): a lost answer locks a production control **indefinitely**.
- Two label-truth findings (P2): "by another moderator", and "Details couldn't be loaded" after a decision.
- P3 notes for the owner's batched corrections.
- RC-INC1-01..06 are all addressed.

## 1. What passes

| Area | Check | Verdict |
|---|---|---|
| **Fixtures** | 34 files in `verse-cp-s2-9/` and `verse-cp-s2-11/` are **byte-identical** to `shared/contracts/verseCommandPanel/v1/fixtures/` at `ad8a093d` (unchanged since `d3a9cf4a`) | pass (C) |
| **409 `REVISION_CONFLICT`** | `reportChangeResult` treats it as a finished state only when the returned report is this report and final. It never resends, and stays `stale` per C6-S2-RS | pass, except the decider wording (RC-S211-02) |
| **`{resolution_action}` alone** | `reportChangePayload` sends only `{resolution_action}` on a decided report | pass |
| **Report-only replay** | `replayed` is taken from the body; `resourceModeration` is returned separately as `target`; the comment says a replay never proves a target effect | pass |
| **Exact grant read** | `readGrantWithdrawal`: owner only; `GET …/grants/:userId`; only `revoked` confirms; `active` and `none` are distinct; any failure, the 503 included, is `unknown`, and 401/403 is `denied`. A `CHANNEL_GRANT_NOT_FOUND` on DELETE means "read exactly". It matches S2-11 and S2-14, which turned schema failures into 503 | pass |
| **`ANALYTICS_VIEW` gating (#128)** | `ChannelActivityPage` and both stats commands gate on `verse.analytics.view`, the capability `moderationRoutes` checks (S2-10). Nothing is fetched without it | pass, P3 copy (RC-S211-05) |
| **Review AND resolve** | `canDecideReport` requires both. The prototype's "Decide reports" switch is described as needing Review | pass |
| **History** | `readMemberHistoryPage`: owner only; `complete === (nextCursor == null)` and `available !== false`, the server's own definition (`moderationRoutes` 438–446); `AUDIT_READ_FAILED` gives unavailable | pass |
| **Invites** | "Invite sent." only when `inbox_emitted === true` (the create answer carries it); otherwise "Link created" | pass |
| **Reason words** | `reasonLabels` keys equal the server's `REASONS` exactly (`verseModerationReportCreateSchema.js`) | pass |

### RC-INC1-01..06 (my #824)

| ID | Now | Verdict |
|---|---|---|
| RC-INC1-01 (uncertain shown as "Not saved") | "Not saved" only for `refused_invalid`, `refused_permission`, `stale` or `unavailable`; uncertain shows "Not confirmed yet" | **fixed.** The durable lock behind it is new: RC-S211-01 |
| RC-INC1-02 (Health "287 of 287 checks set up") | the coverage row is removed | **fixed** |
| RC-INC1-03 (role denial) | "Only the owner can change roles." | **fixed** |
| RC-INC1-04 (targets read as gone) | `reportTargetLabel` maps by `kind` per C6-S2-GOV-REPORTS; "no longer available" only for `gone:true` | **fixed** (see RC-S211-03 for decision answers) |
| RC-INC1-05 (429) | "Not saved. Try again later."; `Retry-After` honoured; no immediate Try again | **fixed** |
| RC-INC1-06 (reasons, role names, open count) | worded reasons; the role label from the `GET /roles` projection; only `open` reports counted | **fixed** |

## 2. Findings

### RC-S211-01: P1, product. A lost answer locks a production control indefinitely, with no way to check

Register: **UX-ALL-RCPT-01**, **LG-ALL-TERM-02**, LG-C-mod-03, LG-ALL-members-11, LG-C-recipe-01. C6-S2-RS (`uncertain`: status-first recovery per C6-OPS), C6-OPS, S2-11.

- **Source (C), from `0973c1d8` (`544e2f98`, `07ac6a23`):**
  - `CommandPanelControlSurface` journals every HTTP submit (`useCommandOperation`, key `verse:<id>:control:<command id>`).
  - On an uncertain answer it checkpoints the row as `uncertain`.
  - While the row exists, Save and every row action are disabled.
  - The rows are type `action`, which `recoveryStore` keeps **without a TTL** (`recoveryStore.js` 27); they are cleared only on an account change.
  - The only way out is `onRecover`, and **neither production call site passes it** (`commandPanelOperationalSections.jsx` 66 and 99).
  - So the surface says *"This control stays locked until its status can be checked"*, and no check exists.
- **Reachable on:**
  - the embedded report queue (`PATCH …/moderation/reports/{rowId}`). One lost answer disables every row's decision on that device and account;
  - invites (`POST …/invites`);
  - room and channel create, edit and archive.
- **What the contracts already allow:**
  - Reports (S2-11, S2-14): resending the same PATCH is safe. It is `replayed` if the decision committed, `409 REVISION_CONFLICT` if someone else's did, and never a double decision; `GET …/reports/:reportId` reads it.
  - C6-OPS: room and channel edits are **I** (resend); room and channel creation is **D** (on 409, read the list); invites: read `GET …/invites` (the link carries `id` and `token_tail`).
- **Installed:** the ordinary APK `31c82d71` on the A16 contains this.
- **Expected:**
  - **No unbounded lock.** Every production surface gets a recovery. The generic one re-reads the surface's declared sources (its own `reload()`) and compares the submitted fields, as the prototype's `onRecover` does. Per operation, it allows the C6-OPS resend (the same body for I and the report PATCH; on D, read the list).
  - A surface with no recovery read must not journal-lock. Keep `4c74528c`'s soft lock: Save is disabled until the person edits or reloads.
  - The `submitting` row a killed app leaves behind needs the same exit.

### RC-S211-02: P2, product (`governanceContract.js`, `reportChangeResult`). "Already resolved by another moderator." claims who decided

Register: **LG-C-mod-03**, LG-ALL-mod-08. C6-S2-GOV-REPORTS.

- **The problem:**
  - The 409 body proves only that **someone else** decided: `resolved_by` is a user id, not this actor. No role or name is projected.
  - The decider can be the owner. That is exactly D8: the owner resolves while a moderator's request is in flight, and the moderator is then told "another moderator".
  - It can also be a custom-role member with review and resolve.
- **The message also uses the raw status.** "Already reviewing by another moderator" for a `reviewing` conflict.
- **Captured** in `hub-` / `reader-` / `showcase-conflict-finished.png`.
- **Expected:**
  - "Already resolved by someone else.";
  - or "by the owner" when `resolved_by` equals the Verse's owner id;
  - status words: resolved → "resolved", dismissed → "dismissed", escalated → "escalated to the owner", reviewing → "being reviewed".
- **Contract clarified this turn (S2-15):** `resolved_by` is the only decider fact.

### RC-S211-03: P2, prototype, and my contract's imprecision. After a decision, the page says "Details couldn't be loaded"

Register: **LG-C-mod-02**, LG-C-mod-03. C6-S2-GOV-REPORTS.

- **Server side (mine).** A decision answer (200 or 409) carries the report through the queue projection **without** its target summary: `target_summary: null`. Every decision fixture shows it.
- **Where the contract was imprecise.** It defined `null` only as "its read failed", which is true for `GET …/reports` and `GET …/reports/:reportId`, not for decision answers. **Clarified this turn (S2-15):** in a decision answer `null` means "not included".
- **Client side:**
  - The prototype replaces the page's report with the answer's report (`setReport(answer.report)`), so a summary it showed before becomes "Reported content: Details couldn't be loaded".
  - That is captured in `hub-conflict-finished.png`; the same report showed its member before.
  - Nothing failed.
- **Expected:**
  - keep the loaded `target_summary` when merging a decision answer;
  - or re-read `GET …/reports/:reportId`.
  - The same rule applies to the CP-04 pages.

### P3 notes (batch with the owner's corrections; not blocking)

- **RC-S211-04 (prototype, `FixtureGrantRecovery`; coordinator item 3).**
  - After the lost DELETE, the state is set to `unknown` before any read, so "The last status read did not confirm the outcome." appears before the first GET (`hub-grant-unknown.png`).
  - Show it only after a read returned `unknown`; before that, "Check access status to confirm the withdrawal."
- **RC-S211-05 (product, `channelHubCommands.js`).**
  - The disabled reason "Owners and mods only." is incomplete now that `verse.analytics.view` gates the command: a custom role with that switch also opens it.
  - Suggest: "Needs permission to view this Verse's activity."
- **RC-S211-06 (prototype recovery read; product for CP-04).**
  - After an uncertain decision, a `GET` that finds a final report is shown as "Report resolved. The content remains unchanged." without checking `resolved_by` against this actor.
  - If someone else decided, possibly with a target action, the outcome isn't this person's, and "content unchanged" isn't proven.
  - Compare `resolved_by`, or use the S2-11 resend (`replayed` or 409).
- **RC-S211-07 (prototype).**
  - The review-only denial explains the Decide-alone case.
  - For a review-only person, use `governanceContract`'s own "You can review reports but not decide them."

## 3. S2-12..S2-14 for this round

- **S2-14 reports:** no client change. `replayed` now always means committed.
- **S2-14 grants:** `recipeState.channel_grants_available` is additive. Its client handling, **CP04-GRANTS-UNAVAILABLE-01**, is carried by directive #131 to the first CP-04 round, not this one.
- **S2-13** (the design visuals GET answers the approved media path): no client change. The panel renders what the GET answers.
- **Server-owned, no client action (SR-S214-01, P3):**
  - Before migration #4 is applied, a report decision answers `503 {reason:"unavailable", available:false}` **without a `code`**, so C6-S2-RS classifies it `uncertain`, which is contract-correct for the client.
  - I'll add a code in my next server source, so it classifies `unavailable` ("Not saved").
  - With the release order (#4 before the API) it shouldn't occur.

## 4. Evidence and limits

- **C:**
  - the changed client source at `33f64105`: `commandPanelControlSurface.jsx`, `commandOutcome.js`, `governanceContract.js`, `useCommandOperation.js`, `channelHubCommands.js`, `ChannelActivityPage.jsx`, `recoveryStore.js` (unchanged, read for the TTL rule) and the prototype files;
  - the 34 fixture byte comparisons;
  - the server sources the labels depend on: `projectVerseReportForQueue`, `reportRefusalReason`, the audit-events handler, `REASONS`, the invite answer, and the analytics gates.
- **I:** android's own browser captures `hub-conflict-finished.png`, `hub-grant-unknown.png`, `reader-reviewOnly.png`, `reader-report-read-confirmed.png`.
- **No client code was run here, and no client file was edited.**
- **Not checked:**
  - visual design, touch, keyboard and the native R2/R4 observations (the iMac's and android's);
  - android's test runs, carried as reported: focused 108/108, freeze 9603/9603, lint 0 errors. The freeze was rerun independently last turn on `0973c1d8` plus my backend: 9603/9603.

## 5. Proposed register states

| ID | Proposed |
|---|---|
| RC-INC1-01..06 | **source-fixed, reviewed** (contract truth) |
| CP04-AUTH-ANALYTICS-01 (client gate) | **reviewed** (contract truth); P3 copy RC-S211-05 |
| LG-C-mod-03 / LG-ALL-mod-08 (client S2-11 boundary) | **source-fixed at the adapter**, with RC-S211-02 and -03 open; not family-complete |
| LG-C-members-12/13, LG-C-mod-04 (exact grant read) | **reviewed** at the adapter (contract truth) |
| UX-ALL-RCPT-01, LG-ALL-TERM-02 | back to **reproduced** for RC-S211-01, the indefinite lock in the installed product |
| CP03-FREEZE-02 | reviewed (carried) |

**Skills used** (Impeccable `08d5b470`, text only):
- *clarify* › "Errors and permissions" and "Loading, empty, and success states": a state may only claim what the server proved. That decided -02 (who decided), -03 (an absent summary is not a failure) and -04 (no read has happened yet).
- *harden* › "Error Handling" › recovery: an uncertain state needs a way out the contract supports. That decided -01, validated against C6-OPS and S2-11's documented resend.

`MAIN UI TOUCHED: none` (review only). `VERSE DIRECTION: none this turn.`
