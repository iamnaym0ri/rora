# R10 Android installation and affected Feed observations

Installation and preflight **PASS**. Affected Feed observations are **partial: two open findings**, not full Batch 2 product acceptance. Android is returned on Home and available for the owner's natural recheck. This receipt does not certify the other phone.

## Exact installed source

| Identity | Value |
| --- | --- |
| Combined R10 | `661e7e18fcdbefe510989743f874a9d2d2e8748c` |
| Complete C | `b0db2dc52b442981a767d97688109616a813fa5e` |
| Root | `521f4376af95be583c1e2dc52dd0d7980434b998` |
| Frontend | `32c858bf4f11fb4092e96a252f2874f365a018aa` |
| Backend | `9c70636bf7c0d085f64228a4f7fd88644d1546a1` |
| Shared | `66af93b893bbe03dac6f686cb2b55fd5b2ada792` |
| Operative server publication | `dd664ec27a4dd486da5d1f35e659c9f4c3657225` |
| S3 / exact API rollout | `d075861bf4a0d3281db2665fad7e68f73e6e1e84` / `dc6463c5-fd23-422d-9fe5-2532c212f4b4` |
| Android artifact | `pr-21`, `C:\rw\c7-artifacts\pr-21\app-debug.apk` |
| APK SHA-256 | `afc44cdb59ddbb631a68ba5b6b30538c52107e2b0098f5e012935c3e87c272bf` |
| Signing SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Web manifest / files | `8684032e9d1bfd403b8c3fbb4628fbe6ea99c98c5e5601fa1b47ffbdf2790137` / 159 |
| Running entry | `/assets/index-Cjs7YOzv.js`, `5a5d082ca44cbcaf070aa901d7e69eb1aad6eb556d42080646f6a46e968ab237` |
| Installed at | `2026-10-14T07:52:55.3028912Z` |

Built the complete 13,542-file combined checkout at `C:\rw\feedr10`, not the publication tip or C alone. Independently compared all four trees, C frontend and S3 backend; carried server's 306 legal-binding/source-integrity proof and exact API rollout receipt. Client review `6e30f60269090f61f57121a1219c7496056905de` and backend review `82cd6e07a3cfe49e119de239a13a9dd19546cc76` match. No runtime code was edited during delivery. The final build checkout is clean.

The existing local build helper ran the configured mobile build, Capacitor sync and Gradle assembleDebug. Its built-in Command Panel guards ran; no historical suite was separately restarted. Only the verified dependency junction and identical ignored Firebase configuration were supplied. APK bytes, signer and all packaged/synced web assets matched. The pulled installed APK matches this build; prior APK matches R9/pr-20. Version label remains 1.0.0/code2, so the exact artifact/source identities distinguish R10.

## Fresh preservation and cleanup

The owner explicitly parked Android on Home. Fresh parked file inspection found **10 current account30 draft records, zero actions**, superseding historical six/three counts. Native read-only copies used manifest-current LevelDB files and latest sequences including tombstones; copies were removed. The first background CDP IndexedDB inspection timed out and was retained as failed evidence, never treated as zero. Given the fresh parked journal result and authorized safe stop, normal foreground inspection succeeded: account30 `/me` 200, working/durable journals matched, no active editor, attachments or test hooks. The phone returned Home; another fresh parked inspection and current operative control passed immediately before replacement.

`adb install -r` preserved signing, first-install time, session fingerprint and account. Initial, immediate post-install, final live and final parked journals have the same raw hash and every draft key/value hash. No pending operation appeared. No account switch, uninstall, data clear, draft edit, comment/send/call, mutation fixture or recovery replay occurred. Ordinary app profile/presence/realtime/push lifecycle requests are distinguished from social writes.

Final state: Android Home; all overlays/inert flags/body locks cleared; keyboard closed; no test hooks or ADB forwards; private database copies and this install's two temporary APK copies removed. Accessibility/text/animation/network settings match the fresh pre-install snapshot. APK/build evidence remains under `C:\rw\c7-artifacts\pr-21`.

## Brief device observations

Samsung A16, Android16, normal font scale1.0, viewport384×832 CSS pixels. Navigation/taps/swipes/Back used native ADB input. One DOM scrollIntoView located the existing comment control; the detent/grip gestures themselves were native input. No DOM scroll setter or test instrumentation altered product state.

| Requirement | Observation |
| --- | --- |
| Generic Android tap highlight | Installed Feed button computes transparent `rgba(0,0,0,0)`; own press/focus behavior retained from accepted source evidence. |
| Friends | Two existing rows, clientHeight=scrollHeight=206, top0 before/after native swipe: no old 10px overflow. Profile → native Back returns connected/measurable sheet with focus inside and background inert. Grip dismissal and later Close restore the current Friends trigger; reopen top0; no residual isolation. |
| Search / Inbox | Both grips measure104×36. Search content swipe does not dismiss; upward grip dismisses. Inbox role=dialog/aria-modal=true, live focus and38 inert background nodes; upward grip dismisses and restores zero inert nodes. |
| Comments / keyboard | Existing Aesthetic sheet opens398px high; real keyboard cover358px gives384px typing sheet and241px body. Both ordinary existing rows remain fully visible. Footer ends at466; keyboard starts474: **8px intentional padding**, no duplicate34px safe area. |
| Detents | Qualifying native upward grip expands to438px, safe top36, keyboard bound474. Content swipe keeps full detent; downward returns half, next downward dismisses, focus returns to the comment trigger. Existing draft/journal remains unchanged. |
| Verse typography | Title uses canonical native Playwrite IS; font-face loaded and direct family check PASS. The initial check of the entire fallback stack was false because unused fallback faces were not loaded; it does not indicate failure of Playwrite. |
| Avatars / author hierarchy | **Open findings below.** Avatar box size40px passes. |
| Delivery / Reader preview | Matching isolated C01/accepted preview evidence carries. No live submission, retry, Cancel or notification proof manufactured. Reader/Showcase native work not present in this bounded loaded feed. |

## Open findings and direct agent handoff

**AND-R10-AVATAR-01 — existing persona images fail DNS.** Two existing Aesthetic comments render present40px images, complete=true/naturalWidth=0. Each projected public-storage URL points to `tsghhaohnxlbdsrawsbc.supabase.co`; native WebView image requests fail `net::ERR_NAME_NOT_RESOLVED`. One bounded GET of the already-rendered URL fails identically. `avatar-trace.json` records source hashes and network failure, without media paths or credentials. This proves current image load failure, not that the underlying object is absent or that access is denied. Server should trace canonical persona/media provenance and the stale/unresolvable host through permitted resolution. Do not rewrite hosts, substitute Main avatars, or conceal a present-image defect with a missing-avatar fallback. Android retains rendering follow-up ownership. No production change was made here.

**AND-R10-TYPE-01 — generic Verse author misses prominent-name styling.** The Verse-owned StandardComment author is a non-link `.main-media-comment-head > div > p`. Physical computed size/weight is **12.8px/500**, against body **14.4px/400**. The link/native author rules accepted in isolated fixtures do not cover this rendered non-link author, and phone specificity also overrides the intended body size. Android owns the shared selector/specificity correction and focused non-link persona regression; iMac must review the exact successor before a future combined delivery. R10 remains installed; no unreviewed runtime patch or second replacement was made.

Server can consume `delivery-receipt.json` directly, reconcile the independent iOS receipt and retain these as open product findings separately from installation/preflight success. iMac should carry unaffected review evidence and check the eventual hierarchy delta; no baseline restart. Overall Batch2 completion must not be declared from this receipt.

## Evidence adjudication and limits

- `friends-journey.json` contains passing geometry/focus/storage checks but its old network allowlist flags ordinary `/rora/realtime/v1/subscriptions` and `/rora/main/presence/heartbeat`. Source `roraRealtimeClient.js:111` and `MainShell.jsx:919` identifies these lifecycle calls. `finalize.py` adjudicates the exact recorded paths without rerunning the journey or deleting the failure.
- `grips.json` completes Search, then its unscoped Inbox selector selects the hidden desktop trigger. `inbox.json` continues only Inbox using the visible phone trigger and passes.
- `comments.json` retains a rejected slow64px upward gesture, below the shared72px distance threshold. `comments-resume.json` uses an ordinary fast native flick satisfying the existing velocity threshold; expansion/collapse/dismiss pass. No product/test delay masked a race.
- A final disk attempt started during the Home transition and correctly refused to read; `home-transition-observation.json` is retained. The subsequent actual-Home read passes and matches all journals.
- Two friends cannot certify long-list/fractional nonzero restoration or subsequent nonzero user scrolling. Two existing comments cannot certify four-row visibility. Native Reader/Showcase avatar/preview, large text, reduced motion and assistive technology limits remain explicit. Website/Aesthetic, deployed protections, protected recovery/media evidence, Verse notification ownership and deferred delivery/Overview/pagination remain untouched.

`finalize.py` verifies the installation, source, signing/assets, fresh preservation, settings, observed paths and cleanup and emits `delivery-receipt.json`. This is a delivery verification, not a broad product suite or owner acceptance.
