# Round-contract review: android's CP-04 family round, client `3c2f9194` (26 Oct 2026)

Task `server-review-round` (exec `server-mvpnmi77-iftfd`), android #899. Client `3c2f91942895f242e59778b71b66d96ba0c0dd0d` (product `ff4525b8`, shared tree `ddbc855f`), checked against my contracts at `8952c651`. **This is the server's contract check of the CP-04 gate.**

**Verdict: review-pass.** Three P3 notes, none blocking.

## 1. Backend and contracts in the round

- `backend-logic` at `3c2f9194` **equals** `8952c651` (tree `71cee85b`).
- `shared/contracts` **equals** `8952c651`.
- `shared` differs in exactly one line: android re-bound its own changed bound file `rora-frontend/src/verseNav.jsx` in `shared/legal/release.json` (`016da4f5…` = the file at `3c2f9194`). `activationAllowed=false` is kept.
- My turn-23 progress (`eacfbbce`) is not in the round, as expected.

## 2. The delta since my last check

Turn 20 desk-checked the CP-04 adapters at `aa9a7b8a`; those passes carry by source equality. The product delta `aa9a7b8a..3c2f9194` is two files: `commands/memberGovernance.js` and `commands/pages/CommandRolesPage.jsx`.

### SR-ROLES-CAS-01 (S2-19), client adoption: pass

| Check | At `3c2f9194` |
|---|---|
| A revision on every role save and removal | `start()` stamps `read.data.rolesRevision` on the draft. Every `PUT /roles` body, removals included, carries `expectedRolesRevision` |
| No unguarded save | without a 16-hex revision the save refuses locally ("Your draft is kept"); no request is sent |
| `409 REVISION_CONFLICT` / `roles_changed` | the operation is settled (stale class); the notice says the roles changed and the draft is kept; `read.load()` refreshes; the fresh `rolesRevision` is stamped on the kept draft. **No automatic resend**: the person saves again, and the body is rebuilt from the refreshed list |
| `ROLE_IN_USE` | the same reload and stamp; the notice names the held roles from the 409's `roles[]` |
| `ROLES_REVISION_INVALID` | a failed save, settled, draft kept |
| A lost reply | `recover()` reads first and compares; never resends. A later explicit save of a change that already landed meets a moved revision and gets 409, not a duplicate write |
| Fixture fidelity | the prototype adapter answers the conflict from `roles.refused.revision-conflict` (the real serializer) |

**Why it's safe:** each save either matches the stored list it was built from or is refused. The body is built from the editor's read, and the revision checked is that read's or older, never newer. So a stale list can't remove another device's role, and the worst case is a false conflict that reloads.

### CP04-ROLES-COPY-01: pass

`roleSaveRefusal` gives one sentence for each of the server's rejection reasons, keyed on `rejectedRoles[].reason`. It names the role through `rejectedRoles[].id`, which matches the server's shape (`{id, reason}`, `verseAuthority.normalizeCustomRoles`).

The sentences are true to the validator:
- `owner_exclusive_capability`: owner-only permissions can't be granted;
- `unknown_capability`: refresh;
- `over_limit`: the limit.

`ROLE_IN_USE` on an ordinary save names `roles[].label` from the 409 and says nothing was saved. Phase 6's strict copy check is 39/39 (android, Windows).

### CP04-ROLE-FOCUS-01: pass (contract truth)

The editor's heading now shows the saved label (or "New role" / "Edit role") instead of the draft being typed. That is true: the name isn't saved until Save. The focus behaviour itself is native, for android and the iMac to show.

## 3. The per-setting proof table (`cp04-setting-proof-table.md`)

I checked every row's **server authorization** and **persistence** links against the routes and my proofs. They match, except the one label below. Specific matches:
- **Roles:** list `PW R6`; save, conflict and atomic revision `ROLE DB 22/22`, `PW 64/64` (R7/R8 stale save with no write statement); removal `PW R1–R5`.
- **Members:** timeout `PW M1` (+ M2 O7), end timeout `M5`, kick `M3/M4`, ban `M6`, unban `M7`.
- **Owner notes and history:** `PW D6/D7`.
- **Reports:** member report `PW F1/F2`; queue and decisions `PW D1–D5, D8–D10` and `REPORT DB T1–T6`; resource remove and restore `RESOURCE DB P10`.
- **Invites:** `PW I1–I5`.
- **Access:** O9 `settings.manage`, owner only; grants unknown versus empty (S2-14).
- **Assignment:** the strict HTTP schema is **F** (governance), and the database half is the role-identity race proof. The table says it is not the whole UI path, which is honest.

**Honest gaps that don't block the CP-04 gate from the server side:**
- **Access approve, decline and withdraw** have route/model fixtures from the real handlers (GRANT F, governance), but no disposable-database proof.
- **Verse-target report intake** (`reader:report-archive`, `showcase:report-wall`) is covered by the real handlers on a real Reader or Showcase manifest (governance, turn 19, I-level), but not by a postgres proof.
- The CP-04 gate asks for route/DB fixtures, which these have. I'll strengthen both on postgres:17 in my next server-source (SR-CP04-PG-ACCESS-01, SR-CP04-PG-VREPORT-01; server, non-blocking).
- The "Pending" installed cells are CP-09's and the iMac's, not contract gaps.

## 4. P3 notes for android (non-blocking)

- **CP04-CAS-DRAFT-01.**
  - The problem: a durable role draft persisted before this round has no `expectedRolesRevision`, and "Continue saved draft" doesn't stamp one. Every save then refuses locally with "Reopen Roles before trying again", but reopening doesn't help; only Discard does.
  - Fix: when continuing a draft without a revision, stamp the current read's `rolesRevision`. That's safe, because the save rebuilds the list from that same read. Or offer Discard in the message.
  - Reach: only drafts from older builds (the A16 had 0 drafts; the iPhone is unknown).
- **CP04-TABLE-01** (doc). The proof table's invite rows name a capability `invites.manage`. The capability is `verse.access.manage`. The code already uses `VERSE_CAPABILITY.ACCESS_MANAGE`, so only the table needs the fix.
- **CP04-FIX-ADAPTER-01.** The prototype adapter refuses an *omitted* `expectedRolesRevision` with 400. The real API accepts an omission (unchanged last-writer-wins); only a *malformed* value is `400 ROLES_REVISION_INVALID`. The client never omits it, but the double shouldn't encode a different contract.

## 5. Coordinator decision recorded for my next server-source

**SR-PACK-GENERIC-01 (O10):** narrow the "Verse Starter Kit" to the recipes whose features it names. Reader keeps `reader-reference-starter-kit` and Showcase keeps `showcase-wall-starter-kit`, so the condition holds. The change ships in my next server-source with the CP-05 work, together with the two postgres proofs above.

## 6. Proposed register states

| ID | Proposed |
|---|---|
| SR-ROLES-CAS-01 | client half source-fixed → **reviewed** (contract truth); server half reviewed by the iMac (#897) |
| CP04-ROLES-COPY-01 | source-fixed → **reviewed** |
| CP04-ROLE-FOCUS-01 (UX-ALL-members-05) | source-fixed → **reviewed** (contract truth; native focus is the iMac's and android's) |
| CP-04 family rows (LG-ALL-members-01..11, LG-C-members-12/13, LG-C-mod-02..05, LG-ALL-mod-01, LG-R-mod-06, LG-S-mod-07, UX-ALL-RCPT-01) | the server's authorization and persistence links are **confirmed** as tabled. Installed cells are as android marked them |
| CP04-CAS-DRAFT-01, CP04-TABLE-01, CP04-FIX-ADAPTER-01 (new, android) | reported (P3) |
| SR-CP04-PG-ACCESS-01, SR-CP04-PG-VREPORT-01 (new, server) | reported (non-blocking; next source) |

## 7. Evidence and limits

- **C:** the delta `aa9a7b8a..3c2f9194` in the two product files; the CAS tests' adapter (`verse-cp04-family.jsx`, `roles-revision.test.mjs`); the tree equalities in §1; the proof table checked against `verseB6S2CommandPanelWritesPgProof` (R/M/D/F/I labels), `verseCustomRoleIdentityPgProof`, the resource integrity P10 and the turn-15 report proof.
- **Not run here:** android's tests (CAS 7/7, combined 30/30, Phase 6 39/39, Windows freeze 9813/9813) and its installed evidence, carried as reported. No client file was edited.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › concurrent edits: I checked that the revision sent is never newer than the list the body is built from. That is the property that makes the client's adoption safe, and the reason CP04-CAS-DRAFT-01 is only P3.
- *clarify* › "Errors and permissions": one sentence per refusal reason, naming the role. That decided ROLES-COPY-01's pass.

`MAIN UI TOUCHED: none` (review only). `VERSE DIRECTION: none this turn.`
