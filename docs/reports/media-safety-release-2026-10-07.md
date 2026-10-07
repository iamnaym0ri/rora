# Media safety: production release (2026-10-07, 22:23–22:37Z)

**Status: RELEASED. Ready for device tests.**
- **Migrations:** all 15 applied.
- **Code:** the worker, API and push dispatcher run one commit, and the C6 website is live from that same commit.
- **Video credential:** set on `adorable-analysis` only.
- **Smoke checks:** a harmless image and video each went held → automatic release → recipient, once.
- **Automatic deployments:** still off everywhere.

Evidence: `docs/reports/media-safety-release-2026-10-07-evidence/`, secret-scanned, with `SHA256SUMS`.

## 1. Pinned candidate

**`ae7211531cbbd0205b60b13a9c6245eec07c8f5f`**, on `main` and `server/media-safety-release`.
- **First parent:** the tested server release `a6c22217`. Everything outside `rora-frontend/` and `docs/` is byte-identical to it.
- **Second parent:** C6 `301af7af`. `rora-frontend/` is byte-identical to it, plus eight server-only test and config files. That is the client the A16 runs as pr-9.
- **Legal bindings:** `shared/legal/release.json` holds the server's bindings plus C6's hash for `VerseGenerateFlow.jsx`; 306 bindings verify.
- **Checks on this tree:**
  - `test:account-state` 269/269; `test:mobile` 202 passed, 3 skipped;
  - `vite build` plus the private-data-plane bundle assertion;
  - legal guard 2/2;
  - Vercel guards `deploymentEnabled:false` ×3.

`main` was fast-forwarded `e913970e → ae721153` at 22:23:55Z. Railway and Vercel created nothing from that push.

## 2. Answers to the coordinator

**Replacement Video Intelligence key: not delivered.**
- No new key reached this server. The installed key is the original one the owner handed over on 2026-10-07. It still mints tokens, so it has not been revoked.
- The owner decided: **use the current key now, rotate after the device tests.**
- Rotating means: create a new key, then `setVideoIntelligenceCredential.mjs --confirm adorable-analysis`, then redeploy the worker, then delete the old key.

**Hash cache: not implemented, and not added to this release.**
- What exists is per-owner reuse of provider results by SHA-256 (`media_screening_results`, 30 days, same owner only). It was built and rehearsed earlier and is part of this release.
- No cross-owner or global hash cache was built, and no byte or rendition cache either.

## 3. The window

| Time (Z) | Step | Result |
|---|---|---|
| 22:23 | Baseline: API and dispatcher `256b58db`, worker `1941fe5e` (asleep), website `dpl_HEQbXX…` (`e913970e`), no pending media jobs, 15 migrations pending, preconditions OK | recorded (`baseline-*.json`, `1-plan.json`) |
| 22:23:55 | `main` fast-forward to `ae721153` | no deployment triggered |
| 22:24:31–22:24:49 | Migrations 01–15 (`mediaSafetyRelease.mjs apply`) | 15 applied (185–585 ms each); **105/105** verify checks, including PostgREST reads with the backend's key |
| 22:25:0x | `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` on `adorable-analysis` only (`skipDeploys`) | read back matches; other 26 variables unchanged; `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` unset |
| 22:25:16–22:28:41 | Worker deploy at `ae721153` | `c5a9faa0`, SUCCESS (204 s) |
| 22:28:48–22:30:41 | API and dispatcher deploy at `ae721153` | API `cbf30cc4` SUCCESS (81 s); dispatcher `9214ec71` SUCCESS (112 s) |
| 22:31:38–22:32:42 | Website: Vercel production deployment from GitHub at `ae721153` | `dpl_H1ZQw9r6Ko7zJHc9CN4foKKh89pi` READY; `rorasocial.com` and `app.rorasocial.com` serve `index-Bal0YWJy.js` (4,197,601 bytes, carries the media-admission client) |
| 22:33:51–22:34:14 | Smoke checks | §4 |
| 22:37 | Final snapshot | §5 |

**Changeover gap.** From 22:24:49 to 22:30:10 the old API ran against the new schema. In that state any media would have been held, with nothing to release it. No message of any kind was sent in that gap.

## 4. Smoke checks (production API; test accounts `mr.test` 50 → `test` 64, DM 208; no phones bound to either)

| | Image (synthetic 320×240 JPEG) | Video (synthetic 12.8 KB MP4) |
|---|---|---|
| Send | 201 (message 284); sender sees `checking` | 201 (message 285); sender sees `checking` |
| Recipient before release | not shown | not shown |
| Decision | `release` (Vision) | `release` (Video Intelligence, one pass) |
| Admission → released | **2.8 s** | **7.7 s** |
| Send → visible to the recipient | 5.1 s | 9.8 s |
| Recipient fetches the media | 200 `image/jpeg` | 206 `video/mp4`, `bytes 0-1023/12823` |
| Outsider (no session) | 404 | 404 |
| Side effects | outbox drained once (reopen seats, deliver, unread signal); job done in 1 attempt; `visible_at` set at release; 1 inbox event | same |

- The smoke sessions were deleted afterwards. The two harmless messages remain in the test accounts' DM as evidence.
- The release bumped the CDN invalidation generation (2761 → 2769). The existing two-pass drain finished it by 22:36:56 with no error; the "Media cleanup retry required" info lines between the passes are that drain.

## 5. Health and deployed commits (22:37:12Z)

| Service | Deployment | Commit | State |
|---|---|---|---|
| API `rora` | `cbf30cc4-2b71-4c9e-b99b-6230747d9cb1` | `ae721153` | SUCCESS. `/health` ok; Supabase, session store and Redis healthy; 149 log lines, no errors |
| Push dispatcher | `9214ec71-dced-43c0-a05f-b1996d6551d8` | `ae721153` | SUCCESS; no errors |
| Worker `adorable-analysis` | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` | `ae721153` | SUCCESS. Capabilities: image `configured` (header key), video `configured` (`service_account_oauth`). Policy `1.1.0`, mapping `sfw-2026-10-06.1`. No errors |
| Website (Vercel `rora`) | `dpl_H1ZQw9r6Ko7zJHc9CN4foKKh89pi` | `ae721153` | READY; both domains HTTP 200 with `index-Bal0YWJy.js` |
| Landing, waitlist | unchanged | — | not deployed |

Railway autodeploy triggers: 0 on all three services. Vercel Git deployments: disabled on all three projects.

**Rollback targets:**
- API `37f238a7…`, dispatcher `b1503a55…`, worker `874e9ad4…`, website `dpl_HEQbXXKpqdxCPSaQzULBv2x1eHiS`.
- The admission-preserving rollback order is in RELEASE-PACKAGE §5: never publish-first.

## 6. Ready for device tests

- **Android:** the A16 runs pr-9 = `301af7af`, which is the deployed website's client source.
- **iPhone:** must build the same commit (`301af7af`, or `ae721153`, whose `rora-frontend/` is identical) before its cases.
- **Production media tests:** A1–A9 in DEVICE-HANDOFF §4 can start.
  - The iPhone's stuck operation (A1) can now be removed through the server's cancel route.
  - QuickTime is accepted.
- **Still open:**
  - rotating the video key after the device tests (owner);
  - the worker's sleep setting (operator; the largest remaining avoidable wait);
  - the disclosure's legal publication (owner and counsel).
