# Device handoff: C6 client patch, Android/iOS work and acceptance checks

**The coordinator delivers this to the device leads; the server does not message them.** Nothing here is installed or deployed.

## 1. Client patch (shared JS, Android-owned)

**Base and status (2026-10-07)**
- **Pushed, guarded:** `origin/server/c6-media-admission` at `fd6aad99066450597e195c26de7233a2f0428632`.
  - It is the four patches on top of the Android branch head `d1483fb4`, which is C5 `be3ba72d` plus docs and the deployment-guard merge `80daac4b`. No client source differs from C5.
  - It carries `git.deploymentEnabled:false` for `rora-frontend`, `rora-landing` and `rora-waitlist`, and it touches no `vercel.json`.
  - Both phones are on C5 plus guards (`ios/phase-8b-device-testing` = C5 + guard), so this one branch serves both.
- **C6 is still unpublished** on the Android laptop: `eb337382`, "C6 prepared locally (unpublished)". The C5 send/journal files are blob-identical to what the server analysed.
- **Patch files:** the same series is exported to the owner folder as `c6-media-admission-patches/0001…0004.patch` with `SHA256SUMS` (same content, earlier SHAs on the unpushed C5 base).

**The one remaining step: Android publishes C6 to its guarded branch**

The server never writes to the Android branch. Integration happens on a new server branch, so C6 is never overwritten. On the Android laptop:
1. `git fetch origin`.
2. Confirm the local C6 branch contains `80daac4b`, i.e. the guard is present: `git merge-base --is-ancestor 80daac4b HEAD`.
3. Publish fast-forward only: `git push origin HEAD:android/phase8b-device-testing`. Never `--force`. If the push is rejected, `git pull --rebase origin android/phase8b-device-testing` first.

Then the server lead integrates without overwriting:
1. Create `server/c6-integration` from the published C6.
2. Merge `origin/server/c6-media-admission`, resolving `MessagesSection.jsx` against F-WA1 (notes below).
3. Run `mediaAdmissionClient` (12), `messagesSendReconcile` (7) and `attachmentTypes` (9), the platform and contract suites, and `vite build`.
4. Push only that integration branch.

Android reviews it and fast-forwards its own branch. Both phones then build C6 from the same commit.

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

**Rebase notes for Android**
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
2. Tap **Remove from this phone**. The server answers `cancelled`, the row disappears and the six-character caption returns to the composer.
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
