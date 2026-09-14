# Owner rollout — protected data, September 14, 2026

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

## A. Already done — do not repeat

| What | State, verified 2026-09-14 |
|---|---|
| Compatible migrations | `2026-09-12:platform-growth-v1`, `2026-09-13:protected-sessions-v1`, `2026-09-13:protected-tokens-v1`, `2026-09-13:platform-growth-ledger-v1`, `2026-09-13:protected-fields-v1`, `2026-09-13:protected-conversations-v1`, `2026-09-13:protected-fields-copies-v1`, `2026-09-14:url-rewrite-snapshots-retired-v1`. Every file hash equals its ledger row; `verify` passes 26/26. The sealed phase (`2026-09-13:protected-fields-sealed-v1`) is **not** applied. |
| Railway `rora` variables | `RORA_DATA_KEY_ACTIVE`/`_K1`, `RORA_INDEX_KEY_ACTIVE`/`_K1`, `RORA_VERIFIER_KEY_ACTIVE`/`_K1` (fingerprints equal the recovery bundle), `SESSION_DATABASE_URL` (narrow session role), `RORA_PROTECTED_FIELDS=dual` and `RORA_PROTECTED_CONVERSATIONS=dual`. The two modes were saved on 2026-09-14 at 05:55 UTC with deploys skipped. The serving build `7d26fa12` never reads them; they take effect with the push. `RORA_SESSION_LEGACY_READS` and `RORA_INVITE_LEGACY_LOOKUP` are unset, which means `true`. |
| Recovery | Daily encrypted points, key tested, restore proved (REPORT §3). |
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

Every line must be ✓: a recovery point from the last 26 hours with a tested key, the bundle present with keys equal
to this environment and to Railway, compatible migrations 26/26, the narrow session role, modes `dual`, and
`backend-logic` and `shared` committed.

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
Growth and this programme (REPORT §9). Your own `docs/parking*` edits are not part of it. Pass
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

The precheck requires nothing left unsealed, a successful point completed after `BACKFILL_AT`, and no older backend
build serving.

### 6. Sealed-phase SQL — through the ledger

```bash
node --env-file=$ENVF scripts/protectedRollout.mjs apply-sealed --candidate=$CANDIDATE --backfill-finished-at=$BACKFILL_AT
```

It repeats the precheck, applies `2026-09-13:protected-fields-sealed-v1`, and verifies the compatible checks again.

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
point; and healthy production checks.

Afterwards the retired readable values still exist inside recovery points taken before step 9 until they expire
(seven daily points), and in database WAL until it is recycled.

## C. Rollback

- **Before step 6.** The previous build `7d26fa12` works against this database; the rehearsal ran it beside the
  candidate. To return to it, redeploy that deployment in Railway (rora → Deployments). It cannot read sessions
  sealed by the new build or by the backfill, so those people sign in again. Nothing is lost: every readable value is still present.
- **After step 6, before step 9.** Keep the candidate build. Set `RORA_PROTECTED_FIELDS=dual`,
  `RORA_PROTECTED_CONVERSATIONS=dual`, `RORA_SESSION_LEGACY_READS=true` and `RORA_INVITE_LEGACY_LOOKUP=true`, and
  deploy the change. The readable values are still present.
- **After step 9.** Keep the candidate build and set the same four values. Then write the readable copies back
  from their envelopes:

  ```bash
  node --env-file=$ENVF scripts/protectedRollout.mjs rollback --confirm-rollback
  ```

  The rehearsal showed every envelope kept, and both builds signing in an account created in sealed mode afterwards.
  Returning to `7d26fa12` without this restore is not a recovery plan.
- **Keys.** Never remove `RORA_*_KEY_K1` from Railway or from the bundle while any row, or any recovery point
  younger than seven days, names `k1`.
- **Restoring data.** Follow `README-RESTORE.md` inside the recovery bundle.
