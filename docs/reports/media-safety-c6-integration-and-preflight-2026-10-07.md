# Media safety: C6 integration and release preflight (2026-10-07, evening)

**Status: C6 INTEGRATED, ready for Android's review. The release preflight passes once one prepared merge is used.**
- Nothing is deployed and no migration is applied.
- **Video Intelligence is verified live** (§3, added after the owner's credential handoff): a harmless clip was analysed through the worker's adapter, completed, and was released. The credential is not configured on Railway; that happens in the release window.

Earlier reports:
- `docs/reports/media-safety-release-readiness-2026-10-07.md` (concise);
- `docs/reports/media-safety-implementation-2026-10-07.md` (full).

## 1. The integrated commit for Android

**`origin/server/c6-integration` = `301af7af1c93cc6fc9a152dbb9da6d00ee80245c`**
- It merges C6 (`origin/android/phase8b-device-testing` `490eeb24`) with the media-safety client (`server/c6-media-admission` `fd6aad99`).
- The Android branch was not written to.
- All three Vercel projects keep `git.deploymentEnabled:false`.

**Android's next step:** review, then `git merge --ff-only origin/server/c6-integration` and push its branch. Both phones then build from that one commit.

| Check on `301af7af` | Result | C6 (`0bed06c2`) as Android reported it |
|---|---|---|
| `npm run test:account-state` | 265/265 | 261/261 |
| `npm run test:mobile` | 202 passed, 3 skipped | 188 passed, 3 skipped |
| Legal guard (`backend-logic/tests/legalArtifactGuard.test.mjs`) | 2/2 | 2/2 |
| `vite build` + private-data-plane bundle assertion | pass (69 assets, 0 forbidden findings) | pass |

**Android's three overlap points, resolved:**
1. **Settle by operation id, never by text (F-WA1).**
   - Kept: `reconcileSends` asks by operation id.
   - C6's copy hiding assumed one submission per conversation, which the per-conversation queues break. A copy already settled by id to its own send is now never taken by another pending send.
   - The new test has a negative control: without the guard, the second of two identical messages vanished while the first waited out a retry.
2. **Delete message and Remove from this phone are one action** in the message's actions menu. Its label follows the row:
   - "Not sent": **Delete message**. The message is dropped and nothing is sent.
   - "Not confirmed": **Remove from this phone**. The server is asked to cancel it first:
     - cancelled: its words return to an empty composer;
     - committed: it shows as sent, never "recalled";
     - no answer: it goes from this phone.
   - An API without the cancel route (today's production) answers a bare 404, and the row is dropped locally as C6 did.
3. **The sender's inline video and picture.**
   - While the server checks, holds or refused the media, there is no player, picture or link.
   - The status line is the server's admission state: "Sending…", "Checking media…", "Awaiting review", "Not delivered".
   - A plain 404 keeps the player's own "Video could not play…", never "review".

**Kept from C6 unchanged:**
- "Not sent" rows survive other conversations, leaving Messages, and restarts (`unsentSends`).
- Rows travel with their jobs (`liveSendRows`).
- The "gone" answer, `ProtectedImage`/`ProtectedVideo`, deep-link returns, and camera restore.

**Fixed during integration (both found by porting C6's tests, both with regression tests):**
- **Refusals of a saved send were never released.** With save-before-send, a plain refusal of a message's first POST was never released: a proxy's 413, or any 400/403/404/415/422 without the server's typed `definite` flag. "First POST" is now tracked explicitly. A refused check after a lost answer still never releases; that is C5's own test, which caught a too-broad first attempt at the fix.
- **A cancelled send could be re-sent.** A send the server reports cancelled now disappears instead of offering a tap that would send it again.

**Changed tests, and why:**
- C6's `failedSendsPersist` replays the component's decisions and checks its wiring by regex. It is ported to the merged send model, and its scenarios are unchanged except two that encoded the old one-slot limit:
  - A kept 409 refusal no longer holds the conversation's later message back.
  - Deleting that refusal cancels it on the server.
- `failedSendsPersist`: one case added (removed after it was committed). Now 18 cases.
- `sendCopies`: two cases added. Now 15.
- `mediaAdmissionClient`: two cases added. Now 14.

## 2. Release preflight

| Item | State (read 2026-10-07) |
|---|---|
| Production migrations (driver `plan`, read-only) | All 15 pending; no duplicate open child-safety case; bucket `rora-media` = `image/*,video/mp4,video/webm` |
| Production code | API and dispatcher `256b58db`; worker active build `1941fe5e`; unchanged |
| Deployment automation | Railway: 0 deploy triggers on `rora`, `push dispatcher`, `adorable-analysis`. Vercel: guards on `main` and on every pushed branch |
| Video credential | Validated and tested live (§3). Kept only in the server's private secrets folder (owner-only, outside every Git worktree). `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` remains unset on `adorable-analysis` until the window |
| Server branch vs `main` | `main` has 14 commits this branch lacks, reached through a different history; its server code is byte-identical to this branch's base |

**Release blocker found and resolved.** Production deploys from `main`, so the release needs this branch merged into `main`. A rehearsal merge (scratch worktree, nothing pushed) reported 23 conflicts. Worse, it silently auto-merged `backend-logic/roraArch/contracts/messageCursor.js` with a duplicate `export function beforeMessageCursor`. That is a `SyntaxError`, so the API would not have booted.

Every conflicting server file in `main` equals this branch's base, so the correct resolution is this branch's version throughout. The prepared merge **`origin/server/media-safety-release`** has parents `main` and this branch's head. Its tree is **identical** to the tested server branch. The procedure, the trap and the two checks are in RELEASE-PACKAGE §4a; step 0 of §4 fast-forwards `main` to it in the window.

## 3. Video Intelligence: verified live (owner credential, 2026-10-07)

**Credential handling.**
- The owner placed the service-account key at `backend-logic/videoIntelligence.json` in the main checkout. There it was untracked, **not** ignored by `.gitignore`, and readable by any local user.
- It was moved, not copied, to the server's private secrets folder with owner-only permissions (`600`). The copy was checked byte-identical by hash before the original was removed.
- It was never committed (no commit on any ref has touched the path), and no worktree holds a copy.
- Its contents were never printed. Each output below was scanned for every key field before it was saved.

**Validation (no annotate call).**
- A `service_account` in project `project-4a46ffd6-fff3-469e-8c0`, account domain `project-4a46ffd6-fff3-469e-8c0.iam.gserviceaccount.com`. The project matches.
- An OAuth token was minted through the worker's own loader in 197 ms.

**A harmless video through the new adapter** (`verify_video_setup.py --adapter`): a synthetic 3-second Motion-JPEG clip of drawn gradients (26,150 bytes) went through `assess_object` → `VideoIntelligenceAdapter.screen` → mapping `sfw-2026-10-06.1` → `decide_subject`.

| | Run 1 | Run 2 |
|---|---|---|
| Video check | completed | completed |
| Outcome / reason codes | pass / none | pass / none |
| Coverage | complete | complete: 3 frames over 3,000 ms, largest gap 828 ms |
| Submits / polls | 1 / 2 | 1 / 1 |
| Token mint | not timed | 197 ms |
| Submit (POST `videos:annotate`) | not timed | 560 ms |
| Google's own processing (operation start → finish) | not timed | **5,199 ms** |
| Submit → result seen by the worker | not timed | 5,388 ms |
| **Whole check, first call to decision** | **11.3 s** | **6.2 s** |
| Decision | `release` | `release` |

Run 1 needed a second poll at the worker's 5 s cadence, which is why it took 11.3 s; run 2 completed on the first poll. Evidence: `evidence/video-intelligence/live-adapter-check-2026-10-07.txt` in the owner folder, with `SHA256SUMS`.

**Tool (`ca0b987c`, `c1d349b3`).** `--adapter` mode, now with the timing breakdown above; Google's processing time comes from one extra, unbilled read of the finished operation. Proofs against the fake Google pass 6/6: a benign clip is released after one submit, an explicit clip is not released, and with no credential the tool exits 1 and submits nothing.

**In the release window:** `backend-logic/scripts/setVideoIntelligenceCredential.mjs`.
- It is a dry run by default. `--confirm adorable-analysis` sets `RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON` on `adorable-analysis` only, with `skipDeploys`.
- It reads the key file in-process and never prints it. It refuses anything that isn't Rora's service-account key, and refuses while `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` is set.
- Afterwards it reads the variable back and reports only whether it matches.
- Dry run against production today: the variable is unset, `GOOGLE_VIDEO_INTELLIGENCE_API_KEY` is unset, and nothing changed. Key-check test: 2/2.

This handoff does **not** start the release window. Nothing was configured on Railway and nothing was deployed.

## 4. Commits

**Server branch `server/media-safety-implementation`:**
- `2a43ae39`, `7fea6109`: driver, package. From the previous round.
- `ca0b987c`, `c1d349b3`: video `--adapter` check and its timing breakdown.
- The credential helper and the live result, in the documents commit after them.
- Then the documents commit that carries this report.

**Client:**
- `301af7af` on `server/c6-integration`.

**Release merge:**
- `server/media-safety-release`. Its SHA is in the completion message and the owner folder's copy of this report.
