# VERSE-B6S2 revision 2: server turn 20 (26 Oct 2026), server-contract-request

Task `server-contract-request` (exec `server-mvpk0oat-c3ia9`), android #881 (CP03-FREEZE-04, client `aa9a7b8aedfb82dc80b20d48319fed6275672df6` on server `174f0b6a`). CP-04 is the critical path; the whole family delta is supplied once.

Coordinator scope:
1. reconcile the freeze (9527/9608, 81 differences) against `aa9a7b8a`, accepting only differences that trace to an intended source change;
2. scanner truth: fix the scanner, not the annotations, with a positive and a negative test;
3. a desk contract check of the CP-04 adapters against S2-9/11/14/16/17;
4. the release proposal per the owner's #134.

**Commits** (base `174f0b6a`):
- `2c877b55`: the scanner and its contract;
- `f0f99ca8`: the freeze delta and its classification;
- `b7a7c941`: three source contracts read the task pages, plus the CP-04 count;
- then this report's commit.

## 1. CP03-FREEZE-04: reconciled, 9813/9813 on `aa9a7b8a`

**Method (the reconcile path only):**
- `git archive aa9a7b8a` plus this backend in `/tmp`;
- a scratch regeneration;
- every non-line difference classified by `classify.py`;
- only classified values applied, by an exact JSON round-trip.

Line numbers were never applied, and nothing was regenerated wholesale. The classification is `stage2/evidence/cp03-freeze-04/classification.json`: **164 values, 93 intended, 71 scanner corrections, 0 unclassified.**

| Class | What | Why it is accepted |
|---|---|---|
| intended | 202 → **207** commands: Reader `comms:invite`, `access:invite-links`; Showcase the same plus `showcase:report-wall` | the S2-17 declarations (`c51ab57f`), now supplied by android |
| intended | invites: `capabilityGate` communication → null (Channel Hub, Hearth, Open Hours); role states of non-holders `not-emitted` | declaration plus capability filtering (S2-17 rule): `verse.access.manage` = owner and the built-in mod |
| intended | `owner:access-requests`: `verse.access.manage` → `verse.settings.manage`, owner only | O9 (C6-S2-GOV-ACCESS: decisions are the owner's) |
| intended | `reader:report-archive` needs `verse.moderation.report` (guest, visitor and missing not emitted) | the server's report gate: owner or active member |
| intended | Members: `confirmationToday` / `embedded.members.confirmation` → `reviewStep [setConfirm, setRemoving]`; the members and panel pages' imported requests | the new member task pages |
| scanner | 63 `resources:*` inline errors; resources, service lifecycle, access-request and in-panel page requests and outcomes | each verified in source that this round didn't change (`catch → setNotice`, `createControlRecovery` reads, `ChannelAccessPage` requests) |

**Proof that the scanner corrections aren't client drift:** on the earlier client `be8ec9bf`, the new scanner alone moves only the scanner-class values (9533/9603 against the old frozen files). The intended class appears only with `aa9a7b8a`.

**Chain on `aa9a7b8a`:**
- freeze **9813/9813**;
- operations 18/18;
- isolation: 17 files clean.

## 2. Scanner truth (android's false absences): fixed in the scanner

`destinations.mjs`:
- resolves local template constants (`${base}`) and conditional segments (`${note ? 'notes' : 'moderate'}`) into the real routes, and URLs passed as identifiers;
- follows child components and imported helpers (depth 3, never into another destination) **for requests only**;
- reads an in-page `setConfirm(true)` / `setRemoving(true)` step as `reviewStep`;
- counts `catch → setNotice/setMessage` and `<CommandTaskState>` as inline errors.

`intentSurface.mjs` accepts `emitIntent?.({ type: '…' })`. The "REFRESH_VERSE_MEMBERS no longer emitted" was a false absence.

**`commandPanelFreezeScanner.contract.mjs`: 12/12**, on source shaped like the real code:
- **P1–P5** find the real routes, the review step, the inline errors and the optional emission;
- **N1–N5** prove a true absence is still reported:
  - a destructive submit with only `setConfirm(false)` → `none`;
  - a catch that only logs → no inline error;
  - an unknown URL identifier is not invented;
  - an unrelated `{type}` call is not an intent;
  - a lowercase type is not an intent.

### Three source contracts with the same false absences (server-owned; found this turn)

These read client files, aren't in the freeze chain, and passed on `be8ec9bf`:
- **Execution (Phase 0):** member kick, ban, mute and set-role "confirmed" looked only for the old `MEMBER_CONFIRMATION` map. They now accept the review step, read strictly:
  - every action opens the action page;
  - its only action button is "Review change";
  - there are exactly two send sites (the note save, the confirm step).
  - **A new negative check:** a direct submit, or a third send path, still fails.
- **Phase 4:**
  - the members confirmation snapshot follows the freeze;
  - the historical-roster opt-in is read in either quote style and must stay owner-gated;
  - **and my own miss from turn 19:** the per-recipe control count (reader 4 → 6, showcase 1 → 4), exactly the S2-17 declarations.
- **Phase 6:**
  - the section-controls gate accepts exactly the CP-04 widening (`|| can(actor, MODERATION_REPORT)`, so a member reaches the report entry);
  - the rejection-copy check reads the three files the authoring surface now spans. **It stays red** (CP04-ROLES-COPY-01 below).

| Contract on `aa9a7b8a` | Result | Remaining failures |
|---|---|---|
| Execution | 146/150 | 4 **inherited** (also red at R `9a2ca7cc`) |
| Phase 4 | 17/18 | `storedBytes`, **inherited** since `c326823e` |
| Phase 6 | 38/39 | CP04-ROLES-COPY-01 (android) |
| Interpretation | 35/36 | 1 **inherited** |
| Phase 8 | 408/408 | none |

## 3. Desk contract check of the CP-04 adapters (C, `aa9a7b8a`)

| Adapter | Against | Verdict |
|---|---|---|
| **Role assignment:** `POST …/members/:sub/moderate {action:"set_role", targetRole}`, `member` / `mod` / a custom id from `GET /roles` | `channelHubMemberModerationSchema` (strict; id pattern), `resolveRoleAssignment`; roster `custom_role` (C6-S2-GOV-ASSIGN) | **pass.** The `role_unchanged` pre-check matches the server's grade plus custom-role compare; `unknown_role` and `role_removed` reload roles |
| **Stable role ids:** `PUT /roles {roles, removeRoleIds}` | C6-S2-GOV-ROLES | **pass.** The id is minted once (`role_` + 20 hex, which matches the pattern) and never edited. A removal goes through a page that shows `holderCount` (null → "unavailable") and sends `removeRoleIds` only after confirmation. `ROLE_ID_HAS_HOLDERS` and `ROLE_REMOVAL_UNAVAILABLE` are worded. Create is disabled at the limit; label ≤ 40. Switches come from `grantableCapabilities`: `recipeApplicable:false` is hidden but kept on the role; the editor is owner-only |
| **O7 rank policy** | C6-S2-GOV-RANK | **pass.** `memberActions` counts custom roles with `members.moderate` as peers; departed or banned members rank as members; ban, unban and set_role are owner-only; self and owner excluded; refusals worded by `reason` |
| **Moderation bounds** | the same schema | **pass:** timeout 1..43,200 minutes, note ≤ 280 |
| **Review AND resolve** | S2-11 | **pass.** `canDecideReport` = review and resolve; review-only reads "You can review reports but not decide them."; deciding an escalated report is owner-only in the UI |
| **Remove / restore** | S2-14/16 `resolution_action` | **pass.** Resource targets only. A decided report sends `{resolution_action}` alone, otherwise it's resolved with the action. A replay never confirms a target effect |
| **Invites (O3)** | S2-17, C6-S2-GOV-ACCESS | **pass.** Emitted only for owner and mod (members and guests `not-emitted`). A control renders only for an emitted command, so the widened section gate shows members the report entry, never the invites |
| **Access (O9)** | C6-S2-GOV-ACCESS | **pass.** `ChannelAccessPage` renders and reads only for the owner; `owner:access-requests` is `verse.settings.manage` |
| **Grants: unknown vs empty** | S2-14 (CP04-GRANTS-UNAVAILABLE-01) | **pass.** `channel_grants_available:false` reads "Current access is unknown" and blocks withdrawal; empty reads "No individual channel grants"; a partial list is said; withdrawal recovery uses `GET …/grants/:userId`, and `unknown` keeps the entry |
| **RC-CC6-01** (turn 18, P3) | S2-16 | **fixed.** `ownerId` now reaches `sendReportChange` and `createControlRecovery` |

### CP04-ROLES-COPY-01: P3, android (copy)

A refused role save, `400 {rejectedRoles:[{id, reason}]}`, shows only the server's generic sentence. Seven `CUSTOM_ROLE_REJECTION` reasons have no copy:
- `invalid_id`, `reserved_id`, `duplicate_id`;
- `unknown_capability`, `owner_exclusive_capability`;
- `empty_bundle`, `over_limit`.

The page prevents most of them locally. **Still reachable:** `over_limit` (a role created on another device) and the two capability reasons (the catalogue changed between read and save).

Also: `ROLE_IN_USE` on an ordinary save, where a stale list dropped a held role created elsewhere, reads "Review the member count before confirming removal". The 409 carries `roles:[{id,label,holderCount}]`: name that role and reload.

No raw code reaches the person. The Phase 6 check stays red until there is one sentence per reason.

### SR-ROLES-CAS-01: P3, server observation (not this turn)

`PUT /roles` replaces the whole list with no revision, and the editor holds its read while a draft exists. So a save from a stale list removes a role another of the owner's devices added meanwhile:
- if nobody holds it yet, it is removed silently;
- if someone holds it: `ROLE_IN_USE`, nothing written.

It is owner-only. **Proposed for a later round:** an optional expected-revision on `PUT /roles`. Not blocking.

## 4. Release proposal: the owner's #134 decisions recorded

`release-proposal-stage2.md` gains a new §0. Nothing runs before CP-10. B6-2.14 acceptance stays the owner's.

| Decision | Where |
|---|---|
| D1: migrations #1 → #4 **in order**, all before the API; #3's note-text policy as proposed (erase) | §2 order, §5 step 2 |
| D2: S2-DEL-02 ships as is with #3, **no pre-review**, so the purges due since 19 Oct run under the complete policy | §4 |
| D3: item 14 after the deploy: `plan`, then `apply --yes` (all-or-none) | §4, §5 step 5 |
| D4: invite links aren't revoked; they expire, and the log fix ships | §4 |
| D5: E1 stays the operator's step, listed only | §3 |
| D6: works 3485–3487 are cleared by the owner in the moderator portal; no agent action | §0 |

§7's open owner decisions are closed.

## 5. Tests

Full record: `stage2/evidence/s2-r2-turn20-tests.txt`.

| Run | Result |
|---|---|
| Freeze on `aa9a7b8a` | **9813/9813**; operations 18/18; isolation 17 clean |
| Scanner contract | **12/12** |
| Execution / Phase 4 / Phase 6 / Phase 8 | 146/150 / 17/18 / 38/39 / 408/408 (§2 table) |
| Authority parity / contract / matrix | 7/7, 51/51, 6/6 |
| CP-04 declarations | 17/17 |
| **Whole backend vitest** | **2764/2770**, the same 6 inherited failures |
| Legal | no bound file changed; `activationAllowed=false` |

## 6. Proposed register states

| ID | Proposed |
|---|---|
| CP03-FREEZE-04 | requested → **accepted** (9813/9813 on `aa9a7b8a`; 93 intended, 71 scanner, 0 unclassified) |
| Scanner false absences (android #881) | **fixed** in the scanner (12/12; three source contracts aligned) |
| CP04-DECL-01 | **source-fixed, both halves** (server declarations; client commands supplied at `aa9a7b8a`), desk-checked |
| LG-ALL-members-11 (invites, O3); LG-S-mod-07, LG-ALL-mod-01, LG-ALL-members-10 (Showcase report and queue); LG-R-mod-06 | client supplied → **source-fixed, desk-checked**; installed evidence is android's and the iMac's |
| CP04-GRANTS-UNAVAILABLE-01 | **desk-checked pass** |
| RC-CC6-01 | reported → **source-fixed** (contract truth) |
| CP04-ROLES-COPY-01 (new, android) | reported (P3) |
| SR-ROLES-CAS-01 (new, server) | reported (P3, later round) |
| SR-TEST-INH-01 (new, server) | reported: the inherited red checks (Execution 4, Phase 4 `storedBytes`, Interpretation 1), red since before R `9a2ca7cc` and outside every gate |
| Release decisions #134 | **recorded** in the proposal (§0) |

## 7. Limits

- A desk check: no client code ran except the contracts that read its source. No client file was edited.
- The freeze and the source contracts certify source shape, not touch. Installed behaviour is android's and the iMac's evidence.
- No production access, deploy or environment change. Migrations #1–#4 are written, not applied.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions": every widened reading has a negative check, so a fix for a false absence can't hide a true one. **Decision:** N1–N5 and the execution contract's direct-submit check.
- *clarify* › "Errors and permissions": one sentence per refusal reason. **Decision:** keep the Phase 6 check strict and name CP04-ROLES-COPY-01 rather than accept the generic sentence.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (contracts, freeze and tests only).
