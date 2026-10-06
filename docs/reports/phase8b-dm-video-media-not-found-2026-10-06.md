# DM video 278: MEDIA_NOT_FOUND investigation — 6 October 2026

**DM_VIDEO_RECOVERY_PENDING. Cause confirmed; playback is not fixed or accepted yet.** Server read-only observations span 18:18–18:27Z. This is the handoff to the central coordinator and Android/iPhone leads through the owner. No application release, production configuration change, moderation decision, message send, phone-account change or replay was performed.

Message **278**, thread **2**, sender **30**, is intact. Its media access is blocked by **quarantined / pending_review**, because the worker has no `GOOGLE_VIDEO_INTELLIGENCE_API_KEY`. Job **23** completed with `action: manual` and the reason `GOOGLE_VIDEO_INTELLIGENCE_API_KEY not set; video goes to human review`. This is an unavailable review provider, not a finding that the video violates policy. Re-sending the same clip would encounter the same configuration. Preserve the original; it does not need re-uploading to recover its bytes.

## Evidence and cause

| Check | Observed result |
| --- | --- |
| Message persistence | Message 278 created **18:10:33.296Z**. Use this database time to correlate Android's approximate send time. |
| Registry | Owned object `d35967ae-9fe0-40ba-af5e-1806c0f3b03c`, owner 30, registered with an alias, not deleted. The message attachment matches the registered object. |
| Upload stage | Stage `425f3f56-8827-424d-bcef-88e6bbf3f931`, **published** at 18:10:33.350Z; `video/webm`; **4,351,895 bytes**. |
| Storage integrity | Full authenticated private-storage GET **200 video/webm**, 4,351,895 bytes. SHA-256 `6246a44b388b404a5f5482799a38ed00fde62dace4f28883d6554ffab1559b05` matches the published stage. Bytes were hashed and discarded; no video was copied into the report. |
| Seeking at storage | `bytes=0-31` and `bytes=4351863-4351894` each return **206 video/webm**, 32 bytes, with correct `Content-Range` and total size. |
| Storage lifecycle | Live fence, no erasure record; neither object nor message has a copyright restriction. |
| DM membership | Both 28 and 30 are participants, with neither participant closed. |
| Application authority | Live `authorize_owned_media` denies this object for 28, 30 and anonymous. The same calls allow 28/30 for picture messages 237, 251 and 274 and deny anonymous. These are actual database authority reads, not impersonated user HTTP sessions. |
| Review state | Message 278 is **quarantined / pending_review**, reason `awaiting_manual_review`, last updated **18:10:42.084Z**. |
| Review job | Job 23 is **done**, attempt 1, result **manual**, provider **none**. There is no successful video classifier verdict. The result's `scanned: 1` counts the attempted job, not successful Google analysis. |
| Worker configuration | At 18:21:22Z, image Vision key present; video key absent. The checked ADC/service-account variable names are also absent. No values are disclosed. |

The route resolves the registered object and applies `authorize_owned_media_v4`. That function denies a DM attachment when its message's moderation visibility is not `visible`, including for the sender. The gateway deliberately returns the same `404 MEDIA_NOT_FOUND` for an inaccessible object. `?dl=1` only changes download disposition; it cannot grant access. No registration or storage-route defect was found for message 278.

There is **no pending chat transcode** or alternate rendition to wait for. The upload is already published. The asynchronous operation here is safety review, and this job has finished by requesting human review. Changing the response to a “transcoding/not ready” code would misdescribe this case. Keep the public gateway's non-disclosing denial contract.

The deployed worker is `874e9ad4-a838-4a4c-897f-893e092eb0ca`, source **1941fe5ef4d6d41136f347e2a6946315b646930c**. The relevant two worker files fetched from that exact source match the inspected local files, ignoring only trailing newlines. The API/dispatcher baseline remains **256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1**; the last verified website release is **e913970e5d3b1c832f7a988f547eb0faa2b8b3f5**. This investigation did not release any of them.

## Recovery required

1. **Existing message 278:** a permitted human reviewer must use the existing audited subject-media review flow, inspect `main_dm_message / 278`, and decide it on its merits. If it is cleared through the normal portal action, the existing object can become accessible without re-upload. This investigation has not viewed or approved the video's content. A missing scanner alone is not a clean verdict. The original named W-M profile/report action is not silently expanded into clearing this video.
2. **Future automatic video review:** supply the existing provider's private configuration/access and validate the actual authentication flow before selecting a worker configuration/release batch. A private-location question has been sent to the owner; no credential is requested in chat. The current adapter sends an API key, while Google's current REST method documents OAuth authorization and its setup guide describes service-account/ADC authentication. Do not promise that copying the image Vision key will fix video review. The provider authentication path must be verified against the credential actually supplied. [Google authentication setup](https://docs.cloud.google.com/video-intelligence/docs/common/auth), [videos.annotate authorization](https://docs.cloud.google.com/video-intelligence/docs/reference/rest/v1/videos/annotate).
3. **Do not blindly retry old jobs:** job 23 is already `done`. Merely adding a credential does not requeue it. The inspected message worker also does not automatically clear an already held subject on a later `pass`; manual review is the existing supported recovery for this held item. No SQL overwrite, automatic allow-on-error or media-authority bypass was applied.
4. **Release discipline:** retain the deployment guards. No website/API deployment is justified by this diagnosis alone. Any worker configuration/runtime change is a coordinator-selected batch outside affected phone measurements. Ordinary source handoff is not release authorization.

The repository rule is “Environment variables and deploys belong to the operator.” The newer [deployment-control addendum](../../docs/parking.md) says to continue in-scope repairs and coordinate actual releases through the coordinator/owner. Investigation, tests and this handoff are completed; the absent private provider configuration and a legitimate moderation decision remain external dependencies, not another request to approve routine diagnosis.

## Client handoff for C6

- Inline `ProtectedVideo` is still useful, but cannot make a held object readable.
- The thread read path already gives the sender `_moderation.moderationState: "quarantined"` and `_moderation.viewerVisibility: "under_review_notice"`; the other participant's fresh thread response omits the held message. Preserve and display that existing annotation. A suitable sender notice is “This video is awaiting review.” Avoid calling this file lost or inviting automatic re-upload. Server did not edit the Android-owned C6 work.
- A generic media 404 by itself must not be reinterpreted as “under review”: use the authorized message annotation. An older cached send response can precede the asynchronous review decision; refresh through the ordinary message flow, without marking unrelated messages read or automatically re-sending.
- The reported iPhone **send failure** is a separate unresolved observation. Message 278's successful upload followed by a review hold does not establish the cause of an iPhone upload rejection. Correlate its actual timestamp, HTTP status/error, MIME and byte count before assigning a cause.

## Limits and validation

The shared client and server accept at most **three attachments**, each at most **12 MiB = 12,582,912 bytes**. Accepted video MIME types are `video/mp4`, `video/webm` and `video/quicktime` (including `.mov` on the client). The server also checks file signatures. Videos are not resized or transcoded by this upload path. Typical phone recordings can exceed the byte limit; supported MIME and file size must both be checked. This 4,351,895-byte WebM is comfortably within the limit.

Existing focused suites passed without production test writes:

| Validation | Result | Scope |
| --- | --- | --- |
| `node --test tests/chatAttachmentLimits.test.mjs` | **31/31** | Parser accepts the three video MIME types; inclusive size boundary, oversize and file-count rejection. |
| `node tests/mediaGateway.contract.mjs` | **57/57** | Reference/resolver/projection contracts; this suite is not a live participant playback test. |
| `python3 proofs/safety_providers_contract.py` | **29/29** | Offline provider decisions, including missing video credential → manual review. |
| `python3 proofs/safety_unanswered_contract.py` | **4/4** | Unanswered/malformed screening does not become a clean verdict. |
| Live storage reads and database authority checks | **Completed**, see table above | Storage byte integrity/ranges and both participant IDs' present denial. |

**Required acceptance remains pending:** after authorized recovery, the device lead sends one agreed new DM video. With each phone's own existing session, prove full GET **200 `video/*`**, ranged GET **206** with correct `Content-Range`, actual playback/seeking and save behavior for both participants. Retain anonymous/unrelated denial. Recheck message 278 after its legitimate review decision. Server will correlate the named fixture read-only; it has not created independent traffic, reused phone credentials or marked this check passed.

The unaffected picture cases remain useful evidence. Mark the affected DM video case **blocked by unavailable review provider / pending human review**, not a storage-loss failure and not MAIN_READY.

Evidence: `phase8b-dm-video-media-not-found-2026-10-06-evidence/`. Machine-readable status: `docs/mobile/product-readiness/server-dm-video-status.json`. Private attachment URLs, object keys, content, credentials and portal routes are excluded.
