# Phase 1 audit readiness — checkpoint 8

**Checkpoint10 crosscheck delta:** server#1113 accepted the prior assessment and cleanup with411. Source contrast evidence now covers text/non-text on Feed, DM, Settings and Reader:13 pairs,12 pass,1 failure registered as422P2. Current register23:17open/5fixed-unverified/1verified;1P0/5P1/14P2/3P3. TalkBack citation: owner/coordinator directive #188 (CROSS-CHECKS), reaffirming OWNER FACTS (29 Oct), item3. See crosscheck-response-1113.md and final-findings.md; historical counts and cleanup gates below remain checkpoint8 evidence, not current obligations.

**Superseded by final-findings.md at checkpoint9:** portal closures consumed, Android336 unsent once and absent after reopen, ledger reversed with411 explicitly retained. Assessment is ready for independent crosscheck. Console facts/testing begin at seal (owner registers); L1/environment/phone verification moves to final combined release. The evidence and limits below carry; pending-cleanup language is historical.

Execution android-mvsvwy9o-0cv9h; continued fetched #1095,77b3c22183a1df42cfa355ecf2a66a5f7cb544f3 on android/platform-sweep. Sweep base ca86a9e12a9b201c861f00a720cb6d5dedc5e991; product ccee4b3f49c8df3767257d44e2a45bd81913d373; frontend tree d41216028d5c9331694ea911e73a62e1c191ccd7 unchanged. MAIN UI TOUCHED: none.

The independent audit work is complete within the owner's narrowed integrity scope and the explicit limits below. **The remaining publication gate is server portal closure followed by Android's unsend/absence proof for336.** This is android-audit, ready for android-findings after that cleanup. Do not run another routine continuation or repeat the completed checks. The owner has not accepted findings or launch risks.

## Register disposition

22 records: **16 open,5 fixed-unverified,1 verified**. Severity totals, including carried dispositions:1P0/5P1/13P2/3P3. The open subset is1P0/5P1/9P2/1P3. No product fix was made in Phase1.

| IDs | Current disposition |
|---|---|
|400–413|Previous14 open findings unchanged;412 reproduces F-WA7b,413 blocks the DM Block/Restrict entry|
|414 / F-WA7a|Existing own-read refresh implementation, fixed-unverified; current no-unread sample is consistent, fresh arrival/background delivery unverified|
|415 / CP09-ABOUT-ACCESS-LABEL-01|Existing Reader label fix and independent source review carried, fixed-unverified; no full setting110 promotion|
|416 / R-005|Old four-GIF fallback removed in source; fixed-unverified for the old network closure. No new current-media pass|
|417 / R-020|Native association/intent implementation carried, fixed-unverified for physical handoff and old packaging closure; new PWA work excluded|
|418 / R-021|System-browser PKCE implementation carried, fixed-unverified for fresh provider completion; preserved phone sessions not reset|
|419 / R-018|Dedicated web deletion path exists; exact Play Console URL acceptance UNKNOWN(owner supplies), openP2|
|420 / R-023|Native vitals/versioned JS intake receipt missing, openP2; coordinate with server monitoring034|
|421 / FILTER-01, CP-UX-IOS-FILTER-01|Verified only for the exact reviewed filter geometry defect; prior independent iPhone and current A16 evidence carried|

`evidence/final-checks/legacy-map.json` maps58 old IDs explicitly, attributing server states to fetched8a34c002ff2d2b73d9966b2699209c658143569e and iMac states to fetchede0e0fc47f18579757a72ff34a499e7cacd3639ec. Those are peer reporting states, not Android crosscheck approvals. R-030/031/032 remain historical positives with original limits. **R-007 and R-036 are server-owned mapping gaps**: no current superseding PS row found; retain those IDs for server/coordinator reconciliation rather than silently closing them. Protected-data audit receipts retain their named scopes (deletion, privacy, sealed signup, copies and recovery); no replay or current production claim.

## Badge and background sample

Fresh A16 account30 and s2-ux2r APK46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b. Thread2/peer28 unread0; Messages dock has no badge. One freshly located native thread open produced POST `/rora/main/messages/threads/2/read` HTTP200 followed by GET `/rora/main/messages/unread-summary` HTTP200 with direct0/lookInto0. The read response did not include a recorded `changed` value. The badge stayed absent, matching the summary. Existing336 and337 remained present; no new text/message/report.

This is a successful current-state/read-refresh sample, **not the original new-message-to-read transition**. It does not prove background delivery. With Rora at the launcher, notification permission was granted, app-op default was allow, and the parsed active-notification section contained zero Rora records. Raw notifications, tokens and unrelated records were neither printed nor saved. No new incoming message was available and none was manufactured from another session. Background delivery remains unverified, with no new product failure inferred.

Current source retains announceMessagesRead after the confirmed read and useMessagesUnread's event-driven authoritative re-read. The historical C6 fix is implemented; the prior report's blanket open implementation state is corrected to414 fixed-unverified. `node --test` on c6MessagesPolish, badgeSync, pushReconciler and pushReplay: **44/44 passed**. They are isolated/source-contract tests, not physical push proof.

## 16 KB runtime

Installed official Google APIs API36 16KB x86_64 image revision7 into the isolated output SDK, created a new platform_sweep_16k AVD, and booted emulator-5562. Before installation: boot_completed1, package service available, `getconf PAGE_SIZE`16384. check_go allowed image/AVD preparation and the emulator-only APK install.

Installed the existing derived validation APK SHA256729151fda458b21d9b59e08a3adb8b612961dfdfbdfc2eb28af851282e27b2b8. Install succeeded; installed bytes match. Version1.0.0/build2,target36,x86_64,pageSizeCompat0. Cold activity launch succeeded (Android activity time4115ms); login rendered and the process remained alive. Screenshot and metadata: evidence/final-checks/emulator16k-ready.png/json; full receipt emulator16k-result.json. This follows the official page-size verification method. [Android 16KB testing guidance](https://developer.android.com/guide/practices/page-sizes)

**Scope:** unauthenticated x86_64 startup only; no arm64 or authenticated workflow verdict. UiTestAutomationBridge returned a null root twice; screenshot evidence survives, no stale hierarchy was used for a gesture. No compatibility warning was visible on the login screen. This does not replace the prior all-library ELF/ZIP/AAB alignment evidence or certify every native-code path. The APK is debug-signed validation derived from the signed audit AAB, not a store release or combined R. No A16 install. Own emulator stopped; adb lists only A16, no forwards.

## Final coverage boundary

| Audit row | Assessment status and evidence | Limits carried into findings / triage |
|---|---|---|
|PS-1.07 web security|Implemented assessment: passive headers, storage/auth, XSS/scheme consumers, redirects, scripts/maps, source inventory and isolated boundaries|400/402/408 remain open. No whole-program taint proof or authenticated browser exploit claim|
|PS-1.08 Android security|Implemented assessment: source/bridge/manifest, installed identity/storage metadata, APK/AAB bounded scan, all-library alignment and new16KB startup|401/409 plus417/418/420 remain qualified. No exhaustive MASVS certification or physical backup transfer|
|PS-1.09 integrity flows|Implemented assessment: source/installed journeys, DM edit/send/unsend, benign media, report receipt, profile/search/settings/lifecycle walks, CP/basic return, inbox/feed, emulator resilience, text-size restoration; checkpoint10 adds13 CSS contrast pairs across four surfaces (12 pass/1 fail; source only)|403/404/406/407/411/412/413/422 open;414 transition/push unverified. Posting failure prevents inferred comment/reaction success. TalkBack owner-deferred under directive #188 (CROSS-CHECKS), reaffirming OWNER FACTS (29 Oct), item3. Ledger reversal proved at checkpoint9, accepted by server#1113, with411 exception. Contrast does not certify all themes/states or installed rendering|
|PS-1.10 CP|Implemented carry-forward under narrowed scope; FILTER421 closure, About415 state corrected; iMac705–708 attributed|No row-by-row/P-half completion or full per-setting proof claimed|
|PS-1.11 Play|Implemented assessment: signed AAB/fingerprint, Data safety/IARC/reviewer drafts, SDK inventory, policy/web/lifecycle paths, alignment and runtime sample|405/410/419/420 and server D1/D2/D8 remain. Console forms/declarations, closed-test completion, final app-signing identity and safe Phase4 install method UNKNOWN(owner supplies)|

**Authenticated web:** not run: needs owner sign-in; same shared-client implementation as the phones, covered there within their stated observations. Directive182 removes this as a blocker. Browser-specific authenticated behavior and exact live web artifact parity are not inferred. No password held, session copied, browser login retried or owner step requested. Public-route and protected-redirect checks carry. Source/artifact parity is distinguished from this authorized coverage substitution.

## Preservation and ledger gate

Primary lock01:52:47–01:54:22Z; final cleanup lock01:54:43–01:54:46Z on29October. A refused Feed tap after resume left the helper's own forward; the first final read was correctly refused. Own forward removed under the second lock; fresh final foreground read succeeded. Final all5 rows, journal/mirror ed015e7d76f2fbba118406c13d1654e49cd9b5ed487f1824f5b33a20ce53e9f8, recovery/push storage and session/push/CSRF hashes equal the before-read. Five drafts/zero actions/mutations. Launcher/no keyboard/lock/forwards. No phone OS/network/account change.

Social delta zero. Ordinary thread-read/activity effects are recorded, not erased. Four original drafts and the prior empty envelope411 remain; no repeated cleanup attempt or direct storage mutation. **Cleanup exceptions/obligations:**336 remains until server closure; Android report6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73 targets28/337; iMac report7b819c68-2ede-4e19-b566-132a852236f9 targets30/336. No closure receipt in consumed board inputs through#1096. Once closure arrives, unsend336 once and prove reopen absence, retain411 as the already-recorded UI exception, then publish android-findings. iMac owns337. Never repeat reports or338 media.

Skills used: rora-android-phone/README (native input and preservation); prior security methods carried. Official Android docs used for16KB method. No browser/design skill operation, subagents, product fixes, production writes outside ordinary authorized UI activity, deployments, environment changes or legal activation. C source and I isolated tests; installed A16/emulator evidence separately labeled; P2 only the carried filter scope; D none; O no owner acceptance.

Final verification: `node docs/reports/platform-sweep-2026-10/android/evidence/final-checks/verify.mjs` passes schema/counts for22 records,58 legacy mappings with the two explicit gaps, exact five-row/session preservation,44 focused-test receipt,16KB artifact identity, own-emulator shutdown, unchanged product tree, all three deployment guards and activationAllowed=false. Bounded scan of26 evidence/report text files found zero credential-pattern hits; this is not a repository-wide secret absence claim. `verification.json` includes screenshot SHA256s. `git diff --check` passes.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/final-audit-readiness.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/findings.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/final-checks/
