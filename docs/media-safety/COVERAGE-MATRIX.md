# Media admission coverage matrix (branch `server/media-safety-implementation`)

**Invariant.** Nothing a recipient or the public can reach exists before the required checks complete for the exact object digest, subject revision and active policy:
- no bytes, ranges, alternate URLs or cache entries;
- no message body, preview, unread count, push, inbox item, mention or activity entry.

Private staged bytes and pending metadata legitimately exist before screening.

**Database enforcement:** migrations 04 and 07 hold every media-bearing message insert whatever code wrote it, and release is the only way back to visible. The **API** supplies digests, policy and required capabilities, and suppresses its own side effects. The **worker** screens and writes decisions only through `media_safety_apply_automated_decision_v1`.

## Required checks by media class (launch policy `mediaSafety.v1`, mapping `sfw-2026-10-06.1`)

| Class | Required capability | Automatic release? | If unavailable or failed |
|---|---|---|---|
| Still image (jpeg/png/webp/static gif) | `suitability.image` (Vision SafeSearch on a bounded rendition) | Yes, on a complete pass | Held; retried; then `awaiting_review` (`required_capability_unavailable` / `screening_unavailable`) |
| Animated GIF/WebP | `suitability.image` on **every** frame up to 64 (`framesTotal` from the decoder) | Yes, on a complete pass | Above 64 frames: held (`coverage_incomplete`) |
| Video (mp4/webm/quicktime) | `suitability.video` (Video Intelligence explicit content, service-account auth, whole-duration coverage) | Yes, once the owner's key is installed | Until then: held; after bounded attempts `awaiting_review` (`required_capability_unavailable`). Partial or error output is never a pass |
| Audio, PDF, plain text in Main DM / Look Into / Verse DM / Verse chat | — | — | **Refused at upload** (400 `unsupported_media_type`, D-010). They never worked: the bucket refused them |
| PDF / text in Channel Hub and Resources | None automated | No | Held for a human (`unsupported_media_class`) |
| External URL (GIF provider) | Fetched from an allowlisted host into a staged object, then as above | As above | Any other external URL: refused (`external_media_unverified`), or held on posts |
| Specialist (PhotoDNA, CSAI Match, Content Safety API) | Not required at launch | — | Recorded `unavailable_not_required`; never shown as a pass |

## Surfaces

| Surface (route → owner) | Admission gate | Recipient effects held until release | Release effects (outbox, exactly once) | Byte serving while held |
|---|---|---|---|---|
| Main DM `POST /messages/send` (messagingService) | DB hold trigger on `main_messages` + `meta.mediaAdmission`; 201 with numeric id | No doorbell, unread, push job, inbox event, seat reopen or thread touch; unread SQL excludes held rows | `visible_at` set; push job re-armed; doorbell, `signalUnread`, `reopenAllSeats`, inbox `dm:<msg>:<seat>` | `authorize_owned_media_v4` denies everyone, sender included; sender sees an `_moderation.admission` chip |
| Main DM forward | Source must be fully visible to the forwarder; each attachment re-staged as a new owned object with its own admission | Same | Same | Same |
| Look Into send (lookIntoService) | DB hold on `dm_messages` (`media_admission`) | No doorbell, activity or unread (`dm_thread_unread_counts_v1`) | Doorbell, shared Verse DM activity key, unread | Denied |
| Verse DM `POST /verses/dm/message` | Same; extra files refused, not silently dropped | Same | Same (respects `notifications.dms`) | Denied |
| Verse chat `POST /verses/chat/send` | DB hold on `verse_chat_messages`; per-channel commit order | No chat doorbell | Chat doorbell | Denied |
| Channel Hub reliable send | DB hold via attachment rows | Read filter hides; DB access target null while held | Doorbell | Null access target plus a recheck before the first byte |
| Main profile picture / banner / background (identityService) | Slot admission `<userId>:<column>`; live field keeps the last cleared value | Nothing changes for viewers | Install into the live column; profile doorbell | Pending object never in a live field; owner has a one-hour unbound preview |
| Group avatar (messages group create/update) | Slot `main_group_avatar` (thread id), owner/admin seat | — | Installs `meta.avatarUrl` | Same as profiles |
| Verse persona picture / banner | Slot `<subaccountId>:<slot>` | — | Installs profiledata path | Same |
| Board cover | Slot (board id) | — | Installs the cover | Same |
| Verse design visuals (`/verses/:id/design/visuals` → 202 pending) | Slot `<verseId>:<field>` | — | Plain Verse: direct install. Canonical Verse: the canonical configuration writer (needs `VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED`; live `/health` reports it on) | Same |
| Resources / Reader / Showcase images | Resource row `moderation_status='removed'` plus `metadata.mediaAdmission` until release | Public listing excludes it | `moderation_status='clean'`, `status='active'` | Public path requires `clean`; uploader-only content route |
| Main post create/edit (publication gate) | Gate before insert; digests and policy bound; Resource/recipe images counted | Mentions and activity deferred (existing gate) | Existing release, now with digest and policy binding | Existing |
| `PATCH /verses/:id/admin/config` image URLs | Outside or unscreened URLs refused (`external_media_unverified`) | — | — | — |
| Derived images | None generated server-side | — | — | — |
| Live calls (LiveKit) | **Not screened** (out of scope; stated) | — | — | — |

## Unsupported or not claimed
- No automated audio/PDF/text screening.
- No call screening.
- No historical backfill (see `HISTORICAL-COVERAGE-INVENTORY.md`).
- No specialist matching until vendor access is granted.
- Text bodies are screened by the existing text rules, not by this work.
- Message bodies are envelope-encrypted at rest (`body_enc`); media bytes are not, and are screened server-side. No encryption was weakened.
