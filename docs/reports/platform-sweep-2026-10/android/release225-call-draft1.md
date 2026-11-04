# W18 call UI — draft 1

Base:3863279de129cc8d2064596fd94fad43c4373f7f. Task android-address-contract, execution android-mw1wsprq-xw4dm. The #1999 input is scheduling only. Coordinator explicitly authorized this draft and an A16 debug install; this is not a release or a client-source verdict. Owner design call-ui-v1.md read in full; current directive keeps media encryption in transit and E2EE OFF.

Implemented the shared voice well, drag/spring/collision and corner-snap module, active-speaker accent, bottom Mute/End/Deafen/Camera island, one-camera background, two-camera radius morph and split/full transitions, group polygon/card stack/talking pictures/promotion/grid. Reduced motion settles without spring animation. Main and native shells consume the same React/CSS/physics code. Existing profile mapping and report-subject authority remain. Call reports stay in the participant sheet. Errors stay in place.

The deafen adapter mutes the microphone before confirming local deafening; undeafen keeps the microphone muted. Remote audio, including newly attached tracks, follows the local playback flag. Reliable rora.call.state.v1 packets are provider-sender/SID scoped, <=256 bytes, version/type/boolean/sequence validated; old/foreign/oversized packets ignored, replacement/disconnect cleared, peer connection/reconnect republished. Self-reports are display only. Mic/deafen operation ownership prevents a late unmute race. End uses the existing server-classified /leave semantics (direct ends both, group leaves self); host End for everyone remains separately authorized. Local media disconnects first; uncertain receipt remains, manual retry reads status first, never joins/creates, exact session and maximum three termination submissions. Scoped late results do not write into a different account/conversation.

Debug preview: independent tests/fixtures entry; Android CallUiPreviewActivity and its manifest exist only in src/debug. Its origin is call-preview.invalid, separate from the account/session origin. CSP connect-src/media-src none; no Auth, HTTP client, SDK room or camera/mic capture. Simulated1/2/4 participants and benign shape/initial camera images. Generated preview assets live in .cache/call-preview and enter only the debug source set. Ordinary/mobile/release configs do not reference this entry.

Source/fixture evidence:42 focused tests plus the exact-base minimize regression1 (fails base/pass current).22 Chromium checks,0pageerrors/externalrequests; screenshots cover all seven principal scenarios and split mode. Synthetic browser gestures are not physical touch certification. Product lint0errors/0warnings. PS-FUNC-WEB-459 proposed fixed-unverified: minimizing previously removed the remote audio renderer; actual component boundary test now passes. Tests and logs under evidence/release225-call-draft1.

Fresh A16 read before packaging: account30 currently username mr.jj (the account ID is preserved),6drafts/0actions/0mutations. Working/durable SHA256750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Main209 and old room seed remain. Launcher initially foreground, awake/unlocked, no other lock/forward. Acquired own device lock and launched Rora; no tap into a call. Final receipts follow below.

MAIN UI TOUCHED: explicitly approved W18 call screen and existing hang-up/minimize seams. SWEEP-SOCIAL ledger delta0; no actual call, media capture, send, report or other social action. Skills: rora-android-phone and Playwright. No backend/contracts/legal/iOS edits, production action, deploy, variable change, user email or store operation. Build-process configuration is local only.16inherited untracked entries preserved.

Remaining limits: owner draft review/draft2; iPhone physical motion parity; real multi-device provider/camera/audio behavior remains unverified (prohibited real-call testing). Existing release/migration/store/legal gates carry. Hosted10-job green evidence belongs to base3863279de only; this intermediate draft uses[skip ci]. BOUND FILES FINAL:no (draft iterations); existing24 bound hashes unchanged, no refresh requested.

Guarded ordinary mobile build PASS: operations18/18, freeze9813/9813, legal guard accepted, Vite complete, private-data-plane69text assets/9,086,758bytes/0forbidden findings. No guard bypass. Native debug packaging and installed preview are complete (receipts below).

Physical preview caught PS-UX-WEB-460: the second first-row grid Full control overlapped top chrome. Both first-row controls now use the same clearance. The exact old preview fails the new browser geometry check (grid-baseline.txt); corrected build and installed receipt follow.

Final source: 27dd7845fc8ef4934d4b9f6ad2fcf61ebd19b98a (initial draft4f3e394 plus one CSS correction); the containing final evidence commit has identical product bytes. Gradle323tasks PASS. APK SHA256 bd56054120edb61bd8c551a7776a4151078138c276f430f47496d9a9477cdfda,25,117,029bytes; debug signing certificate2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556 matches prior install. All152ordinary web files and3preview files match packaged bytes. Release merged assets and manifest contain no preview entry/activity; ordinary web entry has no preview route. Artifact proof is debug packaging plus release-merge inspection, not a release-signed artifact.

Retry receipt: attempt1 had no completed native APK or install; remote still3863, source4f3 local. Attempt2 resumed only native packaging, then pushed. First in-place install c5954a3f enabled physical inspection. That inspection found PS-UX-WEB-460, so corrected27dd7845 was rebuilt and installed in place once. Both installs had fresh preservation and check_go. No uncertain install was replayed. One immediate post-install read ran during WebView startup and was unavailable; the settled fresh read succeeded unchanged. No account data was modified.

Installed/simulated evidence:43 native actions through freshly read visible/on-top targets in the isolated preview, including double taps190ms/124ms apart, voice drag/settle, corner drag, stack cycle, split/full, group voice/promotion and deafen/undeafen controls. Seven principal states plus split and extras captured. The second top-row48px Full control now clears top chrome and accepts a native tap. Unchanged states captured on4f3 carry across the one-selector CSS delta; corrected grid and full action captured on27dd. LiveKit/microphone/camera behavior is covered only by source/provider fixtures, not live phone calls. No camera/mic capture or social action occurred. The preview's storage stayed empty.

Final A16 account30 (current username mr.jj),6drafts/0actions/0mutations and working/durable journal hash are exactly preserved. Installed APK hash matches bd560541. Phone returned to Launcher, own lock released, no forwards; no settings/network changes. Browser and own static server closed. The initial activity-transition screenshot includes private profile UI and remains only in ignored output, excluded from evidence. PS459 and PS460 remain fixed-unverified pending independent review. PS3.11/PS3.25 stay in_progress.

Owner review captures (generated shapes only):

| State | Screenshot |
|---|---|
| Preview controls | [Panel](evidence/release225-call-draft1/a16-preview-panel.png) |
| One person | [Voice1](evidence/release225-call-draft1/a16-voice1.png) |
| Two people | [Voice2](evidence/release225-call-draft1/a16-voice2.png) |
| Four people | [Voice4](evidence/release225-call-draft1/a16-voice4.png) |
| One camera | [Background](evidence/release225-call-draft1/a16-video1.png) |
| Two cameras | [Corner](evidence/release225-call-draft1/a16-video2.png) |
| Split | [Split feeds](evidence/release225-call-draft1/a16-split.png) |
| Group stack | [Stack and talking pictures](evidence/release225-call-draft1/a16-group-stack.png) |
| Group grid, corrected | [Grid](evidence/release225-call-draft1/a16-grid4-fixed.png) |
| Corrected Full action | [Promoted feed](evidence/release225-call-draft1/a16-grid-full-fixed.png) |

To reopen for owner review, the installed debug-only Activity is com.rorasocial.app/com.rorasocial.trial.CallUiPreviewActivity (explicit launch intent; not exposed by the production route). Draft1 panel selects1/2/4 people, camera counts and speaking. The controls are simulated in this Activity. The normal app's call screen uses the real provider and must not be used for the preview. Owner reviews this draft before any draft2 work.

Evidence limitation: raw Capacitor sync stdout was lost during log encoding cleanup; no repeat sync was run. The package script gates Gradle on sync success, and all packaged web bytes independently match their build manifests.
