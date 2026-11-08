# iPhone release 2.2.6 — f8b758bf

Installed once in place on the iPhone. Account 28 remains signed in, all 14
saved rows are unchanged, and Rora is left at Main Feed with no crash observed.
Launch initially opened Profile; one freshly located Feed tap reached Main Feed.
This is not evidence that a cold launch directly selects Feed. No feature flows
were tested; the owner tests this round's phones.

Task `ios-release`, execution `imac-mw73mhkw-nk7vu`, 7 November 2026 local /
8 November UTC. Binding inputs: release-source #2198, deploy-verified #2201,
standing phones-available #2122 and this dispatch's launch-only coordinator note.
Part 6 I-04 and PS-3.11 move to installed on this phone; batch verification and
owner acceptance remain outstanding. MAIN UI TOUCHED: none authored this turn.
The artifact contains the already approved release UI and native work.

## Exact source and artifact — C / I

| Item | Identity |
| --- | --- |
| Combined release | `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9` |
| Remote ref | `server/platform-sweep-226-r` |
| Shared client | `6e479c01b10db7c0daae4db4b29c202fe7481ef8` |
| iOS native | `2578550de1b7d0d23561d3fc1eb63a6fcbf629f6` |
| App | `com.rorasocial.app`, version 1.0.0 (1), development signed Debug |
| Toolchain | Xcode 26.3 (17C529), iOS SDK 26.2 |
| App ZIP SHA-256 | `1c8895be9b96868a61bc43e2df49f35324225f160927be2d1fd58da6e11755d5` |
| Executable SHA-256 | `e8f18709fc11144279b1925d93ed2e4a5bc9a8512f46d15e8e4dc7cc2e11b3ba` |
| Debug dylib SHA-256 | `7e3b0d8ed648bcc6419f73fdcc39f6ab060c89c2e2832b3968c9338a29a771e4` |
| Installed entry | `assets/index-1VzmKINv.js` |

Fetched the exact release from origin. Its frontend excluding iOS equals the
client above; its native tree equals the reviewed native source above. An exact
Git export staged 3,727 component/support files including all 357 legal source
bindings. No local product overlay or fixture. `activationAllowed=false`.
After build/sync, 1,837 tracked source/native/shared/lockfile blobs matched R,
with zero differences. Existing managed-worktree changes were preserved.

One build pipeline completed: exact-lockfile `npm ci`; `npm run build:mobile`
(Command Panel operations 18/18, freeze 9813/9813, private-data-plane assertion
69 text assets and zero forbidden findings); Capacitor iOS sync; one signed
`xcodebuild build`. Relay `check_go("ios-build")` returned go before each stage.
No second build, fixture build, simulator build or App Store archive/upload.

Deep/strict code-sign verification passed. The app has iPhone-only device family,
Sign in with Apple and Declared Age Range entitlements, expected associated
domains, camera/microphone usage strings, and `RoraWebViewHost=app.rorasocial.com`.
The configured website origin is `https://rorasocial.com`, API
`https://api.rorasocial.com`; no production environment changed. The privacy
manifest remains exact (`2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`),
with 15 aggregate collected types including the optional phone number.

## Preservation and install — I

Initial WDA startup timed out enabling UI Automation. The owner completed the
passcode step on-device, then confirmed Rora open at Main Feed and idle. The
agent recorded no passcode and tapped no consent or Apple ID control. A fresh
native screenshot and read-only Inspector capture established account 28,
`/me` 200, `/main/feed`, no dialog, BODY focus and no keyboard before building.
The previous installed entry was `index-pygzh_Mj.js` (R225), so reuse was not
applicable.

Preservation checkpoints: before build **00:40:43.361Z**, before install
**00:43:38.713Z**, after launch **00:44:44.559Z**, final Feed
**00:45:32.547Z**. All 14 full rows remain byte-equivalent through their row
hashes: 8 drafts, 5 actions, 1 mutation. Working journal and durable journal
match at every checkpoint; push-state hashes also remain exact.

Journal SHA-256:
`b5d907479548526c055adafbf64e9d1048b45a9ef8df01db62dc56672a435a8f`.

This preserves the retained Aesthetic/Grunge attempts, failed shares, Showcase,
room operation, message/comment drafts and existing call-intent row. Nothing
was resent, cleared or inferred to have failed remotely. No account change,
logout, uninstall, storage reset, networking, text-size or VoiceOver change.

After a fresh screen and preservation comparison, `check_go("ios-install")`
returned go. One `devicectl device install app` started **00:44:02.044916Z** and
returned success for `com.rorasocial.app`. The single attempt marker and raw
receipt are retained. Ordinary in-place upgrade only.

The app launched and `/me` returned account 28 / 200. Its initial route was
Profile. After re-reading the screen and locating Feed by accessibility label,
one Feed tap returned to `/main/feed`; the screenshot showed populated Feed.
No crash observed through **00:47:26.956Z**, app foreground PID 4151. No call,
post, send, upload, permission flow or other feature test occurred.

Installed `index.html`, entry JavaScript and stylesheet all matched the signed
artifact SHA-256s (**3/3**). The local artifact inventory contains **154** files.
The attempted whole installed asset read timed out in Web Inspector; no 154/154
installed comparison is claimed. Signature, install receipt, entry hashes and
launch establish this installation; that tooling limit did not require a
rebuild or reinstall. Native screenshots stay in local private evidence with
hashes in the committed comparison; no personal screenshots were committed.

Owned WDA runner 9349 and forwards 9347/9348 were stopped. Phone left at Feed.

## Limits and next action

Implemented and independently reviewed source evidence carries from native
#2129 / server #2145 and server review #2196. Installed and observed here means
the signed artifact, preserved account/state and the narrow launch check only.
Calls, vibration, accessory audio, camera/microphone prompts, close buttons,
Feed/Forward behavior, prior timeout findings and owner acceptance remain
unverified by this turn. The initial Profile route is explicitly recorded for
the coordinator; no direct-to-Feed cold-launch pass is claimed.

Server: bind this install receipt to R and reconcile with Android. Owner:
perform the planned phone checks. No production action, deployment, variable,
user email or social action was performed. No new product changes or findings
were implemented. Existing unresolved IDs and protected records carry.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), for
native capture, one Feed navigation and launch/preservation observation.

Evidence: `evidence/release226-f8b758bf/receipt.json`, signed build inventory,
source integrity, four preservation snapshots, preservation comparison,
installed entry hashes and launch receipt. Inspector is read-only evidence,
not touch/feature proof. Resume from `context.md` in this report directory.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/ios-release-f8b758bf.md

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release226-f8b758bf/

/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release226-f8b758bf/Rora-f8b758bf.app.zip
