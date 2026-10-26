# VERSE-B6S2 revision 2: server turn 17 (26 Oct 2026), server-contract-request

Task `server-contract-request` (exec `server-mvoy0wnf-7hvtz`), android #864 on server `ad8a093d`. Client `715df451` (product `9dd21b57`, base `33f64105`). All four supplied artifact hashes match.

Coordinator scope:
1. CP03-FREEZE-03, the one named entry;
2. a desk contract check of the RC-S211-01 fix (`createControlRecovery` and the journal exits), with any gap named for android;
3. the small carry items: SR-S214-01, SR-AD8-TEST-01, and the release proposal (#4 before the API).

**Context:** the iMac's #860 passed `ad8a093d` (SR-EE2-02/03, S2-13, the turn-14 proofs).

## 1. CP03-FREEZE-03: accepted, one entry

`embedded.recipe.http.viaImportedHelper`: `[useMemo]` → `[createControlRecovery, useMemo, useVerse]`.
- **Before:** on `715df451` plus this backend, the freeze was 9602/9603. The one failure was this entry, with android's exact before and after.
- **Regeneration check:** a throwaway regeneration in a scratch tree differs from my frozen files **only** in this path. The other differences are source line numbers, which are never applied.
- **Applied:** that path only, with an exact JSON round-trip. **9603/9603** on `715df451`.
- **Routes:** `createControlRecovery` calls only existing routes:
  - `GET /verses/:id/rooms`;
  - `GET /verses/:id/invites`;
  - `GET /verses/:id/moderation/reports/:reportId`;
  - and the surfaces' own declared requests.
- No declaration, new API or authorization changed.

## 2. Desk check of the RC-S211-01 fix (contract truth, C)

| Operation (C6-OPS / S2-11) | What the client does | Verdict |
|---|---|---|
| **Report decision** (PATCH; resend safe: `replayed` or 409) | Reads `GET …/reports/:id` first. Final and not this actor's: shows that decision, no retry. Same values: confirmed ("yours" only when `resolved_by` is this actor, otherwise "who made the change is not confirmed"). Otherwise an explicit **Retry same change** with the journal's unchanged body; a replay never confirms a target effect. `REPORT_NOT_FOUND` (`available:true`) stops truthfully. Before #4, the retry gets `MODERATION_DECISION_UNAVAILABLE` → "Not saved" (§3) | pass |
| **Room / channel edit** (I) | Reads `GET /rooms` (active rooms with active channels nested; the owner's private rooms included). It compares the submitted body: the client trims text and normalizes slugs exactly as the server stores them, so a match is real. Mismatch → explicit same-body retry, then a read | pass |
| **Room / channel create** (D) | Reads; finds by name (room) or slug (channel; the `slug` field is normalized client-side to the server's rule). Not found → explicit retry; a 409 → read again | pass |
| **Archive** (I) | Gone from the active list = done; still listed = explicit retry | pass |
| **Invite create** (read, never re-mint) | Lists existing links (id, tail, status) and **stops**: "Creation is still unconfirmed; a lost share link cannot be recovered". No automatic or derived create | pass |
| **Invite revoke** (I) | The list includes revoked links (the newest 100): `revoked` = done; absent = "unconfirmed" (stops); active = explicit retry | pass |
| **Leftover `submitting` rows** | The same recovery from the journal's url, method and body; unsupported kinds get a **Review fields** exit that settles | pass |
| **No lock without recovery** | Only supported submits are journaled. Others keep the soft lock (Save disabled until an edit). The journal's `action` rows still have no TTL, but every journaled kind now has an exit | pass |
| **Exact grant read** (`ChannelAccessPage`) | Withdrawal recovery now uses `GET …/grants/:userId`: `revoked` / `active` / `none` / `denied` are each truthful, and `unknown` keeps the entry. A page read that fails because `channel_grants` is absent is "unavailable" (S2-14; CP04-GRANTS-UNAVAILABLE-01 is the CP-04 round's) | pass |
| **RC-S211-02 / -03** | `reportStatusMessage` says "the owner" or "someone else" with status words; `mergeReportDecision` keeps the loaded `target_summary` when a decision answer carries `null` (S2-15) | pass, with **RC-REC-01** below |

### RC-REC-01: P2, product (`ModerationReportsPage` recovery and `reportStatusMessage`). It attributes decisions the read can't attribute

Register: **LG-C-mod-03**, LG-ALL-mod-08. C6-S2-GOV-REPORTS (S2-15/S2-16).

**Source (C, `715df451`):** after an uncertain decision, the page confirms only when `resolved_by === userId`, and otherwise shows `reportStatusMessage(row)`. That reads "Already … by someone else." whenever `resolved_by` isn't the owner. Two reachable cases are false:
1. **A non-final status (`escalated`, `reviewing`).** `resolved_by` is null for those, so a person's own committed escalation is never confirmed. It reads "Already escalated to the owner by someone else. Your note has been kept."
2. **The person's own final decision with a different note** (`resolved_by` = them). It reads "Already resolved by someone else."

**Expected (contract S2-16):**
- attribute only from `resolved_by` on resolved and dismissed: "you" when it equals the reader, "the owner" when it equals the owner, otherwise "someone else";
- for non-final statuses, no attribution: "The report is now escalated to the owner." That also means confirming the person's own non-final change by status and note;
- the 409 path is fine, because there the server established that it was someone else.

### Observations (no action needed)

- Invite creation can't be confirmed from the list: a new link isn't distinguishable from older ones without a creation receipt. The client says so and stops. That is the truthful limit.
- Every `action` journal row now has an exit, but they still never expire. A TTL is a client design choice, not a contract need.

## 3. SR-S214-01: a code on the pre-#4 decision refusal

- **The change:** `patchReport`'s decision-unavailable answer (migration #4 not applied) now carries `code: "MODERATION_DECISION_UNAVAILABLE"`. `reason` stays `unavailable`, and nothing is written. The route emits typed refusal codes.
- **Why:** C6-S2-RS classifies a 503 *with* a code as `unavailable` ("Not saved. Try again."). Without one it is `uncertain`, which would have asked the person to check a status that hadn't changed.
- **Checked with android's own `commandOutcome` at `715df451`:**
  - with the code: `unavailable`;
  - the same body without it: `uncertain`.
- **Fixture:** `reports.refused.decision-unavailable`, from the real handler.
- **Contract:** S2-16.
- **Release proposal:** the "without #4" line names the code, and a fixture-free #4 check is added to the verification step.
- **Client:** no change needed. The existing 503-with-code rule handles it.

## 4. SR-AD8-TEST-01: the Leave window in any time zone

- **Background:** the live leave function sets `purge_after = now() + interval '30 days'`, calendar days in the session's zone. L3 asserted exactly 720 hours, which fails across a DST change. The iMac measured 721 hours under America/Chicago (61/62); UTC gives 720.
- **Change:** L3 now asserts the calendar rule (`purge_after = deactivated_at + interval '30 days'`) in the same session, and reports the hours and the zone. `PROOF_SESSION_TZ` runs the whole proof in another zone.
- **Results:**
  - UTC: **62/62** (720 h);
  - America/Chicago: **62/62** (721 h).
- Production's session zone is UTC, so 30 days there is 720 hours.

## 5. Tests

Full record: `stage2/evidence/s2-r2-turn17-tests.txt`.

| Run | Result |
|---|---|
| Freeze on `715df451` | **9603/9603**; operations 18/18 |
| Governance | 118/118 |
| Contract fixtures | 12/12 |
| Report decision proof | 11/11 |
| Panel writes, UTC | **62/62** |
| Panel writes, America/Chicago | **62/62** |
| **Whole backend vitest** | **2762/2768**, the same 6 inherited failures (+1 test, the new fixture) |
| Legal | no bound file changed; `activationAllowed=false` |

## 6. Proposed register states

| ID | Proposed |
|---|---|
| CP03-FREEZE-03 | requested → **accepted** (one entry, 9603/9603 on `715df451`) |
| RC-S211-01 (UX-ALL-RCPT-01, LG-ALL-TERM-02, LG-ALL-members-11, LG-C-recipe-01) | **source-fixed, contract-checked** at the desk; the successor round's delta re-check stays |
| RC-S211-02 / -03 | **source-fixed, contract-checked**; RC-REC-01 open (P2, android) |
| SR-S214-01 | found → **source-fixed** |
| SR-AD8-TEST-01 | found → **fixed** (fixture/environment; not a product defect) |
| RC-REC-01 (new, android) | reported |

## 7. Limits

- This was a desk check: no client code was run beyond `commandOutcome` on one fixture, and no client file was edited.
- Migrations #1–#4 are written, not applied.
- No production access, deploy or environment change.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error Handling" › recovery. Each journal exit was checked against its C6-OPS class, so there is a read before any retry and no derived payload.
- *clarify* › "Errors and permissions": attribution only from what the projection carries (RC-REC-01, S2-16), and a refusal that wrote nothing says "Not saved" (SR-S214-01).

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
