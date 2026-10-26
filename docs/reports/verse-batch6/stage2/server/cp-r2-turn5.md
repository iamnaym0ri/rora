# VERSE-B6S2 revision 2: server turn 5 (26 Oct 2026)

Task `server-continue-after-source` after server-source `eeab1752` (#798). Coordinator scope, in order (directives #120 and #123):
1. the iMac's findings on `c00ed655` (#793, `imac/server-review-c00ed655.md` on `ios/verse-b6-s2` `e827dae5`), plus the W-2 proof on the real admission triggers;
2. the owner's O16 read-only bundle, then the S3 and W-1 diagnoses;
3. the remaining route-level proofs, if they fit (they didn't; §4).

Branch `server/verse-b6-s2`; commit: see the handoff. The iMac re-reviews only this delta.

## 1. SR-C00: the iMac's findings

| Finding | Fix | Proof |
|---|---|---|
| **SR-C00-01** W-2: one file left in a slot above 0 (after removing or replacing one) went to v1, which takes only slot 0, and failed | `reliableSendModel`: no attachment, or one in slot 0, keeps v1 (unchanged). 2–5, **or one in a slot above 0**, uses v2. The model reads the caller's own stage's slot (`actor_user_id` + `verse_id` scoped); a foreign or missing stage stays on v1, which refuses it as before. The slot is the stage's own, so a replay takes the same function. A failed slot read is the typed `503 CHANNEL_HUB_SEND_TEMPORARY_FAILURE`, with nothing written. No restaging; the action id is unchanged | I: 5 new cases (slot 1 → v2; replay; foreign stage on v1; unmigrated → typed 503; failed read writes nothing, through the service). I-PG M10: v1 refuses the slot-1 stage; v2 commits it at position 0, replays it, and serves its bytes |
| **SR-C00-02** W-2: the receipt CHECK accepted `'{}'`, a duplicate pair and a NULL legacy id | The CHECK is now NULL-safe and coalesced to false: one dimension, 1-based, 2–5 entries, none NULL, distinct (pure helper `channel_hub_stage_ids_distinct`), and a non-NULL legacy id equal to the first. Migration #1's hash is refreshed. The header now says "no data dropped": the old CHECKs are replaced by DROP CONSTRAINT + ADD, as the iMac noted | I-PG M9, on the real table: '{}' (legacy NULL and legacy set), duplicate pair, NULL legacy id, mismatched first, NULL entry, non-1-based, six ids → all 23514. Controls: a valid pair and a legacy single pass. **The eeab1752 migration fails five of them** |
| **SR-C00-03** Health: a 25-hour outage in the 24-hour view read as "Rora hasn't checked this Verse yet" | The coverage reader reports the newest tick it saw (`latestTickAt`). `health.coverage.lastCheckInAt` and the summary use it. `monitoring.reason` separates `checking_in` / `no_recent_check_in` / `no_history` / `read_failed` / `unattested`. `lastCheckInBefore` (the read's horizon) covers history older than the read | I through the **real reader and builder**: the 25-hour outage → `stale` with that time; history older than the read → stale + `lastCheckInBefore`; nothing retained → `never`; failed read → `unknown`/`read_failed`; fresh → `current`. Fixture `health.summary.outage` |
| **SR-C00-04** Resources: a failed held-upload read answered `pendingMine: []`, identical to "none" | `pendingMineState` `ok` / `partial` / `unavailable`. On unavailable, `pendingMine` is **`null`**; the shelf still answers. Nobody else's held row is ever read | I: fault only the held read → 200, shelf intact, `null` + `unavailable`; fault the admission read → `partial`, no `_moderation`. Fixture `resources.list.pending-unavailable` |
| **W-2 admission evidence gap** | `channelHubMultiAttachmentPgProof` A1–A6 build a second database with the **real** MEDIA_SAFETY 01 (table and helpers), 04 (hold, record, Hub attachment hold, job, supersede, write guard, release guard, and their triggers), 06 (outbox table) and 07 (release function). Minimal neighbours; `account_is_hidden` answers false | Three bindings → **one** open cumulative admission naming all three objects; the two partial ones are superseded. The message waits unseen (first delivery, `visible_at` NULL, soft-hidden). **No** attachment's bytes are served while checking or refused, and the release guard blocks a back-door reveal (RMS01). The real `media_safety_release_v1` releases it, and then all three are served |

Notes:
- **Limits of the A1–A6 harness:**
  - the automated refusal and the human clear are written under the decision writer, the way 08 and 09 write them, but those two functions themselves aren't loaded;
  - one screening job is written per admission, so the two superseded admissions keep their jobs. That is observed here, not claimed: their release would refuse a superseded state.
- Contracts **S2-6**: C6-S2-W2, C6-S2-HEALTH, C6-S2-RES-PENDING. Ledger: `migrations-stage2.md` #1 hashes, plus owner actions E1 and E2.

## 2. O16: the live read (owner grant, #120)

Four `READ ONLY` sessions (corrected 26 Oct: this said five; one follow-up ran, not two). Each confirmed `transaction_read_only = on` before any query and was rolled back. Credentials were loaded inside the process only, never printed or copied. Railway was read through `/health`, the deployment list and exact-string log searches; **no variable value was read**. Every result is sanitized: `cp-live-facts.md`. Exact queries and outputs: `stage2/evidence/o16/`. The exception ends with this turn.

- **S3 (monitoring): cause found.**
  - The live API (deployment `5a09f517`, R `9a2ca7cc`) logged at start: *"Platform heartbeat and probe writers are DISABLED by DISABLE_PLATFORM_TELEMETRY_WRITERS=1"*.
  - Production last wrote a heartbeat on **3 Sep 19:35Z**. The only later rows came from developer machines (`local.*`, 16 and 26 Sep).
  - The tables, grants and keys are fine.
  - **Fix: the operator removes the variable at release** (E1).
  - A separate read-path failure is logged ("earliest-tick read failed") and is re-checked after E1 (E2).
- **W-1 (works 3485, 3486, 3487): diagnosed, nothing stalled.**
  - Screening ran within 14–53 seconds of each upload.
  - The automated decision held each image **for human review** (`awaiting_review`, `adult_policy_violation`, action `hold_review`).
  - Under O11 they stay hidden until a person decides; nothing was released.
  - New server finding, proposed `LG-S-work-held-01`: the author should be told why their own work shows no picture (§3).
- **Other facts:**
  - **contracts and setup:** every live panel stores contract v2 (S1); every named Verse has a complete instance (S2); setup labels are fixed at creation, with "Choose topics" in 183, 212 and 303 (S8); all 44 Verses are Studio-flagged (S17);
  - **content and people:** BroadR has 4 works but no publication health write, which confirms DIAG-01 live (S4); the description lives in `builder_config.description` (S5); there are 0 member-owned resources (S6), no custom roles (S12), 0 Reader/Showcase reports (S13) and 0 access requests or grants (S14);
  - **settings and media:** the engagement settings table exists (S9); Showcase works have views, Reader has none (S22); 10 managed images are visible in the live library until the CP-03 deploy (S25);
  - **drift and starters:** drift is real (a definition change, or missing starter rooms) but was recorded on every read until the turn-2 fix deploys (S26); caser's July notes came from the owner's own pack import (S27).

## 3. For android (client)

1. **[SR-C00-04]** On `pendingMineState: "unavailable"` (`pendingMine: null`), say "Your uploads being checked couldn't be loaded" with a retry. On `partial`, show the items as "Being checked" without a stage.
2. **[SR-C00-03]** Health: render `monitoring.state` and `reason`. Stale with `lastCheckInAt` → "Last check-in <time>". Stale with `lastCheckInBefore` → "No check-in since before <time>". Show "hasn't checked yet" only for `never`.
3. **[SR-C00-01]** No client change. Keep `maxFiles: 1` until the live receipt.
4. **[W-1 / LG-S-work-held-01]** When the author's own work image is withheld, show "Waiting for a review", not an empty frame. The server field comes in a later source; until then the client has no reason to show.
5. **[S8]** The stored "Choose topics" label stays in older Reader Verses: read the step's id, not its label.

## 4. Limits

- Migrations #1 and #2 are written and proven, **not applied**. E1 (the environment variable) is the operator's, at release.
- **Not reached this turn:**
  - the route-level proofs for the comments toggle, invites, member actions and resource create;
  - custom roles in resource packs;
  - the `LG-S-work-held-01` server field.
- S3's read-path failure isn't diagnosed. W-1's classifier detail wasn't copied: only its action and hold reason.
- No deploy; no write to production; no environment change.

## 5. Proposed register states

| ID | From → proposed |
|---|---|
| SR-C00-01, -02, -03, -04 | open → **source-fixed** (iMac re-review of this delta) |
| W-2 | source-fixed → source-fixed, **evidence gap closed** (real admission chain proven); dependency-live needs the owner's grant |
| LG-ALL-DIAG-02 (S3) | reproduced → **cause found** (live): the writers are disabled by an environment variable; fix = owner action E1 |
| W-1 / S16 | reported → **diagnosed** (live): human-review hold, as designed; the release is the owner's or a moderator's |
| LG-ALL-res-04 | source-fixed → source-fixed (SR-C00-04 closed) |
| LG-S-work-held-01 (new, proposed) | → reported |
| S1, S2, S4–S9, S12–S14, S17, S22, S25–S27 | open → **answered** (live facts) |

**Skills used** (Impeccable `08d5b470`, local kit, text only):
- *harden* › "Input Validation & Sanitization" › "Server-side validation (always): … Validate and sanitize all inputs". Decision: the receipt CHECK enforces its invariant itself, NULL-safe by construction (coalesced), for any writer, not only v2. Proven on the empty, duplicate, NULL and non-1-based arrays, not only the happy path.
- *clarify* › "Loading, empty, and success states": an empty state distinguishes failure from no data. Decision: `pendingMine: null` with `unavailable`, never `[]`; monitoring says `never` only when nothing was ever retained.

Validated by the base-failing tests and the 47/47 pgproof.
