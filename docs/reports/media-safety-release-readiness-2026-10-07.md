# Media safety: release readiness (2026-10-07)

**Status: READY_FOR_RELEASE.** All code, integration, tests, migrations, configuration and rollback are done and rehearsed. Two steps are outside the server's control:
- the owner's video credential;
- Android publishing C6.

Nothing is deployed and no migration is applied to production. Automatic deployments remain off.

Full implementation record: `docs/reports/media-safety-implementation-2026-10-07.md`. The release procedure is in `docs/media-safety/RELEASE-PACKAGE.md`; the device steps are in `docs/media-safety/DEVICE-HANDOFF.md`.

## What is complete

**Server code (API, push dispatcher, embed worker, moderation, portal)** — `origin/server/media-safety-implementation`. Runtime code has not changed since `3f37318c`; this round added only the release driver, its proof and documents.
- Regression sweep: 397 suites, 0 regressions.
- DB proofs: 68/68.
- Moderation (Verse): 13/13.
- Messaging rehearsal: 14/14, plus the storage and delivery proofs.
- Worker: 14/14, including the real-migration integration.
- Legal guard: OK.

**Migrations 01–15, each with a rollback** — `backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_*.sql`. All proven on production's restored schema (241 tables, 0 restore errors).
- Applied twice, rolled back to the exact baseline, and re-applied identically.
- The owner's approval of the ★ items is recorded in RELEASE-PACKAGE §2.

**Release driver (new)** — `backend-logic/scripts/mediaSafetyRelease.mjs`.
- Modes: `plan` (default, read-only), `apply`, `verify`, `rollback`. `apply` and `rollback` require `--confirm MEDIA_SAFETY_2026-10-06`. Rollback refuses up front when records would be discarded or when 04's enforcement would be removed.
- Rehearsal: **9/9**, with 99/99 verify checks.
- **Production `plan` (read-only, today):** all 15 pending; no duplicate open child-safety case; bucket `rora-media` = `image/*,video/mp4,video/webm`.

**Account deletion (approved, proven)** — the API's manifest:
- detaches `media_admissions`;
- purges tombstones and screening results.

It runs on the migrated schema exactly as `purge_account_database_v2` does (rehearsal check 9). No new table references `public.rora`.

**Configuration** — RELEASE-PACKAGE §3; live Railway variable names were read, never values.
- `adorable-analysis` already has the Vision key and the worker token.
- The API's dispatch URL and token are set and match the worker's token (compared in-process).
- Admission mode is unset, which means `enforce`. Mature content is unset, which means off.
- Every other new worker setting has a bounded default. **The only missing variable is the video credential.**

**Rollback** — admission-preserving, never publish-first (RELEASE-PACKAGE §5):
- runtime switches `RORA_MEDIA_ADMISSION_MODE=hold_all` / `refuse_new`;
- the schema rollback runs through the driver.

**Shared client for both phones** — `origin/server/c6-media-admission` at `fd6aad99`.
- It is the four admission patches on top of the Android branch head `d1483fb4` (C5 plus the deployment guards). It carries `deploymentEnabled:false` for all three Vercel projects, so it is safe to push.
- Tests on it:
  - `mediaAdmissionClient`: 12/12;
  - `messagesSendReconcile`: 7/7;
  - `attachmentTypes`: 9/9;
  - platform: 163/163;
  - contracts: 208/208;
  - `vite build`: passes.
- Both phones are on C5 plus the guards, so this one branch serves both.

**Deployment automation** — still off, read today.
- Railway: 0 deploy triggers on `rora`, `push dispatcher` and `adorable-analysis`.
- Production: API and dispatcher still `256b58db`; the worker's active build is still `1941fe5e`.
- Vercel: `git.deploymentEnabled:false` on `main` and on both pushed branches. I could not list Vercel deployments, because the local Vercel CLI token has expired.

**Checked this round, no defect found:**
- the legacy `/uploads` static route (uploads are kept in memory, and the message paths return 404);
- Verse configuration image writes (every live writer is guarded; structured mutations have no image fields).

## What remains

### 1. The credential step (owner)
1. In the Google Cloud console, open project **`project-4a46ffd6-fff3-469e-8c0`** and enable the **Cloud Video Intelligence API**.
2. Under *IAM & Admin → Service Accounts*, create **`rora-media-screening`**. **Grant it no role.**
3. Under *Keys → Add key → JSON*, create one key; the browser downloads the file.
4. In Railway project `reasonable-integrity`, open service **`adorable-analysis` only** and add the variable **`RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON`**. Its value is the **entire** downloaded JSON, pasted as is.
   - Do not set `GOOGLE_VIDEO_INTELLIGENCE_API_KEY`.
   - Do it in the release window, after the new worker is deployed (package §4 step 5).
   - Added earlier, it is inert, because the deployed worker ignores that name.
5. Confirm with `GET /moderation/capabilities` on the worker. It should report `video.suitability: configured, service_account, tokenMint: ok`.
   - If it reports `PERMISSION_DENIED` naming `serviceusage.services.use`, add only *Service Usage Consumer* to that service account.

Without the key, the system still works: videos go to "Awaiting review" for a person instead of releasing automatically.

### 2. Android publishes C6 (device lead)
C6 is still only on the Android laptop; `origin/android/phase8b-device-testing` is still `d1483fb4`.
1. On the laptop: `git fetch origin`.
2. Check that the local C6 branch contains the guard: `git merge-base --is-ancestor 80daac4b HEAD`.
3. Publish fast-forward only: `git push origin HEAD:android/phase8b-device-testing`. Never `--force`.

The server then merges `server/c6-media-admission` into the published C6 on a new `server/c6-integration` branch, resolving the F-WA1 overlap in `MessagesSection.jsx`. It re-runs the tests above, and Android fast-forwards its branch. Nothing of C6 is overwritten. Exact steps: DEVICE-HANDOFF §1.

### 3. The release window (coordinator selects; operator runs)
1. Run the driver: `plan`, then `apply --confirm MEDIA_SAFETY_2026-10-06`, which ends in `verify`.
2. Deploy the worker by hand, then the API and dispatcher, from the pinned commit.
3. Add the key (step 1.4 above) and restart the worker only.
4. Smoke test.

Device acceptance A1–A9 follows (DEVICE-HANDOFF §4).

**Order matters.** The migrations must not go live ahead of the new API and worker. Applying 04 alone would hold every photo and video the current API accepts, and nothing deployed could release them. This is why "apply every migration in the same piece of work" (AGENTS.md) is deliberately not followed for this set; the owner's approval is to apply in the window.

### Open owner items (unchanged, not code)
- **Disclosure draft** (`docs/media-safety/DISCLOSURE-DRAFT.md`): approval and versioned publication through the legal release process.
- **Live video probes:** deferred by the owner. `embed-worker/tools/verify_video_setup.py --probe` is ready.
- **Post-release latency percentiles:** measured after the release.
