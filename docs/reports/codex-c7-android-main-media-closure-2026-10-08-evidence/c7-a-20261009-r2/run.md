# C7-A second A7 capture — 9 October 2026 UTC

Owner confirmed website account54 composer had one harmless photo attached and **unsent**, and relayed **SERVER_WATCH_READY**: start **04:11:30.034Z**, deadline **04:41:30.034Z**, scope54→30/thread210, 12 successful polls, exact R revision1 healthy. This supersedes the prior composer dependency; no further general permission is needed for C7-A.

Installed source remains R `b4642c052118e47f296f9373b494e0deb673d1ae`, C `f489267a4a880f18618bd6e473f41e50339fa352`, frontend tree `14320df2d48c44f0146a0b50c8f455eda3e13c1e`, pr-10/revision1. No build, installation, account or production change.

Native watcher actually ready **04:13:48.125Z**, zero baseline records, 500ms poll wait, bounded20 minutes (deadline approximately04:33:48Z, before server deadline). ADB confirmed Samsung Launcher is top activity. Rora is backgrounded; no notification has been tapped or cleared.

At **04:13:58Z**, after both readiness confirmations, the owner was explicitly cued **“Send the photo once now.”** Keep recipient conversation closed on other clients and A16 untouched. One follow-up asks whether the website accepted it, remains sending or shows an error, plus accepted ID/time if available. No resend is authorized merely by a delayed response or identifier.

The first capture remains intact at `../c7-a-20261009/`. Its empty capture is inconclusive and its bounded server correlation found no retained accepted target through02:59:22Z. This is a fresh coordinated attempt, not a replay of an accepted message.

Owner answered **Accepted / sent**. Native watcher recorded a new Rora notification at **04:14:52.505Z**, channel `rora_notifications`, one conversation key. No tap or clear yet. Its initial device `when` is `1791519291313`; a later read gives `1791519291321` with `rora.quiet=false`. Native timestamps and laptop polling must be interpreted with recorded clock precision, not assumed identical clocks.

A recipient-only GET was attempted through the still-backgrounded WebView at04:15:39Z to obtain safe message metadata. The CDP helper's 30-second evaluation timeout yielded no result; `photo-acceptance.json` therefore contains **no recipientRead result or accepted ID**. It is not successful API/acceptance proof. No conversation was opened or read-credit POST issued. The helper now explicitly rejects a missing result so future runs cannot silently treat it as successful; no repeated background GET was issued.

The owner was asked to relay the observer's accepted message ID and UTC acceptance/release times before interpreting delivery or tapping. At this photo handoff boundary, one fetch read server head `c55b9dbe` with the matching sequence2 watcher-ready receipt. That published receipt is a startup snapshot (04:12:28Z), not a live counter or evidence that no later send exists. It must not be substituted for the observer's post-send correlation.

**Accepted identity independently established at04:22:40Z:** a bounded GET to the recipient history used the phone's unchanged existing session in memory, without opening the conversation. Session fingerprint matches the installation/entry evidence; no credential was written and no new session created. API200 returns **message312**, sender54/thread210, created **04:14:39.350Z**, visible **04:14:44.581303Z**, released/full, one JPEG108324bytes. No read-credit POST. See `photo-acceptance-direct.json`. The initial background-evaluation limitation therefore does not remain an identity blocker.

The notification's first laptop observation04:14:52.505Z follows the recorded release. Provider cardinality/timing still needs observer correlation; the Android poll alone does not establish exactly-once backend/provider delivery. Owner was next asked to inspect the shade without tapping and report the visible Rora notification plus remembered banner/sound/vibration. No duplicate send was requested.

**Server correlation supplied by owner:** `docs/parking.md` contained JSON for312; copied unchanged to `server-photo-312-correlation.json`, with R/revision/sender/recipient/thread/message identities validated. Operation prefix **7cd04a94**, inbox event **1917**, delivery182, outbox23. Retained counts are one message, operation receipt, admission, release row, inbox event and push delivery. Checking snapshot04:14:42.784503Z had no release/outbox/inbox/push and unread0; after release unread1. FCM accepted **04:14:51.048290Z**, one provider attempt, no recorded suppression/error. Provider acceptance is separate from presentation.

**Native identity match at04:24:55Z:** targeted notification metadata matches **inbox event1917** on the same sole native conversation notification key. Only the expected numeric-event match was serialized; notification text stayed in memory. Owner confirmed **one Rora notification visible** in the shade, untouched. Banner/sound/vibration was not separately reported.

Tap observer ready **04:24:56.572Z** with app hidden at own profile. Owner then received one instruction to tap this notification once and report the destination/photo. This tap is within the existing C7-A authorization; no further coordinator permission is required.

**Photo A7 PASS:** owner confirmed “Correct conversation and photo shown.” The notification was removed at **04:25:40.738Z**, app became visible at04:25:40.812Z, routed to `/main/messages?threadId=210` at04:25:43.205Z, selected210 at04:25:44.647Z, mounted312 at04:25:45.352Z and decoded the **736×736** photo at **04:25:46.852Z**. `photo-tap.json` completed PASS at04:25:53.746Z. These establish accepted312 → event1917 → one visible native notification → correct conversation/photo after one tap. Banner, sound and vibration were not separately reported and are not certified.

The owner was asked to prepare one harmless short video on website @rora54/thread210 **without sending**, and reply “Video ready, unsent.” No video send cue has been given. At04:29:19.819Z, `video-background-4.json` confirms the A16 is back on Launcher and the Rora WebView is hidden. Earlier background helper assertions used mounted header presence as a proxy for the phone conversation pane, or checked hidden state too soon after Home. Source inspection showed Back retains the header/query while closing the pane. The helper now records mounted header separately and waits up to five seconds for the Home transition. These are harness limitations, not confirmed product defects; all attempts are retained.

## Continued independent cases and handoff

- **04:33:47.936Z:** native watcher deadline,1641 successful polls, appearance/removal only. No automatic restart and no video cue.
- **04:34–04:38Z:** native empty-inbox swipe/Back PASS. Cold offline launch safely unavailable, but automatic reconnect FAIL for30s; foreground recovered account30. Online313 and offline314 each one row/accepted copy. Network restored.
- **04:43Z:** video315 and concurrent text316 PASS cardinality. Refresh retains checking and UI shows “Checking media…” until release; `media-text.json`.
- **04:48Z:** first recovery helper stops before restart; existing controlled operation457914af accepts317 once. Helper failure is not restart proof.
- **04:50Z:** rapid force-stop after saved0947aa67 loses queued action; caption/reminder survives as draft, no server copy. `repick-second*.json`, `repick-draft-state.json`.
- **04:54Z:** fresh20dcb1ce survives6s additional wait and restart. Wrong file is refused, then Retry fails to reopen picker. `repick-persistence-6s.json` records the product failure. A later startup-navigation helper race is retained separately.
- **04:57Z:** restart workaround/original file completes same20dcb1ce as318, one copy, no remaining action. `repick-complete-existing.json` PASS; no new operation invented.
- **04:59–05:03Z:** thread2 shared Verse/Back retains thread and196 rows but shifts126px. Saved intent is correct; late row height growth and browser anchoring isolated. Existing278 “Awaiting review” observed. Down-button native tap PASS. `verse-back*.json`, `verse-return-intent.json`.
- **05:06:45.351910Z:** real native edit saves own313. Functional edit PASS; screenshot shows down button over Cancel, layout FAIL. `edit-native.json`/PNG.
- **Playback:**315 advances/seeks with206/Content-Range; export panel reaches Android chooser then closes. `playback-315.json`. Actual exported file NOT RUN.
- **05:14:27.012–05:14:31.472Z:** cleanup PASS; session/account/install unchanged, two drafts/zero actions, settings restored, own profile then Home/hidden, no forwards/notifications. Draft hash changed through authorized cases; it is not represented as identical. `cleanup.json`.

Four tested source fixes are published at **304b9d1422a7702080cb77315198cd1f681a56d1**, guarded branch `android/c7-reconnect-fix`, frontend tree **18912a892af9fc0433164c8a7371fbb54f845fdd**. They are not installed or deployed. Abrupt-stop journal durability remains unresolved. Negative/final browser logs and native artifacts distinguish product failures from helper/fixture iterations.

`reconcile.mjs` writes the final current receipts from these results without touching the phone/API. `checkpoint.mjs` is the preserved earlier checkpoint generator and must not replace the later reconciliation. `handoff-boundary.json` records one final server-ref check; R/revision1 remains current. Server watcher deadline has elapsed.

See the main report's **C7-A reconciled handoff** for the complete PASS/FAIL/NOT RUN table. C7-A remains authorized; owner video/camera/TalkBack/export/call actions and revised-candidate verification remain. No PAUSE/END, unscheduled send, install or production change occurred.
