# C7-A R2 server correlations — Android relay handoff

**Four server-correlation relays (five operations) are complete; a fifth relay reports an open reduced-motion Jump failure.** Server evidence confirms the four accepted original operations each have one accepted message and one matching receipt; the cancelled operation has one tombstone and no accepted message or receipt. No resend, fixture, production change or collector restart was performed.

Pinned R `1605270d40847ee95a9d9c869b7c0fa3496cd683`, C `caf423b2f4fd4d6ab202467500c793b26f311a9c`, combined frontend `21f1ab9f43597c8418f3456e8425e307145f4cd1`, revision2. Production remains compatible R1 `b4642c052118e47f296f9373b494e0deb673d1ae`. Every exact lookup used REPEATABLE READ READ ONLY with a full operation-ID/account match. For the R-OWN pair, each owner prefix resolved uniquely using the named message/account/thread before exact counts. Reports publish prefixes only, without bodies, credentials or raw request fingerprints.

| Android case | Operation prefix | Message | Accepted messages / receipts / tombstones | UTC server correlation, 2026-10-09 |
| --- | --- | --- | --- | --- |
| R-PREP | 534e3158 | 319 | 1 / 1 / 0 | Created21:42:41.366; receipt21:42:41.392521; admitted21:42:41.405722; released/visible21:42:45.930897 |
| R-ATTEMPT / R-REMOVE | 2698d2b2 | None | 0 / 0 / 1 | Cancelled21:45:10.436486; checked21:50:01.780115 |
| R-REPLY | 73c885e3 | 320 | 1 / 1 / 0 | Created/visible21:46:49.927; receipt21:46:49.953721; checked21:50:01.909792 |
| R-OWN video | 58ba8c2f | 321 | 1 / 1 / 0 | Created21:47:30.321; admitted21:47:30.366672; released21:47:32.876911 |
| R-OWN text | db37a665 | 322 | 1 / 1 / 0 | Created/visible21:47:31.380; receipt21:47:31.407327 |

**R-PREP:** message319's receipt fingerprint matches. One first-delivery outbox27 completed21:42:47.013696 in one attempt, without error; inbox event1924 and recipient54 unread0→1 are recorded. Check time21:44:46.794911. The admission-linked job released and a secondary job was skipped; there was one message and one first-delivery effect.

**R-ATTEMPT/R-REMOVE:** exact account30/main_message operation has one cancellation tombstone and zero accepted messages/receipts. Its timestamp is consistent with Android's approximate21:45:11 removal cue. A persisted attempt count is not server acceptance. The local deletion abort and truthful repeated-removal feedback remain Android evidence. Tombstones have no thread field; thread210 attribution comes from the named relay.

**R-REPLY:** one exact original-operation message320 and one matching receipt persist. One inbox event1925 is recorded. The client-only successful-response drop at21:46:51.615, successful original-ID lookup, one send request and one UI row remain Android evidence; server independently confirms retained acceptance/cardinality. No media-admission/outbox row is recorded for320.

**R-OWN:** both operations have exactly one retained acceptance and matching receipt, with no tombstones, at21:52:48 UTC. Saved snapshot21:47:32.504779 shows video321 checking/invisible with no video inbox event/outbox while text322 was already visible with event1926. Video then released at21:47:32.876911; one delivery outbox28 completed21:47:33.897435 without error and one inbox event1927 appeared. Android owns the one-row-per-message and post-refresh Checking UI proof. This outgoing video does not close incoming-video acceptance.

Recipient54 has no active attached native installation in the exact checks; none of these outgoing accepted messages has a native provider-delivery row. No phone-display success or push failure is inferred. Photo312 and historical operations remain carried without replay.

## Included material

The standalone `server-r2-relay-correlations.json` embeds all four case correlations and their source hashes. The owner download packet also includes each case JSON, exact sanitized server records, observed snapshot excerpts and the full watch report. `manifest.json` hashes the packet files; the zip contains that manifest. Client-native assertions and server facts are explicitly separated.

The R-OWN pair and the subsequent reduced-motion finding are included. This packet covers all five relay messages received; remaining physical-case status stays with Android/coordinator.

The original collector is `SERVER_WATCH_READY` as of `2026-10-09T21:52:05.290062+00:00`, with unchanged hard deadline **2026-10-09T22:06:14.468Z**. Stops remain PAUSE, END, deadline or unreliable collection; no automatic restart or extension.

Recorded 2026-10-09T21:52:06.827531+00:00. Control JSON: `docs/mobile/product-readiness/c7-2026-10-08/server-r2-relay-correlations.json`. Per-case evidence: `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/c7-a/r2-window-1`.

## Open shared-client finding: R-JUMP reduced motion

On unchanged Android pr-12/R2, normal-motion immediate Jump after Verse return passed. With reduced motion selected by a temporary WebView media-query override, Jump reached bottom and then ended **337.6px above bottom** as layout settled. This is a reported physical reduced-motion failure. **Android OS preference behavior is not certified** by the override.

Android is preserving the failure and isolating the cause on its source track while continuing unaffected authorized cases. No replacement is installed or deployed. The coordinator relay has been returned through the owner. Existing server correlations and unaffected passes carry forward; this case stays open. Candidate/main/production remain unchanged and no release is authorized.

Named Android evidence: `r2-window-1/jump-reduced-webview.json`. It is not yet present at the fetched Android publication `67569380f87623450e57d1c02f9084c91bf11df5`; the server records this as an owner-relayed finding, not an independently read/reproduced artifact. `jump-reduced-motion-owner-relay.json` is included in the packet with this limitation.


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

