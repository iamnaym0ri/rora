# Android agent handoff: where everything stands (8 Oct 2026)

Read this first if you are a new Claude session picking up the **Android side** of Rora's Phase 8B testing. It
assumes you know nothing. It was written at about 01:20 UTC on 8 Oct by the previous Android session, whose context ran
out. Each fact below was checked at that time; anything marked *unverified* was not.

After reading it, read these in order:
1. `AGENTS.md` (repo root): binding repo rules.
2. `docs/reports/phase8b-product-readiness-android-2026-10-05.md`: the living report. §10 covers the pr-9 install and
   §11 the live media window.
3. `docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/server-brief-media-window-2026-10-07.md`.
4. `docs/parking2.md`: the server's device handoff, including acceptance cases A1–A9 in §4.
5. Your memory index (`MEMORY.md`, loaded automatically): owner rules, push rules, harness rules.

---

## 1. What you are and who else is involved

- **You are "Android Claude":** the shared-app integrator and the tester on the physical Android phone. You own the
  shared JS client (`rora-frontend`, used by Android, iPhone and the website) for this phase, and you test it on the
  A16.
- **The owner:** the human, who relays everything. They speak informally and want short, plain answers. They are not
  a coordinator themselves: they paste the coordinator's messages to you.
- **The coordinator:** a ChatGPT session that sets the order of work. You never talk to it directly. Your reports go to
  the owner, who passes them on.
- **Server Claude:** owns the backend, the database and **all deployments**. It is the only one who deploys, moves
  `main`, or sets production environment variables.
- **iMac Claude:** owns the iPhone build (iOS, `ios/phase-8b-device-testing`).
- **Device agents never instruct each other.** If another track needs something, write a brief (a markdown file in the
  evidence folder) and tell the owner it exists.

## 2. Hard rules (break none of these)

- **Never trigger a deploy, push to `main`, or set or change an environment variable.** Stop and ask instead.
- **Push only to `android/phase8b-device-testing`, and only fast-forward.** Never `--force`. The branch carries the
  Vercel deploy guard: `git.deploymentEnabled:false` in `rora-frontend/vercel.json`, `rora-landing/vercel.json` and
  `rora-waitlist/vercel.json`, from guard merge `80daac4b`. Before any push:
  - check `git merge-base --is-ancestor 80daac4b HEAD`;
  - check all three `vercel.json` files still say `false`.
- **GitHub push and fetch need a DNS workaround on this laptop:**
  `git -c http.curloptResolve=github.com:443:20.205.243.166 push origin HEAD:android/phase8b-device-testing`
  (the same `-c` option for `fetch`).
- **Never clear app data on the phone.** Never uninstall, never switch to release signing, never resend a message
  under a new key.
- **No credentials in reports or chat.** Don't record DM bodies or other members' text in evidence; record only this
  harness's own `[8B test] …` cue texts, ids, lengths, timings and Rora's own UI labels. Never open the owner's
  mailbox or unrelated user content.
- **Account 78 is a minor and stays a minor.** Don't touch it.
- **Every completion message ends with full absolute paths** to the report and any document produced, each on its own
  line (AGENTS.md).
- **Use the logger utilities, not console.log, in app code.** Keep diffs small. Verify before claiming anything is
  fixed.
- **Fix defects in scope without asking each time.** Publish only coherent handoffs from the guarded branch.
- **Subagents:** at most about 2 implementation helpers at once (usage limits). Worktrees go under `C:/rw/<short>`
  with a `node_modules` junction to the main tree. The phone always stays in the main session.
- `docs/parking.md`, `parking2.md` and `parking3.md` are the owner's paste-boards and show as modified in git. **Don't
  commit them.** The same goes for `.claude/settings.json` and `docs/reports/phase8b-round3-status-and-gap-review-2026-10-04.md`.

## 3. The product and the environment

- **The app:** Rora, a social app. A React + Vite web app wrapped in Capacitor 8.5.2 (App 8.1.1, Camera 8.0.2). The same
  JS serves the website (rorasocial.com and app.rorasocial.com), Android and iOS. "Main" is the core app (feed,
  messages, inbox, profiles). "Verses" are themed sub-spaces, to be tested after Main.
- **API:** `https://api.rorasocial.com` (Railway). `GET /health` returns `deployedSha`.
- **Production now: `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`.** This is the media-safety release, deployed 7 Oct
  22:23–22:37Z. Its server code equals the tested `a6c22217`, and its website client equals `301af7af`.
- **Repo:** `C:\Users\Joshua\projects\rora-android-testing`, a monorepo with `rora-frontend`, `backend-logic`,
  `rora-landing`, `rora-waitlist`, `shared`, `supabase` and others.
- **Shells:** Windows 11. Git Bash and PowerShell are both available.
  - For adb from Git Bash, set `MSYS_NO_PATHCONV=1` and use Windows paths.
  - Python writes CRLF unless you use `write_bytes`.
- **The phone:** Galaxy A16, SM-A166U, Android 16, about 3.5 GB RAM.
  - adb serial `R5GL54K932P`; adb at `C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe`.
  - Package `com.rorasocial.app`, activity `com.rorasocial.trial.MainActivity`.
  - Signed in as **mr.jj (user 30)**.
  - The adb daemon sometimes dies. `adb kill-server && adb start-server` brings it back; the phone stays plugged in.
- **Other accounts:**
  - iPhone: **iamnaym0ri (28)**.
  - Website: **@rora (54)**, an adult test account controlled by the owner.
  - mr.jj, iamnaym0ri and rora are mutual friends.
- **DM threads used in testing:**
  - **2:** mr.jj ↔ iamnaym0ri.
  - **210:** mr.jj ↔ @rora, created 7 Oct for the media window.
  - **209:** a group (mr.jj, iamnaym0ri, rora).

## 4. Where the code stands

| Thing | State |
|---|---|
| `android/phase8b-device-testing` (local = origin) | **`fd1aac72`**: docs on top of `301af7af` (the C6 integration). App code = `301af7af` |
| Installed on the A16 | **pr-9 = `301af7af`**. APK SHA-256 `d883440282962233bc5c802b70df10d7108f29085da9aa3eeea484bd6a0c873f`, 25,051,202 B, laptop debug signer `2883ac87…1556`, version 1.0.0 (2), installed 7 Oct 20:57:06Z with data kept |
| Local branch **`android/c7-mw-fixes`** (worktree `C:/rw/c7mw`) | **Not pushed, not installed.** `20bfa8ee` fixes F-MW1 (see §6); `5099ed31` hardens Back against `idx: NaN`. Checks: contracts 268/268, mobile 203 pass + 3 skipped, legal guard 2/2, `build:mobile` and its bundle assertion pass. It waits for the next coordinated client batch; the owner decides when |
| Other worktrees | `C:/rw/c6ret` (old C6 prep, merged) and `C:/rw/a11y` (another track). Leave them alone |
| iPhone | iMac is catching up to C6 (`301af7af`). Its install receipt has not reached this track (*unverified* since 7 Oct evening) |

**How C6 got there:** Android prepared C6 and published it as `0bed06c2`/`490eeb24`. The server merged its
media-safety client (`fd6aad99`) on `server/c6-integration` = `301af7af`. Android reviewed and fast-forwarded to it.

**Build and install the A16** (only when the owner says to install):
- In PowerShell: `docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/build.ps1 -Tag pr-N`.
- It sources `%LOCALAPPDATA%\Programs\rora-toolchain\rora-android-env.ps1` and `rora-release-profile.ps1 -Build 2`.
  These provide the public `VITE_*` build settings; a bare `npm run build:mobile` fails with "VITE_BACKEND_URL must
  be an explicit HTTPS origin".
- Steps: `build:mobile`, `cap sync`, `gradlew assembleDebug`, `adb install -r` (keeps data), then it reads the
  provenance back.
- Next build tag: **pr-10**.

**Tests:**
- In `rora-frontend`: `npm run -s test:account-state` (contracts) and `npm run -s test:mobile` (platform).
- Legal guard: `node --test tests/legalArtifactGuard.test.mjs` in `backend-logic`.

## 5. What has been done (short history)

- **5–6 Oct, Main acceptance on C5:**
  - W-A (Android app cases with the website live) finished: `W_A_DONE`, report §7.
  - The Android segment of W-M ran, report §9. Done: M2 camera/picker/files, M5 report, M6 menus/Back, M7 reduce
    motion, M8 offline. Pending with the owner: M1 TalkBack and M4 call. M3 waited for the media release.
- **7 Oct, C6 integration (pr-9), report §10:**
  - Installed and checked on the A16 against the server before the release: composer, pending media, text sending
    without doubled copies, unsent messages kept until retried or deleted, shared-Verse Back, inbox swipes.
  - **Harness correction:** the old "Back minimizes Rora" (7b) failure came from the test harness's
    `history.pushState({})`. That made React Router write `idx: NaN`.
- **7 Oct 23:07–23:44Z, live media window on production, Android-driven cases, report §11:**

| Case | Result |
|---|---|
| A2 photo | PASS (287; shown 9.0 s after the tap; admission → visible 4.77 s) |
| A3 video, MP4 288 and WebM 290 | Released automatically and playable. About 18–19 s to clear (smoke test: 7.7 s). Wrong label while checking (**F-MW2**) |
| A5 playback on the A16 | PASS: play, seek, 206 + `Content-Range`. Save opens Rora's Export panel, then Android's share sheet |
| A6 | PASS: text during a check (289); restart during a check; Remove of a send held before it left (cancel 200); offline then reconnect (292) |
| Screening reuse, identical file | Video 4.3 s vs 18.4 s new; photo 2.3 s vs 3.0–4.8 s new |

  The server's clock runs about 1.56–2.13 s ahead of the laptop.
- **7–8 Oct, A7 push to the phone:** two watcher runs (`runs/mw1/10-…` and `12-…`, the second 00:12–01:12Z) recorded
  **no Rora notification**. The server showed **no message from @rora** after 23:43Z in any of mr.jj's conversations.
  The owner said "everything done", but nothing they sent reached mr.jj. That is unresolved: either it went to another
  conversation or account, it is still held or refused, or it failed on the website.

## 6. Open items, in priority order

1. **A7 on a phone + Android as recipient (blocked on the owner).**
   - Restart the watcher first:
     `node scripts/mw-push-watch.mjs ../runs/mw1/13-….json --minutes=60` (it presses Home so Rora is in the
     background).
   - Then the owner, on the website as **@rora**, sends **mr.jj** (thread 210) a photo, and about 30 s later a short
     video.
   - Expect: no push before release, exactly one per message after.
   - Afterwards, open them on the A16 (`mw-case.mjs playback --thread=210 --message=<id>`).
   - Also ask the owner what the website showed under those sends.
2. **Website recipient view (owner).** As @rora: photos 287, 291 and 292 show; videos 288, 290 and 295 play. Also ask
   whether thread 210 stayed closed on the website during the window.
3. **F-MW2 (server defect, briefed).**
   - `getThread`/`getThreads` drop `_moderation.admission` for the sender's held DM media. C6 then shows "Awaiting
     review" during automatic checks.
   - The server fixes it; there is no client change. Recheck once the server says it's deployed.
4. **F-MW1 (client, fix ready on `android/c7-mw-fixes`).**
   - A real-tap text send briefly showed a second pending row (`tmp_` + `tmp_saved_<op>`). Only one copy reached the
     server.
   - Proof: `runs/mw1/09-f-mw1-dup-ab.json`.
   - Ship with the next batch: fast-forward or merge into the guarded branch, build pr-10, install, rerun
     `scripts/mw-dup-ab.mjs`. Do this only when the owner or coordinator calls for the next batch.
5. **A8:** message 278 needs an authorized reviewer in the portal's "Held media" queue. Owner/server, not you.
6. **The iPhone track:** iMac installs C6, then the stuck-operation recovery (parking2 §3), then paired
   Android/iPhone/web tests. Android may be asked to be the counterpart.
7. **Still with the owner on the A16:**
   - W-M **M1** (TalkBack) and **M4** (a call);
   - the visual check of the black DM edit UI, the green Save / red Cancel and the centred smooth down button.
8. **Device test F-WM2a (yours):** take a photo while Android kills Rora behind the camera. The photo must return to
   its conversation. Do it with the owner near the phone. Revoking the camera permission kills Rora, so restore
   permissions only at the end.
9. **Smaller follow-ups:**
   - F-WA7b residual: Back from a shared Verse returns about 126 px off the reading place.
   - F-WA3 watch item: one untraced missed inbox swipe that did not recur in 30 traced swipes.
   - The offline start screen ("Rora can't be reached") doesn't retry by itself when the network returns.
   - O-WA4: Mark all read is global (server/coordinator).
10. **Owner reminders:**
    - Delete a stray Gmail draft containing only "refused" on the A16's Google account (rora.socials77). It came from
      an accidental tap on the text-selection email shortcut. Never open the mailbox yourself.
    - Video-key rotation after the device tests (owner).
    - Worker always-on and the legal disclosure publication must stay in the final closure report.

**Order the coordinator set:** Android media window, then the server observes, then iMac installs C6, then the iPhone
recovery and paired tests, then the rest of A1–A9, then Verse/platform acceptance, then store preparation. During
notification measurements, keep the recipient's conversation closed on other clients. Agents must not overlap account
switches or message tests.

## 7. Test harness (how to drive the phone)

Everything is in `docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/`:
- `cdp.mjs`: `attach({start:false})` opens Chrome DevTools to Rora's WebView. Use `start:false`, or it brings Rora to
  the front. It also exports `adb`, `sleep` and `PKG`.
- `ui.mjs`: uiautomator for system UI (`nodes`, `byText`, `tap`, `waitFor`, `cleanup`). The dump is deleted after use.
- `mw-common.mjs`: the `Device` class (network capture, Rora navigation, picker attach, send, row watching, server
  copies), plus `restartRora` and `topActivity`.
- `mw-case.mjs <case> <out.json> …`, cases:
  - `start-dm`, `photo`, `video` (`--text-during`, `--restart=after-confirm`);
  - `remove`, `offline`, `playback`.
  - The picker tile is matched by its description, e.g. `"--tile=Photo.*5:57"`.
- `mw-dup-ab.mjs` (F-MW1 A/B), `mw-confirm-remove.mjs`, `mw-push-watch.mjs`.
- Older: `wa-*.mjs` (W-A), `wm-*.mjs` (W-M), `launch-probe.mjs`, `c6-*.mjs`, `build.ps1`.

**Gotchas learned the hard way:**
- **Navigate only through Rora's UI:**
  - the dock buttons by exact aria-label ("Feed", "Messages"…);
  - thread rows found by React fiber key (rows show display names);
  - contact search for a new DM.
  - **Never** `history.pushState({})`. It poisons Back. Several older `wa-*`/`wm-*`/`c6-*` scripts still do it, so
    don't trust their Back results.
- **Real taps (`adb shell input tap`) and script `.click()` behave differently.** F-MW1 only shows with real taps; file
  pickers need a real gesture. Use real taps for anything user-facing.
- **Never long-press message text.** It starts Android text selection, and its toolbar opened Gmail once. For a row's
  menu:
  1. short-tap the row's words;
  2. tap that row's own `:scope > details.rora-msg-actions > summary` ("Message actions"), scrolled into view first,
     because on a video the button sits far above the words;
  3. tap the item;
  4. delete needs a second tap on "Confirm delete".
- **The attachment sheet slides up.** Wait about 1 s before tapping "Choose photos or videos".
- **`dumpsys … | grep -m1` breaks the pipe** and fails the command. Read the whole output (`topActivity()` does).
- **When Rora is in the background, its WebView is frozen.** Evaluations hang and return undefined. Bring it forward
  (`monkey -p com.rorasocial.app -c android.intent.category.LAUNCHER 1`) before reading anything through it.
- **The phone's notification archive** (`dumpsys notification`) shows only its 5 newest entries. Watch live with
  `mw-push-watch.mjs`; it can't be reconstructed afterwards.
- **Save on Android:** Rora's "Export attachment" panel → "Share or save a copy" → the system share sheet. Close the
  sheet with Back; nothing is saved.
- **Cutting the network:** `svc wifi disable` / `svc data disable` (and enable). Always restore them.
- **Test media on the phone:**
  - `/sdcard/Pictures/RoraTest8B/` (JPEGs from 22:57 and 23:18 UTC, i.e. "5:57 PM" and "6:18 PM" in the picker);
  - `/sdcard/Movies/RoraTest8B/` (a WebM and an MP4 recorded on the phone);
  - older `RoraTestWM1/`.
  - Generators are in the scratchpad: PIL plus Playwright's ffmpeg at
    `C:\Users\Joshua\AppData\Local\ms-playwright\ffmpeg-1011\ffmpeg-win64.exe`, which only does VP8/WebM.
- **pip:** `pip --target` with a Git-Bash `/c/…` path wrote to a stray `C:\c\…`. Use a Windows path.

## 8. Reporting duties after any work

1. Add a section to the living report (`docs/reports/phase8b-product-readiness-android-2026-10-05.md`; next is §12) and
   update its **Status** line (now "checkpoint 10").
2. Update the receipt `docs/mobile/product-readiness/android-status.json` (`checkpoint`, `trackState`, details; now
   `LIVE_MEDIA_WINDOW_ANDROID_CASES_DONE`).
3. Put evidence in `…-evidence/runs/<run>/`. Briefs for other tracks also go in `…-evidence/`.
4. Commit the docs only, then push fast-forward to the guarded branch (§2).
5. Sync the owner copy: copy the report, the receipt and the whole evidence folder into
   `C:\Users\Joshua\Downloads\roraDev\2026-10-05-phase8b-main-closure-android\`.
6. Tell the owner, in plain short words, what passed, what failed and what you need from them. End with full absolute
   paths.

Two run files are not committed yet: `runs/mw1/10-a7-push-watch.json` and `runs/mw1/12-a7-push-watch-retry.json`, both
with zero events. Commit them with the next docs update.

## 9. Your first moves

1. `adb devices`. If the phone is missing, restart the adb server.
2. Read `MEMORY.md` and `AGENTS.md`.
3. Bring Rora forward, then confirm `/health` `deployedSha` and the A16's binding:
   `Capacitor.Plugins.RoraDevice.notificationBindingStatus()` should be `active`. A single `unknown` is a timeout:
   recheck.
4. `git fetch` (with the `-c` option) to check for new commits on `origin/main`, `server/*` and
   `ios/phase-8b-device-testing`. If the server says F-MW2 is fixed, recheck it with
   `mw-case.mjs video --thread=210 …`.
5. Ask the owner which open item they want next. A7 is the one the coordinator is waiting on.
