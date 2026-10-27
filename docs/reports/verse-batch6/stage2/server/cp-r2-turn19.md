# VERSE-B6S2 revision 2: server turn 19 (26 Oct 2026), server-contract-request

Task `server-contract-request` (exec `server-mvphsrad-myww5`), android #875 (CP04-DECL-01, client `be8ec9bf`, bound to server `55927c6a`). All five supplied artifact hashes match. The DESIGN GATE passed (#133); CP-04 is the critical path.

Coordinator scope:
1. the CP-04 declarations only;
2. propagation per owner item 14;
3. the freeze through the reconcile path only;
4. the release proposal.

**Commits:**
- `c51ab57f`: the declarations;
- `fbc0ea70`: the tests;
- then this report's commit.

## 1. Declarations (CP-04 only)

| Recipe | Change | Command ids | Existing HTTP and authority |
|---|---|---|---|
| Reader | an **Access controls** group in Members, plus its `invite-links` option source | `comms:invite`, `access:invite-links` | the shared invite mint and ledger: `POST/GET /verses/:id/invites`, `DELETE …/invites/id/:inviteId`; `verse.access.manage` |
| Showcase | `moderation: false → true` (the CP-04 hunk of C6-S2-DECL; owner O1) | the moderation section (embedded) | the shared staff queue: review to read, review and resolve to decide |
| Showcase | the same Access controls group | the same two ids | the same |
| Showcase | a **Report** control in moderation | `showcase:report-wall` | the shared report intake `POST /verses/:id/moderation/reports`, `target_type` from the payload (`verse`) |

- `communication`, `rooms`, `channels` and `chat` stay off. The Members section has no capability key, so invites need no chat.
- **Neither recipe has an invite setup step,** so the invite surface completes none (the setup-checklist gate passes 17/17).
- **Channel Hub is byte-identical,** and the recipe hash is unchanged for all three, so no Verse records drift.
- **The HTTP side was already recipe-agnostic.** The invite authority and the report routes never read the recipe; the only recipe gate in that file is the installed-client compatibility gate. Only the declarations were missing.
- **Not applied:** the CP-07 declarations (O13 controls, the two `autoFocus` removals). The prepared patch is rebuilt on the new catalog and now holds only those; the delta check passes 11/11.
- **Record:** the applied change is `decl-deltas/cp04-declarations.applied.patch`.

## 2. Propagation (owner item 14)

- **New Verses** carry the declarations from creation.
- **Existing Verses** serve their stored manifest until their next compile, which is their next owner configuration save. **The optional forced refresh is the owner's call at release** (release proposal §4). It is the existing `scripts/refreshActiveCommandPanelManifests.mjs`:
  - `plan` is read-only;
  - `apply --yes` is all-or-none and writes only `manifest.runtime.commandPanel` and `manifest.recipe.firstRunTasks`;
  - it uses compare-and-set on both version stamps.
  - **Prepared, never run.** It needs the production database.
- **Proof (P2 in the contract test):** for a Reader and a Showcase Verse compiled by `55927c6a`, the whole difference lies inside those two paths (35 and 8 paths respectively). The script's own patch step yields a valid payload equal to the fresh compile.
- **Fixture:** `cp04.manifest-capabilities.json` gives `existing` and `new` capabilities, from the real compiler.

## 3. What android must do (contract S2-17)

- **Supply the commands.** Reader: `comms:invite` and `access:invite-links`. Showcase: those two, plus `showcase:report-wall` (`OPEN_REPORT_TARGET_SHEET`, `{target_type:"verse", contextLabel:"this wall"}`) and the staff Reports content of the moderation section.
  - Until then, on the combined tree, `commandPanelOperationsContract` refuses with `DECLARED_CONTROL_UNSUPPLIED`: 4 errors for Reader and 6 for Showcase.
  - **With exactly these ids supplied, the real validator accepts both recipes, and each id is required** (scratch probe).
  - At runtime an unsupplied control is just not rendered, so an older client stays safe.
- **Rules:**
  - offer a CP-04 control only when the Verse's own manifest declares it **and** the actor holds the capability;
  - never infer it from the recipe key, and never call an undeclared control's endpoint;
  - for a stored manifest without it, show nothing or "Not available in this Verse yet.", with no promise of when.
- **Freeze:** unchanged at **9603/9603** on `be8ec9bf` plus this backend. When your providers add these commands, request the concrete freeze delta with the family round (CP03-FREEZE-04); I reconcile it then.

## 4. Release proposal

- §4 adds the item-14 owner decision: the optional refresh, its scope, its proof and its order (after the API).
- §7: the Showcase moderation declaration is now applied.
- Migration #4 before the API was already recorded (turns 15 and 17).

## 5. Tests

Full record: `stage2/evidence/s2-r2-turn19-tests.txt`.

| Run | Result |
|---|---|
| Declarations contract | **17/17** |
| Delta check | 11/11 |
| Governance | **120/120** (+2: the real invite, report and queue handlers on a real Reader or Showcase manifest) |
| Setup checklist | 17/17 |
| Authority matrix / parity | 6/6 and 7/7 |
| Freeze on `be8ec9bf` | 9603/9603 (isolation 17 clean) |
| **Whole backend vitest** | **2764/2770**, the same 6 inherited failures |
| Legal | no bound file changed; `activationAllowed=false` |

## 6. Proposed register states

| ID | Proposed |
|---|---|
| CP04-DECL-01 | requested → **source-fixed** (server half; the client commands are android's) |
| LG-S-mod-07, LG-ALL-mod-01, LG-ALL-members-10 (Showcase report and queue) | server declaration **source-fixed**; client open |
| LG-ALL-members-11 (Reader/Showcase invites, O3) | server declaration **source-fixed**; client open |
| LG-R-mod-06 (Reader queue) | no server change needed (Reader already declares moderation); client open |
| C6-S2-DECL | CP-04 portion **applied**; CP-07 portion prepared |

## 7. Limits

- No production access, deploy or environment change. Migrations #1–#4 are unapplied.
- The refresh script was not run.
- Existing Verses reach the CP-04 controls only by their next compile or the owner's refresh.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions": measure a change's reach before shipping it. **Decision:** declare in the catalog, prove the stored-manifest difference stays inside the refresh script's guarded paths, and leave the row rewrite to the owner.
- *clarify* › "Errors and permissions": a control appears only where the Verse declares it and the actor may use it, so "not available yet" never becomes a false invitation. **Decision:** the S2-17 client rules.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (declarations only; layouts and schemes are untouched).
