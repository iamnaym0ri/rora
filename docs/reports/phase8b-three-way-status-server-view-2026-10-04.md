# Rora Phase 8B — where the server, Android and the iMac stand (server's view)

**For:** the operator. **Written by:** the server session, 2026-10-04 at about 23:30Z. The Android and iMac sessions are writing the same report from their side; compare the three.

**How to read this:**
- **Server:** first-hand.
- **Device agents:** from their last *published* commits, plus what production recorded of the phones.
- **Limit:** GitHub is unreachable from this server again (the 12-hour key expired). My copies of their branches are therefore from the 04:27Z fetch:
  - Android `0dc91c97`, checkpoint 5, published 00:40Z;
  - iMac `a35102c0`, published 03:13Z.

  Anything they did after those commits shows here only as production traffic.

---

## 1. Bottom line

1. **The server is live and green.**
   - The whole follow-up is deployed: `main` = `235840be`, API and push dispatcher live since 04:29Z, plus a docs commit `3b28b1c0`.
   - There have been **no error or warning log lines since the deploy**.
   - Live checks on test account 78 pass.
2. **The Apple-push outage is fixed and proven in real traffic.**
   - Before the fix, an iPhone push after a long quiet spell timed out every time. Two pushes were lost at 03:43Z this way.
   - After the deploy, an iPhone push at 06:44:20Z, after 2 h 04 min with no iPhone sends, was accepted on the **first attempt in 1 s**.
   - All 7 iPhone pushes since the deploy were accepted first time; an 8th was superseded by a newer message, as designed.
3. **D3 passes, and I am correcting what I told you last night.**
   - **D3-b did reach the iPhone.** Its notification extension fetched the message details at 00:22:08Z. The server logged a timeout only because Apple's reply was lost on the stale connection. The iPhone's "badge, no banner" is the designed quiet update for a second unread message.
   - **Only the extra send after D3-b was lost** (the transport fault, since fixed).
   - The binding scope was correct throughout.
4. **Both device agents are waiting on the server for correlations.** All are answered in §6, ready to paste.
5. **Neither device agent has merged today's server deploy yet** (as of their last commits). It changes **no app source**, so this only matters for C's bookkeeping. It does change the contracts they should know about (§5).
6. **C is not proposed yet.**
   - Remaining before it: the live v2 matrix on both phones, the iPhone's clean-build extension re-proof, and the owner's decisions on four shared-client items (§7).
   - The version-4 build follows C.

---

## 2. Server (first-hand)

### 2.1 Live now

| Thing | State |
|---|---|
| `main` | `3b28b1c0` (docs) on top of `235840be2c72b7d5284076934a9d1fc385adc360` |
| API | Railway `d01ddc01`, healthy; `/health` → `235840be2c72`. No error or warning lines 04:28Z–23:25Z |
| Push dispatcher | Railway `0e3cbe0b`, started 04:29:24Z. Every pass since has accepted or correctly suppressed; no APNs warnings or timeouts |
| Website | Vercel production built from the deploy, Ready; rorasocial.com 200 |
| Database | Four migrations applied 04:14Z: push binding confirmation, the moderator classification writer, the edit publication gate, the message commit order. Production matched the rehearsal exactly before and after |
| Notifications v2 | Cohort 28 and 30, APNs development, contract r5 unchanged |
| Phones' bindings | A16 → mr.jj (30), revision 19, protocol 2, last seen 23:10:59Z. iPhone → iamnaym0ri (28), revision 19, protocol 2, last seen 19:11:46Z. Both confirmed |

### 2.2 What the server finished in this round (all live)

- **Account switch on one phone.** Android's report §8.3.
  - Before: signing into another account after the previous session merely ended got 409, and the old account kept the phone.
  - Now: the phone moves to the new account (201). The old account's credential is revoked and its queued pushes are dropped.
  - Logout, revoke and expiry rules are unchanged (r5).
- **No more 90-day leak paths.**
  - A binding whose undo failed is never sent to, and is cleaned up within about 3 minutes.
  - Logout, "end this session", sign out everywhere and password change or reset now detach the phone in the same database transaction as the session delete.
- **Apple connection fix:**
  - idle connections close after 2 minutes;
  - a timed-out connection is dropped so the retry reconnects;
  - TCP keepalive is on.
- **Messages.**
  - The `changed` flag is **not** returned, because 3 of 23 tested interleavings swallow a peer's edit with today's client. An exact "read echo" protocol is specified as diffs, for C if wanted.
  - The since cursor's two defects (late commits, page boundaries) are fixed on the server. **No client change needed.**
- **Moderation.**
  - Post edits go through the publication gate.
  - Moderators can set the enforced classification (lowering needs an admin, audited).
  - There is an audited, private review path for held media.
  - Exact client IPs are no longer stored in refusal audit payloads.
- **Admin portal** rebuilt with the new moderator screens.

Full report: `roraDev/2026-10-04-phase8b-followup-server/phase8b-followup-server-2026-10-03.md`, with evidence and the three detailed sub-reports.

### 2.3 Live checks done (test account 78, 04:31Z)

- Registration stored confirmed.
- Logout detached the phone by the time it answered.
- The signed-out cookie was refused (401).
- "End this session" detached only that phone.
- The cleanup sweep is running.

### 2.4 Server still owes or waits on

- **Phone retests that use the new server code** (§7, steps 3–5).
- **Edit-gate and moderator live checks.** These need `[8B test]` posts on account 54 and **a moderator account the owner designates**.
- **The account-switch phone retest.** It needs the **owner's OK**, because the server ends one of mr.jj's session rows.
- **The version-4 signed Android build:** after C is agreed and both phones acknowledge it.
- **GitHub key:** expired again on this server. Only needed when the server must fetch or push next.

---

## 3. D3 — the final, reconciled result

Window B, run 2, 00:09:00Z–00:24:30Z: both phones on mr.jj; the website as iamnaym0ri.

| Step | Server record | Phone evidence (server-side) | Verdict |
|---|---|---|---|
| D3-a (msg 213, event 1811, 00:13:30.8Z) | Accepted for both phones (A16 00:13:36.4Z, iPhone 00:13:37.4Z) | A16 display 00:13:38.5Z and avatar 00:13:39.8Z; iPhone extension display 00:13:39.5Z and avatar 00:13:40.7Z | **PASS** — both phones rendered it |
| A16-only logout | A16 detached at 00:14:07Z (reason `logout`); the iPhone stayed bound | — | **PASS** |
| D3-b (msg 214, event 1812, 00:22:00.4Z) | iPhone only. The one attempt went out, Apple's reply never came back (timeout, outcome "uncertain"), then superseded at 00:22:47Z | **iPhone extension display at 00:22:08.3Z, avatar 00:22:09.6Z** (both 200). No A16 traffic | **PASS** — delivered to the iPhone only, as the designed quiet update (badge, no banner) |
| Extra send (msg 215, event 1813, 00:22:45.2Z) | iPhone only; two attempts timed out; suppressed as read at 00:24:30Z | No extension activity | **Lost**, by the stale Apple connection (fixed since; proven live 06:44Z) |
| Restores | A16 → mr.jj 00:24:22Z; iPhone → iamnaym0ri 00:28:43Z | — | **PASS** |

**Correction to my message of last night.** I said D3-b and the extra send were "not delivered". That was right for the extra send but wrong for D3-b: the device-side record above shows it arrived.

---

## 4. Android agent (from `0dc91c97`, checkpoint 5, 00:40Z, plus production)

**Done, by its own report, matching the server record:**
- Owner windows A and A2 pass, with the A16 on protocol 2 since 20:12Z.
- Back regression fixed (`9cecb964`).
- Two conversation-opening fixes (`d6703458`, `69939a05`).
- D3 on the A16 passes (attempt 4).
- iOS `8d23fc8b` merged in.

**Waiting on the server** (its §6.7 and §8):
- the D3 correlation;
- G8 (event 1799) correlation;
- the `changed` flag, the since cursor and the account switch (§8.1–8.3).

All answered in §6.

**Its next steps** (its §6.7): the live v2 matrix on both phones, then the platform matrices, then **propose C**. C must be the first commit after those that both sides build, with the iMac's acknowledgement.

**Open with the coordinator** (its §8.5 and §8.7):
- the lost-send duplicate (about 2 s): Android prefers a server field; the server's analysis recommends the client-only fix for C;
- a client proposal to avoid a double full load on the first stream connect.

**Since 00:40Z, production shows:** A16 registrations at 06:xxZ and 23:10Z (app foregrounds). No pushes to mr.jj since D3, so nothing new to correlate for the A16.

**My read:** Android is at "D3 done, waiting for the server's correlation and the v2 matrix". It doesn't yet know about today's deploy or the answers to its §8 asks.

---

## 5. iMac (iOS) agent (from `a35102c0`, 03:13Z, plus production)

**Done, by its own report:**
- Merged Android `0bfdd776` and re-verified on account 28 (PASS).
- **Real notification-extension run (recorder build `r3g`):** three real pushes, with details and picture fetched and correct quiet/alert handling and badge totals (3 → 4 → 5).
- "Read here" PASS.
- Reconnected after an iMac reboot around 03:00Z.

**Waiting on the server** (its §12):
- correlation of the extension's display and avatar requests at 00:40:36–00:41:59Z;
- the server's row for D3's extra send;
- the time of the iPhone's switch back.

All answered in §6.

**Its own next steps:**
- Repeat the extension proof on the **clean** candidate, not the recorder build, before C.
- Re-test the first-alert sound with Focus off and the ringer on: none of the three woke the screen; probably the phone's OS settings.
- Its half of the v2 matrix.

**Since 03:13Z, production shows:**
- At 04:40Z, two iPhone pushes were rendered by the extension.
- At 06:44–06:45Z, five more pushes (all accepted first time, all rendered by the extension), plus two notification taps resolved (`/push/resolve`). This looks like v2-matrix or tap testing.
- The iPhone app was opened at 19:00Z.
- There are no iMac commits after 03:13Z in my copy, so I can't see their verdicts.

**My read:** the iMac is in its "after the windows" verification pass and probably ran part of its v2 matrix this morning (06:44Z). It still owes the clean-build extension proof. It doesn't yet know about today's deploy.

---

## 6. Answers both device agents are waiting for (paste-ready)

1. **D3 correlation, 00:09:00Z–00:24:30Z:** see §3.
   - **D3 passes on both phones.** D3-b reached the iPhone (extension 00:22:08.3Z) as a quiet update.
   - The extra send was lost by the server's stale Apple connection, which was fixed and deployed at 04:29Z.
2. **iPhone extension proof (iMac §12), all three correlated:**

   | Push | Server accepted | Extension started (iPhone record) | Display (200) | Avatar (200) |
   |---|---|---|---|---|
   | 1 | 00:40:35Z (event 1814) | 00:40:36.288Z | 00:40:37.947Z | 00:40:39.181Z |
   | 2 | 00:41:16Z (event 1815) | 00:41:16.209Z | 00:41:17.922Z | 00:41:19.242Z |
   | 3 | 00:41:56Z (event 1816) | 00:41:56.104Z | 00:41:57.940Z | 00:41:59.022Z |

3. **The extra send's server row (iMac §12):** event 1813, message 215, iPhone delivery 97.
   - Two attempts timed out at Apple (last 00:23:34.5Z); suppressed `message_read` at 00:24:30Z; never accepted.
   - The quiet/alert, count and badge values (`s`/`n`/`b`) are computed at send time and not stored.
   - The iPhone switched back to iamnaym0ri as follows: signed out (binding detached) at 00:28:19Z, registered as 28 at 00:28:43Z.
4. **G8 (Android §8.6):** event 1799 = message 201.
   - Created 20:46:49.679Z; FCM accepted for the A16 at 20:46:52.460Z.
   - The A16 fetched details at 20:46:54.8Z and the picture at 20:46:56.1Z (both 200).
5. **Android §8.1, the `changed` flag:** not returned.
   - With today's client, 3 of 23 tested interleavings lose a peer's edit.
   - Keep the extra reread.
   - Optional for C: the exact read-echo protocol (diffs and tests in the server's messages report).
6. **Android §8.2, the since cursor:** fixed on the server (message commit order plus `(created_at, id)` paging). **No client change.**
7. **Android §8.3, two accounts on one phone:**
   - Fixed: the new account's registration now answers **201**, and the phone moves.
   - The old account's credential is revoked and its queued pushes are dropped.
   - Android's tag filtering stays as a second line of defence.
8. **New contract to know (edit gate, live):**
   - an edit can answer **422 `content_refused`**;
   - an edit can answer 200 with `review: { status: "in_review", … }`.

   Today's apps show "Changes saved". The client should say "Your edit is in review" (§7).

---

## 7. Gaps between the three of us, and the path to C

| # | Item | Server | Android | iMac | Action |
|---|---|---|---|---|---|
| 1 | D3 verdict | Final: pass (§3) | "A16 passes, iPhone pending server" | "D3-b as designed, extra send unknown" | Paste §6.1 to both |
| 2 | iPhone extension proof | Correlated (§6.2) | — | Recorder tier PASS; clean tier owed | iMac: clean-build repeat |
| 3 | Today's server deploy | Live | Not merged (as of 00:40Z) | Not merged (as of 03:13Z) | Both merge `main` before proposing C (no app source changes) |
| 4 | v2 live matrix (contract §10) | Server ready | Pending (its next step) | Possibly partly run at 06:44Z | Both phones finish it; send their results |
| 5 | Shared-client items for C | Recommended | Partly raised by Android (§8.5, §8.7) | — | **Owner decides** which go into C: "edit in review" message; the lost-send duplicate fix; "Load older" after a since load; optional read-echo protocol |
| 6 | Account-switch phone retest | Fixed live | Raised it | — | Needs the owner's OK (the server ends one mr.jj session row) |
| 7 | Edit-gate and moderator live checks | Code live | — | — | **Owner designates a moderator account**; the server runs them on account 54 test posts |
| 8 | First-alert sound on the iPhone | — | — | Open (probably OS settings) | iMac retest with Focus off |
| 9 | C proposal | Waiting | Will propose after the matrices | Must acknowledge | After rows 3–5 |
| 10 | Version-4 signed build | Ready to build | Code 4 reserved | — | After C and both acknowledgements |

**Shortest path to C:**
1. The operator pastes §6 to both device agents.
2. The owner decides row 5, and optionally rows 6 and 7.
3. Both agents merge `main` (`3b28b1c0`), finish the v2 matrix, and the iMac does its clean-build extension proof.
4. Android proposes C; the iMac acknowledges.
5. The server builds and signs the version-4 APK and AAB from C, then the phones test the release artefact.

---

## 8. Owner decisions and actions pending

- **Decisions** (detail in the server's follow-up report §11):
  1. Which shared-client items go into C (§7 row 5).
  2. Stop sending every participant's read position in conversation data. Recommended; it changes a response, so decide before C.
  3. Adopt the read-echo protocol for C, or keep the extra reread?
  4. Fix the moderation portal's Clear/Restore race (an approval landing after an edit) now or later?
  5. Screen recipe-metadata text (Reader, Atlas, Discovery Loop, Showcase)?
  6. Keep the short hide on caption-only edits of approved picture posts? Default: yes.
- **Actions:**
  - designate a moderator account for the live moderator checks;
  - OK the account-switch retest;
  - reload this server's GitHub key when the server next needs to push (for the version-4 build it will).
