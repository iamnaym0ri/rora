# Recovery runbook: encrypted points, the off-host copy, and a restore to another host

PLATFORM-SWEEP PS-OPS-INFRA-036 (supersedes A08 and R-004), owner decision C1 (29 Oct 2026). This replaces the missing D4 runbook. Every step that touches production data, the private key or a provider credential runs in the owner-granted direct session, never from a relay task.

## 1. What a recovery point is

`recovery-backup.py` runs daily from `rora-recovery.timer` (04:15 UTC, up to 5 minutes of random delay) on the data VPS. One point is one file, `rora-recovery-<UTC stamp>.cms`, holding:

- `database.dump`: `pg_dump -Fc` of the `postgres` database;
- `roles.sql`: `pg_dumpall --roles-only --no-role-passwords`;
- `storage/objects/...` and `storage/storage-manifest.json`: every Storage object, with size and sha256, fenced by a before/after census;
- `configuration/...`: the recovery configuration files (including `supabase/.env`, so a decrypted point holds production secrets);
- `hashes.json`: the sha256 of every file above.

The point is sealed with CMS AES-256-GCM to the recipient **certificate** (`/etc/rora-recovery/recipient.crt`). The VPS holds only that public certificate. It cannot decrypt its own points.

## 2. Key custody (owner)

- The **private key** that opens the points is never on the VPS. The owner keeps it in the password manager, plus an offline copy.
- Without it, no point can be restored. The restore proof in §4 is the proof that the key the owner holds opens a real point.
- `keyRecoveryTested: true` in `/etc/rora-recovery/config.json` is set only after that proof passes.

## 3. The off-host copy

A point that lives only on the VPS does not survive the loss of the VPS. The job therefore copies each new point off the host (`offhost` in the config) and verifies it:

```json
"offhost": {
  "rcloneRemote": "<remote>:<bucket-or-path>",
  "rcloneConfig": "/etc/rora-recovery/rclone.conf",
  "verify": "download"
}
```

- **Destination (owner, O-4):** any key-based rclone remote (S3-compatible object storage, Backblaze B2, Cloudflare R2, SFTP to another machine). OAuth remotes (Google Drive and similar) are not suitable: the unit's `ProtectSystem=strict` stops rclone from refreshing a token in `/etc`.
- **Credential for the VPS:** it can write new objects and, for `verify: "download"`, read them. It cannot delete or overwrite. With a list-only credential, use `verify: "list"`, which compares sizes. A compromised VPS then cannot erase the off-host history.
- **Retention there:** the provider's lifecycle rule: delete objects 7 days after upload, matching the about seven days the privacy notice (`backups-interim`) and the local `keepDaily` give. The VPS never deletes off-host objects. Where the provider offers it, a bucket lock rule for the same 7 days stops a compromised VPS credential from deleting or overwriting a copy first.
- **Credential scope:** an API token scoped to that one bucket only.
- **What the job does:**
  - After every successful point, it runs `rclone copyto --immutable` and verifies the copy.
  - The result goes to the status file as `offhost`: `state`, `point`, `copiedAt`, `bytes`, `verified`, `lastCopiedAt` and `lastCopiedPoint`.
  - A failure is a constant code (`offhost_copy_failed`, `offhost_verification_failed`, `offhost_remote_invalid`). It never carries provider text.
- **Review signal:**
  - `offhost_copy_failed`, `no_offhost_copy` and `newest_offhost_copy_older_than_a_day` open the job's review.
  - Review **escalates** (journal priority critical) when the newest off-host copy is more than 36 hours old.
  - `journalctl -p err -u rora-recovery` lists these entries.

**Setup (grant session):**
1. Install rclone from the distribution.
2. Write `/etc/rora-recovery/rclone.conf` (mode 600, root).
3. Add `offhost` to `/etc/rora-recovery/config.json`.
4. Run `sudo infra/vps/install-recovery.sh` from the reviewed release commit.
5. Run `sudo systemctl start rora-recovery.service`.
6. Confirm `jq '.offhost.state, .review' /var/lib/rora-recovery/status.json` shows `"copied"` and no review.

## 4. Restore to a different host (the proof; owner grant)

Run on a machine that is **not** the data VPS and that has Docker (for example rora-Server). Nothing here connects to production except the read-only authority capture in step 4.

1. **Fetch** the newest off-host point with a **read-only** credential on this host:
   `rclone copyto <remote>:<path>/<point>.cms /srv/rora-restore/<point>.cms`.
   Record the point name and its sha256.
2. **Key:**
   - The owner places the private key on tmpfs: `/dev/shm/rora-recovery.key`, mode 600.
   - Also needed: the recipient certificate, `recipient.crt`.
3. **Decrypt and verify:**
   `python3 infra/vps/recovery-backup.py --decrypt /srv/rora-restore/<point>.cms --directory /srv/rora-restore/point --certificate recipient.crt --key /dev/shm/rora-recovery.key`.
   - This refuses unsafe archive members.
   - It checks every file against `hashes.json`.
   - Success proves the owner's key works.
4. **Fresh authority** (read-only, at most one hour before the import):
   `node backend-logic/scripts/exportRestorePrivacy.mjs --env-file=<owner-supplied privileged env, absolute path> --directory=/srv/rora-restore/authority`.
   It records the deletions and controls made since the point, so the restore re-applies them and never resurrects removed data.
5. **Quarantine container:**
   - Image: `public.ecr.aws/supabase/postgres:17.6.1.165`, the data plane's own.
   - Labelled `rora.restore=quarantine`, on an `--internal` Docker network, with no published port. This is the shape of `backend-logic/tests/helpers/disposablePostgres.mjs`.
6. **Import:**
   `RORA_RESTORE_PASSWORD=<container password> node backend-logic/scripts/restoreQuarantine.mjs --database=rora_restore_proof --container=<name> --dump=/srv/rora-restore/point/database.dump --roles=/srv/rora-restore/point/roles.sql --authority=<authority file> --authority-sha=<its sha> --receipt=/srv/rora-restore/receipts/restore.json`.

   It refuses:
   - a published or unlabelled container;
   - an existing database;
   - role passwords;
   - a schema that is not the reviewed one.

   It runs `pg_restore --exit-on-error --single-transaction` and then applies the privacy overlay.
7. **Storage:** check the decrypted objects against `storage/storage-manifest.json`: count, sizes and sha256. Use `infra/vps/verify-storage.mjs` where it applies.
8. **Verify and measure:**
   - In the quarantine database: the table count, and row counts of `rora`, `rora_posts`, `main_messages`, `owned_media_objects`, `account_deletion_requests` and `content_reports`. Compare them with the same counts read from production through `rora_audit_ro` (migration 14) at the time of the point.
   - Record the times of each step.
9. **Destroy:**
   - Remove the container and network.
   - `shred -u` the decrypted files, the authority file and the key on tmpfs.
   - Keep only the receipt, which holds names, counts and times, never values.

**Receipt fields:**
- the point name and sha256, and its stamp;
- the fetch, decrypt, authority, import, storage and verify times;
- table and row counts (counts only);
- the image digest;
- the restore host name;
- pass or fail per step.

The receipt goes beside the release report: `docs/reports/platform-sweep-2026-10/server/evidence/`.

## 5. RPO and RTO

- **RPO (data loss bound):**
  - The time since the newest **off-host** copy: one day plus the run time in normal operation.
  - The job reviews at 26 hours and escalates at 36 hours.
  - A host loss loses at most what was written after that copy.
- **RTO, "restore to a verified quarantine":** the measured sum of §4 steps 1 to 8, recorded in the receipt.

  Serving production from a restored copy also needs a new data host (`bootstrap-host.sh`, `install-rora-data.sh`), the storage import (`restore-storage.sh`) and re-pointing the API's private connection. That **promotion is not proven by this runbook**. Its time is not part of the measured RTO, and the report says so.

## 6. What is not covered

- Point-in-time recovery between daily points (no WAL archiving).
- Promotion of a restored copy to production (see §5).
- `infra/standby/` still describes the managed-Supabase warm standby (PS-OPS-DOCS-038). It is not this procedure.
