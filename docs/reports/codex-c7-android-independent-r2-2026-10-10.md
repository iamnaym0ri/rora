# C7-A-INDEPENDENT-R2 — Android acceptance

Status: **R2 subset ended safely at 19:59:08.938 UTC for the authorized R3 transition.** Export destination verification and camera/picker remain unrun; actual TalkBack usability and enlarged-text inbox reachability did not pass. No application source was changed.

| Case | Result | Scope / remaining work |
| --- | --- | --- |
| Account/journal/instrumentation entry | PASS | Account30, zero actions, two original draft hashes, no temporary instrumentation. |
| Existing video323 download and export chooser | PASS | Normal Rora handler prepared 346789-byte file. |
| Export destination persistence/open | NOT_RUN | Google Photos requires an unconfigured external account; no destination copy or upload occurred. |
| Actual TalkBack usability | FAIL | Owner could not control the screen and heard haptics without control speech. Cause remains unresolved; a Rora-specific defect is not yet established. |
| Text at actual Android scale1.5: header/menu | PASS, scoped | Readable owner observation; geometry and normal menu/visible-filter activation checked. |
| Text at scale1.5: complete inbox filters | FAIL | Mentions partly clipped; Social off-screen; horizontal strip swipe does not reveal them. |
| Camera/picker physical paths | NOT_RUN | Local-only source proof completed; queued at R3 safe handoff. |
| Cleanup/data preservation | PASS | Original settings/permissions restored, drafts unchanged, zero actions, no attachment or collector. |

## Identities and scope

- Installed Galaxy A16: **pr-12**, account **30**, revision **2**.
- R: `1605270d40847ee95a9d9c869b7c0fa3496cd683`.
- C: `caf423b2f4fd4d6ab202467500c793b26f311a9c`.
- Combined frontend: `21f1ab9f43597c8418f3456e8425e307145f4cd1`.
- APK SHA-256: `2662c7b8ef3f7987fdd8ab810c8c43ec9ea2fe2005b1ec480d582800c4747173`.
- Existing signer: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.
- Accepted successor source remains `eeaf3a881d2396bfa2bdd883013bbe9853a83f58`, frontend `062c36c7120abf38165230e7d37dda5f8b33979a`. These R2 results do not certify its changed scrolling or Android editor behavior.

Owner authorized existing-video export, actual TalkBack/increased-text checks on unaffected Main surfaces, and camera/picker checks that stay local until explicit Send. Ordinary reads and lifecycle traffic are permitted. No new Rora message, upload, edit-save, account switch, moderation, call or notification measurement is part of this subset.

The owner subsequently explicitly authorized Google Photos upload of **video323 only**, and temporary Photos library permissions with restoration. No upload occurred: Google Photos requires a signed-in account that is absent on this phone. No external account was added.

## Entry / preserved state

At **19:33:14.728–19:33:21.593 UTC**, the installed entry `/assets/index-B8u4Z57v.js` and existing session fingerprint matched pr-12. `/rora/main/me` returned HTTP200/account30. The strict journal contained **zero actions and two original drafts**; only hashes were retained. No checkpoint/removal/media/scroll/jump instrumentation or active editor was found. Attachment count and keyboard cover were zero.

Initial settings: TalkBack disabled, no enabled accessibility service, font scale1.0, animation/window/transition settings retained, Wi-Fi/mobile data enabled. Camera permission was already granted. See `entry.json` for exact settings and hashes.

## Actual export — video323

**Partial proof; destination completion NOT_RUN.** The accepted video is still the same message323 in thread210; its closed incoming notification/delivery case was not replayed.

- Normal message menu **Save file → Export attachment → Share or save a copy** downloaded `63.mp4` and opened the Android chooser.
- Downloaded private export-cache bytes: **346789**; SHA-256 **`7c1d56da068969a1093c9748b215d63eb4115dbcf8ba8fd194e4f5d2da1702c1`**. This proves prepared bytes, not a destination file.
- The chooser and expanded More/Apps list exposed no local Save-to-Files/My Files destination. Google Photos was explicitly labelled **Upload to Photos**.
- After the owner's explicit exception, limited access was tried first. Google Photos refused that path. The owner then authorized temporary full photo/video access for this export.
- The actual Google Photos upload activity returned **Account required — sign into a Google Photos account**. No upload confirmation or destination file existed; no external account setup was attempted.
- At **19:41:10.911–19:41:16.671 UTC**, Photos media permissions and their user flags were restored to their original denied state. The Rora export cache contained zero files; both original draft hashes matched and actions remained zero.
- Export destination/file opening remains pending a usable destination (for example an owner-configured Photos account or local receiver). Do not count the private cache or share-sheet dismissal as export acceptance.

Source confirms `nativeFiles.js` prepares a bounded private cache file and calls `Share.share`; it does not implement Android `ACTION_CREATE_DOCUMENT`. No source change is made in this acceptance task.

Evidence: `export-*.json`. A retry-selection harness assertion and the initial permission rejection are preserved. Selecting the message's actual article resolved the harness hit-target issue; it is not attributed to the product. The second export attempt only repeated an authorized download of existing video323, never a message send.

## TalkBack and increased text

Actual Samsung TalkBack **16.2.00.13** was enabled. Owner initially confirmed spoken **“Open menu” with button/action guidance**. A phone-permission setup dialog interfered with the attempted controller shortcut. The owner later explicitly authorized TalkBack's requested phone permission. It was granted for the check and restored afterward.

Do not misrepresent controller taps as TalkBack touch exploration: a later controller tap activated Cancel and closed the menu rather than moving accessibility focus. That attempted focus measurement is invalid and retained as such. Owner then reported only “Rora” after one right swipe, no Cancel announcement, and service off/on announcements during setup.

For the explicit physical inbox-touch step, the owner reported **“I can't control the screen … it doesn't say anything, just weird vibration sounds.”** The real service was bound with `touchExplorationEnabled=true`, spoken feedback enabled and accessibility speaker volume5/unmuted. Native accessibility nodes exposed labelled inbox/navigation controls. Those checks do not override the failed physical experience. Further isolation against a native Android control is needed before attributing the failure to shared Rora source or proposing a fix. No complete focus/speech/activation PASS is claimed.

TalkBack was disabled at **19:52:55.859–19:53:04.046 UTC**, restoring the original enabled-services setting and phone permission/flags. All intermediate setup observations are retained in `talkback-*.json`.

### ANDROID-INBOX-LARGE-TEXT — confirmed inherited defect

Actual Android `font_scale=1.5` produced `data-rora-text-scale="1.5"` in the installed WebView; no CSS/media-query emulation was used. The owner found the header readable but reported that section buttons were not all readable.

- 384px viewport; filter strip clientWidth361, scrollWidth446.
- Mentions: x307.04, width82.31; partly outside the screen.
- Social: x393.36, width59.41; outside the screen and center not hit-testable.
- Computed `overflow-x:hidden`; a real ADB horizontal swipe at **19:56:22.399 UTC** kept scrollLeft0 and All selected. This is not an internally scrollable strip. The earlier conversational assumption that it used horizontal scrolling was corrected after computed-style/gesture inspection.
- Source: phone `.main-inbox-tabs` rule in `rora-frontend/src/main/main.css` (around2197) sets overflow hidden; the generic tab rule around5194 sets `flex:0 0 auto` and nowrap. `MainInboxOverlay.jsx` permits section-swiping only from the list, not this clipped toolbar.
- The affected CSS/component bytes are unchanged in accepted eeaf source and combined R3, so the finding is inherited. This is physical Android proof; iOS behavior is not asserted from it.
- **Owner relayed the coordinator injection and replied “done.”** No accepted source amendment was made.

At scale1.5 the six menu rows were within the screen and hit-testable. Normal Requests/All selection and menu open/Cancel worked. The inbox header fit; horizontal document overflow remained absent. These scoped passes do not close the missing filter access. Font scale was restored to1.0 at **19:57:00.593 UTC**, and the large-text marker disappeared.

Smallest affected follow-up: verify all inbox filters can be read and selected at default and150% Android text sizes using ordinary touch, preserve list section-swipe/vertical-scroll behavior and overlay dismissal, then review the shared CSS impact with iMac. TalkBack requires a separate device-versus-app speech/focus isolation and real activation rerun. No new fixture, send or account change is required for these checks.

## Camera/picker

Prepared; **NOT_RUN at the R3 transition**. Exact installed source proves that `NativeFileInput` passes local Files to the composer, `makeComposerDraft` creates local blob previews, and `onPickComposerFiles` persists local draft descriptors. Network submission is a separate explicit `sendMainMessage` path. Camera uses `saveToGallery:false` and reads the native local URI; permission/cancel/capture/return can be tested without a server upload. Only a test-created attachment may be removed. No camera/picker permission, fixture or original draft was changed in this subset.

## Handoff check and successor transition

One bounded handoff fetch at **19:42:29.380 UTC** found server head `388a618f76842ce671c56e15666289c9fb257a05` and iMac head `ceddff3639150dfc564ed0670f3e33d3bbaada7d`. The iMac receipt passes exact eeaf source review. `server-candidate.json` still names current non-superseded revision2; no R3 ready receipt was present at this check.

The later owner instruction authorizes exact-R3 build/install/preflight once its full combined source, receipt, accepted client/review, accounted runtime differences and safe device boundary are verified. It does not authorize affected physical acceptance or deployment. The independent subset must not delay that transition.

At the completed accessibility boundary, one fresh fetch found R3 publication `b20ed8e2`, R `1c07b7f12717f69f819e28ba425090dc850ded8e`, C eeaf and combined frontend `e4e12200ff5ff5e749cfc0c8106e9944877933b8`. The R3 build/install task proceeds separately; its receipt must not turn these R2 outcomes into R3 physical passes.

## Cleanup and traffic

`safe-r3-boundary.json` at **19:59:06.094–19:59:08.938 UTC** proves Main Feed parked, account/session fingerprint retained, two original draft key/value hashes unchanged, zero journal actions, no editor/attachment/keyboard cover, no temporary instrumentation and no ADB forward. All nine recorded settings matched entry exactly. Photos media permissions and TalkBack phone permission/flags matched their initial states. No native notification collector was started; short CDP observation connections were closed after each step.

Observed API mutations were ordinary presence, push-installation and realtime subscription lifecycle requests. No message send, upload, edit-save, cancellation or account change was observed or instructed. A transient realtime subscription409 on the final navigation is retained; no persistent startup/recovery defect was observed. No media file contents, message bodies or credentials were published.

## Evidence

`docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/independent-r2-20261010/`

All results here belong to installed R2. Known R2 inline-editor obstruction and scrolling defects remain separate; photo312, incoming video323 and prior scoped recovery/cancellation/reconnect passes remain carried without replay. Source comparison against accepted eeaf finds runtime changes only in `useMessageScroll.js` and `nativeKeyboard.js` (plus one contract-test difference). Carry to the eventual combined successor requires its own runtime comparison.
