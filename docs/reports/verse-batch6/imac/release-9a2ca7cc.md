# Stage 1 iPhone installation — exact R 9a2ca7cc

22 October 2026 UTC. Task `ios-release`, execution `imac-mvjtb3ao-c9nmv`. **INSTALLED, smoke passed.** B6-1.26 iPhone delivery is verified; B6-1.25 source/artifact binding advanced. Server must reconcile the independent Android receipt. No owner implementation acceptance is claimed.

## Authority and exact source [C/D carried]

Combined R **9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc**, `server/verse-b6-r`, fetched from origin. Inputs: combined-source #744, owner Backend-live #745, deploy-verified #747, standing phones-available #565. Both `check_go(ios-build)` and `check_go(ios-install)` allowed this execution. No API deploy, SQL, environment change or website action was performed here.

Clean detached build checkout: `/Users/josh/Projects/rora-main-b4/.b6-builds/release-9a2ca7cc`. Tracked files remained clean after build. Native tree `3c19c1672ae73f92c270ef583e5d9100c39490c8` equals reviewed iOS79221d41/native1a00; shared-client tree `cff5e2ae128a0dcec3bb1538960071d335292a50` equals client1557ccdd. Backend tree also equals reviewed server0381fde8. Three validated release/proposal artifact hashes verified. [Source receipt](evidence/release-9a2ca7cc/source-verification.json).

## Build and installed identity [C]

Ordinary signed Debug build, release channel, unchanged R4 iPhone profile: `com.rorasocial.app` 1.0.0(1), site origin `https://rorasocial.com`, API `https://api.rorasocial.com`, WebView host `app.rorasocial.com`. This distinction is intentional and unchanged. No fixture build or hook. Xcode succeeded; mandatory mobile prebuild isolation/operation/freeze gates and private-data-plane assertion passed. Only existing build warnings remain; prior functional reviews were not repeated.

- ZIP SHA256: `2217501fd282df0a907dbd5ad8ce6ee05b1a67ffc50f637a820cffcb45eacb06`.
- App binary SHA256: `30dfd5803d2088dc550859f3cd8301ccce4051e8b919f424bbad6280a3f21c39`; debug dylib `7fff3ec522d733162863f840720ecd4d6faa7e94231314bd9af67572bd8b24ff`.
- Signing certificate: `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`, unchanged. App and notification-extension entitlements unchanged; deep strict code-sign verification passed.
- **152/152 installed public assets match the exact R artifact**, and all are byte-equal to the preceding reviewed client/native composition. Fixture markers absent. Entry `assets/index-C5ej6j2F.js`.
- One in-place install at17:30Z; no uninstall, data clear, logout or account switch. [CoreDevice receipt](evidence/release-9a2ca7cc/install.json), [asset readback](evidence/release-9a2ca7cc/phone/ordinary-installed-assets.json), [build verification](evidence/release-9a2ca7cc/build-verification.json), [full manifest](evidence/release-9a2ca7cc/artifacts.json).

Artifact retained at `/Users/josh/Projects/rora-main-b4/.b6-builds/release-9a2ca7cc-artifacts/ordinary.zip`; board URI `receipt://imac/9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc/com.rorasocial.app` binds that ZIP hash to R.

## Fresh preservation and phone smoke [P2 iPhone component]

iPhone11, iOS27.0, portrait414×896, WDA16.15.0 native input/capture. Web Inspector supplied read-only hashes and geometry, not touch proof. Skill used: `/Users/josh/.codex/skills/rora-iphone/SKILL.md`. Device was connected, unlocked, idle on its home screen; Rora was activated and signed in. No OS passcode/trust prerequisite this turn. Fresh preinstall screen was Main Feed, no keyboard/dialog or pending editor.

Before17:30:36Z → final17:37:04Z: **account28, 19 drafts +3 failed actions, 0 mutation records**, all22 row/value hashes identical; whole journal and durable IndexedDB mirror exact. Journal `7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b`. Session `/rora/main/me`200 before/after; push hashes exact across install and smoke. The earlier30→19 draft reductions are already receipted historical expiry, not a change this turn. [Preservation receipt](evidence/release-9a2ca7cc/phone/preservation-receipt.json).

The first inspection preceded addition of the existing push registration optimization hint `rora.push.installation.v1`; tap/binding/notification-owner records did not change. Source `pushReconciler.js` explains that hint. It then remained exact from preinstall through final. This is recorded rather than claiming all first-launch local storage was static.

| Smoke | Observed result | Evidence |
|---|---|---|
| Main signed-in launch | Reopened own Main profile; native Feed and Verse Hub reachable | installed-main/feed, hub JSON |
| Reader — Quiet Machines, Reading Room | Home ready with rooms/topics; root exit restored `/main/verses` and scroll1544 exactly | reader-arrival/return JSON |
| Channel Hub — Food Medicine, Switchboard | Existing rules channel resumed, empty history/read-only posting state; Menu exit restored origin and scroll779 exactly | channel-hub-arrival/return JSON |
| Command Panel | Index → You & this Verse → nested Back → Verse; explicit Exit Verse reachable from index | command-index/page JSON; native-events.jsonl |
| Showcase — Cast and Weld, Promenade | Authorized empty wall rendered after loading; root exit restored origin and scroll750 exactly | showcase-settled/return JSON |
| Cleanup | Main Feed, no dialog/keyboard, outer0, viewport896/top0/scale1; WDA/forwards stopped and lock free | final-feed JSON, cleanup.json |

[Smoke checks](evidence/release-9a2ca7cc/smoke-verification.json):17 capture hashes verified,14 acknowledged native taps,2 acknowledged swipes; one additional swipe returned a timeout after scrolling. Its actual screen/offset was freshly read before the next action; no blind replay. No text, send, join, reaction, share, report or other social test. Entry follows existing navigation/presence/read handling; no claim that normal app reads suppress those effects. [Execution notes](evidence/release-9a2ca7cc/execution-notes.json).

Native screenshots remain private on this machine because they contain live account content; published receipts retain hashes and scoped geometry. This is the required short release smoke, not new coverage of every layout, keyboard class, configuration or accessibility setting.

## Disposition and handoff

**Implemented:** exact previously reviewed R, no product changes this turn. **Independently reviewed:** client#740, native#736/#742, backend#737 carry by source equality. **Installed and observed:** iPhone R above. **Owner accepted:** not claimed. **Unverified/remaining:** server's pair reconciliation/final report and owner natural recheck; prior L13 stored-image position/reselection and named broader limits carry without reopening passing reviews. No new blocking release finding.

**VERSE DIRECTION:** D1/D2/D3/D8 sampled on installed R through distinct arrivals and exact Main returns; D6 Command Panel page/exit smoke. D4/D5/D7/D9 and broader D-check evidence carry prior exact-source reviews. D10: no new Main UI change. **MAIN UI TOUCHED: none this turn; R carries only owner Q5/Q10/Q12,21 Oct. NEW SYSTEM: none.** Existing worded Exit Verse exception carried; no new exception.

Fresh session: this report, the iMac section of `docs/reports/verse-batch6/index.md`, and **CONTEXT FILE: `docs/batch6/agent-context/imac.md` at this report's documentation commit**. Release source always remains R, not the receipt commit.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/release-9a2ca7cc.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/release-9a2ca7cc/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
