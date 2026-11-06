# R2.2.5 Android installation and live proof

Execution: android-mw5bhyok-tgdm5.a2, 6 November 2026. Release source: `ddfbe34e8a03efd6bb8284e139cfc19375f7c678`; client product: `a3fd4f77098a7b9865c4294d12def5a1f222f693`. One development-signed upgrade was installed on account 30's A16. This report records scoped successes, owner acceptance, limitations and newly observed defects; it is not blanket acceptance of every flow.

## Source, build and installation

The retry inspected remote branches, the prior attempt's board state, the working tree, the installed APK and the account journal before mutations. Attempt 1 had not built or installed. The remote Android head was `a4a74987a0bc819047770db1c444809ec0d29c61`; its entire tracked product matched the fetched release. All 15 supplied release/deploy artifact hashes matched. An isolated build input export was checked against 5,473 exact Git blobs. Existing dirty files were preserved.

The ordinary exact-lock mobile build ran under relay `android-build` GO. Frontend lock SHA256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; backend lock `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`. Isolation 17/17, operations 18/18, Command Panel freeze 9813/9813 and the unchanged legal build guard passed. The final mobile bundle contained 69 text assets / 9,158,220 bytes / zero forbidden findings; entry bundle `index-D04Vaqdo.js`. No preview cache or guard bypass was used.

The first Gradle invocation stopped on the absent ignored Firebase configuration. The existing local configuration was copied into the isolated export by exact hash, without exposing its values. A fresh state check and build GO preceded the Gradle-only retry: 277 tasks succeeded. Both logs are retained. No production environment changed.

APK: `output/release225-installed/rora-ddfbe34e-debug.apk`, 18,610,117 bytes. SHA256 **`da584c737ec685d0896845d6412e9801ad76a245fff3b259924936e9707311bd`**. Development signing certificate SHA256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`, matching the installed predecessor. All 152 packaged web assets matched the guarded dist. App `com.rorasocial.app`, version 1.0.0 / build 2.

After fresh preservation and `android-install` GO, exactly one `adb install -r` succeeded at 19:28:15Z. The installed APK hash was independently read back and matched. No uninstall, data clear, account switch, network change or reinstall occurred. This is ordinary development signing, not the release-signed Play installation.

Receipt URI: `receipt://android/ddfbe34e8a03efd6bb8284e139cfc19375f7c678/rora-ddfbe34e-debug.apk`.

The release's ten green hosted jobs and deployment verification are carried from the exact supplied server evidence, not rerun: runs 42125297021 / 42125296795 / 42125296768. Live addenda API `868614a3c9e0fd38f6a840324501eeb134aa8393` and worker/web `9f9cb21075d0e6c768a476b542d782cb301e5328` remain operator-owned. Activation remains false; call E2EE remains off.

## Live checks and reversals

All inputs were generated shapes or tagged text. Account 30 interacted only with account 28, joined Verse 1, or its own BroadR Verse 313. Native taps, native typing and OS link intents performed mutations. CDP was used for read-only inspection and passive response evidence; no React handlers or synthetic DOM clicks performed product actions.

| Check | Result and limits | Reversal |
| --- | --- | --- |
| Main DM GIF plus text | Thread 2, stage `2d6a44a8-f457-49ad-beac-2123b95f653b`, one send-staged 201 at 19:32:44.802Z, message 358. Stored stage reused, normal sender row with loaded image and no scan marker. Fixture was a single-frame GIF; animation and recipient delivery were not independently observed. | One DELETE 358/200 at 19:37:22.400Z; row absent and empty composer restored. |
| Only-me Verse text post | Aesthetic 1/persona 12, post 3516, one create 200 at 19:39:11.052Z and committed operation `d032ca98-bf54-454a-bab5-b77cde6b2e55`. Normal author post, no Done/review notice, no second create. | One post DELETE 200 at 19:43:23.049Z; row absent. |
| Counts | Own like and comment 161 changed visible counts to 1/1; comment deletion and unlike restored 0/0. | Comment DELETE 200 at 19:41:17Z; unlike 200 at 19:41:35Z, before post deletion. |
| Benign image admission | Reader 313 private work 3517 consumed stage `17ce3661-fd8d-4891-b941-6b9ce6371040`, resource `cf471a4a-4b69-5aff-b6b2-79b2583bd3e2`; create 200 at 19:47:20.211Z, resource released 19:47:21.747Z. A separate placed resource `20d00f94-b860-4545-92d6-4f09df4cad62` was admitted 20:00:29Z and released 20:02:30.253Z. | Work DELETE 200 then authenticated 404; both resources DELETE 200, followed by access 404 FILE_UNAVAILABLE. Asynchronous cleanup's earlier access-200 observations are retained. |
| Viewer, Save and policy | Placed generated image opened in the native-sized viewer. Save downloaded through the protected path and opened Android's chooser. No destination was selected; actual saved-to-device output is unproved. Policy false displayed grey “The owner has restricted downloading” and omitted Save. | Policy restored true, revision 2, GET 200. Chooser cancelled; export cache empty; placed resource deleted. |
| Native link landing | Direct rorasocial.com intents resolved Rora without a forced package. Aesthetic 3516 cold/warm/nested focus top 0 at 384×832. Reader 3517 cold/nested landed at top 172 below the header/nav; selected work visible immediately. | Both posts removed. A repeat warm Reader link after Back lost focus: existing PS-FUNC-WEB-473, carried to 2.2.6. |
| Incoming message island | **Owner-confirmed complete:** “i checked the island , mark it complete and move on, it works”. PS-UX-WEB-427 / W-08 marked verified on that basis. Our bounded observer did not independently capture the arrival; no Android send was made for this step. | No Android-owned mutation. Any owner/iMac test message remains their ledger responsibility; no deletion or absence is inferred. |
| Real iPhone call | Owner coordinated and was present. Account 28 started session 60/thread 2 at 20:13:30.470Z. Native Join at 20:13:43Z produced one join 200, answered state, ready token response and connected SDK identities user:30/user:28. Mute and deafen toggled; output 75→50→75. Final local microphone on, camera off, deafen off. No call media was recorded. Audibility was not independently measured. | Owner hung up the iPhone at 20:17:08.952Z. A16 overlay and audio elements disappeared and showed ended card 3m38s, corroborated by state/history. Android did not create another call or send an End mutation. |
| Unanswered call | Historical session 59 from this same iPhone proof session shows 19:27:59.548Z→19:29:29.548Z, exactly 90 seconds, ended/cannot join; A16 displayed its 1m30s card. Android was installing at the start, so recipient ringing/timeout was not directly observed. | Terminal server history retained; no arbitrary history deletion. |

Generated Download files `sweep-r225-post.png`, `sweep-r225-gif.gif` and `sweep-r225-viewer.png` were removed only after their hashes matched the fixtures. Unrelated files were untouched. Native export cache `cache/shared/rora-export` was empty. Calls 59/60 are terminal history records, not pending active sessions.

## Findings and practical limits

**PS-FUNC-ANDROID-474 (P2, open):** the newly staged Reader attachment was absent from work 3517's focused view even after release and cold entry. The work named the resource ID; authorized resource metadata/access succeeded, but the Verse-scoped list and actual ReaderView resources were empty. Source inspection points to the Verse-only resource list feeding `readerArchiveBlock`'s attached-resource derivation. This is an inference supported by live results; no authorization relaxation or product edit was made.

**PS-UX-ANDROID-475 (P3, open):** text-only Aesthetic 3516 displayed a “Media unavailable” hero above its caption despite an empty media array and successful publication. Private screenshot evidence is hashed in `screenshots.json`.

**PS-FUNC-WEB-473** now has installed Android reachability evidence, and remains deferred to 2.2.6. **PS-UX-WEB-472 / IOS-750** gains the scoped Android initial-visibility evidence above; iPhone acceptance is separate. Prior 747/C-731/748/749 passes carry. PS466 advisories, store readiness, operator provider facts and both historical iPhone unknown operations are unchanged. No new broad audit or product fixes were undertaken in this installation task.

Save-to-chooser is proven; a local photo-library save is not. Sender GIF admission/rendering is proven; animated playback/receiver arrival is not. Owner acceptance closes the island check without mislabelling it as an automated observation. Ringing and unanswered timeout on the recipient need the corresponding iPhone/owner evidence if required for the wider call acceptance.

## Preservation and integrity

Account 30 retained its session and five unrelated journal rows byte-for-byte. The original empty Main thread-2 draft returned empty, with changed envelope metadata. One empty comment draft for reversed post 3516 remains: six baseline drafts became seven, with zero actions and zero mutations. No direct storage cleanup was used. Final durable and working journal hash `cd6bee1158387607e71557abfe9204118189ed2f80d1ef433a0796e3a6c28129`. Session and push cookie hashes were preserved; CSRF refreshed normally. No TalkBack/text-size/network settings changed.

At 20:24:31Z the phone was returned to Home and the exclusive lock released. Final status: no forward, no lock, no keyboard, Rora backgrounded. The raw phone trace and screenshots stay private; a sanitized native-action index and screenshot hashes are published. Raw `phone-actions.jsonl` is deliberately not committed because it includes incidental UI content and a protected media URL. Its integrity hash is retained.

MAIN UI TOUCHED: no product edits; authorized Main DM/call/island tests only. BOUND FILES FINAL: yes, unchanged. Skills used: `rora-android-phone`. No subagents, production deployment, production variable change or user email. Evidence and JSON/whitespace/explicit-file secret-scan results accompany this report.

Evidence: `docs/reports/platform-sweep-2026-10/android/evidence/release225-installed/`. Context: `docs/reports/platform-sweep-2026-10/android/context.md`. Social ledger: `docs/reports/platform-sweep-2026-10/android/social-ledger.md`.
