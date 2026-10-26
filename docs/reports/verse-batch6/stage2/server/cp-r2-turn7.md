# VERSE-B6S2 revision 2: server turn 7 (26 Oct 2026)

Task `server-contract-request` (android #807, rebound as #810 to `ce9961cd`). This turn has three parts:
1. **first**, the iMac's open finding on `36899ac8` (#805, `imac/server-review-36899ac8.md` on `ios/verse-b6-s2` `f7945505`; directive #125);
2. android's freeze reconciliation CP03-FREEZE-01 for client `86a9781b`;
3. the classification of the execution normalizer assertion.

Branch `server/verse-b6-s2`; commit: see the handoff.

## 1. SR-D55-01, the pre-migration fallback (P1)

**What the iMac found.** Without `apply_verse_custom_roles_v1`, the route saved governance, read each holder, then sent the whole metadata snapshot to the old membership RPC. A timeout or a reassignment committed between that read and that write was erased, and the answer still said `200 completed`.

**Fix (the coordinator's preference).** Without the function, a change that would clear any holder is **refused before anything is written**:
- `503 {code:"ROLE_REMOVAL_UNAVAILABLE", reason:"holder_clear_requires_upgrade", roles:[{id, holderCount}]}`.
- Everything that clears nobody still saves: new roles, label and capability edits, and removing a role nobody holds.
- The read-only answers (`ROLE_IN_USE`, `ROLE_ID_HAS_HOLDERS`, `REMOVE_ROLE_ID_NOT_REMOVED`, `ROLE_HOLDERS_UNAVAILABLE`) are unchanged.
- The unsafe clear (`verseModel.clearCustomRoleFromMembership`) is **removed**. The holder clear now exists only inside the database function's single transaction.

**Release order, corrected.** **Migration #2 before the API.** The API is safe either way: without #2 it refuses holder-clearing removals. But the owner can't remove a held role until #2 is in. The earlier "either deploy order" claim is corrected in:
- C6-S2-GOV-ROLES (revision **S2-8**);
- `migrations-stage2.md`;
- the draft release proposal;
- `cp-r2-turn4.md` (annotated).

**Residual (named).** Removing a role nobody holds can race with a new assignment of that id, committed between the holder read and the save. The member then carries an id the Verse no longer defines, which grants nothing. Migration #2's assignment check refuses that assignment (RL001).

**Proof (I):** the real roles route over in-memory tables.
- **Both of the iMac's interleavings:** a timeout, or a reassignment, commits right after the holder read. Each answers 503; the concurrent metadata is kept exactly; the membership RPC is never called; governance is unchanged.
- **Changes that clear nobody** save.
- **The database path's answers** are unchanged. `roles.removed.confirmed` is generated from that answer and is identical.
- **Base `ce9961cd`** fails all 4 new cases.

## 2. CP03-FREEZE-01: three helper inventories (client `86a9781b`)

| Destination | Change (`http.viaImportedHelper` only) | Checked |
|---|---|---|
| `sheets.commandPanel` | adds `accepted`, `unavailable`, `intentOutcome`, `isSilentCommandOutcome`; drops `completed` | old = the request's "before"; my regeneration = its "proposed" |
| `embedded.controlSurface` | adds `commandOutcome`, `intentOutcome`; drops `completed`, `failed` | same |
| `embedded.resources` | adds `commandOutcome` | same |

**Accepted, exactly these three entries.**
- In each, `direct` (HTTP) and `viaClient` are identical, and no other field changed.
- The freeze goes from 9600/9603 to **9603/9603** on `86a9781b`.
- Regeneration ran only in a throwaway tree. Its other output, source line numbers in `command-inventory.json` and `intent-surface.json`, is not asserted and was **not** applied.

**Nothing weakens a contract.**
- The dropped names still exist: `commandResult.js` is unchanged since `0e53d65d` and still exports `completed`/`failed`.
- The two modules now go through `commandOutcome.js`, which keeps the same six telemetry states and maps server answers onto C6-S2-RS. It also maps this server's typed answers correctly:
  - `role_removed` → refused_invalid;
  - a coded 503 (`ROLE_REMOVAL_UNAVAILABLE`, `CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE`) → unavailable;
  - an uncoded 5xx → uncertain;
  - 202 → pending_review.
- **No other consumer:** nothing in `rora-admin-portal` or iOS native (android's head and `ios/verse-b6-s2`) imports these helpers. Older installed clients are self-contained bundles.

## 3. Classifications

| Test | Verdict | Evidence |
|---|---|---|
| `commandPanelExecution.contract.mjs` line 224, "every path normalizes into a typed result" | **Obsolete source-text assertion.** The behaviour is kept: `normalizeCommandResult(intentOutcome(raw), identity)` | Restated to accept exactly that wrapping. 145/149 on `86a9781b` and on `0e53d65d`, the same 4 inherited: the APPROVE/DENY arm, attention auto-dismiss, H09 ×2 |
| `commandPanelPhase8.contract.mjs` "[rendering] the body receipt…" (407/408 on `86a9781b`; **not in android's report**) | **Obsolete implementation assertion, restated with an equal-or-stricter guarantee.** The receipt no longer prints raw `applied`/`notApplied` keys (`primary`, `roles_saved`: the metadata the owner asked to remove); it renders `result.message` | Now: the receipt renders `{result.message}`, **every** client `partiallyApplied({…})` call carries a message, and `commandOutcome` builds it from both lists. 408/408 on both clients. Removing one call's message fails it (407/408) |

## 4. O16 provenance (iMac #805)

**The O16 read used four read-only sessions, not five:** schema probe, bundle, S3 catalog and one follow-up. All four are receipted in `stage2/evidence/o16/`. "Five, two follow-ups" was my miscount; it is corrected, with a note, in `cp-live-facts.md`, `cp-r2-turn5.md` and `s2-r2-turn5-tests.txt`. No new access.

## 5. Tests and baseline

Full record: `stage2/evidence/s2-r2-turn7-tests.txt`.
- **Tests:**
  - whole backend vitest **2687/2693**, the same 6 inherited failures (`ce9961cd`: 2685/2691);
  - governance 65/65;
  - Phase 6 39/39, confirmation 31/31, authority 51/51;
  - panel-writes I-PG 31/31.
- **Freeze** on `86a9781b`: **9603/9603**.
- **Legal:** re-bound `verseModel.js`; 4 inherited issues; `activationAllowed=false`.

## 6. For android (client)

1. **Build on this commit.** The freeze accepts `86a9781b` (9603/9603).
2. **[C6-S2-GOV-ROLES]** `503 ROLE_REMOVAL_UNAVAILABLE` maps to `unavailable` in `commandOutcome`, which already handles it. Say "Removing a role that members hold isn't available yet. Nothing was changed." Keep the role in the list. Fixture `roles.removal-unavailable.json`.
3. **[Phase 8]** Keep a message on every `partiallyApplied(...)`: the contract now checks every call.

## 7. Proposed register states

| ID | From → proposed |
|---|---|
| SR-D55-01 (LG-ALL-members-05 / -14) | open → **source-fixed** (fallback refuses before any write; the database path stays the only clear) |
| CP03-FREEZE-01 | requested → **accepted** (three entries) |
| Execution line 224, Phase 8 receipt | classified as **obsolete assertion with evidence**, restated without weakening |

## 8. Limits

- The iMac's review of `ce9961cd` is still running; its findings come separately.
- Migrations #1–#3 are not applied. No deploy; no environment change; no production read.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions" › "Concurrent operations: … Handle race conditions". Decision: where a write can't be made atomic, refuse it before writing rather than narrow the window. Proven with both of the iMac's interleavings.
- *clarify* › "Errors and permissions" (what failed, why, how to recover). Decision: the refusal says nothing was changed and why ("isn't available yet").
