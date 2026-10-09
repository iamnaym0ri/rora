# C7-A R2 — all server reports for Android

> **PAUSED BY OWNER at 2026-10-09T22:21:34.926075+00:00: coordinator unavailable. Development/testing and collector restarts are held. See `codex-c7-server-paused-coordinator-handoff-2026-10-09.md` for the complete resume handoff.**

This document combines all six owner-relayed reports: R-PREP, R-ATTEMPT/R-REMOVE, R-REPLY, R-OWN, the reduced-motion R-JUMP finding, and incoming video323. All times below are **UTC on 2026-10-09**.

## Coordinator status — 2026-10-09, 22:07 UTC

- Both phones remain on matching R2; no replacement is installed. Main/production and deployment configuration remain unchanged.
- Messages319–323 each have one accepted message and matching receipt. Operation2698d2b2 has one cancellation tombstone and no accepted message or receipt.
- Incoming video323 maps to operationef83ce92 and event1928. Released21:59:13.625176; FCM accepted21:59:20.973193. Android reported notification21:59:23.519 and a same-key update21:59:26.496. Exact native identity/tap/playback evidence remains with Android.
- Reduced-motion R-JUMP remains open; Android investigates the337.6px drift. Normal motion passed. OS preference behavior is uncertified.
- The server collector **stopped at22:06:14.469 UTC**, after352 polls, with process exit confirmed. No restart or extension. Automatic deployments remain disabled; website release stays separately held.

## Shared baseline and scope

- Batch: `RORA-C7-20261008`; candidate revision **2**; Android build **pr-12**.
- R: `1605270d40847ee95a9d9c869b7c0fa3496cd683`.
- C: `caf423b2f4fd4d6ab202467500c793b26f311a9c`.
- Combined frontend tree: `21f1ab9f43597c8418f3456e8425e307145f4cd1`.
- Compatible production backend: R1 `b4642c052118e47f296f9373b494e0deb673d1ae`.
- Message cases: account **30 → 54**, thread **210**. iPhone account28 remains outside these active cases.

Both current installation/preflight receipts match R2. Server queries used repeatable-read, read-only transactions and exact account/operation matching. The R-OWN prefixes were resolved uniquely using the supplied message/account/thread before counting the full operation IDs. Only operation prefixes are published here; no message bodies or credentials are included.

**Server result:** messages319–323 each have one accepted message and one matching receipt. Operation2698d2b2 has one cancellation tombstone and no accepted message or receipt. **The reduced-motion Jump finding remains open.** Server correlation does not replace Android's physical checkpoint, recovery, UI or request-count evidence.

---

## 1. R-PREP — operation534e3158 / message319

**Result: ACCEPTANCE_CARDINALITY_PASS.** Exact retained-record check: **21:44:46.794911**.

Android reported recovery after a gated strict preparation checkpoint and force-stop at host **21:41:12.249–21:41:12.462**. Original-photo reselection returned HTTP201 and message319.

| Server stage | UTC |
| --- | --- |
| Message created | 21:42:41.366 |
| Original-operation receipt recorded | 21:42:41.392521 |
| Media admitted | 21:42:41.405722 |
| Admission decided | 21:42:45.923320 |
| Released / visible | 21:42:45.930897 |
| Delivery outbox completed | 21:42:47.013696 |
| First saved complete collector observation | 21:42:47.800201 |

Verified for the exact original operation:

- **1 accepted message, 1 operation receipt, 0 cancellation tombstones.**
- Message and receipt request fingerprints match.
- One admission is released, with no hold reason.
- One first-delivery outbox entry, **27**, completed in one attempt without error. Recorded effects: delivery, participant reopening and unread signalling.
- One recipient inbox event, **1924**, targets message319. Account54's thread unread count changed **0 → 1** between the saved baseline and post-delivery observation.
- The admission-linked moderation job completed; a secondary job was skipped. This did not create a second accepted message or first-delivery outbox entry.

The timestamps match Android's reported response. Native strict-checkpoint durability, force-stop timing and original-photo recovery remain Android evidence. The server confirms retained acceptance/cardinality, not the number of HTTP attempts. No fixture was replayed.

---

## 2. R-ATTEMPT / R-REMOVE — operation2698d2b2

**Result: CANCELLATION_WITH_NO_ACCEPTANCE_CONFIRMED.** Exact retained-record check: **21:50:01.780115**.

Android reported a strict sending checkpoint with attempts=1, force-stop at host **21:43:48.843–21:43:48.975**, and no message POST. Removal at approximately21:45:11 reached server cancellation; local deletion was intentionally aborted, and repeated removal retained truthful feedback.

| Server fact | Result |
| --- | --- |
| Cancellation timestamp | **21:45:10.436486** |
| First saved tombstone observation | 21:45:10.779773 |
| Cancellation tombstones for exact operation | **1** |
| Accepted messages for exact operation | **0** |
| Operation receipts for exact operation | **0** |

Later saved observations retained the same cancellation timestamp. The server timestamp is consistent with Android's approximate removal cue.

A persisted attempt count does not establish an HTTP request or acceptance. Database absence does not independently prove “no POST,” local deletion failure, repeated-removal feedback or deletion durability; those remain Android observations. Tombstones have no thread column, so thread210 attribution comes from the named owner-relayed case. The lookup itself matched the exact account30/main_message operation. No replay occurred.

---

## 3. R-REPLY — operation73c885e3 / message320

**Result: ACCEPTANCE_CARDINALITY_PASS.** Exact retained-record check: **21:50:01.909792**.

Android reported dropping only this successful response at host **21:46:51.615**. Rora then reconciled the same operation through a successful receipt lookup, with one send request and one UI row observed on Android.

| Server stage | UTC |
| --- | --- |
| Message created / visible | **21:46:49.927** |
| Original-operation receipt recorded | **21:46:49.953721** |
| First saved collector observation | 21:46:54.914810 |

Verified **1 accepted message, 1 matching receipt, 0 cancellation tombstones** for the exact original operation. Message and receipt request fingerprints match. One recipient inbox event, **1925**, targets message320. No media-admission or media-release-outbox row is recorded for this message.

The server independently confirms retained acceptance/cardinality. The scoped response drop, successful client receipt lookup, one send request and one UI row remain Android evidence. No resend was performed.

---

## 4. R-OWN — video321 and concurrent text322

**Result: CARDINALITY_ADMISSION_PASS.** Exact checks: video **21:52:48.317809**; text **21:52:48.295270**.

Android reported one UI row per message and Checking media after refresh. The supplied prefixes uniquely matched the named messages before full-operation counts were taken.

| Fact | Video321 / operation58ba8c2f | Text322 / operationdb37a665 |
| --- | --- | --- |
| Message created | 21:47:30.321 | 21:47:31.380 |
| Operation receipt recorded | 21:47:30.348100 | 21:47:31.407327 |
| Media admitted | 21:47:30.366672 | No media-admission row |
| Released / visible | **21:47:32.876911** | **21:47:31.380** |
| Accepted messages | **1** | **1** |
| Matching receipts | **1** | **1** |
| Cancellation tombstones | **0** | **0** |
| Recipient inbox event | **1927** | **1926** |

Both message/receipt request fingerprints match.

The saved snapshot at **21:47:32.504779** independently captured:

- Video321 admission **checking**, `visible_at = null`, with no video inbox event and no video release-outbox entry.
- Text322 already visible, with inbox event1926.

Video321 then released at **21:47:32.876911**. Its single first-delivery outbox entry, **28**, completed at **21:47:33.897435**, in one attempt without error. The subsequent saved snapshot at21:47:34.979952 shows the released video and inbox event1927.

This confirms admission ordering and concurrent text acceptance. Android owns the one-row-per-message and post-refresh Checking UI evidence. No media-access endpoint test was performed for this correlation. **This outgoing video does not close the separate incoming-video case.** No resend occurred.

---

## 5. R-JUMP — reduced-motion failure on unchanged pr-12/R2

**Status: OPEN_ANDROID_INVESTIGATION.** Owner relay received at **21:55:50.794894**.

Android reported:

- Immediate Jump after Verse return **passed normal motion**.
- With reduced motion, Jump reached bottom, then settled **337.6px above bottom** as layout changed.
- Reduced motion was selected using a **temporary WebView media-query override**. **Android OS preference behavior is not certified.**

Named Android evidence: `r2-window-1/jump-reduced-webview.json`.

Android is preserving the failure, isolating its cause on the Android source track and continuing unaffected authorized cases. **No replacement is installed or deployed.** The finding was relayed to the coordinator through the owner. The earlier source-review passes and normal-motion result do not close this reduced-motion physical failure.

The raw artifact was not present at the server's fetched Android publication `67569380f87623450e57d1c02f9084c91bf11df5`. This section therefore records the owner-relayed finding; it does not claim independent server reproduction or raw-artifact verification.

---

## 6. Incoming video — operationef83ce92 / message323 / inbox event1928

**Server acceptance, release and provider delivery correlated.** Exact retained-record check: **22:06:22.125603 UTC**, 2026-10-09. Website account54 → Android account30, thread210.

| Identifier or stage | Result / UTC |
| --- | --- |
| Message | **323** |
| Operation prefix | **ef83ce92**; unique message/account/thread mapping, full operation counted privately |
| Inbox event | **1928** |
| Message created | **21:58:58.199** |
| Acceptance receipt | **21:58:58.225567** |
| Media admitted | **21:58:58.242426** |
| Admission decided | 21:59:13.620212 |
| Released / visible | **21:59:13.625176** |
| First-delivery outbox29 completed | 21:59:14.160396 |
| FCM delivery183 accepted | **21:59:20.973193** |
| Android notification first observed, owner relay | **21:59:23.519** |
| Android update under the same key, owner relay | **21:59:26.496** |

Verified **one accepted message, one fingerprint-matching receipt, zero cancellation tombstones, one first-delivery outbox, one inbox event and one provider delivery/attempt**. The outbox completed without error; FCM acceptance has a provider receipt, no error code and no uncertain outcome. Saved evidence first captured the video checking/invisible before release.

Android should match **event1928/message323** against the native notification key/payload. The supplied timestamps follow provider acceptance, but exact native identity/presentation remains Android evidence. The same-key update does not establish a second server send; one delivery/attempt is recorded. Owner tap, correct-thread navigation and video playback are not certified by this server correlation. **No repeat send.**

The collector stopped automatically at **22:06:14.469 UTC**, its original deadline, after352 successful polls; its process is absent and no restart occurred. The subsequent exact lookup was the owner-requested one-shot read of retained records, not an extension.

---

## Continuing constraints and evidence limits

Recipient54 had **no active attached native installation** in the exact server checks, and no native provider-delivery row was recorded for messages319–322. These outgoing cases establish neither native-display success nor a push failure. Provider acceptance, when present, would still be separate from presentation proof.

Photo312 and unaffected historical acceptance carry forward without replay. Remaining physical-case completion stays with Android and the coordinator. The server results above are scoped to the stated read-only check times.

The completed collector window was **21:36:14.468–22:06:14.468 UTC**. It stopped at **22:06:14.469 UTC**, after352 successful polls, with process exit confirmed. No automatic restart or extension occurred.

Main, production source/configuration and deployments remain unchanged. Automatic deployments remain disabled. No independent send, moderation action, account change, production fault injection or replacement installation was performed by the server. Any website release remains separately coordinated after the required physical acceptance.
