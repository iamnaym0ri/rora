# Release 2.2.3 — A16 installation and live delta

2 November 2026 UTC. PLATFORM-SWEEP r3, `android-release`, execution `android-mvzibyfe-6q2j3`. Inputs: release-source #1804, deploy-verified #1809, standing phones #1395. Causation `eb8cb4d8-1fa9-44b6-bdcd-1913e89a1337`.

**Installed successfully; acceptance remains incomplete.** Exact release `758c6998ea84b949c58b2170a53b20fbe8b2620d` is installed with development signing. The released room image still returns **404 (732)**. Author Feed/profile rendering, deletion closing focus, and Reader creation now pass the observed Android paths. All three newly created test objects, the Reader library resource, and the three generated Downloads files were removed. No product changes were made in this turn.

## Build and identity — C / I

Start check found the previous R2.2.2 APK installed; this release was not already installed. Eight supplied artifacts were fetched and hash-verified (`inputs.json`). R's frontend equals final client `f147a603`; later server changes were incorporated by assembly. Both `check_go("android-build")` and `check_go("android-install")` returned GO.

The isolated build snapshot under this managed worktree was verified against **5,170 exact Git blobs** from R. Exact-lock `npm ci`, ordinary `build:mobile`, Capacitor sync and Gradle `assembleDebug` succeeded. No fixture overlay, dependency edit, legal bypass or source modification was used. Node 22.23.4, npm 10.9.9, JDK 21. Backend lock SHA256 `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`; frontend lock `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.

Build checks: isolation 17 clean; operations 18/18; freeze 9813/9813; legal guard passed with 356 bindings and `activationAllowed=false`; Vite 2992 modules; bundle assertion 69 text assets, zero forbidden findings. Gradle 277 tasks succeeded. Inherited font/chunk/compiler/dependency warnings remain warnings. No broader historical tests were rerun for this unchanged release source.

- APK: `C:/rw/main-b4/output/release223-installed/rora-758c6998-debug.apk`, 18,541,429 bytes.
- SHA256: `1e951293208d99384f9b118c43475b16119e852a703181489fef312a9bbc18e3`.
- Certificate SHA256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`, matching predecessor development signing. This is not the Play release-signed AAB.
- Package `com.rorasocial.app`, version 1.0.0/build 2, target 36/minimum 24. One `adb install -r` succeeded. Pulled installed APK is byte-identical.
- All 154 web assets match `dist-mobile`; four native libraries pass the recorded alignment checks; zero source maps, forbidden entries or artifact issues. Running entry `/assets/index-Dzu_y-kX.js`.
- Passive health observation at 17:30:03Z: HTTP 200, deployed SHA exactly R. This carries the server's deploy verification, not a new production audit.

## Preservation — P2 / I

Own lock held 17:03:51Z–17:30:04Z. Initial phone was idle on Home, unlocked, with no call UI. A16 SM-A166U reports Android 17. Account 30 was checked before work, immediately before install, after install, before Reader work and at completion.

All **eight draft rows were identical across installation**; zero durable actions/mutations. Session and push-install cookie hashes stayed unchanged. Startup refreshed CSRF normally. Final seven retained draft rows were identical to their original values; normal room-send cleanup retired only the already-empty room-2 composer envelope. No new row remains. The old R2.2.2 room retry seed and the other inherited rows remain untouched; this is not a claim of clearing old residues.

Initial journal/mirror: `8f843a7edc0db08fbe4974aa6c11d9031449d6135c5aff6160f8dc2458861cbd`. Final: `9b055edbae2578809815bcd76799577a90ced4679005b000ab4a11c4134500d2`. See `preservation-comparison.json` for the precise retired empty key. No manual storage edits, logout, account switch, network/accessibility change, uninstall or data clearing.

At 17:30:05Z the phone was Home, no keyboard, no forward and no held lock. Three task-generated Downloads PNGs were individually hash-checked, deleted, and checked absent. Raw screenshots stay local because they may include unrelated existing content; the committed index records their hashes. Read-only inspection is distinguished from native taps in the action journal. Refused hidden-action taps made no UI change; only our own transient adb forward was removed before continuing.

## Live flows — P2 / installed observations

Every new text begins `[sweep-test]`; all images are generated coloured shapes/text. Existing joined/owned Verses only. Native gestures performed each send/delete once. No user email, report, relationship change, call or video. Normal presence, read and audit records remain.

| Flow | Native pick (UTC) | Stage stored (UTC) | Create response (UTC) | Reversal response (UTC) |
|---|---|---|---|---|
| Verse 1 room 2 image | 17:16:33.655 | 17:16:36.876 | 17:16:57.043 | 17:19:56.729, DELETE 200 |
| Verse 1 Only-me post 3506 | 17:22:21.257 | 17:22:24.501 | 17:22:52.145 | 17:24:33.858, DELETE 200 |
| Reader private work 3507, Verse 313 | 17:27:22.596 | 17:27:25.528 | 17:27:26.670 | 17:28:09.179, DELETE 200 |

These are observed elapsed timings, not estimates. Each stage completed before its create/send request; one staged payload was consumed, with no duplicate upload or send. Internal scanner/prescreen reuse requires server correlation, not a UI inference. Recipient visibility was not measured on another device in this turn.

### 732 — remains open: released room media 404

Account 30/persona 12, existing Aesthetic Verse 1/main room 2. Stage/operation `5df9b1a3-233b-42c9-9d1e-115161504381/0`; message `3d853a86-bef2-4c9e-afd4-019f7824eab8`. The send returned 200 and the canonical message became released/full. Its server admission timestamp is 17:16:57.357446Z. The sender saw an image placeholder. At 17:18:29.247Z, a credentialed passive fetch of its exact server-provided media URL returned **404, application/json**. No hostname substitution was made. URL hash `73915bb6b07b5c5b4cd214a8e541fd073b042fc08419b19c7d5766372cf77139`; signed URL is not committed.

One own-message delete returned 200; state absent by 17:20:13Z. Correlate the IDs and timing above; do not replay. This evidence prevents closing 732 from Android. `room-remote-failure.json`, `room-send.json`, `room-delete.json`.

### #286 / A1 / A2 / 731 — observed passes, with limits

Only-me post **3506**, stage `3d08c07d-8882-4e73-b98a-32efaf3b1324/0`, media `09d2fd6c-6dea-4670-b57f-a442b370d320`. Create returned a held/checking projection; the Feed showed the normal author card with loaded image at the first positive sample, **478 ms after the response**. No review/scan notice or Done step appeared. Normal own-profile entry and full image viewer worked on first visit; by that later observation the projection was released/full. The immediate Feed image used the allowed local preview, so this is not a remote-byte proof during the hold.

Watch read `/verses/posts/3506/watch?verseType=aesthetics&verseId=1` returned 200 with the correct ID; comments returned 200. **072 endpoint observed; a video watch-screen journey was not exercised.**

Removal from Post Focus returned 200 and automatically closed the focus to `/verse/aesthetics/feed`, clearing the post query without manual Close. Fresh Feed and own profile inspections show the post absent. This passes the tested 731/R221-A2 delete-close path.

**735 is not certified by this deletion.** Owner deletion removes the row; it does not reproduce a moderation removal notice. Main Overview's Aesthetic panel loaded identity/membership/count controls, with no post-removal card surface. Post 3506 was absent, but no literal moderation-removal notice was observed in Feed, profile or Overview. No administrative mutation was manufactured to force one. Cross-account signed-in denial also remains unobserved this turn; unchanged independent source/fixture evidence carries separately.

### 733 — keyboard partial coverage

Empty composers in existing main, y2k and softgirl rooms stayed above the native keyboard. Screenshots and read-only geometry cover those states; the main composer was at CSS y373.46–416 while the keyboard was visible. These rooms had message history (y2k five messages, softgirl eight). A genuinely empty-history room was not available among the inspected rooms, so that distinct case remains unverified. No new room was created and no test text was sent in y2k/softgirl.

### Reader creation — observed pass; cleanup recorded

Existing owned BroadR, Verse 313/persona 414. Private work **3507**, title `[sweep-test] R223 Android Reader file`, operation `be3c07e4-4851-43a0-9859-250f42cff324`, resource `86be813c-44de-5f2d-8c5f-9cfbd089d0ba`.

Publish returned a checking/awaiting-attached-file projection. The composer closed to the selected work, `?section=archive&work=3507`, with its normal title visible and no Command Panel overlay, review notice or Done step. The existing Reader route now opens the work directly. Work DELETE returned 200; archive absence observed at 17:28:27Z.

The explicitly owned unused resource was then removed through Resources → Remove from library: DELETE 200 at 17:29:10.884Z, status `deleted`, removal `removed_from_library`; absent at 17:29:38.820Z. Server 070 storage reconciliation remains separate: a successful library deletion is not proof that retained bytes were erased. Resource release timestamp was 17:27:30.073Z. No unrelated resource was touched.

## Handoff state

PS-3.11 and PS-3.26 stay **in_progress**. Installation is complete; 732 fails, and the explicit 735/733/cross-account/watch limitations above remain. Server reconciles this receipt with the iPhone and correlates 732 and resource cleanup. No new finding ID replaces those existing IDs. Product candidate remains f147a603; no binding refresh, dependency update or further merge is needed for this report.

MAIN UI TOUCHED: none authored. BOUND FILES FINAL: yes, unchanged. Skills used: [rora-android-phone](C:/Users/Joshua/.codex/skills/rora-android-phone/SKILL.md), with the owner's SWEEP-SOCIAL authorization. No store action or owner acceptance claimed.

Evidence: `evidence/release223-installed/verification.json`, minimized action journal, per-flow receipts, preservation snapshots, generated fixtures, input hashes, source/artifact checks and local raw-evidence index. Full build logs/APKs/screenshots remain `C:/rw/main-b4/output/release223-installed/`. All task social actions and reversals are in the role's social ledger. No production deploy, environment change, SQL/migration or user email.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release223-installed.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release223-installed/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/social-ledger.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
