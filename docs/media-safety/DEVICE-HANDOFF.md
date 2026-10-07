# Device handoff: C6 client patch, Android/iOS work and acceptance checks

**The coordinator delivers this to the device leads; the server does not message them.** Nothing here is installed or deployed.

## 0. RELEASED (2026-10-07, 22:37Z): ready for device tests

- **Production:** API, dispatcher and worker run `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`, all 15 migrations are applied, and video screening is configured.
- **Website:** serves the same commit. Its `rora-frontend/` is identical to `301af7af`.
- **Phones:** the A16 already runs `301af7af` (pr-9). The iPhone builds the same commit before its cases.
- **Smoke:** a harmless image and video were each released automatically (2.8 s and 7.7 s after admission) and reached the recipient once.
- **Report:** `docs/reports/media-safety-release-2026-10-07.md`.

## 1. Client patch (shared JS, Android-owned)

**Status (2026-10-07, evening): integrated, ready for Android's review**
- **Android published C6:** `origin/android/phase8b-device-testing` at `490eeb24` (merge `0bed06c2` plus docs), fast-forward, guarded.
- **Integrated commit:** `origin/server/c6-integration` at **`301af7af1c93cc6fc9a152dbb9da6d00ee80245c`**.
  - It merges `490eeb24` (C6) with `server/c6-media-admission` `fd6aad99` (the four patches below).
  - The Android branch was not written to.
  - All three Vercel guards are intact.
- **Checks on `301af7af`:**
  - `test:account-state` 265/265 (C6: 261);
  - `test:mobile` 202 passed, 3 skipped (C6: 188 passed, 3 skipped);
  - legal guard 2/2;
  - `vite build` plus the private-data-plane bundle assertion pass.
- **Android's next step:** review `301af7af`, then fast-forward its branch: `git fetch origin && git merge --ff-only origin/server/c6-integration && git push origin HEAD:android/phase8b-device-testing`. Both phones then build from that one commit.

**How Android's three overlap points were resolved**
1. **Settle by operation id, never by text (F-WA1).**
   - `reconcileSends` still asks the server by operation id.
   - C6's copy hiding (`sendCopies.js`) assumed one submission per conversation. With per-conversation queues, several can be on their way at once, so a copy already settled by id to its own send is never taken by another (`settledSendIdsRef`).
   - The new test's negative control shows the second of two identical messages vanished while the first waited, without the guard.
2. **Delete message and Remove from this phone are one action** (`deleteFailedMainMessage`, in the message's actions menu).
   - The label follows the row: "Remove from this phone" when the outcome is unknown ("Not confirmed"), "Delete message" when it is "Not sent".
   - A refused or never-posted message is dropped, and nothing is sent.
   - One whose operation the journal still holds is cancelled on the server first:
     - cancelled: its words return to an empty composer;
     - committed: it shows as sent, never "recalled";
     - no answer: it goes from this phone.
   - On an API without the cancel route (before the release), the row is dropped locally, as C6's delete did.
3. **The sender's inline video and picture.**
   - While the server checks, holds or refused the media, there is no player, picture or link.
   - The server's admission state is the status line: "Sending…", "Checking media…", "Awaiting review", "Not delivered".
   - A plain 404 keeps the player's own failure text ("Video could not play…"), never "review".

**Two defects found and fixed during integration (in `301af7af`)**
- **Refusals of a saved send were never released.** With save-before-send, a plain refusal of a message's first POST (400/403/404/413/415/422, e.g. a proxy's 413) was never released, because `run()` got no snapshot. "First POST" is now tracked explicitly, and a refused check after a lost answer still never releases. Regression test with a negative control.
- **A cancelled send could be re-sent.** A send the server reports cancelled now disappears instead of offering a tap that would send it again.

**C6's own tests**
- `failedSendsPersist` (now 18), `sendCopies` (now 15) and `messagesSendReconcile` replay the component's decisions and check its wiring. They are ported to the merged send model, and their scenarios are unchanged with two deliberate exceptions:
  - A refusal the journal keeps (409) no longer holds back the conversation's later message.
  - Deleting that refusal cancels it on the server.
- One case is added: a message removed after it was in fact committed shows as sent.

**Earlier stages of the same patch**
- **Pushed, guarded:** `origin/server/c6-media-admission` `fd6aad99` (on `d1483fb4` = C5 + guards).
- **Patch files:** `c6-media-admission-patches/0001…0004.patch` with `SHA256SUMS`, same content.

**Patches**
1. `0001`: per-submission journal, per-conversation queues, typed answers, Remove from this phone, admission labels, `_moderation`/`visibleAt` passthrough, capability `dm-media-admission-1`.
2. `0002`: Verse design images report pending/checking/review honestly; the attachment drift test reads the server's media table.
3. `0003`: the DM picker offers images and video only (server D-010); the drift test tolerates the older server.
4. `0004`: notice copy for DMs names photos and videos only.

**Verification.** On the pushed guarded branch `fd6aad99` (2026-10-07, with the Android tree's dependencies): `node --test src/platform/*.test.mjs` 163/163, `node --test src/main/contracts/*.test.mjs` 208/208, and `vite build` passes. Earlier, on C5:
- New `mediaAdmissionClient.test.mjs`: 12/12.
- `messagesSendReconcile` contract: 7/7 (assertions updated to the new structure; same properties).
- `attachmentTypes`: 9/9.
- Platform suite 165/170 and contracts 196/197, with only C5's pre-existing failures (`protectedMedia` camera test, `accessibility`).
- `vite build` passes.

**Rebase notes for Android (done in `301af7af`; kept for the record)**
- **Overlap:** the local F-WA1 fix (sender's message shown twice after a lost answer) is in `MessagesSection.jsx` `reconcileSends`/`deliverQueuedMessage`, which `0001` restructures. Keep F-WA1's intent: settle by operation id and never by text.
- Re-run `messagesSendReconcile.test.mjs` after the merge.
- If C6 changed `reliableActions`/`useReliableAction`/`reliableSendPolicy`, merge at function level. The server answers in `CLIENT-CONTRACT-C6.md` §1 are fixed.
- C6's `ProtectedVideo` must read `_moderation.admission` for the sender. A bare 404 shows "Attachment unavailable", never "review".

**Compatibility**
- **Old clients:** C5 against the new server is safe. A held send still returns 201 with a numeric id; recipients see nothing until release; C5 shows its existing "under review"/unavailable behaviour.
- **New client against the old server:** C6 against the old server is also safe. The picker simply omits audio/PDF/text, which never sent.

## 2. iOS native (iMac)
- **None is required** for option A (verified re-pick after restart).
- Option B (app-private persistence) would need a backup-exclusion helper. It is not implemented and not required.
- Measure in the device rerun: actual picker output for videos (HEVC vs H.264, `.mov` vs `.mp4`, rotation metadata) and playback of iPhone MOV on Android and the website.

## 3. Recovering the stuck iPhone operation `779e7900…` (account 28, thread 2)

**Server state:** never committed (no receipt, no message). The orphan stage expires at 2026-10-07T17:57Z and is then cleaned normally (no bytes were ever stored).

**With C6 installed**
1. Open thread 2. The leftover row shows "Not confirmed".
2. Tap the row to show its actions and choose **Remove from this phone** (on a computer, hover the row). The server answers `cancelled`, the row disappears and the six-character caption returns to the composer.
3. To send the video, pick it again. That is a new submission: QuickTime is admitted and held until checked.

**Before C6:** use another conversation, or wait for the C5 journal TTL (about 2026-10-13).

**Rules:** never clear app data; never resend under a new key.

**Evidence:** journal row before and after (id prefix, attempts, state, file digest only); the status and cancel responses; no new message under the old id.

## 4. Device and website acceptance (after the coordinator-selected release)

| # | Case | Expected |
|---|---|---|
| A1 | iPhone stuck operation recovery (§3) | Cancelled; caption restored; no duplicate |
| A2 | Benign photo from each phone | "Sending…" then normal; the recipient gets it once, with one push, one unread and one inbox item, only after release |
| A3 | Camera and picker video from each phone (MP4/WebM/MOV) | Video Intelligence key installed: automatic release after the check ("Checking media…" if slow). No key: "Awaiting review" for the sender, nothing for the recipient |
| A4 | Review and refusal | Server-side fault injection in a staging window. The sender sees "Awaiting review" / "Not delivered"; the recipient sees nothing |
| A5 | Playback after release | Participants get 200 `video/*` and 206 with `Content-Range`; seeking works; save works; an outsider gets 404 |
| A6 | Text while media is pending; restart/offline/reconnect | Text sends immediately; nothing lost or duplicated; Remove works |
| A7 | Notification timing | No early push, unread or inbox entry; exactly one after release |
| A8 | Message 278 | An authorized reviewer uses the held-media queue (portal "Held media"). On clear, the recipient reads it; no automatic release |
| A9 | Newly covered surfaces | Profile picture and banner pending then live; a Verse persona picture; a board cover; a Verse design image ("uploaded, appears once checked"); a Resource image; DM audio/PDF refused with a clear message |

Record full source SHAs, build ids and artifact hashes per device. Rerun changed cases only. A provider call that succeeds does not prove playback or recovery.
