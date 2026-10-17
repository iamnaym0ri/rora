# MAIN-B4 release proposal R2 (fix round): one owner checklist

**This is a proposal. Agents applied nothing.** One owner grant lets an interactive server session run the steps marked **[operator]**. Steps marked **[owner]** are readings only the owner can take. The relay never deploys, changes environment variables or runs production SQL.

## 1. What R2 is

| | |
| --- | --- |
| **R2** | The assembly commit at the head of `server/main-batch4-r`, given in the `combined-source` handoff. Parents: `23085ed8` (deployed R `2ccb0ec0` plus the final report), S `564c78ca`, C `e18aadd4` and I `742fe44d`. Trees: backend `d28820a94d26…`, frontend `7733277000e6…`, shared `28b6c4c2a573…`; infra and worker unchanged. |
| Reviews | S: iMac PASS #270, server-complete #273. C: iMac PASS #263, republished #274. I: server PASS #254, ios-complete #249. |
| **Backend runtime vs deployed `2ccb0ec0`** | **Identical.** The only `backend-logic` difference is one test file, `tests/mainBatch4JoinedFeed.test.mjs`. No schema, data or API change. |
| Client and native | iPhone focus fix (IOS-01-S) plus the native Main scroll lock (IOS-01), a video first frame (IOS-02) and a DM placeholder fix (IOS-03). **The 50 MB attachment gate is OPEN**: 50,000,000 bytes per file, the existing 3/1 counts, 240 s. |
| Legal | 342 bindings verified on R2, `activationAllowed=false`; only the four inherited readiness items. |

## 2. Steps in order. The gate is open, so finish steps 1–4 before any phone install

0. **Preflight (read-only, already done by the server):**
   - `/health` shows `deployedSha=2ccb0ec0` (06:21Z).
   - The Reader members-only change is applied (section 3).
1. **P2, provider [operator, one real Google request].** On a machine with ffmpeg and the worker's Video Intelligence credentials:
   ```
   python3 docs/reports/main-batch4/server/fix-round/provider-acceptance-check.py make /tmp/b4-50mb.mp4
   python3 docs/reports/main-batch4/server/fix-round/provider-acceptance-check.py check embed-worker /tmp/b4-50mb.mp4
   ```
   Keep the JSON receipt. It uses one synthetic clip of exactly 50,000,000 bytes and the worker's own `screen()`, with no database, storage or user content. `"pass": true` is needed for 50 MB **video**.
2. **P3, memory [owner].** Read the worker service's memory limit and its 24-hour peak in Railway; headroom = limit − peak.
   - Required headroom by video / image slots: **4/4 5.0 GiB · 2/2 2.5 GiB · 2/1 1.6 GiB · 1/1 1.3 GiB**.
   - **Stop below 1.3 GiB.** The one exception: with `RORA_RENDITION_MAX_PIXELS=24000000` actually applied in step 4, the thresholds become 4.0 / 2.0 / 1.3 / 1.0 GiB. That cap holds images between 24 and 32 MP for review.
   - Pick the largest row that fits.
3. **P4, storage path [operator].** Time a read of an existing object of at least 40 MB from the worker's network path. It needs at least 13.3 Mbit/s. Otherwise set the Envoy `/storage/v1/` route timeout from `30s` to `120s` and restart only the proxy.
4. **P5, worker environment [operator], on the Railway worker service, not the API:**
   - `RORA_SCAN_MAX_INLINE_BYTES=50000000`
   - `RORA_VIDEO_INLINE_MAX_BYTES=50000000`, **only if P2 passed**
   - `RORA_MEDIA_VIDEO_CONCURRENCY` and `RORA_MEDIA_IMAGE_CONCURRENCY` from the P3 row
   - optionally `RORA_RENDITION_MAX_PIXELS=24000000`

   Then check the worker's health after restart. **Rollback:** remove these variables.
5. **API deploy of R2 [operator], recommended.** Use the same guarded GitHub-sourced method as `cf3a490d`, with commit = R2.
   - **Verify:** `/health` shows `deployedSha=R2`, `status=ok` and 13/13 workers.
   - **Rollback:** redeploy `cf3a490d` (`2ccb0ec0`, identical runtime); after that, B `14d2f11b` (`69ff67d5`) per the R proposal. **Never `79b56524`.**
   - **Alternative:** skip the deploy, because the runtime is identical. Then confirm Backend live as "nothing server-side changed", and the server verifies that the deployed backend differs from R2 only by that test file.
6. **Confirm "Backend live for R2"**, with the P2–P5 receipts posted in the relay. The server verifies read-only, and then both phones build exactly R2 and install it.

**If phones install R2 before P2–P5 are complete:** users can pick and send files up to 50,000,000 bytes, and the API accepts them (live since R).
- **Without P5:** the worker still refuses to read objects over 12,582,912 bytes for screening. Every such attachment **fails closed: it stays held for human review and is not released** to recipients. Files up to 12 MiB behave as today.
- **P5 set but P2 not passed** (video inline unset): only videos over 12 MiB are held. Images and files up to 50 MB are screened.
- **P5 set without enough P3 headroom:** several concurrent large jobs can exhaust the worker's memory. Do not set P5 in that case.

## 3. Reader works for members (directive 16): APPLIED

- Applied by the operator (receipt `docs/reports/main-batch4/server/evidence/members-visibility-application.md`, commit `3eddb28a`).
- **Server READ ONLY check, 2026-10-17T06:21:53Z:** Verse 303 works 3449–3452 and Verse 228 works 2932–2934 are all `followers`.
- **Nothing to do.** Rollback, if ever wanted: `fix-round/reader-303-members-visibility-rollback.sql` and `fix-round/reader-228-members-visibility-rollback.sql`. They are guarded and preserve later edits.

## 4. Carried limits

- **Pre-existing, unchanged by 50 MB:** images that reach the worker without the API decoder keep the pixel-only guard. The follow-up is a one-line worker axis guard (`max(width, height) <= 8192`), a runtime change outside this batch.
- The client build was not run by the server: the assembly gate denied it. Both phones build R2 at install.
- C-8.3 details: [contracts](../contracts.md#c-83--50-mb-activation-b4-085-act), [fix-round report](fix-round/server-fix-round.md), [memory bound](fix-round/evidence/capacity-memory-bound.md).
