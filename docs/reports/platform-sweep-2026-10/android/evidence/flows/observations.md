# A16 flow and accessibility checkpoint 3

28 October 2026. Source b6ef9e66f56bad5f187dd1aa1c914194a20024ae, unchanged product ccee4b3f49c8df3767257d44e2a45bd81913d373. Native inputs and read-only DOM inspection are separately labelled in phone-actions.jsonl. No build, install, network change or product edit.

## Preservation and cleanup

Connected/unlocked A16 started at launcher. Lock holder `android-managed PLATFORM-SWEEP android-mvsr2vjw-h79pl`, acquired23:35:01Z and released23:46:43Z. Account30, currently mr.jj, four drafts and zero actions. Fresh installed SHA256 equals retained s2-ux2r:46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b. No account switch or logout.

preservation-before.json, preservation-after-draft-cleanup.json and preservation-after.json agree on every original row and journal54b653cbd44b6dd02501bcab87e3bacfdf03884a25427e707d0ce42dd22225e3. compare-preservation.mjs verifies rows, localStorage and session-cookie hash equality. Only XSRF-TOKEN hash changed across font-scale activity recreation; no claim that every cookie stayed equal. Values never printed. Final phone-end.json: launcher, no keyboard, lock or forward. settings-restored.json: font1.0, enabled accessibility services null, accessibility_enabled0. Own test draft removed; no pending publication retained.

## Reader publication — installed failure, isolated cause

Entered existing BroadR membership, opened the Command Panel, Content and identity, Publish a new work. The new composer was empty. Native typing supplied title `[sweep-test] Android Reader 20261028` and body `[sweep-test] Benign Android audit work. Created for edit and cleanup verification.` Private selected; discussion enabled only for this proposed work. No media and no Main post. No existing setting/content edited.

One Publish work tap23:37:23.908Z. At23:37:31 the inline notice read `That change could not be sent. Try again.` No success or content ID. Read-only hook inspection showed the own draft retained, private, with no publishAttempt. No resend. Screenshot reader-create-refused.png preserves the failure. Native Cancel→Discard draft23:41:06 removed only this test draft, returning to the CP. No tagged text remained in that view; exact journal comparison restored the original four rows.

Source cause: useReaderRuntime.js:608 makes metadata UUID A; :626 sends FormData with only Content-Type. axios.jsx:171 adds independent header UUID B. readerCreateReplay.js:52 rejects A≠B; verseService.js:13874 returns400 before recovery/create. readerRuntimeModel.js:33 maps that code to the observed copy. The replay blob equals origin/server/portal-admin-create-policy76f721a6. This is source attribution, not a captured native HTTP body or production DB query. Source-extracted reader-key-reproduction.mjs reproduces refusal before the mocked operation boundary, with a matching-key positive control:2/2. No DB/network calls. Initial harness runs had a wrong cwd and then a missing mocked constant; corrected harness passed. The matching-key control is not an implemented fix or publication proof.

Finding PS-FUNC-ANDROID-406(P1), CP row111 / LG-R-recipe-01. Row98's publisher completion depends on this path. The earlier composer/Back observations carry, while publish/edit/delete/media/comment/reaction/report proof remains open. Do not substitute somebody else's work for a failed test creation.

## Accessibility and direct owner decision

Initial font_scale1.0, enabled_accessibility_services null. Opened native Accessibility→TalkBack; it requested phone-call permission. Denied, then repeated optional phone-access guidance over Rora. No phone-call permission granted and no call made. No meaningful TalkBack core-flow verdict obtained.

Owner then said: **“if talkback causes too much trouble or effort then deffer and let the coordinator know ive approved”**. Applied that approval: **TalkBack DEFERRED, not passed.** Stopped the attempt and restored the prior off state (removed the sole TalkBack service entry and set accessibility_enabled0), dismissed the prompt. The coordinator must carry this owner-approved audit exception. No need to reattempt or request another approval unless the owner changes scope.

Native Display→Font size and style showed initial slider2; selecting maximum gave slider8/font_scale2.0. Rora activity recreated. Settings heading measured48px/52.8px high at2.0, then24px/26.4px high after restoring1.0. No root horizontal overflow on this screen; long setting names wrapped. Screenshot pair settings-font-maximum.png/settings-font-restored.png visually inspected. This is a Settings sample, not a whole-platform large-text pass. Existing403 scroll trap is carried, not retested as a pass.

Settings Back44x44dp, Log out about95.74x32.42dp at1.0 (height42.38 at2.0), Profile menu40x40dp. No expanded DOM hit area established. No logout tap. Android recommends48dp; this does not alone establish failure of WCAG's24px criterion. PS-UX-ANDROID-407(P2), partial carry of R-024; legacy auth/ARIA closure remains. Source: [Android accessibility guidance](https://developer.android.com/guide/topics/ui/accessibility/views/apps-views), checked28Oct2026.

11/11 existing textScale tests pass, zero skipped. Prior50 unrelated boundary tests carry unchanged. No speech-output or full TalkBack certification. Two commands with invalid helper syntax were refused without action. A Settings target near system navigation opened Recents, then the Settings list was reopened and scrolled before proceeding; no task closed. Own failed tap forward cleaned; final none.

## Other limits

Four signing inputs still absent in User and Process scope at23:49Z; presence booleans only in signing-presence.json. Release AAB/fingerprint UNKNOWN(owner supplies). No emulator binary or system-images directory at the configured SDK path; local emulator setup is agent-resolvable work, not an owner blocker. Offline/tablet/16KB runtime checks still open. No production scanner, private DB query or media safety test.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/flows/observations.md
