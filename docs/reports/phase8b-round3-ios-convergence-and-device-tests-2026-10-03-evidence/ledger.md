# Round 3 iMac status ledger (working copy; final goes to evidence)

Session start: 2026-10-03 ~17:18Z (12:18 CDT). Machine: borrowed 2017 Intel iMac, macOS 15.7.9, Xcode 26.3 (17C529).
Worktree: /Users/josh/Projects/rora-ios-p8b, branch ios/phase-8b-device-testing.

## Source / artifact
- Local HEAD at start: aa874722522ac23010549164e982311649d06f71 (docs) <- cf0a90fbae22a3acad25cfe9b2ac59bf03d3af33 (app) <- 09a12ea2e48507f6f012d07393718743f14f7fb7 (iOS native); clean tree; ahead 3 of origin (9987fb33).
- Receipts: repo copy == owner copy (Downloads/roraDev/2026-10-03-phase8b-round2-ios/), byte-identical.
- INSTALLED AT START (correction to brief §3): NOT the clean cf0a90fb candidate. The pre-/clear conversation
  ran build-diag.sh "reconnect" at 17:14:23-17:14:41Z: build:mobile, cap sync, xcodebuild Debug with the
  SceneDelegate.probe.swift harness overlay (rd mailbox), devicectl install (container 96DC4702-...), launch.
  rd answered at 17:15:10-17:16:37Z (badge 0 -> 2, settings showPreviews=1, delivered []).
  Built App sha256 c137d29d..., App.debug.dylib e57e0ce3...; extension binaries unchanged (3a827d43 / 26489a29);
  public/index.html 278e3b48 (same as r2final). => harness build of cf0a90fb source. Must reinstall clean before any candidate claim.

## Access
- iPhone 11 (iPhone12,1) iOS 27.0 connected, unlocked since boot, no passcode prompt.
- GitHub: blocked 17:20Z (passphrase key, empty agent) -> owner ssh-add, key loaded 17:36:52Z. Fetch 17:37Z.

## Checks
- 17:37:38Z PUBLISHED R2 held work: ios/phase-8b-device-testing 9987fb33..aa874722 (fast-forward, no force).
- Anchors verified: f41efaf8 + 41dc583d in origin/main (2fa5ec78a889b91eea4511b1bc52f5f8caef7742); r5 file sha256 041eacaa...e761a == brief;
  android bd1fb05003677455a7f0486bf4ed2af0a688fc3c contains app 581441ad794d5352ad0b453e255b3bcb6b8e130a; common base 9987fb33.
- Merge 1adba98a2474115368292b6e9cf4b7963bde7930: android bd1fb050 (conflict notificationBridge.js -> android verbatim; badgeSync.js kept, unwired).
- Merge 402d3d8329d85872cd93e9aa962c2b63c205c07c: origin/main 2fa5ec78 (clean). Legal guard OK 306 bindings (none stale).
- 402d3d83: test:mobile 125/125, test:account-state 41/41.
- 379ebb70ed6b8e1b6655c07bf07190be69546d55 native r5 commit: Swift fixtures 112/112 decisions (1 test); test:mobile 125/125.
- Build r3a = 379ebb70 + rd harness (diag): App 7da2baac..., App.debug.dylib 1fb1de30..., NSE ebcc6cdf... / dylib 2d0ff008...,
  index.html 4a07361c..., web manifest(r3 formula) 1091e736... (159 files); 16 diag strings (harness). Installed 17:51:06Z in place (container 4B1D442F), data kept.
- r3a device (harness, cohort unset, protocol 1):
  * 17:51:30Z categories registered == exactly 11 r5 ids (rora.conversation, .n1..n9, .n9plus). PASS
  * 17:51:07Z first cold start with Android R2 JS (no recorded owner): boundary 19->20 cleared (by design: clear once). icon 0.
  * 17:52:12Z D2 REPRODUCED: icon 0 vs server {badge 2, account 28} ~65 s after cold start, foreground.
  * 17:54:58Z second cold start (owner 28 recorded): boundary stays 20 -> same-owner cold start no longer clears (D1 cold half fixed by Android 595d70e8). icon still 0.
  * 17:55:40Z warm foreground -> 17:55:46Z icon 2: D2 mechanism = only a foreground refreshes.
  * T1 17:56:15Z bindingStatus nothing stored -> none (5 ms). PASS
  * T2/T3 17:56:26Z fake rpd1 credential adopted (gen 21) -> bindingStatus unknown (425 ms, prod answered 401 credential_invalid, no-store) store unchanged. PASS
  * 17:57:16Z foreground registration answered protocol 1 -> app JS dropped credential (absent, gen kept). PASS (r5 sec 3)
  * T5 17:57:40Z adopt T2 over stored T1: delivered v1+v2 removed, badge 2->0, gen 21->24 (adopt/clear/adopt). PASS
  * T6 17:58:31Z same-tag re-adopts: delivered kept, gen +1 per adopt only. PASS
  * T7 wrong bindingPath (/rora/main/me) rejected. PASS
  * T8 r4-style call (no bindingPath) accepted; bindingStatus unknown in 3 ms (no network). PASS
  * cleanup 17:58:51-17:59:06Z: dropped, test notification removed, badge 2 restored by foreground. Boundary now active gen 27 (was cleared) - harmless under r5 routing (absent -> minimal).

## Failures

- 5a67ed43a6136d6b98b7244a3d0d33869e1ebe28 merge android ab145383 (r5 shared JS e4c2ac3e; badgeSync owns badge). shared src == android verbatim; iOS native == 379ebb70. Legal 306 OK. test:mobile 134/134 (Swift not skipped), account-state 41/41.
- Build r3b = 5a67ed43 + harness: App 7c6a4ba2..., dylib 39cb839b..., NSE ebcc6cdf/2d0ff008 (== r3a), index 4a07361c->a813e655..., manifest d536d3f1...; installed 18:02:46Z (container 0269B636), data kept.
- r3b device (harness, protocol 1):
  * D2 PASS 18:02:25Z icon forced 0 -> install -> 18:02:47Z cold launch -> icon 2 at +9 s (18:02:56Z) with no foreground (notificationsRegistered refresh).
  * D1 cold PASS: 18:03:36Z delivered v1 local notification; app killed; 18:07:03Z cold launch -> notification kept, boundary gen 27 unchanged, icon 2, session restored.
    (note: an in-place app UPDATE removed a delivered notification at 18:02:46Z - install behaviour, not app code)
  * D1 440 PASS: 18:10:01.523Z window.onSessionTimeout -> 18:10:01.635Z JS called native notificationBindingStatus (only call; no clearNotificationState);
    /login shown; owner 28 kept; gen 27; 2 delivered kept; icon 2. (no credential -> native 'none')
  * D1 401 PASS: /me pointed at a real 401 route; 18:11:03Z foreground -> 18:11:04.027Z /me 401 -> 18:11:04.494Z notificationBindingStatus (only call); /login; all kept.
  * restored 18:11:3xZ via /app; test notifications removed.
  * tool quirk: devicectl 'process launch --terminate-existing' kills Rora then fails (error 10004) on iOS 27; plain launch after works.

- Badge account check PASS (device r3b): 18:12:54Z answer {badge 7, account 30} dropped (no setBadgeCount), icon 2; control {5, account 28} -> setBadgeCount(5) 18:13:28Z; restored 2 at 18:14:11Z.
- a11y helper: 5 commits on a11y/r3-ios (ea39f47c 68597c92 4b217d52 e3c89459 42119801); H4/H5 already fixed by Android 581441ad/e5ee0088; H1/H2/H3/H6 fixed; comment control = deliberate Verse routing, name fixed.
- 9e133280c465f044d506bde97414992471d9c2d6 = merge a11y; tests 134/134, 41/41, eslint 0 errors. PUSHED 18:15:15Z.
- r3c harness (9e133280) 18:16:19Z: H1 verified: unselected triggers opacity 0 / visibility visible / pe none; selected 0.9/auto; screenshot shows only selected row's actions; aria-selected 0; inbox 'Open inbox, 2 unread'.
- r3c-clean (9e133280, no harness) installed 18:18:29Z (container 7E07D055): App 2c7d304c..., dylib 3a964db1..., NSE ebcc6cdf/2d0ff008, index 718b1124..., manifest 4602cde5... ; 0 diag; inspection OK.
- 080eba185da109a95380b3eee12876fe1afa4ef1 R5-READY record PUSHED 18:20:57Z; owner copy Downloads/roraDev/2026-10-03-phase8b-round3-ios/8B-R3-IOS-R5-READY.json; relayed via owner 18:21Z.

- r3c2 harness (080eba18 = 9e133280 app) installed 18:22:07Z (container 6B344AB0), manifest 4602cde5 (== clean).
  * Back from profile PASS: DM hack3r scrolled to top (0); header name -> /profile/mr.jj; in-app 'Back from profile' -> same DM, scrollTop 37 (bottom 787), no reload. 18:23Z
  * Links PASS 18:24-18:25Z: warm app /main/feed, warm web /profile/mr.jj, foreign origin ignored, '..' ignored, unknown profile -> 'Profile not found. Retry';
    cold app /main/messages, cold web /profile/mr.jj; /p/<18 chars> ignored by shape (design); /p/<43 chars> -> Browser.open https://rorasocial.com/p/<token> 18:26:34.503Z, browserPageLoaded 18:26:35.276Z, no app route (browser fallback by design); closed.
  * Draft through process death PASS: typed 18:27:16Z, pid killed 18:27:18Z, relaunch, restored 18:27:37Z; then cleared. Composer named 'Message'.
  * Launch (harness, integrated source): cold n=5 start screen 272-300 ms, first content (profile) median 2368 ms (2162-2716); warm n=5 willEnterForeground->didBecomeActive median 382 ms (359-400). 18:29-18:31Z
  * Idle traffic profile 182 s (18:32:06Z): 8 requests = presence/heartbeat 3, inbox/unread-count 3, messages/unread-summary 2; no media delivery polling.

- Unsend confirmation PASS (r3c2 18:36Z): own message menu = Reply/Forward/Copy text/Edit message/Unsend for everyone, opens above the row clear of composer; Unsend -> inline 'Confirm delete' + 'Cancel' fully visible; Cancel 18:36:41Z -> menu closed, message intact.
- Feed (r3c2 18:37Z): recipe cards' comment names correct; photo post picture 376/414 (card width, as R1); comments sheet open covers the dock area (above it); closed cleanly. Mid-animation frame not capturable (snapshot latency) -> owner glance.
- c374304803bd2058ba16f7dbcdfccf2ace663dc9 fix(feed): generic/fallback cards' Like + Comment wired (were dead buttons on both platforms). FeedSection.jsx binding re-recorded. Tests 134/134, 41/41; eslint: RendererFamilies clean, FeedSection 4 pre-existing errors (unchanged).
- Merges: c535ee41 (android ac701f1d: 069128c3 Messages echo-fold fix + their merge of 9e133280), e2a67c0097810b89978842eefb64cd50dc221fc3 (main 68b6bd6f: server R3 race closure 86c7f502/0e5a516e, media byte authority). Legal OK. test:mobile 144/144, account-state 41/41. shared src vs android: only the 2 feed files.
- PUSHED e2a67c00 18:41:36Z.
- r3d harness (e2a67c00) installed 18:42:20Z (container 62CE080B), manifest a31d46b4..., index c1ef5f7a...
  * Generic card (by @mr.jj) 18:43Z: Like enabled 'Like post, 0 likes'; Comment '0 comments, open discussion in this Verse' -> /verse/rora-verse/feed. PASS. Like toggle NOT RUN (would notify the A16 account).

- Release archive (inspection only, Apple Development) of 0ae76bf2 (app = e2a67c00) 18:46-18:5xZ: ARCHIVE SUCCEEDED; app+NSE 1.0.0 (1); 0 debug dylibs;
  web manifest a31d46b4... == Debug r3d; 0 diag, 0 fixture strings; PrivacyInfo + RoraIcon present; entitlements as Debug; codesign verify OK.
  App bc2a0b55..., NSE 4689817f..., index c1ef5f7a.... Not distribution proof.
- Owner session runbook written: Downloads/roraDev/2026-10-03-phase8b-round3-ios/owner-session-iphone.md

- Review agent (native r5): 2 real defects (#1 SERVER v1 aps.badge resurrection; #2 extension revocation forget without full clear), #3 late-enrichment race, #4 stillCurrent absent(active), #5 soft 4 s / 2 MB limits, #6 fixture gaps. Fix after windows.
- Hidden-preview probe 18:54:50Z (Show Previews Never verified 18:54:41Z): only D (rora.conversation) delivered while locked 18:56:02Z; owner saw 'Notification' (generic), not 'You have new messages'. A-C fired before lock, E after unlock (foreground local notifications not kept). OPEN finding.
- CHECKPOINT 3 (coordinator, read 20:1xZ): v2 ACTIVE for 28,30 since 19:11:45Z; live API 1410cd82 (deploy 3516256f 19:34:43Z); Android installed b56eb442 (published dda95eb7). Order: verify protocol 2 -> E1-E8 (Android) -> D3 (Android) -> v2 matrix.
- Merges: android dda95eb7 (shared a11y batch) + main 1410cd82 -> ee95cb766cc9b096ed1b80c26a13640f0c961bdb. tests 144/144, 52/52 (a11y contract 11/11). shared src == android dda95eb7.
- r3e harness (ee95cb76) 20:17:34Z: store stored tag 98f00075 active gen 29; REAL binding check 'active' 645 ms 20:18:00Z; registration 20:19:11.645Z -> protocol 2 + display (bindingPath ok), same tag re-adopted gen 30.
- r3e-clean (ee95cb76, no harness) installed 20:20:15Z (container B199041C): App 8890aa90..., dylib 9410f9d6..., NSE ebcc6cdf/2d0ff008, index 8f4c9ac1..., manifest b594c404...; 0 diag/fixture strings.
- PUSHED ee95cb76 20:20:31Z. Readiness receipt checkpoint3-readiness.json.

- 8d23fc8b8d7c4a6d0790a70fbc8d33f121aa721d review fixes (revoked boundary state + full clear at next sweep/binding check; absent not current; torn-read guard;
  donation undo; late sweeps +5/+30 s; badge fence; hard 4 s per request; no redirects). Swift fixtures 128/128 (floor 128); test:mobile 144/144;
  extension + app sources typecheck (iphoneos SDK, iOS 15, Capacitor xcframework). PUSHED 20:26:49Z. NOT installed (windows: no rebuild/install).

- 00:11Z (Oct 4) owner: 'almost done, reconnect the iphone completely'. Device: available (paired), wired, tunnel connected, Developer Mode on, DDI on, unlocked;
  installed still ee95cb76 clean (container B199041C), Rora relaunched during windows (pid 6376).
- Android 0bfdd776 (checkpoint 4): window A E1-E8 PASS (owner replied on iPhone), A2/C2 PASS; fixes 9cecb964 (Back), d6703458 + 69939a05 (opening conversation, affects iPhone);
  D3 re-armed 23:40:17Z, both phones mr.jj.
- Merge 36adbe981dcc7348d1e3896fd402637a47669ad3 (android 0bfdd776): shared src == android; iOS native == 8d23fc8b; legal OK; test:mobile 146/146, account-state 58/58. PUSHED.
- Build r3f harness (36adbe98) 00:12:38Z: compiled (first real Xcode build of 8d23fc8b): App 1006258f..., NSE 0ff397dd.../c82c4fcc..., index 025329d4..., manifest aa6a061c.... NOT installed: owner says D3 still running.

## Dependency holds
- Real binding answers active/expired/revoked + revoked-clear fence on device: need a real credential (activation 28,30).
- Shared JS r5 rule 0 (session_start/session_ended reasons, checkBinding, badge account check, cold-auth badge refresh = D2): Android-owned, not yet published. iOS R5-READY record waits for it.

## Owner actions
1. ssh-add ~/.ssh/rora_imac_20260930 (requested 17:22Z) - DONE 17:36:52Z

## Observations (harness build 17:14Z, cf0a90fb source)
- 17:26:24Z app foreground at /profile/iamnaym0ri (account 28 signed in), visible.
- 17:26Z native store: reading=absent, boundary=cleared, generation=19 (was 16 at end of R2) -> D1 reproduced again by the
  17:14Z cold launch with a live session (reset -> clearNotificationState). Under protocol 1 harmless; under v2 a push
  arriving with this state would route MINIMAL until the next protocol-2 adopt. Badge 2.
- Baseline at aa874722: test:mobile 117/117 (Swift fixtures ran, swiftc compiled).

## After both owner windows (Oct 4 UTC)
- 00:30:51Z installed r3f (harness, app source 36adbe98 = Android 0bfdd776 + iOS 8d23fc8b) in place (container AC359055). Re-verify PASS:
  account 28; NEW binding after D3 (tag hash 7f358c0d, was 98f00075), stored, active, gen 41; live binding check 'active' 00:31:16Z (1211 ms);
  11 r5 categories; Show Previews restored to When Unlocked; icon 2; shade empty (D3's items cleared by the iPhone's logout of mr.jj).
- 00:36:01Z installed r3g = r3f + debug-only NSE recorder (shared-keychain ring, counters/outcomes only, no names/text/ids/credentials;
  never in a clean build) (container 3F22159E). Recorder channel OK; binding active.
- BADGE TEST (owner, A16 mr.jj -> iamnaym0ri, iPhone locked, previews When Unlocked):
  * 00:40:36Z 'badge 1': s=1 n=1 b=3, aps active+sound, cat n1 -> NSE 'dm details, picture', final badge 3, active, sound, cat n1
  * 00:41:16Z 'badge 2': s=0 n=2 b=4, passive, no sound, cat n2 -> enriched, badge 4, passive, silent, n2
  * 00:41:56Z 'badge 3': s=0 n=3 b=5, passive, no sound, cat n3 -> enriched, badge 5, passive, silent, n3
  * each reached the NSE ~3 s after sending; every send raised the badge (3,4,5); delivered (collapse): 'hack3r' / 'sent you 3 new messages', n3, badge 5.
  * owner: all three appeared on the lock screen as sent with the sender's picture, title 'Rora', 'You have N new messages' (N correct) = hidden-preview
    placeholder of the nN category with REAL pushes (resolves the 18:56Z local 'Notification' reading as a local-probe artefact); none woke the screen
    or alerted, although #1 left the NSE active with sound -> OS-side (Focus / silent / face-down?) to confirm with the owner.
  * = REAL NSE EXECUTION PROOF (harness+recorder tier): real APNs v2 pushes ran the installed extension, enriched (details + avatar), category from details, badge applied.
    Server correlation (bearer-only display/avatar GETs at 00:40:36-00:41:59Z) requested.
  * D3 question: quiet update = no banner + badge +1 is the design (each unread message counts; countUnreadThreads sums messages). 'Extra send did not
    raise it' NOT reproduced; most likely the extra send produced no eligible delivery to the iPhone's mr.jj binding (or arrived after the switch back,
    which yields minimal without a badge). Needs the server's delivery row for that send.
- ~03:00Z the iMac REBOOTED (uptime 8 min at 03:04Z): /tmp scratchpad + SSH agent lost. Phone untouched (still r3g, wired, tunnel connected,
  Developer Mode, unlocked). 03:05Z control link re-established (Mac-side driver recreated); account 28, binding active (755 ms), icon 5, NSE log intact.
- READ HERE PASS 03:07:10Z: opened the hack3r DM on the iPhone -> its notification removed, icon 5 -> 2 (server 2: messages 0, inbox 2) within 6 s.
- Tooling recreated (rd driver, build script, release profile, manifest formula). Diag patches (harness overlay source) lost with /tmp; the phone keeps r3g.
