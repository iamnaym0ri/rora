# Owner rollout — protected data, September 14, 2026

> **⟳⟳ COMPLETED 2026-09-17.** All ten steps ran green against production on the candidate
> `01dff2480fbd5b3cd40dedeb5c15c2c97e0f18f6`. Sealed modes serve; every readable identifier, birthday, address
> copy, message body and preview is retired; a sample of 106 envelopes opens with the deployment keys; production
> health is clean. Per-step results:
>
> | step | result | note |
> |---|---|---|
> | 1 preflight | 10/10 | needed `railway login`; the script reads the cached token and never refreshes it |
> | 2 push | — | also carried the appearance theme and three pre-push fixes |
> | 3 verify-deploy | 9/9 | post-deploy A01–A10 39/40, browser receipt done by the owner |
> | 4 backfill | 12/12 | one pass, 0 raced, 0 failed |
> | 5 recovery + precheck | 11/11 | point `rora-recovery-20260917T011313Z.cms` post-dates the backfill |
> | 6 sealed SQL | 13/13 | compatible 27/27 after |
> | 7 sealed modes | — | owner, in Railway |
> | 8 verify serving | 7/7 | see the `MODES_AT` note in step 8 |
> | 9 retire | 10/10 | 238 readable values emptied, 0 refused; sealed 34/34 |
> | 10 post-verify | 7/7 | 106/106 envelopes open |
>
> **Now due:** the Privacy r8 candidate's #p12 describes this completed state and may become active — that is the
> owner's wording review and publication decision (§C, `policy-redline.md`). **Section D** becomes actionable once
> the pre-step-9 recovery points age out, normally about seven days.
>
> **One incident, resolved:** `SESSION_DATABASE_URL` pointed at `rora-data-vps.tail3e8e6b.ts.net` directly, which
> Railway cannot resolve — every other data connection goes through the `rora-tail-pg` sidecar. The old build never
> read that variable, so the fault was latent from 14 Sept and surfaced as an authentication outage the moment the
> candidate deployed. Repointed at `rora-tail-pg.railway.internal:6543`, keeping the narrow role. Preflight had
> passed it because its check is `Boolean(vars.SESSION_DATABASE_URL)` — presence, not reachability.

This is the one executable sequence for the parts that depend on your application deployment. Everything that
could be done without it is done and listed in section A. Every `protectedRollout.mjs` step checks its own
prerequisites, prints each check, and exits non-zero on any failed check. Nothing in it prints a key, an address,
a message or a token.

**Names.** Railway project **reasonable-integrity** (`694d97d3-76cc-4fac-a1e0-1c376221b722`), production environment
`85b92c97-449a-42ec-9919-0be2d81e43b8`. Services that build the backend and redeploy on a push: **rora**
(`6c69ae7e-7a42-40a1-9cf7-45936d7e298c`), **verse rec worker** (`26a2ef99-1d85-41e3-abd9-410055bc19cc`), **scrapper**
(`20b62884-b3e0-4fb3-93f9-fa5f7b6e0d38`). Services with their own roots, not touched by this rollout: **builder**
(`/aestheticBuilder`) and **adorable-analysis** (`/embed-worker`). **audience daily** (`d781f166-00c8-4316-aa08-3db476e1557d`)
stays paused. Data VPS `rora-data-vps` (`ssh -o HostName=100.115.119.16 rora-vps`). Tools:
`backend-logic/scripts/protectedRollout.mjs` and `backend-logic/scripts/protectedDataMigrations.mjs`
(ledger `public.rora_legal_migrations`).

**Changed on 14 Sept by the closure pass** (each change is marked ⟳ below; [CLOSURE.md](CLOSURE.md) has the reasons and evidence):
three more compatible migrations are applied and `verify` now has 29 checks (A); the backup job's retention rule and
review are installed, and steps 1, 5 and 10 also require its review to be clear; the sealed-phase SQL file changed and
was rehearsed with the new migrations present (6); retained recovery points can include one kept past seven days
while backups fail (10, C); the Privacy r8 candidate describes the state after step 10 and must not become active
before it passes.

**⟳⟳ Changed on 16 Sept, before the push.** A pre-push review of this range found three things worth
correcting first; each is marked ⟳⟳ below.

1. **The compatible check count is now 27, not 29.** Two invite-token invariants — "no `verse_invites` row holds
   a plaintext token" and "every row has a token hash" — asserted something that is *false while the old build is
   still serving: it mints a plaintext `token` with no hash. A single Verse invite created before step 2 would have
   made `verify` fail and frozen every gated step from preflight onward. Both moved to the sealed-phase list, where
   they are true once the candidate is the only writer and the backfill has run. Sealed is still 34/34, so step 6's
   figure is unchanged.
2. **The verification-code address filter is quoted.** In `dual` — the mode this push turns on — the address went
   into a PostgREST `or=(...)` string unescaped, where `,` and `)` are grammar. It now uses the same
   `quoteFilterValue` the reservation filter already used; that helper moved to `protectedFields.js` so there is one
   copy. Covered by `tests/verificationCodeFilter.test.mjs`, which fails against the unquoted form.
3. **CI runs the protected-data contracts.** `rora-baseline.yml` never ran `test:protected-data`, so nothing stopped
   a later commit changing how a value is sealed. It runs now (78 checks, no Docker); the `:pg` proofs stay a
   local/rehearsal gate.

4. **The service refuses to start in production without its keys and modes.** Only the DATA family was checked at
   boot. `RORA_VERIFIER_KEY_ACTIVE` is read with no mode gate by every signup, password reset and 2FA enrolment, so
   a variable that failed to propagate produced a process that booted, answered `/health` 200, and then failed every
   auth request. And both mode variables defaulted to `off`, which writes plaintext into a schema that looks sealed
   with nothing in the logs to say so. Sessions failed closed while fields and conversations failed open; that
   asymmetry is now gone. In production all three families must be present and both modes must be stated outright.
   Only `rora` runs `server.js`, so the two workers are unaffected. Preflight confirms this deploy already satisfies
   it, so the assertion should never fire — it is there for the next config change, not this one.

Still open, deliberately: the sealed-signup rebind gap — `identityModel.js` seals under a `rora:new:email`
placeholder and rebinds in a second, non-transactional write, so a failure between the two leaves an envelope the
app and `restore` cannot open. It cannot fire while the modes are `dual`, and it should be closed before step 7.

## A. Already done — do not repeat

| What | State, verified 2026-09-14 |
|---|---|
| Compatible migrations | `2026-09-12:platform-growth-v1`, `2026-09-13:protected-sessions-v1`, `2026-09-13:protected-tokens-v1`, `2026-09-13:platform-growth-ledger-v1`, `2026-09-13:protected-fields-v1`, `2026-09-13:protected-conversations-v1`, `2026-09-13:protected-fields-copies-v1`, `2026-09-14:url-rewrite-snapshots-retired-v1`, and ⟳ `2026-09-14:purge-detachment-guards-v1`, `2026-09-14:admin-erasure-subject-address-v1`, `2026-09-14:main-message-block-guard-v1` (applied 14 Sept; they work with both builds). Every file hash equals its ledger row; `verify` passes ⟳⟳ 27/27. The sealed phase (`2026-09-13:protected-fields-sealed-v1`) is **not** applied. |
| Railway `rora` variables | `RORA_DATA_KEY_ACTIVE`/`_K1`, `RORA_INDEX_KEY_ACTIVE`/`_K1`, `RORA_VERIFIER_KEY_ACTIVE`/`_K1` (fingerprints equal the recovery bundle), `SESSION_DATABASE_URL` (narrow session role), `RORA_PROTECTED_FIELDS=dual` and `RORA_PROTECTED_CONVERSATIONS=dual`. The two modes were saved on 2026-09-14 at 05:55 UTC with deploys skipped. The serving build `7d26fa12` never reads them; they take effect with the push. `RORA_SESSION_LEGACY_READS` and `RORA_INVITE_LEGACY_LOOKUP` are unset, which means `true`. |
| Recovery | Daily encrypted points, key tested, restore proved (REPORT §3). ⟳ Retention rule and review installed 14 Sept 22:18 UTC (script SHA-256 `6c393807…`) and proved by a real run: the newest point of each of the last seven UTC days, removed on every run; the most recent successful point kept past that while backups fail; `status.json` carries `retention` and `review`. |
| Audience cron | No schedule, no-op start command, no source, no staged change (REPORT §7). |

## B. The sequence

Open a shell. The values set below are not secrets.

```bash
cd /home/iamnaym0ri/projects/rora/backend-logic
ENVF=/home/iamnaym0ri/projects/rora/backend-logic/.env
```

### 1. Preflight — read-only

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs preflight
```

Every line must be ✓: a recovery point from the last 26 hours with a tested key, ⟳ the backup job's retention applied
with no open review, the bundle present with keys equal to this environment and to Railway, compatible migrations
⟳⟳ 27/27, the narrow session role, modes `dual`, and `backend-logic` and `shared` committed.

### 2. Push — you

```bash
cd /home/iamnaym0ri/projects/rora
git fetch origin main
git merge-base --is-ancestor origin/main HEAD
git log --oneline origin/main..HEAD
CANDIDATE=$(git rev-parse HEAD)
git push origin main
```

This push deploys every commit since `7d26fa12`: the Hub and Discord repairs, the A01–A10 repairs, Platform
Growth and this programme (REPORT §9), ⟳ including the closure fixes: the deletion purge reads a sealed subject
address, Main direct messages answer blocks and ended conversations with 403/409 instead of 500, a late reopen no
longer undoes a newer close, and a stored message is never reported as refused. Your own `docs/parking*` edits are not part of it. Pass
`--candidate=$CANDIDATE` to every later step, so a later local commit cannot change what the checks compare with.

### 3. Verify the deployment — read-only

Wait until Railway shows rora, verse rec worker and scrapper deployed, then:

```bash
cd /home/iamnaym0ri/projects/rora/backend-logic
node --env-file=$ENVF scripts/protectedRollout.mjs verify-deploy --candidate=$CANDIDATE
cd /home/iamnaym0ri/projects/rora
node backend-logic/scripts/verifyRiskRollout.mjs --expected-commit="$CANDIDATE" --observe-seconds=130 \
  --output=/home/iamnaym0ri/projects/rora/docs/reports/risk-remediation-2026-09-12/evidence/post-deploy.json
cd /home/iamnaym0ri/projects/rora/backend-logic
```

The first command requires `/health` to serve the candidate, the three backend services to run it, exactly one
active rora deployment, and modes `dual`. The second is the A01–A10 check for the same push
(`docs/reports/risk-remediation-2026-09-12/release-checks.md` §3). Then, in a browser, sign in, send a direct
message, open Settings and open Admin → Growth.

### 4. Backfill — writes sealed copies beside the readable ones

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs backfill --candidate=$CANDIDATE
```

It seals sessions, account addresses, birthdays, every address copy, message bodies and previews, and hashes
invitations the old build minted. Every write is compare-and-set, so a concurrent edit is never overwritten, and
the step repeats passes until nothing raced or failed. Re-running it is safe. The last line prints
`{"backfillFinishedAt":"…"}`. Keep that value:

```bash
BACKFILL_AT=<the backfillFinishedAt value>
```

### 5. A recovery point newer than the backfill

Wait for the daily run at 04:15 UTC, or start one:

```bash
ssh -o HostName=100.115.119.16 rora-vps 'sudo systemctl start rora-recovery.service; sudo cat /var/lib/rora-recovery/status.json'
node --env-file=$ENVF scripts/protectedRollout.mjs seal-precheck --candidate=$CANDIDATE --backfill-finished-at=$BACKFILL_AT
```

The precheck requires nothing left unsealed, a successful point completed after `BACKFILL_AT`, ⟳ the job's review
clear (`"review": {"required": false, …}` in the status), and no older backend build serving. If the review is open,
`reasons` names why (`backup_failed`, `newest_point_older_than_a_day`, `last_usable_point_kept_past_retention_window`, …);
fix the cause and start the service again.

### 6. Sealed-phase SQL — through the ledger

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs apply-sealed --candidate=$CANDIDATE --backfill-finished-at=$BACKFILL_AT
```

It repeats the precheck, applies `2026-09-13:protected-fields-sealed-v1`, and verifies the compatible checks again.

⟳ The sealed-phase file changed on 14 Sept (SHA-256 `95d8382f…`, was `5c3fff4e…`): it no longer defines a second
`admin_privacy_candidates_internal_v1`, which made every one-argument call ambiguous; the address argument now comes
from the compatible `admin-erasure-subject-address-v1`. The ledger records whatever hash is applied at this step. The
changed steps were rehearsed on an isolated copy of the current schema with synthetic rows and keys: backfill,
precheck, this step, retire, post-verify, rollback, retire and post-verify all pass; compatible 29/29 after the
sealed SQL, sealed 34/34 (`evidence/closure-2026-09-14/rollout-changed-steps-rehearsal.json`).

### 7. Sealed modes — you, in Railway → rora → Variables

Note the time first:

```bash
MODES_AT=$(date -u +%FT%TZ)
```

Then set these four values on **rora** only, and deploy the change so the service restarts:

```
RORA_PROTECTED_FIELDS=sealed
RORA_PROTECTED_CONVERSATIONS=sealed
RORA_SESSION_LEGACY_READS=false
RORA_INVITE_LEGACY_LOOKUP=false
```

The two workers do not read or write addresses, birthdays, sessions or messages, and need none of these.

### 8. Verify sealed modes are serving — read-only

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs verify-sealed-live --candidate=$CANDIDATE --modes-changed-at=$MODES_AT
```

It requires the four values, the candidate serving, and exactly one active deployment that started after
`MODES_AT`. Then, in a browser, sign in with a password, open and send a direct message, open Settings (your
address shows), and open Admin → Growth.

⟳⟳ **`MODES_AT` really must be noted first.** The check compares the deployment's creation time against the value
you supply, so a time taken *after* saving the variables inverts the comparison and fails a step that is actually
satisfied — which is what happened on 17 Sept. Do not simply pass an earlier time to make it green: that is the only
check proving the serving process holds the sealed values. Confirm it independently instead, from the deployment's
own boot log, which prints `legacyReads` from `RORA_SESSION_LEGACY_READS` — unset means `true`, so a process
logging `legacyReads=false` booted with the step 7 variables. Worked example, with the query used:
[evidence/sealed-modes-serving-2026-09-17.json](evidence/sealed-modes-serving-2026-09-17.json).

### 9. Retire the readable copies

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs retire --candidate=$CANDIDATE --modes-changed-at=$MODES_AT
```

It repeats step 8's checks. It empties each readable address, birthday, address copy, message body and preview
only after its envelope opens to the same value; a value that does not match is left and reported. It ends with
`verify --phase=sealed`.

### 10. Post-verify — read-only

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs post-verify
```

It requires no readable address, birthday, copy, body or preview; no new or replaced function executable by
`anon` or `authenticated`; a random sample of envelopes that opens with the deployment keys; a fresh recovery
point ⟳ with the job's review clear; and healthy production checks.

Afterwards the retired readable values still exist inside recovery points taken before step 9 until the job removes
those points: ⟳ normally about seven days (each run keeps the newest point of each of the last seven UTC days), and
longer if backups fail, because the most recent successful point is kept until a newer one succeeds. They also remain
in database WAL until it is recycled.

⟳ **Privacy r8.** The candidate's #p12 describes this completed state. It may become active only after steps 6–10
have passed; if a notice were shown earlier, #p12 would have to describe the partial coverage instead
(`policy-redline.md`, `policy-selection.json`).

## C. Rollback

- **Before step 6.** The previous build `7d26fa12` works against this database; the rehearsal ran it beside the
  candidate. To return to it, redeploy that deployment in Railway (rora → Deployments). It cannot read sessions
  sealed by the new build or by the backfill, so those people sign in again. Nothing is lost: every readable value is still present.
- **After step 6, before step 9.** Keep the candidate build. Set `RORA_PROTECTED_FIELDS=dual`,
  `RORA_PROTECTED_CONVERSATIONS=dual`, `RORA_SESSION_LEGACY_READS=true` and `RORA_INVITE_LEGACY_LOOKUP=true`, and
  deploy the change. The readable values are still present.

  ⟳⟳ That reverts the modes and the data, not the schema: step 6 replaces function bodies and nothing in the
  repository recorded what they were. `evidence/pre-sealed-definitions.json` now does — captured from production at
  01:14:36Z on 17 Sept by `scripts/captureSealedPhaseRollback.mjs`, which is read-only and re-runnable. Its
  `rollback` map says what to do per object, and the split matters: only **four functions**
  (`guard_age_settings_v1`, `reapply_age_privacy_v1`, `record_signup_eligibility_v1`,
  `require_registration_birthday_v1`), the `corrected_age_privacy` trigger and the `rora_birth_date_eligible`
  constraint are *replaced* and carry recorded DDL to re-apply. The other five (`save_user_v2`,
  `validate_birth_date_v1`, `protective_age_v2`, `review_account_birthday_v2`,
  `correct_queued_eligibility_closure_v2`) do not exist before step 6 at all — they are created by it, so undoing
  them is a `DROP`, and there is nothing to restore.
- **After step 9.** Keep the candidate build and set the same four values. Then write the readable copies back
  from their envelopes:

  ```bash
  node --env-file=$ENVF scripts/protectedRollout.mjs rollback --confirm-rollback
  ```

  The rehearsal showed every envelope kept, and both builds signing in an account created in sealed mode afterwards.
  Returning to `7d26fa12` without this restore is not a recovery plan.
- **Keys.** Never remove `RORA_*_KEY_K1` from Railway or from the bundle while any row, or any retained recovery
  point, names `k1`. ⟳ A retained point can be older than seven days: the most recent successful point is kept while
  backups fail. The bundle's `README-RESTORE.md` says "(seven days)"; this rule supersedes it. The bundle archive is
  unchanged so its recorded SHA-256 still holds.
- **Restoring data.** Follow `README-RESTORE.md` inside the recovery bundle.

## ⟳⟳ D. After the rollout — retire the mode flags

`RORA_PROTECTED_FIELDS` and `RORA_PROTECTED_CONVERSATIONS` are the migration's gearbox, not a product setting.
They are variables so the mode can change **without a deploy**: that is what lets step 2 ship code already reading
`dual`, and what makes every rollback before step 9 a variable change and a restart rather than redeploying an older
commit — which cannot read sessions the new build sealed, and signs everyone out. During the rollout, runtime
configurability is the safety mechanism.

Afterwards it is only a liability, because `off` remains a live switch that silently returns production to writing
readable addresses, birthdays and message bodies into a schema that looks sealed. That is not theoretical: after the
sealed phase applied on 17 Sept, `save_user(text,text,text,text,date)` and `save_user(text,text,text,text)` are both
still present and `rora_birth_date_eligible` still permits a readable `birth_date`. Nothing logs the switch and
`/health` does not report it.

**Precondition.** Step 10 green, and the recovery points that predate step 9 aged out — normally about seven days
(§C). Once they are gone, `dual` cannot be reached by a restore either, so the flags have no remaining function.

**Then, in one change:**

1. Make `sealed` a constant in `roraArch/contracts/protectedFields.js` and `protectedConversations.js`; delete the
   `off` and `dual` branches, the dual-write columns, and the plaintext fallbacks in `resolveEmail`,
   `codeAddressFilter` and `identityModel`.
2. Remove `RORA_PROTECTED_FIELDS`, `RORA_PROTECTED_CONVERSATIONS`, `RORA_SESSION_LEGACY_READS` and
   `RORA_INVITE_LEGACY_LOOKUP` from Railway. The last two are "also read the old format" switches and are dead once
   nothing is in the old format.
3. Drop the two `save_user` overloads, so the plaintext insert path does not exist to be called.
4. Tighten `rora_birth_date_eligible` to require `birth_date IS NULL`, so the database refuses a readable birthday
   rather than merely not writing one.
5. Drop the mode half of the boot assertion in `server.js`. **Keep the key half.**

**Not this.** `RORA_DATA_KEY_*`, `RORA_INDEX_KEY_*` and `RORA_VERIFIER_KEY_*` stay environment variables
permanently — they are secrets, they must rotate, and every envelope names the key id that wrote it. See §C on
never removing a `_K1` while any row or any retained recovery point still names `k1`.
