# VERSE-B6S2 revision 2: server turn 12 (26 Oct 2026)

Task `server-contract-request` (android #841, a rebind of #834). It also finishes the interrupted address-review: iMac #835 (SR-C8F-01) and #832 (SR-EE2-01..04), directives #129/#130.

**Recovery.** Two earlier turns were cut off: continue-8 (`server-mvok9o2x`, a session limit) and the address-review (`server-mvoky7mw`, the rora-Server reboot). Their work was in the worktree. I kept all of it: every change was verified before the cut and re-verified after the reboot (fast suites 191/191, then the full runs below). It is committed in three steps: `c5ee6fbc`, `5a5167af`, `02eac877`, then this report's commit. Nothing was discarded.

**Machine after the reboot:**
- `/` 15% used (818G free); `/dev/shm` 0%;
- memory 7.5Gi available, swap unused.

`/tmp` was cleared, and the proof scratch trees were rebuilt.

**Push.** **Blocked.** After the reboot the server's SSH agent isn't running: its socket refuses connections, and the push fails with `Permission denied (publickey)`. Everything is committed locally on `server/verse-b6-s2`; the retry only needs the agent loaded, then a push.

## 1. iMac #832: SR-EE2-01..04

| Finding | Fix | Proof |
|---|---|---|
| **SR-EE2-01** P1: a resolve-only role decided reports it couldn't read | `PATCH …/reports/:id` needs review **and** resolve: `403 MODERATION_REVIEW_REQUIRED` without review, `MODERATION_RESOLVE_REQUIRED` without resolve. No widening; the built-in moderator is unchanged | I: an owner-saved resolve-only role (real `PUT /roles`) → GET 403, PATCH 403, no write; review-only → 403; both → 200. I-PG D10. Base fails |
| **SR-EE2-02** P1: a rival decision committed between read and write was overwritten (inherited race) | `patchReport` compare-and-sets on the status it read. A decision committed meanwhile matches no row; the request re-reads and answers **`replayed`** only if the report holds **this person's identical decision**, otherwise **`409 REVISION_CONFLICT`** (`reason:"decided_elsewhere"`, the committed report through the projection). The same final status from another person, sent later, is the same conflict. The compensation after a failed history write undoes only its own write | I: the iMac's paused-read interleavings (delayed `resolved` / `dismissed` after the owner's resolution → 409, the winner and its one action kept), and the same person's duplicate in flight (→ `replayed`, one action). **I-PG D8/D9 on postgres:17** (the real SQL `UPDATE … AND status = $2`). Base fails all |
| **SR-EE2-03** P1: withdrawal recovery trusted absence from a list capped at 500 | `GET /verses/:id/channels/:channelId/grants/:userId` (owner) → `{status: active \| revoked \| none}`, or `503 CHANNEL_GRANT_READ_FAILED`. The grant table is unique per (channel, user), so this is one exact row. `recipeState.channel_grants_complete` says whether the list is whole | I: 501 grants → the bounded list is incomplete and omits the oldest, while the exact read finds it active; revoked; none. Handler: owner only, 503 on a failed read. Fixtures. Base fails |
| **SR-EE2-04** P2: a replayed report still rewrote the held resource (`changed:true`) | `moderateResource` returns `changed:false` with no write when the held marker is already withdrawn. `replayed` describes the report; `resourceModeration` is the target's own outcome. A target action on a decided report is sent alone (`{resolution_action}`) | I: the repeat → `replayed:true`, `changed:false`, **no write**. Base fails |

**Release copy:** the pre-5-April invite-expiry caveat is restored. Links made before 5 April followed earlier expiry code; whether any is still live is unverified.

## 2. iMac #835: SR-C8F-01 (the inventory overstated coverage)

Corrected in `cp09-write-proof-inventory.md`, with new proofs where they fit:
- **Reader and Showcase work creation** (LG-R/S-recipe-01): proven **in memory only**, by the create-replay tests (I). The database proofs I had cited cover the mutations of *existing* works. **Gap named.**
- **Add-ons** (LG-ALL-SVC-01): **function level**. New: a successful pause then resume, each read back from `verse_service_bindings` (outlet proof **17/17**).
- **Search image** (LG-ALL-design-02): the position credit is removed (it was hero/background through a mocked bridge). New, **route level on the Config Core lane**: the API's release effect writes a released search-slot visual through `PATCH /admin/config`. It reads back in the config and the projection, an unverified URL is refused with no write, and a slot changed meanwhile is kept (V1–V3). **The upload/admission half stays a named gap.**
- **Legacy Customize / Reset** (design-05/06): **closed.** The real `updateVerseAdminConfig` runs on the lane production takes (`authorityAwareWriters` on, per live `/health`), with Verses made canonical by the production cutover (`canonicalizeVerse`). Customize → a new revision with the profile; reset → the next revision with the default accent; a resend with its key → no new revision; a non-owner → nothing written (D1–D4).
- **Reader archive identity** (LG-R-recipe-02): the same route; the archive name reads back, and the Verse name is unchanged (R1–R2).
- **Field-level assertions** completed: M5, C2, F1, P1.

New proof: `tests/verseB6S2AdminConfigRoutePgProof.mjs` **13/13**, on embedded Postgres with the repository's Config Core chain.

## 3. CP03-FREEZE-02 (android #834 / #841, client `0973c1d8`)

**Accepted, exactly one entry:** `embedded.controlSurface.http.viaImportedHelper += useCommandOperation`.
- The request's "before" equals my frozen value. A throwaway regeneration on `0973c1d8` plus this backend equals its "after", and it is the **only** differing path in `destination-behaviour.json`.
- **Freeze 9602 → 9603/9603** on `0973c1d8`. Nothing was regenerated wholesale or relaxed.
- **Consumers:** `useCommandOperation` is the account-scoped recovery journal; it makes no network call and never replays automatically. ModerationReportsPage, ChannelAccessPage and the Showcase runtime use it too, and no admin-portal or iOS code imports it.

## 4. Tests

Full record: `stage2/evidence/s2-r2-turn12-tests.txt`.
- **Behaviour:**
  - governance 114/114; grants 54/54; ops 23/23 (one exact-count assertion restated, stricter);
  - panel-writes I-PG **62/62**; resources 53/53; admin-config route 13/13; outlet 17/17.
- **Whole backend vitest: 2757/2763,** the same 6 inherited failures (`c8f43b1b`: 2743/2749).
- **Node contracts:** Phase 6, confirmation, authority, parity, matrix, operations, all green.
- **Freeze:** 9603/9603 on `0973c1d8`.
- **Legal:** re-bound `verseService.js`, `verseController.js`, `verseModel.js`, `verseResourceService.js`; 4 inherited issues; `activationAllowed=false`.

## 5. For android

1. **Freeze:** build the successor round on this source (once pushed). The freeze accepts `0973c1d8`.
2. **Reports:**
   - On `409 REVISION_CONFLICT`, show the returned `report`'s decision ("Already resolved by …"); never resend.
   - Read `replayed` as the report only, and `resourceModeration` as the target.
   - Send a target action on a decided report as `{resolution_action}` alone.
3. **Access page:** after an uncertain withdrawal, use `GET …/channels/:channelId/grants/:userId`. Never read absence from `channel_grants` as a confirmation; check `channel_grants_complete`.
4. **Roles editor:** a resolve switch without review grants nothing. Show it under "Review reports", or say it needs that.

## 6. Proposed register states

| ID | From → proposed |
|---|---|
| SR-EE2-01 (LG-ALL-members-03, LG-C-mod-03) | reproduced → **source-fixed** |
| SR-EE2-02 (LG-C-mod-03/05, LG-ALL-mod-08) | reproduced → **source-fixed** (I + I-PG race) |
| SR-EE2-03 (LG-C-members-12/13, LG-C-mod-04) | reproduced → **source-fixed** |
| SR-EE2-04 (LG-C-mod-05) | reproduced → **source-fixed** |
| SR-C8F-01 (LG-R/S-recipe-01, LG-ALL-SVC-01, LG-ALL-design-02) | reproduced → **corrected** (the inventory, with gaps named) |
| LG-ALL-design-05/06 | partly proven → server write **proven at route level** (I-PG) |
| CP03-FREEZE-02 | requested → **accepted** (one entry) |

## 7. Limits and what is left

- **Not pushed** (SSH agent): owner action.
- **Left from continue-8:**
  - the CP-07 declarations are only specified (C6-S2-DECL: Showcase moderation and LG-C-recipe-05's two `autoFocus` lines), to be applied with android's round;
  - LG-S-recipe-02 (O13) is not prepared;
  - the server half of LG-R-recipe-03 (curator) carries from set 1 (S2-R-FAV, I).
- **Still not database-proven:** the search-image upload/admission half; Reader and Showcase work creation.
- Migrations #1–#3 not applied; no deploy, environment change or production read. The `/health` HTTP check was read once, for the variant flags.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions" › "Concurrent operations: … Handle race conditions" and "Permission boundaries". Decisions:
  - compare-and-set instead of read-then-write, proven on real SQL with a paused request;
  - both sides of the gate tested with one-sided custom roles;
  - a capped list declared incomplete instead of read as absence.
- *clarify* › "Errors and permissions". Decision: a conflict returns the decision that won, so the person sees what happened instead of "try again".

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
