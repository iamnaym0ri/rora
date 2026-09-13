# Deployment handoff and owner actions — protected data, September 13, 2026

Real names: Railway project **reasonable-integrity** (`694d97d3-76cc-4fac-a1e0-1c376221b722`), production
environment `85b92c97-449a-42ec-9919-0be2d81e43b8`, backend service **rora**
(`6c69ae7e-7a42-40a1-9cf7-45936d7e298c`); data VPS `rora-data-vps` (tailnet, `ssh -o HostName=100.115.119.16 rora-vps`);
migration runner `backend-logic/scripts/protectedDataMigrations.mjs` (ledger `public.rora_legal_migrations`).
Everything below that is not marked *owner* was done. Nothing here is a second implementation brief.

## A. Already live (do not replay)

`2026-09-12:platform-growth-v1`, `2026-09-13:protected-sessions-v1`, `2026-09-13:protected-tokens-v1`,
`2026-09-13:platform-growth-ledger-v1`, `2026-09-13:protected-fields-v1` — `node --env-file=backend-logic/.env
backend-logic/scripts/protectedDataMigrations.mjs verify` prints 17/17. Railway `rora` variables present:
`RORA_DATA_KEY_ACTIVE/K1`, `RORA_INDEX_KEY_ACTIVE/K1`, `RORA_VERIFIER_KEY_ACTIVE/K1`, `SESSION_DATABASE_URL`
(written with skipDeploys; no restart happened). The `audience daily` service has no deploy source.

## B. Rollout sequence (owner-controlled push; the rest is prepared)

1. **Before pushing**, set on the `rora` service (no restart until the push): `RORA_PROTECTED_FIELDS=dual`,
   `RORA_SESSION_LEGACY_READS=true` (default), `RORA_INVITE_LEGACY_LOOKUP=true` (default). Optional but
   recommended: `PRIV_STREAM_WATCH_MS` unchanged.
2. `git push origin main` (the passphrase-SSH sequence in the 12 Sept release-checks §2). Railway builds `rora`
   from `infra/legal-release/backend.Dockerfile`; Vercel rebuilds the frontends (no-op for this pass except the admin
   portal, which is served from `backend-logic/priv-portal-dist`).
3. **Post-deploy checks (5 minutes):**
   - `GET /health` on `api.rorasocial.com` returns the new commit; the log line
     `[session] Using the protected Postgres session store` shows `narrowRole: true` and `keys.data.active: "k1"`.
   - Sign in with a synthetic account → `select count(*) filter (where sess->>'enc' is not null) from session`
     increases; `select count(*) from session where sess->>'enc' is null` decreases on that account's next request.
   - Request a password-reset code for the synthetic account → the new `email_verification_codes.code_hash` row
     starts with `vfy.v1.email_code.k1.`; a wrong code is refused; the right one works; the attempt counter bumps once.
   - Mint a Verse invite → the row has `token_hash`/`token_tail`, `token` is NULL; the create response still carries
     `invite_url`; the recipient's inbox card opens the join page.
   - Growth screen: "Registered (measured)" shows today's synthetic registration; the aggregate route works for an
     admin without `view_user_history` (no handles).
4. **Backfills (from the workstation, keys already in `backend-logic/.env`):**
   ```bash
   cd backend-logic
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env scripts/protectedSessionsBackfill.mjs status
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env scripts/protectedSessionsBackfill.mjs run --confirm-deployment-key=k1
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env scripts/protectedFieldsBackfill.mjs status
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env scripts/protectedFieldsBackfill.mjs run --confirm-deployment-keys=k1/k1
   # invites minted by the old code between migration and push:
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env -e "import('pg').then(async({default:pg})=>{const c=new pg.Client({connectionString:process.env.DATABASE_URL});await c.connect();const r=await c.query(\"UPDATE verse_invites SET token_hash=rtrim(translate(encode(extensions.digest('rora-protected-data/v1|verse_invite|'||token,'sha256'),'base64'),'+/','-_'),'='),token_tail=right(token,6),token=NULL WHERE token IS NOT NULL AND token_hash IS NULL\");console.log(r.rowCount);await c.end();})"
   ```
   Expected: `protected_fields_progress_v1()` shows every account/pending/code/oauth/waitlist row sealed or indexed;
   legacy session count 0 within a day.
5. **Retire legacy reads** (a variable change, no code): `RORA_SESSION_LEGACY_READS=false`,
   `RORA_INVITE_LEGACY_LOOKUP=false`. Verify sign-in and invite acceptance still work.
6. **Sealed cutover for identifiers and birthdays** — after a fresh recovery point restores (§C):
   ```bash
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env scripts/protectedDataMigrations.mjs verify   # 17/17
   # register and apply step 2 through the ledger: add it to MIGRATIONS with id 2026-09-13:protected-fields-sealed-v1,
   # rename PREPARED_… → 2026-09-13_protected_fields_sealed.sql, then:
   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env scripts/protectedDataMigrations.mjs apply --only=2026-09-13:protected-fields-sealed-v1
   ```
   Then `RORA_PROTECTED_FIELDS=sealed` on `rora` (restart). Checks: signup with a synthetic 16-year-old succeeds, a
   15-year-old is refused with `age_requirement_not_met`, an existing teen's Settings choices are unchanged,
   `select count(*) from rora where birth_date is not null` stops growing.
7. **Plaintext retirement** (one statement per column, when `protected_fields_progress_v1()` shows zero unsealed
   rows and the legacy `roraShell` login is retired): `UPDATE rora SET email = NULL, birth_date = NULL WHERE
   email_enc IS NOT NULL AND (birth_date_enc IS NOT NULL OR birth_date IS NULL)`, then the same for
   `pending_signups`, `oauth_identities`, `waitlist_signups`; drop `rora_email_lower_uniq` last. Database/WAL/snapshot
   remnants remain until vacuum and storage retention; a SQL update does not erase history.

**Rollback.** Code: redeploy the previous `rora` deployment (`railway service redeploy`). The previous code
reads only raw-id session rows, so sessions sealed after the push would be signed out — a re-login, not data
loss; it still resolves invites it minted (`token`) and ignores the new columns. Data: every migration is
additive; nothing before step 6 removes a plaintext value. After step 6 a rollback needs a build that reads sealed
values, not the old binary — keep both deployments listed. Keys: never delete `RORA_*_KEY_K1` while any row
names `k1`.

## C. Recovery — what the owner must decide, then two commands

| Owner decision | Recommended choice | Then |
|---|---|---|
| Independent destination that survives loss of the VPS | OVH Object Storage bucket, different region, versioning on, a write-only key on the VPS; the job writes to `/mnt/rora-approved-recovery` (any mounted volume) and an `rclone copy` of `*.cms` to the bucket follows each success | mount it; `rclone` install + remote config |
| Retention | seven daily points on the mount, bucket lifecycle 30 days | `keepDaily: 7` (already) |
| Key custodian | the owner; `openssl req -x509 -newkey rsa:3072 -keyout recipient.key -out recipient.crt -days 3650 -subj /CN=Rora-Recovery` on the owner's machine **with** a passphrase; prove a fixture round trip; copy only `recipient.crt` to `/etc/rora-recovery/recipient.crt` | set `approved:true`, `keyRecoveryTested:true` in `/etc/rora-recovery/config.json` |

Then on the VPS: `sudo systemctl start rora-recovery.service && sudo cat /var/lib/rora-recovery/status.json` and
`sudo systemctl enable --now rora-recovery.timer`. Fetch the point elsewhere and repeat the rehearsal in
`evidence/recovery-rehearsal-2026-09-13.json` with the custodian's key (`--decrypt`, `exportRestorePrivacy.mjs`,
`restoreQuarantine.mjs`); that receipt closes A08 and R-004.

## D. Owner-only actions

| # | Action | Why not done here | Recommended | Prepared | Verification |
|---|---|---|---|---|---|
| 1 | Push and roll out (§B) | owner-controlled by the brief | as §B | code, migrations, keys, role, variables | §B.3 checks |
| 2 | Independent recovery destination, custodian key, retention (§C) | cannot buy storage, attest custody or approve retention | §C table | job installed and rehearsed; installer; status file | first real receipt + custodian-key restore |
| 3 | Approve r8 (or r7) Privacy wording and run the notice/selection steps | wording approval and publication are the owner's | approve `privacy:2026-09-13.r8:ce00cce6fef49cc2` | `policy-redline.md`, `policy-selection.json`; 12 Sept release-checks §6 | served notice, publication timestamp, selection |
| 4 | Decide `migration_backup.*` (16 plaintext tables from the URL-rewrite migration) | a retention/hold decision, not a code fix | drop after the first custodian-key restore succeeds | inventory in the 12 Sept encryption audit | `\dn migration_backup` absent |
| 5 | Volume encryption for `/opt/rora-data` (optional) | needs a second block volume and a maintenance window | second OVH volume, LUKS, move the stack directory, verify with `infra/vps/verify-rora-data.sh` | plan in REPORT §5 | `dmsetup status` shows the mapping; stack healthy |
| 6 | Provider facts | not verifiable from the guest or CLI | record OVH block-store encryption and Railway plan volume encryption as facts, or leave *unverified* | — | owner evidence file |

Existing authorisations (contact address, minimum age, recovery period, prior migrations) are not asked again.
