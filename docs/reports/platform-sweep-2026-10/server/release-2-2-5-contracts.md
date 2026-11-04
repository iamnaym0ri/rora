# Release 2.2.5 — early server contracts (historical)

Current consumable JSON: `walkthrough-2026-11-04.17`, server source ready;
client/release/live verification pending. See `release-2-2-5-server-source.md`
for the cumulative disposition and grant prerequisites. The dated early text
below records the original proposals and intermediate status; it is not the
current implementation ledger. Current shapes are in the JSON contract.

Contract version: `walkthrough-2026-11-04.2` (W-10 scope correction only; other shapes unchanged). Source baseline:
`e3465cd9caacbdc515634e5e6e85c440ac25cac8`, product R2.2.4
`77f4db665eb4de6f95fadad6780ce5315615ce01`.

**Status: contracts and synthetic fixtures for implementation, not implemented
or deployed behavior.** This is the requested early `server-work` handoff.
Android can implement against the fixtures; it must not call new endpoints on
R2.2.4. Existing payload members remain unless explicitly specified here.
Implementation progress is recorded separately in `release-2-2-5-media.md`;
this specification still includes unimplemented routes and behavior. The 4 November coordinator decision withdraws the five comment GIF routes and carries mixed Hub assessment as P3 (PS-FUNC-API-075); those are not release-2.2.5 implementation requirements.
The corresponding JSON is `contracts/walkthrough-225-contract.json`; examples
are `contracts/walkthrough-225-fixtures.json`. Examples use synthetic IDs and
URLs, not real accounts, uploads or provider content.

## Authorization and retry boundaries

- Session, CSRF, existing rate limits, membership, persona identity, blocks,
  minor mode and content authority still apply at every read/write.
- A capability describes an action for the current reader; it never replaces
  the server's check when the action executes. A Main post ID, Verse ID,
  persona ID, native work ID and comment ID are never substituted for each other.
- Keep exact operation/action IDs, receipt-first recovery and payload binding.
  Unknown outcomes never authorize replay. No generic resend-on-error path.
- No scanning labels or Done step. An author's held post remains a normal
  posted item; other readers see nothing before release. A final refusal uses
  the existing generic removal projection.

## W-10 — configured-provider GIFs

Retain the existing GIF selection object:
`{type:'gif', provider:'giphy', providerId:string, url:string,
previewUrl?:string|null, width?:number|null, height?:number|null}`. `id` remains a legacy
alias of `providerId`, and multipart still uses JSON.stringify(gif). A request
with text **and** a GIF is valid. A GIF without text is valid. Neither is an
empty message. Existing per-surface text limits and screening still apply.

The configured proxy is GIPHY (`gifProxyService.js:28,85,294`); accepting a
`tenor` label is not proof that Tenor is configured. The server must resolve
the selected ID with the configured provider and verify that the submitted URL
is one of that item's supported renditions. A CDN hostname alone is insufficient.
Reject an arbitrary URL, wrong ID/URL pair, unknown/disabled provider, private
destination, unsafe redirect or invalid bytes. No client `trusted`/`skipScan`
flag is accepted. Keep bounded public-fetch, byte-size and redirect checks.

Within Main DM and Look Into, and Hub messages containing only verified picker GIF attachments, provider GIF **bytes** run through L1 known-content admission only.
On clearance, store the admitted Rora copy and deliver without L2, L3 or a
pending moderation hold for those GIF bytes. An L1 match follows existing
block/preserve/suspend/alert handling. L1/provider failure publishes nothing
and returns the existing generic typed failure; fail-closed still applies.
The accompanying text is not exempt from text screening. Other attachments
are not exempt from their own admission. User-uploaded GIF files are ordinary
uploads, not provider GIFs. Do not expose the layer or verdict to the user.

Endpoints:

- Main: existing `POST /rora/main/messages/send`, field `gif` beside `text`.
  Keep `/messages/send-staged` and its operation recovery for staged files;
  mixed sends must retain all parts and never commit text alone on failure.
- Look Into: existing `POST /rora/main/messages/look-into/send`, fields
  `verseKey`, `verseId`, `threadId`, `text`, `gif`. Existing staged-operation
  endpoints remain unchanged; do not silently strip a GIF from that lane.
- Channel Hub: **new** `POST /verses/:id/channel-hub/attachments/provider-gif`.
  Body is the existing attachment-stage envelope (`version:1`, `actionKey`,
  `roomId`, `channelId`, `ordinal`) plus `gif`. It returns the **existing**
  `channelHubAttachmentStageReceiptSchema` after clearance. Use its `stageId`
  as the existing send descriptor's `clientAttachmentId`; then use the same
  reliable-send endpoint/receipt and exact action key. Do not add an unknown
  top-level GIF field to the strict v1 reliable-send body. A replayed stage
  must be bound to the same provider item and target, not merely the ordinal.
- Comments: the previously proposed five `/gif` endpoints are **withdrawn** from
  this release. No comment surface has a picker (android #1878; coordinator
  decision on ea4014ff). Do not add routes or picker UI. Existing comment APIs
  and their ordinary-media screening remain unchanged.
- Mixed Hub messages: a picker GIF plus an ordinary upload retains the ordinary
  assessment for **all** its media. Provider-object isolation is deferred P3,
  `PS-FUNC-API-075`, not a release-2.2.5 requirement. Existing send payloads,
  receipts and recovery do not change. Text still uses its existing filter.

Existing receipts are authoritative; no new GIF receipt protocol. Required
proofs: text+GIF, GIF-only, replay/conflict, provider mismatch, malicious URL,
L1 match/error, no L2/L3 invocation for trusted GIF bytes on the scoped surfaces above,
and ordinary upload/text safeguards unchanged. Public policy wording must
distinguish provider GIFs from uploaded images; no legal activation here.

## W-15 — Overview card and panel visual

Use the existing
`membershipPayloads[verseId].identity.carouselBackground = {kind,src}` from
`GET /rora/main/overview/poll` as the shared card/panel source. Enum remains
`banner | hero | black` ("banner" is the historical GIF/search-visual slot).
Resolve **configured GIF/search visual, else resolved hero, else black**.
Black means `src:null`. Never fall back to `backgroundImageUrl`. Keep existing
`browseAnimationUrl` and `heroImageUrl` consistent with this selection;
include predefined metadata in resolution. No client hostname replacement.
Private/protected media retains the approved byte path and reader authority.

## W-04 — authoritative counts

Like and comment create/edit/delete responses retain their existing envelope
and add `counts: {postId,likeCount,commentCount,shareCount,measuredAt}`. `postId`
is the canonical post ID as a decimal string, counts are nonnegative integers,
`measuredAt` is server ISO time. Likes and top-level comments count current rows visible to that reader,
excluding blocked or lifecycle-hidden actors and held/removed/pending-review
comments. Replies do not increase the existing top-level comment count.
`shareCount` reads the current persisted total, including external shares that
have no individual event row; it is not a list of visible sharing actors.
Existing `likeCount` fields must agree. A committed action whose follow-up count read fails remains committed:
return `counts:null, countsUnavailable:true`; never turn it into a retryable
mutation failure. A reliable-operation replay reads current counts rather than
repeating stale counts from the original receipt.

**New** `GET /rora/main/content/counts?postIds=101,102` (1–50 unique positive
decimal IDs; auth/rate-limited). Response `{items:[{postId,counts}],measuredAt}`.
Unreadable, missing, held-for-another-reader, removed and private items all have
`counts:null`, with no reason/existence leak. A failed batch read is 503, not
zero. This is a counts-only query, not 50 content packets. Register the static
route before `/:postId`. While visible, clients can coalesce existing realtime
invalidation into this read, plus a quiet 30-second refresh and focus refresh;
cancel background polling and discard out-of-order responses. This guarantees
fresh actor responses and bounded refresh for others, not zero network latency.

Counts clarification `walkthrough-2026-11-04.3`: the batch route is implemented
in source with migration36; actor-response additions still await wiring.
Counts use Main reference visibility, so an author-held post also has null
counts, with no review reason; own-post rendering is unchanged.

## W-05 / W-06 — crawler and platform links

Keep canonical `https://rorasocial.com/s/:type/:id/:slug` and existing share
types. API `GET /s/:type/:id{/:slug}?card=1` serves OG/Twitter HTML, with an
image for a public released live image post, a snippet for a text post, and
hero/name for a public live Verse. **Every disallowed or unknown item gets
the same generic Rora card**, including private, Only-me, held, removed,
archived and authority failure. No author, title, snippet, Verse card fallback,
image URL or existence distinction in that generic metadata. The image endpoint
must repeat the same authority check; never revive an old cached protected image.
Human navigation uses the existing app/web destination. JSON share resolution
retains its existing errors; this rule concerns crawler HTML/image output.

Website association files must serve 200/application-json directly at
`/.well-known/assetlinks.json` and
`/.well-known/apple-app-site-association`, without auth/redirect/SPA fallback.
Reuse existing `/s/*`, `/verse/*`, `/join/*`, `/profile/*`, `/main/*`,
`/showcase/*`, `/p/*`, `/app` coverage; preserve `rora_web=1` browser escape.
Source already contains Android package `com.rorasocial.app`, two fingerprints,
and iOS app ID `9W8CN9V8NR.com.rorasocial.app`. These are **source values**,
not new signing attestations: android verifies dev/upload fingerprints; iMac
verifies team/bundle/entitlements. Play signing fingerprint waits for that
console fact. Android owns website files/config; server owns crawler authority.

## W-09 — unread counts

Keep `GET /rora/main/messages/unread-summary` fields `direct`, `lookInto`,
`total`. Units are **unread delivered messages**, not number of threads.
Add `available:{direct:boolean,lookInto:boolean}` and `measuredAt` (ISO).
Only add rails marked available; if a rail fails, keep its numeric legacy
fallback for compatibility but clients retain the last good rail and do not
display a false zero. Treat `total` as fresh only if both flags are true.

Keep `GET /rora/main/messages/look-into` → `summaries[]`; each summary's
`unreadCount` equals the sum of its authorized targets' `unreadCount`, with
`threads[]` remaining the DM compatibility projection. The selected row reads
that same target count, never the overall total. Use identity
`(verseId,subaccountId,targetId)`; `verseKey` alone is not unique.
No unavailable room, inaccessible target, own message or held
message becomes an unread contribution. Closed/deactivated seats follow their
existing visibility rule. The aggregate and rows must share that rule and
batch their reads. Read markers and sends keep existing realtime invalidation.

## W-22 — image-save policy

**New** `GET /verses/:id/content-policy` for an authorized runtime reader:
`{verseId,allowImageSave,revision,capabilities:{canManageContentPolicy}}`.
**New** `PATCH /verses/:id/content-policy` accepts exactly
`{allowImageSave:boolean,expectedRevision:integer>=0}`. Only the actual Verse
owner may write; custom moderator/admin roles do not imply ownership.
Success returns the same shape with the next revision; stale revision is 409
`content_policy_conflict`; malformed input 400; nonowner 403; inaccessible Verse
404. After an uncertain PATCH, read the policy; never blind-resend it.

Persistence plan (SQL not written/applied in this contract checkpoint): additive
`verses.allow_image_save boolean NOT NULL DEFAULT true` and
`verses.content_policy_revision bigint NOT NULL DEFAULT 0`, with an atomic
owner/revision-checked write. This is a platform-native policy independent of
the frozen canonical builder surface, like the existing design-visual slots.
Expose `capabilities.allowImageSave` to runtime/read packets and
`canManageContentPolicy` to owner controls. This controls Rora's Save image
action only; it is not a promise to prevent screenshots or authorized viewing.
No membership/privacy/media-byte access is widened. Missing/error policy means
do not offer Save until resolved. Migration is pre-approved for the eventual
owner grant, with disposable proof, lock-first data-preserving rollback,
catalog verification and runtime read. No production SQL in this turn.

## W-24 — Reader/Verse sharing capability

Retain runtime `capabilities.canShare` but derive it from current Verse
shareability instead of the hardcoded `true`. Add `capabilities.canShare` to
each Reader/Showcase work list/detail projection. Add `share` to the work:
`{type:'verse-post',id:<canonical post id string>,url:<canonical /s URL>}` when
shareable, otherwise null. The runtime capability controls sharing the Verse;
the work capability controls that item. A public Verse does not make a private
work public. Require public Verse + public work + released/live content;
author-held content may render but cannot share. Missing capability is false
for the new client; do not infer it from a missing visibility field. Server
share endpoints still recheck. Keep `visibility` and existing IDs unchanged.

## W-26 — Aesthetic rooms and tracker

No new rooms for the Aesthetic recipe, including generic `POST /verses/:id/rooms`
and legacy chatroom-add/set paths that would add rooms. After authority checks,
refuse with 409 `aesthetic_room_creation_disabled`, generic readable error;
runtime/owner capability `canCreateRooms:false`. Other recipes retain their
existing policy. No deletion/rewriting of existing rooms or messages. Tracker
endpoints stay `GET /verses/aesthetic/tracker` and
`POST /verses/aesthetic/tracker/refresh`; prove their existing record/update
behavior before changing their payload. No tracker redesign or new contract.

## Last implementation chunk — call UI (W-18 / PS-PRIV-API-911)

Keep existing create/join/token/active/end/leave contracts and call-report
contract. Participant mute/deafen/camera state is participant-owned signalling,
not call media. The client uses LiveKit track state for mute/camera and local
playback for deafen; it must never trust that UI state as server authorization.
Server persists/relays only necessary metadata. For a genuine two-party call,
either participant's hang-up ends the call for both; group calls retain leave
semantics. Repeat hang-up is idempotent, membership/blocks/minor rules remain.
One setup endpoint and any new signalling envelope are to be frozen in this
package's **last** contract revision, after inspecting race/recovery behavior;
android must not invent a key-exchange route. The additional encryption mode remains OFF; calls stay enabled. Calls are
encrypted in transit and not recorded; DMs remain server-readable. No call
media recording, inspection, transcript or keys held by the server.

## Evidence, gaps and next chunk

Source trace confirms (not a live root-cause claim):

- `messagingService.js:263` and `lookIntoService.js:1125` stage provider GIFs
  into general admission; Look Into inserts a held row and dispatches review.
  Provider fetch currently checks the host but not `providerId`.
- Main/Look Into schemas accept text+GIF already. The observed send failure
  still needs a route/handler reproduction; do not label validation the cause.
- `verseMembershipPayloadService.js:568` omits predefined metadata from its
  GIF lookup and from the carousel's hero fallback, despite having a separately
  resolved hero. W-15 is an evidenced projection inconsistency; actual saved
  predefined GIF field and AnShow client consumption still need confirmation.
- Reader runtime `canShare:true` is unconditional (`readerRuntimeService.js:1069`);
  the work projection includes visibility, while the client rejects a missing
  visibility (`useReaderRuntime.js:964`). Need normalization/root-cause proof.
- Overview badges are approximate (`overviewService.js:163`); the real message
  summary uses message-count RPCs. Unread failures currently look like zero.
- Crawler code has a locked-item Verse-card fallback (`shareController.js:125`),
  which must change to the owner's generic-card rule. Preview-image caching
  must be reviewed at the same boundary.
- Generic room create checks ownership but not the recipe before insert
  (`verseService.js:20581`).

Next: W-10/W-15 implementation and regressions, then W-04/05/06/09/22/24/26,
then carried C-PRIV proofs/P3s, then calls. A confirmed bug is fixed within the
package with evidence. Production proof remains for the granted release.
No prior phone evidence is rerun by this handoff.

Verification: `node evidence/release-2-2-5-contracts/check.mjs` (from the repo
root with the full report path) checks the four baseline schema boundaries
and eight groups of contract invariants. The fixture helper first exposed a
mismatched fixture label (`gif-gif-only`); correcting that label changes no
product code. Final output is in `evidence/release-2-2-5-contracts/checks.txt`.
The actual baseline schemas prove text+GIF is accepted in Main/Look Into,
Hub's send refuses an unknown GIF field, the Hub receipt remains consumable,
and Verse comments strip the field. Other example assertions validate the
contract's consistency only; they do not prove unimplemented handlers.
The four release receipt/evidence hashes supplied in #1853 match the checkout;
the historical context hash is verified against its exact input commit.
No dependency or product bytes changed; no build was necessary.

MAIN UI TOUCHED: none in this checkpoint (contracts only). Proposed data/UI
effects W-04/05/06/09/10/15/22/24 are owner-approved walkthrough scope.
Skills used: none. No build/install/migration/deploy/env/user-email action.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-contracts.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-contract.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/walkthrough-225-fixtures.json


## W-10 Hub staging implementation checkpoint (4 November UTC)

The JSON Hub stage route and migration34 implement the previously published
stage envelope and unchanged receipt. Tested against android bb90a9d6's
`providerGifAttachment` / `reliableSendTransport` body. Provider IDs follow the
existing verified importer grammar `[A-Za-z0-9_-]{1,100}`; `id` remains an alias,
and simultaneous aliases must agree. Nullable/omitted dimensions are accepted.
A receipt is read before any repeat provider fetch. The normalized descriptor,
actor, Verse, room, channel, persona and ordinal remain bound to the action.
Unknown read outcomes are errors, never an instruction to send again.

This is a staging prerequisite only. Hub admission/release and comment routes
remain pending; `HUB_PROVIDER_GIF_RELEASE.enabled=false` must remain until the
complete reviewed combined release. The stage receipt proves a verified stored
attachment, not delivery or exemption at Send. Report and fixtures:
`release-2-2-5-hub-gif-stage.md`, `backend-logic/tests/hubProviderGifStage.test.mjs`
and `hubProviderGifStage.pgproof.mjs`. No contract version change is needed.
