# #2965: does "Start my taste over" leave learning paused? (4 Dec 2026)

Follow-up to release 2.2.19z.19 (`docs/reports/release-2219z19-2026-12-04.md`). Server agent, rora-Server. Evidence:
`docs/reports/refine-2965-taste-reset-2026-12-04/` (read-only SQL and outputs, the restore SQL, its rehearsal and apply output).

## Outcome

| Item | Status |
|---|---|
| 1. State the reset left on 28 | **Learning paused, not only reset.** `taste = {"resetAt": "2026-12-04T10:17:21.717263+00:00", "tracking": false}`. No in-app way to resume |
| 2. Defect or design | **Design, stated in the live Privacy Policy and in the Settings copy. Nothing changed, no release** |
| 3. Restore 28 | **Done 10:30:18Z.** Settings back to their pre-smoke values; learning writes allowed again. Cleared events stay cleared. Account 30 not touched |

## 1. What the reset does (live, read-only)

- **`apply_verse_learning_reset`** runs BEFORE UPDATE on `verse_user_settings`. It does two things:
  - **When `taste.resetAt` first appears:** it deletes the covered history and profiles, then writes
    `taste.tracking = false` and `taste.resetAt = clock_timestamp()`.
  - **On every later UPDATE while `resetAt` is held:** it rewrites `tracking = false` and the original `resetAt`, even if
    the client sends `tracking: true` or clears the field. Its comment says why: *"MVP containment: old work has no
    generation token. Preserve the reset boundary even if a client clears settings or tries to resume immediately."*
    Background work computed from pre-reset events could otherwise write the cleared learning back.
- **`account_learning_allowed`** returns false while `verse_user_settings.taste.tracking = 'false'`. Every learning write
  then goes through `guard_learning_write` and is silently dropped (RETURN NULL). That covers 11 tables, among them
  `verse_feed_events`, `verse_hub_events`, taste profiles and checkpoints, tag weights, Verse stats, tracker snapshots and
  search history. So learning really stops: no new events are collected.
- **Why both readings were "right":**
  - `evaluateTrackingControls` (`trackerSnapshotContract.js:239`) pauses only on `tracking === false`. The trigger is what
    writes that `false`.
  - `resetAt` *is* a cutoff in the JS (`advanceCoreLongTerm`, `windowStart`), so learning could resume from it. The
    database never lets it resume.

## 2. Design, not defect: where it is stated

- **Privacy Policy r20 (in effect since 2 Dec), "Recommendations, inferred interests and your controls":** *"A reset
  removes the covered history and profiles and keeps learning paused; restarting learning after a reset is temporarily
  unavailable."*
- **Aesthetic Verse Settings, phone** (`AestheticPhoneSettings.jsx:246-252`):
  - "Start my taste over", hint *"Clears covered learning history and inferred profiles. Learning stays paused after reset
    during this MVP. Your posts and saves are untouched."*
  - "Learn from what I do here", hint *"… Learning stays paused after reset during this MVP."*
- **Settings declaration** (`verseSettingsDeclaration.js:316-330`) and **desktop** (`settingsBlock.jsx:1196`): same copy.
  The toggle's description adds *"Restarting learning after a reset is temporarily unavailable."*

**What the user sees after a reset:**
- Under "Start my taste over": "Last reset <date>".
- "Learn from what I do here" is **off and greyed out**, with the paused-after-reset hint.

**How they resume:** they can't, in the app or through the API. The switch is disabled, and the trigger re-holds the
pause on every save. The policy calls this "temporarily unavailable". Today the only ways back are account deletion or a
staff database change like the one in §3.

**Who is affected:** in production, the only `verse_user_settings` row that ever carried `taste.resetAt` was account 28's
(the z.19 smoke). After the restore, no row does. No real user has pressed it.

**For the owner, if this should change:** making learning resume after a reset is a product change (and a Privacy Policy
change, since r20 states the pause). It also needs the generation-token work the trigger names before the pause can
safely go. Not done here, as instructed.

## 3. Restore of account 28 (owner-ordered; `check_go production-migration` go)

Pre-smoke values were read at 10:09:47Z (z.19 `pre-deploy.txt`): `taste.resetAt` and `taste.tracking` both absent. The
API then answered `tracking: true` (the default) with no `resetAt`.

**One transaction, as postgres on the data VPS** (`apply.sql`; rehearsed first with ROLLBACK, `rehearse.out`):
1. `lock_timeout` 3 s.
2. `ALTER TABLE verse_user_settings DISABLE TRIGGER apply_verse_learning_reset`. Inside the transaction only, so no other
   session ever saw the trigger off.
3. A one-row UPDATE: 28's `aesthetics` row, matched on its exact `resetAt`. It removed `taste.resetAt` and
   `taste.tracking`; the `taste` object, left empty, was removed.
4. `ENABLE TRIGGER`, then COMMIT.

| Setting (28, `aesthetics`) | Before the smoke (10:09:47Z) | After the smoke | After the restore (10:30:18Z) |
|---|---|---|---|
| `taste.tracking` | absent (on by default) | `false` | **absent (on by default)** |
| `taste.resetAt` | absent | `2026-12-04T10:17:21.717263+00:00` | **absent** |

**Verified (read-only, `post.out`):**
- trigger `apply_verse_learning_reset` enabled (`O`);
- `account_learning_allowed(28, 'aesthetics')` = **true** (was false);
- rows anywhere with `taste.resetAt` = 0;
- 28's `verse_feed_events` 0 and `verse_hub_events` 0: **the cleared events stay cleared**.

Untouched: the `updated_at` trigger ran as normal; `rora_main_settings`, 28's persona settings, `learning_cleanup_state`;
**account 30**.

## Not changed

No code, no migration file, no API or website release. `server/refine` carries only this report.
