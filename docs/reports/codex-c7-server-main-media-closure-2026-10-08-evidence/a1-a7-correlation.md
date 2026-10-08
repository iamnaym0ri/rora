# C7 A1/A7 correlation of existing traffic

Collected read-only on 2026-10-08 at21:34–21:40Z. No send, cancellation, session change, moderation decision, recipient-thread read or account switch was performed. Sources are metadata-only `read-only-correlation.json`, `a1-a7-additional.json`, `android-a7-edge.json`, and the committed phone reports. Original operation IDs, tokens, bodies and captions are omitted.

## A1: closed server correlation

Account28, original operation prefix779e7900, kind`main_message`: one cancellation tombstone at **2026-10-08T00:29:12.023Z**, reason`client_cancelled`; **zero committed messages and zero operation receipts** under that exact operation. The comparison uses the full ID inside the database and exports only its prefix/counts.

Both `record_client_operation` and `a_client_operation_guard` are enabled. The cancellation function and commit/receipt triggers serialize on the same operation lock. A committed operation returns`committed`; a successful cancellation writes a tombstone and blocks later commits. Receipts survive message deletion and the normal retention interval is30days; this operation originated only two days earlier. This closes the requested no-commit correlation within the supported operation lifecycle, beyond merely observing an absent message row.

Carry forward the iPhone's existing UI proof: cancel200, subsequent404`operation_cancelled`, stopped row and journal removed, original six-character caption restored with equal hash, no send, newest message still283. The server00:29:12.023Z and the phone's approximately00:29:12.2Z are separate clock observations, not a network latency measurement. No repetition of A1 is needed. Message296 is the later explicitly initiated submission; its bytes differ from the old file and no same-file digest claim is made.

## A7 iPhone: server correlation closed; native proof carried separately

Both messages are sender30→recipient28 in thread2. Each operation has one message. Each admission has one completed `first_delivery` outbox with one attempt and effect markers`deliver`, `reopen_seats`, `signal_unread`.

| Boundary (UTC2026-10-08) | Photo307 | Video308 |
|---|---|---|
| Admission |04:34:46.371|04:36:08.990|
| Release/visible, DB millisecond projection |04:34:51.367|04:36:32.763|
| Admission→release |4.996s|23.773s|
| Outbox created |04:34:51.395|04:36:32.791|
| Outbox done |04:34:51.976|04:36:33.173|
| Inbox event / recipient |1912 /28|1913 /28|
| Push delivery created |04:34:52.613|04:36:33.792|
| APNs accepted |04:34:54.341|04:36:34.990|
| Release→APNs acceptance |2.974s|2.227s|

Inbox identity keys are`dm:307:28` and`dm:308:28`; one event each. Their`created_at` is intentionally the delivered-message timestamp, so it is not an independent physical insertion clock. The notification-job`user_id` is sender30, as defined by the release SQL; it is not a wrongly selected recipient. Its`created_at` uses transaction`now()` and can precede the release's`clock_timestamp()` by about49ms within the same transaction. Neither timestamp is evidence of an early push.

Push deliveries179/180 are`accepted`, attempts1, provider receipt present, uncertaintyfalse, no error, protocol2/development APNs. Both were created and accepted after release. Provider acceptance is distinct from display: the iPhone/owner report supplies307's single banner,308's single quiet update with mr.jj name enrichment, and the warm tap toDM2. Their separation is approximately101seconds, consistent with the ten-minute unread-conversation run. Exact native display timestamps and the historical unread-count trajectory were not retained. `signal_unread` completion is recorded in each outbox; current unread-signal rows are absent, which is compatible with the normal read/clear path and is not substituted for historical counter proof.

The brief quotes308 at04:36:32.764Z; the current DB projection truncates to.763Z. The exact stored timestamp is04:36:32.763575Z, which rounds to.764Z. This is not a second release or delivery. For duration arithmetic this packet consistently uses the database projection.

## Android A7: no intended website send established

Bounded account54 lookup from2026-10-07T23:43Z through2026-10-08T06:30Z finds **zero messages, zero Main-message receipts and zero media admissions**. This includes the reported original watch and00:12–01:12Z retry. There is no retained committed, other-thread, held or refused admission to correlate for that sender. An upload refused before admission would not create these rows, so the absence does not identify a client, network or server cause.

Railway HTTP history for `/rora/main/messages/send`,23:43–01:12:30Z, returned one OPTIONS204 and one POST201 at23:43:35.357Z. The only test-account message in that interval is **295, sender30→54 in thread210**, created23:43:35.145Z. Timing/size are consistent with Android's documented same-WebM reuse send, in the opposite direction from the requested recipient test. Edge records have no authenticated account ID; this is a correlation, not independent account attribution. No other POST or HTTP refusal is retained in that bounded endpoint query. This does not establish that an unrecorded request never reached the edge.

Classification remains **INCONCLUSIVE: intended account54→30 message not identified**, not a push failure. In `START C7-A`, the owner first confirms website account54 and thread210, Android's background/watcher-ready state and a harmless `[8B test]` fixture. Identify the accepted server message/operation before measuring release/push/presentation. Do not repeat an hour-long unanchored watch. No new instrumented send occurs before that cue.

## Known extra traffic preserved

Messages302,303,304 are account28/thread2 with distinct operation prefixes77fa19ca,f8575137,c378d9aa; each has exactly one row under its operation. The iPhone report identifies them as extra tooling/owner test submissions. They remain intact and are not classified as idempotency duplicates. T2's uninstrumented re-pick309 remains valid separate proof.

Phone sources: Android media-window brief on`14a5946512be98a7df7b8e62d61a9cf455e03b2b`; iOS C6 media-acceptance report on`b3406d0285e609379c8b64f65da92d1d7592183c`. Existing phone presentation/recovery work is carried forward; combined-R regressions remain pending.
