# VERSE-B6S2 revision 2: server turn 22 (26 Oct 2026), server-contract-request

Task `server-contract-request` (exec `server-mvpm8jrb-e6joa`), android #892 (CP03-FREEZE-WIN-01, client `b396a8ab60fe6fcd03a7ec69ff8b847114a2ba01` on base `aa9a7b8a` and server `7f8e1121`). It is the critical path: android's gated Windows build aborted in my freeze scanner, so the A16 round could not be built.

Coordinator scope:
1. CP03-FREEZE-WIN-01, portably, with win32 and posix tests;
2. ship SR-ROLES-CAS-01 in this source (roles are CP-04, so android adopts it in this round);
3. annotate SR-FREEZE04-MIX-01 (iMac #890).

**Commits** (base `7f8e1121`):
- `478c6674`, `5b2ca9ee` (SR-ROLES-CAS-01, turn 21);
- `41f7e7e1` (portable scanner paths);
- `67566b6e` (file-URL imports);
- then this report's commit.

The iMac's #890 passed `7f8e1121`.

## 1. CP03-FREEZE-WIN-01: fixed in the scanner, portably

**Cause** (android's repro confirmed):
- `resolveModule` sliced the src root's length off an absolute path and stripped only `/`.
- On Windows that leaves `\commands\commandConfirmation.js`, which `resolve` treats as drive-rooted: `C:\commands\…`, ENOENT.

**Same pattern, second place:** `intentSurface.mjs` built its frozen `emittedFrom` paths with the same slice. Once resolution worked, Windows would have produced backslash paths and failed the intent-surface comparison.

**Change:**
- `commandPanelFreeze/paths.mjs`:
  - `posixRelative(root, file, impl)` returns a `/`-path, or null outside the root;
  - `resolveModuleIn({srcRoot, impl, exists}, fromFile, spec)` does extension probing, accepts a file only (never a directory), and returns null outside src.
- Both take the path implementation, so the win32 shape is tested on any machine.
- `destinations.mjs` and `intentSurface.mjs` use them. **No scanner rule changed, no frozen value changed, nothing regenerated.**

**Also portable now:** Phase 4, Phase 6 and Execution imported raw absolute paths, which Windows ESM refuses (`protocol 'c:'`). Android needed a local adapter to run Phase 6. They now import `pathToFileURL(...).href`, as the build-gate tests already did. No assertion changed.

**Scanner contract: 21/21** (was 12/12):
- P1–P5 and N1–N5 unchanged.
- **W1–W3**, win32 and posix each: an import with and without its extension; a sibling import; an escape from src and a missing module are null.
- **W4:** the `emittedFrom` shape is identical on win32 and posix.
- **W5, negative control:** the replaced slice reproduces android's `C:\commands\…`.
- **W6, static guard:** no freeze module or command-panel contract slices a root path or imports a raw path. It flags all four previous files.

**Freeze** (`test:command-panel-phase2`):

| Client | Isolation | Operations | Freeze |
|---|---|---|---|
| `aa9a7b8a` | 17 clean | 18/18 | **9813/9813** |
| `b396a8ab` (android's round) | 17 clean | 18/18 | **9813/9813** |
| `b396a8ab`, every src text file converted to CRLF (the Git for Windows checkout shape) | 17 clean | 18/18 | **9813/9813** |

The role-copy change moves no frozen value, so there was nothing to reconcile.

**Limit:** this is the win32 path shape driven through `path.win32`, plus a CRLF tree, on Linux. The Windows run itself is android's gated build.

## 2. SR-ROLES-CAS-01 ships in this source (contract S2-19)

It is unchanged from turn 21 (`478c6674`):
- `rolesRevision` on GET/PUT `/roles`;
- an optional `expectedRolesRevision` → `409 {code:"REVISION_CONFLICT", reason:"roles_changed", roles, rolesRevision}`, nothing written; malformed → `400 ROLES_REVISION_INVALID`; without it, nothing changes;
- migration #2 amended (`p_expected_roles` under the row lock; sha256 `f0b74f2b…`, rollback `efa74cba…`). Written and proven, **not applied**.
- Proofs: 22/22 (with a lost-update negative control) and the route proof 64/64 (62/64 on `7f8e1121`).

**Android, in this CP-04 round:**
- send the editor's `rolesRevision` with each save;
- on `REVISION_CONFLICT`: reload, keep the draft, and say the roles changed;
- the fixture is `roles.refused.revision-conflict`.

The contract's client line now says the CP-04 round.

## 3. SR-FREEZE04-MIX-01: annotated (no frozen-value or client change)

`evidence/cp03-freeze-04/SR-FREEZE04-MIX-01.md` records the measurement for `sheets.commandPanel.http.direct`:

| Tree | Routes |
|---|---|
| frozen at `174f0b6a` | 1 |
| `be8ec9bf` + the new scanner | 14 (13 scanner-only) |
| `aa9a7b8a` | 16 |

The 2 client routes are `GET …/invites` and `GET …/rooms`: android's new `ModerationReportsPage` calls the existing `createControlRecovery`.

**Precise count: 93 intended + 70 scanner-only + 1 mixed, 0 unclassified.** `classification.json` stays as reviewed.

## 4. Tests

Full record: `stage2/evidence/s2-r2-turn22-tests.txt`.

| Run | Result |
|---|---|
| Freeze on `aa9a7b8a`, `b396a8ab`, `b396a8ab` CRLF | **9813/9813** each; operations 18/18; isolation 17 clean |
| Scanner contract | **21/21** |
| On `b396a8ab`: Execution / Phase 4 / Phase 6 / Phase 8 / Interpretation | 146/150 (4 inherited) / 17/18 (`storedBytes`, inherited) / **39/39** / 408/408 / 35/36 (inherited) |
| Authority parity / matrix | 7/7, 6/6 |
| **Whole backend vitest** | **2773/2779**, the same 6 inherited failures |
| Legal | no bound file changed this turn; `verseModel.js` re-bound in turn 21; `activationAllowed=false` |

## 5. Proposed register states

| ID | Proposed |
|---|---|
| CP03-FREEZE-WIN-01 | reproduced → **source-fixed** (server; android's Windows gated build confirms) |
| SR-ROLES-CAS-01 | source-fixed → **published** in this source; the client half is android's in this CP-04 round |
| SR-FREEZE04-MIX-01 | reported → **annotated** (no value change) |
| CP04-ROLES-COPY-01 | **source-fixed** (android, `b396a8ab`): Phase 6's strict copy check is 39/39 there |
| SR-TEST-INH-01 | unchanged: the inherited red checks |

## 6. Limits

- Windows itself isn't run here. W1–W6 drive the win32 path shape, and the CRLF tree covers the line-ending shape.
- The round-contract on android's CP-04 round (its per-setting proof table) is a separate turn.
- No production access, deploy or environment change. Migrations #1–#4 are written, not applied.

**Skills used** (Impeccable `08d5b470`, text only): *harden* › "Edge Cases & Boundary Conditions" (platform differences and inputs outside the expected root). **Decision:** the path helpers take the platform as a parameter and refuse anything outside src. The negative control (W5) and the static guard (W6) keep the defect from returning.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
