# Release 2.2.3 — iPhone install and observed findings

2 November 2026. PLATFORM-SWEEP r3, ios-release, execution `imac-mvzibx96-2zu0j`, attempt2. Inputs#1804/#1809/#1395. Release **758c6998ea84b949c58b2170a53b20fbe8b2620d**, clientf147a603, native35b27392.

## Outcome

**Installed in place; functional findings remain.** One ordinary signed build and one install completed. All154 installed assets match.733 is verified with the real keyboard.732 still reproduces as a released room image404. New740 is a stalled post attachment stage; Create was never pressed, so #286 author Feed/profile rendering and731 direct-focus deletion remain live-unverified. This receipt is not release acceptance or owner acceptance.

Attempt1 was already reported as blocked#1812 at docscca5da56; it made no build/install. Coordinator17:10Z corrected the earlier readiness statement: the owner had not readied the phone then. This retry found remoteios=cca5da56 and releasebranch=b40b21fc, prior board#1812, no R223 build/installation marker. WDA started successfully. Its first screen was the unlocked Home screen, Rora backgrounded; no other application, call or OS prompt was visible. Rora was activated under the phone skill, then inspected and returned to Feed before build/install.

## Artifact and preservation (I, installed)

- Xcode26.3/build17C529, iOSSDK26.2. Ordinary Debug1.0.0(1), iPhoneonly, bundlecom.rorasocial.app, normal site originhttps://rorasocial.com. No fixture, simulator, archive, store record or upload.
- Source snapshot R758c6998; all8 supplied hashes,356 legalbindings,42 nativefiles exact. `activationAllowed=false`; locked dependencies unchanged. `npm ci`, ordinary mobile build, Capacitor sync and signed Xcode build passed. Operations18/18, freeze9813/9813, private-plane0 forbidden findings. Reviewed source/fixture tests carry; no historical suite rerun.
- Both guard actions returned GO with retry state. Before build began, the first guard statement's claim that *all* historic push keys matched was corrected: the optional installation hint was absent. The corrected guard passed. No build ran between those two guard reads.
- ZIP SHA256 **549a800d83f80995dbd9b6c404555e2080b9a6d3bf306e3eddfcf3afa7e6d354**. App9185e7c651e4333b4263108dcaabdbf605e8dd8d656fe393f102615793cb18b7; dylibb72b8d64f97650a2b2a701fb0f33e733b7ba79131a6739b2ec424c9e4c5bf664.
- Strict deep codesign passes; development SIWA+DeclaredAgeRange entitlements present.15 privacy types including PhoneNumber; manifest2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee unchanged.
- Before install: all154 assets matched previousR2.2.2. Freshaccount28/me200,Feed/BODY/no dialog; all8 recoveryrows and durablejournalb9386902 unchanged. After installall8 rows unchanged; newentryindex-D6nuTAgY.js and all154 assets exactR223. No logout/account switch/data clear/uninstall/network change.
- End: all FIVE original owner rows remain byte/hash-identical (three failed shares2937/1849/1943,717 Showcase mutation, legitimate Mainthread2 draft).7of8 baseline rows unchanged; the eighth was the empty room-composer envelope (0chars/0files), consumed by the normal successful room send. Two new sweep rows remain: Aesthetic draft and its uncertain stage. Total9rows; working=durablef31e76eb873d4ba47cb5c6996cbbc96bec454c7841859824743c469ed2ce30ca. Critical push binding/owner/taps unchanged; optional installation hint absent initially, recreated after launch, consistent with pushReconciler reset/registration. No direct journal writes.

## Physical observations and timings (P2/O native; I Inspector)

| Check | Observed | Result |
|---|---|---|
| 733 native empty room keyboard | 17:18:28.029 device: input420.890625..464, Send424..464, visualViewport508, offset0, outer0. Native screenshot shows composer above keyboard. No file injection or typing before this check. | Verified |
| 732 generated room image | Pick17:20:21.719; stored17:20:25.871 (4152ms, same deviceclock). One native Send: wire20017:20:29.271560 host; committed17:20:31.338 device. Released/full since17:20:31.102302. Exact server URL40417:20:52.864; screenshot Image unavailable. | OPEN, reproduced |
| Room reversal | One native Delete confirmation; DELETE20017:22:09.458566 host; list200/no ID or caption17:22:11.461 device. | Reversed |
| 740 Only-me post stage | Pick17:23:18.622 device. Status-first200 absent; one upload starts17:23:18.785101 host. No completed transport result observed. Watcher reaches its bounded cutoff;17:28:26.049 still unstored (307427ms afterpick, same deviceclock), readycomposer/Postenabled. Four heartbeat200s during wait, subsequentme200. | OPEN; server outcome unknown |
| #286/R222-A1/A2 and731 | Never Create, no post ID, no retry. Ownlist200 zeroexactcaption at17:29:32.298;health200 exactR. No author Feed/profile/delete observation possible. | Live-unverified; source/fixture#1788 carries |

Room: account28/persona1, existingAestheticVerse1/room2/main; message **44ddcf1d-49f3-4751-9fd1-6925f44ef6cf**, stage **09cfb132-70f0-4897-9ffd-c1b46306a76e/0**. PNG642bytes,164×164, two colours and a circle. The attachment image is a placeholder, despite a nonzero naturalWidth; screenshot plus the exactURL404 establish the failure. No host replacement, no extra upload. Stage reuse is established; internal L2 prescreen cache hit still requires server correlation.

Post: stage **2ee830cb-347d-448c-9e6f-15b0141e2d69/0**, generatedPNG642bytes SHA256d2943a48a1ce46b43a6b8b60188cd9fc1e3636f07989b33b6e33e6e0a1a46096. Caption `[sweep-test] iPhone R2.2.3 post 20261102`, Onlyme. Do not call the observer cutoff an observed HTTP timeout: the transport did not report a response/failure in the capture. Do not infer that the server did or did not receive bytes. No Create or blindresend.

File selection used an Inspector File/change setup through the ordinary NativeFileInput. Caption, visibility, Send, Delete and keyboard actions used native input. This is not native picker proof. No fixture app was installed. Keyboard-dismiss helper's old labels did not match iOS27 (`go up`, `go down`, `selected` checkmark). Fresh native accessibility tree and screenshot identified the accessory checkmark; native tap dismissed the keyboard. No Return/Send key, OS setting or shared tool modification. An initial helper failure happened after caption typing but BEFORE file selection; continuation checked text/file/stage state and performed the one remaining pick/send.

## Final phone state and residue

Final17:31:26.744 account28/me200/BODY; no keyboard or OS prompt. Composer is the single app dialog. Closing it offered only Keepediting or Discard; chose Keepediting to preserve the uncertain stage and draft. **Phone remains in the Only-me composer; it was not returned to Feed.** No uncertain upload was discarded or replayed. WDA/runner and both8100/9100 forwards stopped. The room test is reversed; the post has no Create but its stage receipt/storage status needs server correlation. No real user content edited or removed, no calls, AppleID/consent, account/network changes or user email.

## Handoff

Server: correlate the controlled room stage/message404 on exactR; reopen732. Correlate poststage2ee830cb (including preflight/API admission) and reconcile whether any uploaded object exists before cleanup/resume. Android: investigate740's exact transport/recovery boundary using this evidence. Coordinator: schedule the remaining #286/731 proof after reconciliation; no new post or retry is implied by this receipt. No owner action is currently required for these agent-resolvable findings.070 remains the separate known2.2.4 server item.

Implemented/reviewed: source identities and earlier independent verdicts carry. Installed/observed: this receipt. Owneraccepted: not claimed. Unverified: #286/731/cross-account render and internal prescreen cache reuse; failed:732 and740. PS-3.11/PS-3.26 remainin_progress.

MAIN UI TOUCHED:none authored; this turn installs the already-approved shared client. Skillsused: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md). Full resume context: context.md. Private screenshots stay under `.b6-builds/platform-sweep-release223-758c6998/private/`; hashes/absolute paths are in evidence/release223/private-screenshot-index.json. All committed evidence omits secrets and unrelated content bodies.
