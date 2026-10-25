# CP-00 Android takeover and CP-02 preparation — 25 October 2026

Task `android-start`, execution `android-mvoc6hqs-le3b8`, VERSE-B6S2 revision 2. Bound input: owner brief #772 (`2d122540-fc46-484d-a1c2-5b4e52ea578c`). Takeover base and built source: `28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359`, branch `android/verse-b6-s2`. Final documentation commit is the source of this report's relay handoff.

## Completed

Fetched origin and switched the managed worktree from `android/verse-b6` to the exact requested Stage 2 branch. All nine inherited untracked Stage 1 groups remain untracked; none was added, reset or cleaned. No product file changed. Shared-client tree `c44635123a56cf5c59729234e508e27a90c11e6f` and Android tree `406850ec8e4d3f0f1789c454b279e5499e0f20ea` equal the final accepted R1–R10 product commit `23ca4254f504e6fa1710f6b4f2307656195811f4`.

The outgoing writer already published catch-up client-round #773 at `28178d0a`. This turn publishes **client-progress**, with documentation and reproducibility evidence; it does not replace that product round or claim iPhone parity.

Prepared [command-panel-experience.md](../command-panel-experience.md): 34 page families and 136 explicit owner/moderator/member/visitor rows, joined to task, current value, actions, disclosure, state/navigation profiles, source/API anchors and canonical findings. All 150 canonical register IDs are referenced, with zero unknown IDs. The map includes the five connected prototype journeys, custom-role boundaries, review/held/stale states and the concrete next contract inputs.

## Build reproduction

Immediately before the build, relay `check_go(android-build)` returned go=true. Ran exactly:

```powershell
pwsh -NoProfile -File docs/batch6/stage2-android-tools/build.ps1 -Worktree C:/rw/main-b4 -Tag cp00
```

The ordinary **release web profile / debug-signed Gradle variant** completed with exit 0 in 201 seconds. This is the handed-over profile (`RORA_RELEASE_CHANNEL=release`, `assembleDebug`), not a new store release configuration.

| Evidence | Result |
|---|---|
| Operations isolation | 17 files clean |
| Command Panel operations contract | 18/18 |
| Server-owned command freeze | 9603/9603, unchanged |
| Vite | Completed |
| Private-data-plane bundle assertion | 67 text assets, 8,328,243 bytes, 0 forbidden findings |
| Capacitor sync / Gradle | Completed; generated capacitor.settings.gradle restored by handed-over script |
| APK signature verification | Both APKs valid; same signer certificate SHA-256 below |
| Product-source equality | Shared client, Android and legal manifest equal `23ca4254` |
| Map consistency | 34 page families, 136 tier rows, 150/150 register IDs, no unknown IDs |

New artifact: `C:/rw/verse-s2-out/s2-cp00.apk`, 25,116,494 bytes; SHA-256 `21bda3f47c79f56cdcadfc8cdbde1912a4ec577c50250eaca5e50105dd492101`.

Installed artifact pulled read-only: 19,764,761 bytes; SHA-256 `30cc6af7af22c073f6db416e8e2fcdb482f8953f50dabe971781cbf4aa497ceb`, exactly the recorded `s2-r10b`.

**Payload reproduction is exact:** all 1,181 ZIP entry names and decompressed entry hashes match; this includes all 152 packaged public assets. All 150 dist-mobile files also equal their installed counterparts. APK archive bytes differ; ZIP entry compression sizes/types are equal, and the remaining container-level difference was not diagnosed. No byte-for-byte APK claim. Both signatures verify with certificate SHA-256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.

Nonblocking build warnings retained in the raw log: unresolved-at-build font CSS path, large chunks, Node DEP0190, and SDK XML tooling version. No dependency/toolchain change taken. Existing broader suite failures (platform 248/249, Main contracts 349/364, and the investigation's named backend/client failures) were **not rerun or reclassified**; unchanged-source evidence carries with its original limitations.

## Fresh A16 preservation

Phone skill used: `C:/Users/Joshua/.codex/skills/rora-android-phone/SKILL.md`, with its README and the handed-over preservation helper. Lock holder: `android-managed VERSE-B6S2 android-mvoc6hqs-le3b8`.

At 21:28:23–21:28:35 UTC, the fresh React account observation was **30**, before and after. This supersedes the handover's older account-28 observation for future preservation; the agent did not switch accounts. Rora was foregrounded, keyboard off, BODY focused, viewport scale 1, same route. No input, navigation, real social action or install occurred.

| Preserved item | Before / after |
|---|---|
| Recovery journal | 0 drafts / 0 actions; every row and whole-journal hash equal |
| Journal SHA-256 | `64cd6a43e576e320d421847e0418c7072e8a8dd9d3bce55115e7ea76739b1b23` |
| localStorage | All 16 key/value hashes equal |
| Session/cookies | 3 cookies; cookie-value hashes and entire cookie-store bytes equal; no values published |
| Script references | Equal |
| Installed identity | com.rorasocial.app, 1.0.0 (2), lastUpdateTime 2026-10-25 01:12:22; package signer identifier c786ac4e |
| Cleanup | Lock released at 21:28:36 UTC; final status no lock or adb forward; screen left as found |

This is **observation / js-inspection** evidence, not touch/keyboard certification or an authenticated endpoint probe. No fresh production API/database read was issued. Private raw snapshots and pulled APK stay outside the repository; the committed receipt contains only preservation counts, booleans and hashes.

## Register, gate and ownership disposition

- **CP-00 → in_progress:** Android takeover/build/preservation complete. iMac catch-up and the coordinator's PARITY GATE PASSED directive remain required. No catch-up verdict was supplied to this task.
- **CP-02 → in_progress:** disclosure/task skeleton prepared. Grouped editor families must be expanded into actual route cases; prototype, rendered states, coordinator critique, server label check, physical iMac/Android proof and the batched owner review remain.
- **Canonical register states:** no transition proposed for any LG/UX issue. Referencing all 150 is planning coverage, not source-fixed evidence. Coordinator continues to own the register.
- **B6-2.01–03:** accepted Android R1–R10 history carried from #773; no new implementation or acceptance claimed. B6-2.05–10/12/13 and CP-03–10 unchanged.
- **MAIN UI TOUCHED: none.** Product files unchanged; no Main proposal needed.
- **VERSE DIRECTION: none this turn in implementation.** D2/D3/D5/D6/D12 are preserved as map constraints; no new physical D-check pass.
- **Legal:** no product/legal binding changed; `activationAllowed=false` remains.
- **Skills-used:** Impeccable `08d5b470` operate/distill/clarify shaped task/current-value/next-action rows; layout/typeset shaped page hierarchy and readable recipe typography; harden/adapt.native/android shaped state/Back/IME proof requirements. Vercel rules `434b7f91` command.md shaped labels, switch visibility, focus and no landing autofocus. Full decisions and validation limits are in the map's skills table. Read as text only; no launcher/hooks; no UI edits, so craft-floor must be read immediately before the first future UI edit.

## Evidence codes and limits

**C:** exact source/branch, source-equality, API/component anchors, map consistency and APK entry comparison. **I:** build gate, operations/freeze and bundle checks above. **P2:** no new paired-phone proof; only Android preservation observation. **D:** no deploy or production mutation. **O:** no new owner review/acceptance; prior R1–R10 acceptance is carried as #773 history.

No product fixes are represented as complete. No owner action is needed for this checkpoint. Next actionable input is iMac's catch-up result, the coordinator's parity/design direction, or a versioned server-source with fixtures. Routine continue with none of those follows the idle rule; this documentation handoff is not a request for an empty self-loop.

## Evidence and fresh-session entry

- [Build log](cp00-evidence/build.txt)
- [Artifact comparison](cp00-evidence/artifact-comparison.json)
- [Sanitized preservation](cp00-evidence/preservation.json)
- [Source/map/build verification](cp00-evidence/verification.json)
- [Android context](../../../../batch6/agent-context/android.md)
- [Experience skeleton](../command-panel-experience.md)

Full local paths:

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-takeover.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-evidence/
C:/rw/main-b4/docs/reports/verse-batch6/stage2/command-panel-experience.md
C:/rw/main-b4/docs/batch6/agent-context/android.md
