# VERSE-B6S2 revision 2: server turn 21 (26 Oct 2026), server-continue-after-source

Task `server-continue-after-source` (exec `server-mvpkwuen-trphk`), on my server-source #883 (`7f8e1121`).

**Coordinator note:**
- The next turn is the round-contract on android's CP-04 round, which is bound to `7f8e1121`. A new server-source now would put that round on a stale base.
- Carry SR-ROLES-CAS-01 into the first CP-05 server-source.

**So this turn prepares SR-ROLES-CAS-01 on the branch and does not publish a server-source.** It ships with the first CP-05 server-source. Commit `478c6674`, then this report's commit. Base `7f8e1121`.

## SR-ROLES-CAS-01: an optional roles revision (CP-04/CP-05 boundary; additive)

**Defect (turn 20, P3):**
- `PUT /verses/:id/roles` replaces the whole list with no revision.
- The role editor holds its read while a draft exists.
- So a save from a stale list removed a role another of the owner's devices had added meanwhile. A held role was refused `ROLE_IN_USE`; an unheld one was removed silently.

**Change (C6-S2-GOV-ROLES, contract S2-19):**

| Part | What |
|---|---|
| `GET /roles` and a saved `PUT` | carry `rolesRevision`: 16 hex, the canonical-JSON hash of the **stored** list (`configCore/canonicalJson`), so every write path moves it |
| `PUT {…, expectedRolesRevision}` | a mismatch → `409 {code:"REVISION_CONFLICT", reason:"roles_changed", roles, rolesRevision}`, nothing written (the `stale` class of C6-S2-RS); malformed → `400 ROLES_REVISION_INVALID` |
| without `expectedRolesRevision` | **unchanged** (an older client keeps last-writer-wins) |
| migration #2 (written, never applied) | `apply_verse_custom_roles_v1` gains `p_expected_roles jsonb DEFAULT NULL`. When it is given, the stored list must equal the API's read under the Verse row lock, or the function returns `REVISION_CONFLICT` and writes nothing. The draft 4-argument overload is dropped first: it exists only where the draft was applied (never in production), and leaving it would make a call ambiguous. The rollback drops both signatures |

**Why it lives in the database function:**
- An API-only check leaves a window between its read and the write.
- R10 shows that window on two real connections:
  - **with** `p_expected_roles`, the second save waits, then gets `REVISION_CONFLICT`;
  - **without** it, the second save overwrites the first. That is the defect, kept as a negative control.

**Re-hashed migration #2** (release proposal §2 and `migrations-stage2.md` updated):

| File | Old sha256 | New sha256 |
|---|---|---|
| #2 | `ef15dec2…06d0` | `f0b74f2b882cdaa1be906809c990f0021630a457d856c9d1b9dc53f2d3c82fc1` |
| #2r | `0ee82234…c8fd` | `efa74cbafbca9c59178f544b5923bc28ae16a98eba00bc31fa63a0c399df0306` |

Sensitivity is unchanged (auth semantics, owner-decided under #134 D1). A new owner-run check: after applying, the 5-argument signature is the only overload.

**For android (CP-05 round), from S2-19:**
- send the `rolesRevision` the editor read with every role save;
- on `REVISION_CONFLICT`: reload, keep the draft, and say the roles changed;
- read the fixture `roles.refused.revision-conflict`.

`commandOutcome` already classifies `REVISION_CONFLICT` as `stale`.

## Tests

| Run | Result | Negative control |
|---|---|---|
| `verseCustomRoleIdentityPgProof` (postgres:17) | **22/22** (was 15/15): R9 compare-and-set; R10 two connections; R1 draft overload replaced, one 5-arg function, a 4-arg call resolves to it | R10 without `p_expected_roles` reproduces the lost update |
| `verseB6S2CommandPanelWritesPgProof` (route handlers, postgres:17) | **64/64** (R7 stale save 409, no write statement; R8 fresh save through the function with `p_expected_roles`, revision equal to the next GET after a real jsonb round-trip) | the same file on `7f8e1121`: **62/64**, R7/R8 fail (the stale save lands, greeter removed) |
| Governance (vitest) | **129/129** (+9: revision on GET/PUT, stale 409 with nothing written, unchanged without it, the database path's under-lock conflict, `p_expected_roles` only on request, four malformed values) | none |
| Contract fixtures | 12/12; `roles.removed.confirmed` gains `rolesRevision` (additive); new `roles.refused.revision-conflict` | none |
| Freeze on `aa9a7b8a` | 9813/9813; operations 18/18; isolation 17 clean (no wire shape the freeze reads) | none |
| Authority parity / matrix; scanner | 7/7, 6/6; 12/12 | none |
| **Whole backend vitest** | **2773/2779**, the same 6 inherited failures | none |
| Legal | `verseModel.js` re-bound (`ad4b8a5f…`); `checkLegalRelease`: the 4 inherited issues; `activationAllowed=false` | none |

Evidence (appended runs): `stage2/evidence/s2-sr-d55-role-identity-pgproof.txt`, `stage2/evidence/s2-cp09-panel-writes-pgproof.txt`.

## Proposed register states

| ID | Proposed |
|---|---|
| SR-ROLES-CAS-01 | reported → **source-fixed** (server; ships in the first CP-05 server-source; the client's adoption is android's CP-05 round) |
| C6-S2-GOV-ROLES | S2-19 (additive) |

## Limits

- Not published as a source this turn (coordinator note).
- The iMac reviews the migration #2 delta with the CP-05 server-source.
- `PATCH /admin/config` `governance.roles` moves the revision but has no compare-and-set of its own. The Command Panel doesn't use it for roles.
- No production access, deploy or environment change. Migrations #1–#4 are written, not applied.

**Skills used** (Impeccable `08d5b470`, text only): *harden* › "Edge Cases & Boundary Conditions", concurrent edits. **Decision:** the compare-and-set lives where the write is serialized (the row lock), and the read-time check alone isn't called atomic.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
