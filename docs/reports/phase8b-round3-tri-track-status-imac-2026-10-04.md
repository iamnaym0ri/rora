# Phase 8B round 3: where the three tracks stand, seen from the iMac (2026-10-04, 23:25Z)

**For:** the operator, to compare with the server's and Android's own status reports. **From:** the iMac
session (iPhone owner). **Method:** every fact about the server and Android is read from their published Git
history (fetched 23:19Z) and the live API's `/health`. Where I infer what another agent is doing now, it is
marked *inferred*. I cannot see unpublished work on the laptop or the server.

> **Correction 2026-10-05:** the D3 "correction" in this snapshot (§1 last bullet, §3.3, §6 item 4) is itself
> wrong and is withdrawn. Per the coordinator's reconciled server report, D3-b (message 214/event 1812) reached the
> iPhone's extension (display 00:22:08.3Z, avatar 00:22:09.6Z, both 200); Apple's HTTP response timed out, so the
> server's rows called it undelivered. D3's scope passed. Only the extra send (215/1813) was lost. The badge rise
> after D3-b was the delivered quiet update. See `phase8b-main-closure-ios-2026-10-05.md`.

## 1. Bottom line

- **Notifications v2 is live and adopted on both phones** (cohort 28,30 since 19:11:45Z Oct 3; APNs
  development). Owner window A (E1–E8) and window B (D3) are done.
- **The server is ahead and deployed.** Its follow-up is live since 04:29Z today (`235840be`): the APNs
  stale-connection fix, binding fixes, message-cursor fixes, the edit gate and moderator tools. It now
  waits on **phone retests (its §9)** and **owner decisions (its §11)**.
- **Both phone tracks have been quiet for about 20 hours.** Android last published at 00:40Z (checkpoint 5);
  the iMac at 03:13Z. Neither has merged the server's follow-up yet.
- **C (the single converged source) has not been started**, and nobody has published work on the
  shared-client items the server says C needs. That is the critical path.
- **Correction:** the server's rows show that **D3-b never reached the iPhone** (APNs timeout). The badge
  rise after D3-b was not a push. My report and Android's checkpoint 5 both read it as a delivered quiet
  update; mine is now corrected (§3.3).

## 2. Snapshot

| | Server | Android (laptop, A16) | iMac (iPhone 11) |
| --- | --- | --- | --- |
| Last published | `main` `3b28b1c0` (docs), 04:33Z | `0dc91c97` checkpoint 5, 00:40Z | `a35102c0` (docs), 03:13Z; this report next |
| Live / installed | **`235840be`** live (`/health` 23:19Z); API `d01ddc01`, dispatcher `0e3cbe0b` since 04:29Z; migrations 04:14Z | app `69939a05` (APK `205b2cbb…`, debug signer, 1.0.0 (2)), installed 23:38Z Oct 3 | app source `36adbe98`, but the installed build is the **diagnostic recorder build** (00:36Z); last clean install was `ee95cb76` (20:20Z Oct 3) |
| Contains server follow-up `235840be` | yes | **no** | **no** |
| Contains the other phone's app work | n/a | iOS `8d23fc8b` yes | Android `0bfdd776` yes (shared source identical) |
| Protocol / binding | cohort 28,30 | protocol 2, binding active | protocol 2, binding active (live check 03:05Z) |
| Self-declared next step | phone retests §9, owner decisions §11, then C | v2 matrix, platform matrices, then C | v2 matrix (iPhone half), platform items, clean candidate after C |

The server's follow-up changed **no app file** (`rora-frontend` unchanged since `1410cd82`; only backend
code and legal bindings). Neither phone needs a rebuild for it, but both branches must merge it before C.

## 3. The iMac / iPhone (verified)

### 3.1 Proven

- **Native r5:** binding check (`active` against production, several times), tag-change clear, the minimal
  fallback, the eleven `rora.conversation.n*` categories; review fixes `8d23fc8b` (revoked binding cleared
  in full, late-enrichment guard, badge fence, hard 4 s limit). Swift fixtures 128 decisions.
- **D1/D2 closed on the device:** a cold start and a 440/401 session end keep the binding and the shade;
  the badge is right without a second foreground; badge answers for another account are dropped.
- **Real extension execution, two independent proofs:**
  1. server-correlated, on the clean build `ee95cb76`: iPhone delivery 62 (event 1781) accepted
     20:37:57.946Z, then the display lookup 200 at +1.7 s and the avatar 204 at +2.6 s (server §2.1);
  2. on the recorder build (00:40–00:42Z): three real pushes from the A16 ran the extension, each enriched
     (details and picture), alert then quiet then quiet, badge 3 → 4 → 5, categories `.n1`–`.n3`. The owner
     saw them on the lock screen with "You have N new messages" (the hidden-preview placeholder works with
     real pushes).
- **Read here:** opening the conversation removed its notification; icon 5 → 2 (03:07Z).
- **Parity and quality:** links (warm/cold, both hosts), `/p/:token` browser fallback, Back from a DM's
  profile, draft through process death, unsend confirmation, comments sheet, launch (cold first content
  median 2.37 s, warm 382 ms), idle traffic (no media polling), accessibility code fixes (6 serious closed).

### 3.2 Open on the iPhone

| Item | Needs | Status |
| --- | --- | --- |
| D3-b, iPhone half (server §9.1) | owner; iPhone back on `mr.jj`, A16 signed out | NOT RUN |
| "End this session" stops only that phone (§9.5); doubles as the real `revoked` binding test | owner (website), then iPhone re-login | NOT RUN |
| v2 matrix: first-alert sound (the badge test did not wake the screen; Focus/Silent state unknown), 9+, ten-minute re-alert, read elsewhere, open-thread suppression, warm/cold tap on v2, stale cleanup | owner + A16 sender | NOT RUN |
| v2 rows that cannot run as written | airplane/timeout fallback (cannot cut only the details request; fixture-covered); group with two senders (no third adult test account) | needs a coordinator decision |
| Messages regression and edit gate (§9.3–9.4) | owner, both phones | NOT RUN |
| Offline send, refused/uncertain send, real picker, calls, VoiceOver pass, comments-sheet animation | owner | NOT RUN |
| Server correlation of the 00:40–00:42Z recorder pushes | server | requested |
| Clean candidate and rerun of the critical observations | C | waits for C |

### 3.3 The D3 badge question (corrected)

The server's rows: D3-b (message 214) timed out at APNs for the iPhone (00:22:16Z) and was superseded; the
extra send (215) timed out twice and was suppressed as read at 00:24:30Z. Neither reached the phone. So the
badge rise after D3-b came from the app's own badge refresh (*inferred*: a foreground or registration
re-reading the authoritative total as `mr.jj`), which also explains the missing banner. The quiet-update
behaviour itself (no banner, badge +1) is proven separately by the 00:40Z run.

### 3.4 Machine notes

- The iMac rebooted at about 03:00Z: the session's temporary tooling and the SSH key were lost. The phone was
  unaffected; the control link was rebuilt at 03:05Z and the owner reloaded the key.
- **The harness overlay source was lost in that reboot.** The phone still carries a diagnostic build, so
  nothing is blocked now; the next diagnostic build needs the overlay rewritten (about 30 minutes).
- No iMac work happened between 03:13Z and now; the session was waiting for the owner.

## 4. The server (verified from `main` and `/health`)

- **Done and live:** the D3 correlation (bindings and scope pass; iPhone delivery failed on the server side);
  the APNs connection that died while idle (fixed: stale connections retired, idle ones closed after 2 min,
  keepalive); the "two accounts, one token" defect (now a phone moves to the account signing in);
  transactional sign-out revoke; the since cursor and commit-order timestamps; edit publication gate;
  enforced-classification writer; held-media review; client IPs coarsened in audit payloads.
- **Waiting on the phones (its §9):** D3-b iPhone half; account replacement after a session end (A16;
  owner approval, it ends one session row); edit gate on both phones; messages regression; sign-out scope.
- **Waiting on the owner (its §11):** remove other participants' read positions from the thread payload
  (changes a response, before C); adopt the read-echo protocol for C or keep the extra reread; the portal
  approval race; screening recipe-metadata text; the caption-edit hold (default yes).
- **Says C needs (its §8):** "edit in review" message and 422 handling; the lost-send duplicate fix;
  "load older" after a since load; the echo protocol optional. All are shared client code (Android's).

## 5. Android (from its branch; current activity *inferred*)

- **Published:** checkpoint 5 at 00:40Z. Window A and A2/C2 pass; D3 passes on the A16; fixes `9cecb964`
  (Back) and `d6703458`/`69939a05` (opening a conversation); iOS `8d23fc8b` merged.
- **Installed:** `69939a05`, debug signer; the version-4 signed build is the server's, after C.
- **Its stated next:** the v2 matrix and platform matrices, then propose C.
- **Not yet in its branch:** the server follow-up (`235840be`/`3b28b1c0`), the server's §8 client items,
  and the iMac's docs commits after `8d23fc8b` (no app change in them).
- *Inferred:* either idle since 00:40Z (the session paused on a usage limit once before, 21:45–23:30Z) or
  working unpublished. Its checkpoint 5 still reads D3-b's iPhone badge as a delivered push; that needs the
  same correction as mine.

## 6. Gaps between the three tracks

1. **C has no owner in motion.** The server says C needs the §8 shared-client items; Android owns shared
   code and has published nothing since 00:40Z; the iMac can only build C once proposed. Critical path.
2. **Owner decisions shape C.** Read positions (a response change) and the echo protocol must be decided
   before Android can finish C's scope.
3. **No owner window is scheduled** for the server's §9 retests or the v2 matrix. Several overlap (sign-out
   scope with the iPhone's real `revoked` test; D3-b redo with the iPhone's v2 first-alert check), so one
   combined window would cover both.
4. **D3 reading mismatch:** both phone reports said D3-b reached the iPhone; the server proves it did not.
   Mine is corrected; Android's checkpoint 5 is not.
5. **Neither phone branch has merged the server follow-up.** No app change, but legal bindings move, so C
   must include it.
6. **Neither phone runs a candidate.** The iPhone runs a diagnostic build; the A16 a debug-signed build.
   Correct for testing; evidence tiers must stay labelled, and both rerun critical checks on C.
7. **Matrix rows nobody can run as written:** group with two senders (no third adult test account) and an
   airplane fallback that cuts only the details request. Needs an explicit coordinator disposition.
8. **Correlation requests outstanding:** the iPhone's 00:40–00:42Z pushes; Android's event 1799.

## 7. Suggested next sequence

1. **Owner:** decide the §11 items, at least read positions and the echo protocol; relay the server's
   follow-up (§8, §9) to Android.
2. **Android:** merge `main` `3b28b1c0`; implement the §8 client items; publish; propose C.
3. **iMac, now (no owner needed):** merge `main`; rewrite the harness overlay; prepare the clean and archive
   builds; then build C as soon as it is proposed.
4. **One combined owner window, both phones, one controller at a time (about 45 minutes):** the server's
   §9 retests (D3-b redo, sign-out and "end this session", messages regression, edit gate) plus the
   iPhone's open v2 rows and the platform items (offline send, picker, calls, VoiceOver).
5. **After C:** the iMac's clean build and Release archive with the critical reruns; the server's version-4
   signed Android build; signed-artifact retests on both phones.

## 8. Sources

- iMac report: `docs/reports/phase8b-round3-ios-convergence-and-device-tests-2026-10-03.md` (and `-evidence/`)
- Server: `docs/reports/phase8b-followup-server-2026-10-03.md` on `main` (§2.4 D3, §6 APNs, §8, §9, §11)
- Android: `docs/reports/phase8b-round3-android-convergence-and-device-tests-2026-10-03.md` at `0dc91c97`
- Coordinator: `Rora-Phase-8B-Checkpoint-3-Both-Phones-2026-10-03.md` (owner folder)
