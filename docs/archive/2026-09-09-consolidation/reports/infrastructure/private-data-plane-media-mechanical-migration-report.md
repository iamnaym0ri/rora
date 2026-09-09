# Private Data Plane — Mechanical Media Migration Completion

**Date:** 2026-08-30
**Executor:** Codex
**Status:** **GREEN — mechanical HTTP media slice complete**
**Program status:** Media HTTP completion is green; the full private-data-plane program remains open at the Opus-owned Realtime boundary.

## Executive Summary

The broad mechanical media handoff is complete. The frozen Media Gateway was consumed without redesign: Rora-owned public media is projected at browser response boundaries, durable bucket/object identity wins over stale URLs, client-returned gateway URLs are canonicalized before persistence, and external/provider/local-fallback URLs remain unchanged.

Thirteen payload classes were closed across 11 backend service/model modules. Twelve receiving write boundaries now canonicalize browser-returned media. One frontend behavior changed: the public-media download fallback adds `dl=1` only for trusted Rora gateway URLs. No database row was rewritten, no migration was created, and no production, DNS, Tailscale, or environment setting was changed.

The read-only live census found 5,948 URL occurrences in browser-facing database columns: 548 Rora-owned Storage occurrences, 5,398 external-provider occurrences, two ordinary external links, zero backend-local occurrences, and **zero unresolved Rora-owned URLs**. This is raw internal state, not API output. The new response contract has 13/13 checks passing and includes an actual serialized HTTP assertion with zero Storage-host/path occurrences.

## Program State Consumed

This phase consumed the GREEN security closure and the GREEN/frozen Media Gateway described by:

- `docs/reports/infrastructure/private-data-plane-recon.md`
- `docs/reports/infrastructure/private-data-plane-security-closure-report.md`
- `docs/reports/infrastructure/private-data-plane-media-gateway-report.md`

The frozen architecture remains:

```text
internal Storage URL or durable object identity
                    |
                    v
          server response projection
                    |
                    v
       /media/v1/o/<reference>[?v][&dl=1]
```

Private Resource Core and Channel Hub media remain on their authority-owning `/content` routes. This phase did not turn those routes into public references.

## Coordination With Opus

Opus owns the delegated Showcase image authority edge and the Realtime Gateway. This phase did not edit `resolveDelegatedImageAccess`, any Realtime gateway/client adapter, or any frozen media transport module.

The worktree was heavily shared and already dirty. Changes were therefore restricted to response projection, write canonicalization, durable board/message identity plumbing, the permitted attachment fallback, one new contract test, and this report. Existing Opus changes in shared files were preserved. In particular, Realtime imports already present in `inboxModel.js` and `verseModel.js` were not altered by this phase.

## Frozen Contract Compliance

**FIXED / VERIFIED.** The implementation imports and uses the frozen helpers rather than constructing media references:

- `projectMediaUrl()` for URL-only fields.
- `projectStorageObject()` for known board-cover bucket/key identity.
- `projectMediaItem()` for post/message/snapshot items with durable identity.
- `projectMediaDeep()` at mixed browser response boundaries.
- `canonicalizeMediaUrl()` and `canonicalizeMediaDeep()` at receiving write boundaries.

No file under `backend-logic/mediaArch/` was changed. The frozen `mediaGateway.contract.mjs`, public live proof, and private live proof were not edited. `shared/storageUrl.js:resolvePublicStorageUrl` was not changed or repurposed.

The current frozen pure suite remains **57/57**. The prior frozen gateway report records **36/36 public live** and **23/23 private live** against self-hosted Storage.

## Remaining Payload Inventory

| Payload class | Result | Primary seam |
|---|---|---|
| Verse post media | **FIXED** | Key-aware post response projector |
| Board covers | **FIXED** | `cover_image_object_key` selected and projected |
| Main message attachments | **FIXED** | Attachment/message/thread response projectors |
| Verse DM media | **FIXED** | `media_storage_*` alias-aware projection |
| Look Into media | **FIXED** | Row identity projected into normalized attachments |
| Verse chat media | **FIXED** | Shared Verse message projector |
| Inbox snapshots | **FIXED** | Deep projection at inbox response |
| Legacy notifications/friend payloads | **FIXED** | Response projection plus PFP canonicalization |
| Saved content | **FIXED** | Recursive key-aware snapshot projection |
| Main and Verse activity | **FIXED** | Deep projection only at browser reads |
| Verse subaccount/profile/settings media | **FIXED** | Extracted profile values and response settings projected |
| Public share previews | **FIXED** | Projected only after shareability/containment checks |
| Public attachment fallback | **FIXED** | Trusted gateway URLs receive `dl=1` |
| Delegated Showcase image | **OPUS-OWNED / EXCLUDED** | Authority-sensitive delegated resolver |
| Supabase Realtime row payloads | **DEFERRED** | Wait for Opus-frozen Realtime contract |

No mechanically assigned HTTP payload remains unclassified.

## Verse Post Projection

**FIXED.** `projectVersePostForResponse()` preserves the existing `media` shape, including JSON-string historical shapes, while projecting strings and objects. `storagePath`/object identity is preferred through `projectMediaItem()`. Provider-tagged non-Supabase items bypass key projection and retain their URL.

The shared Feed V2 alias builder derives `mediaUrls` from already-projected media, preventing a stale flat URL list from overriding a durable key. Projection is applied to post lists, feed/watch/focus payloads, create/update/get responses, board contents, subaccount post lists, and saved-post lists.

## Board Cover Projection

**FIXED.** Board reads now select `verse_boards.cover_image_object_key` and carry it as the internal `coverStoragePath` projection input. `projectVerseBoardForResponse()` uses the configured public media bucket plus that object key before considering `cover_image_url`, projects nested posts, then removes the internal alias from the browser payload.

This applies to profile/public board listings, board details, create/update responses, add-post responses, tracker board cards, and public share previews. No cover row was rewritten.

## Main Message Projection

**FIXED.** Main attachment projection covers both `message.attachments` and `message.meta.attachments`. It preserves filenames, MIME/type, size, provider, and message semantics. It is applied to contacts/profile images, thread lists and previews, thread detail, direct/group creation, send, forward, edit, and group detail/member payloads.

Key-backed Supabase attachments use `storageBucket`/`storageObjectKey`; URL-only trusted Storage media uses URL projection. A provider explicitly marked as non-Supabase is not key-projected.

## DM / Look Into Projection

**FIXED.** Verse DM responses translate the row's `media_storage_provider`, `media_storage_bucket`, and `media_storage_object_key` aliases into the generic frozen projector without adding those generic aliases to the public shape. This closes reads, sends, edits, summaries, and thread participant media.

Look Into selects the same durable identity columns and projects that identity into normalized attachments. Newly uploaded Look Into media records the primary attachment's durable identity in `dm_messages`; the response is projected key-first. Sender profile media is projected. Provider/GIF items without Rora object identity remain external.

## Verse Chat Projection

**FIXED.** The Verse message projector is shared by DM and chat. Both chat read variants, send responses, edit responses, latest-message summaries, and active-member profile payloads now project at the browser boundary. Client-supplied `mediaUrl` is canonicalized before `insertChatMessage` receives it.

The local `/uploads/chat/...` fallback is explicitly protected by its `local` provider marker, so an internal local file key cannot be mistaken for a Supabase object key.

## Inbox / Notification / Saved Projection

**FIXED.** Inbox events are deep-projected only when `getInbox` returns them. The central inbox insert canonicalizes `actor_pfp`, `nav_target`, `action_payload`, and `focus_target`, ensuring a projected value reposted by a client cannot become persisted gateway identity.

Legacy notification/friend handlers project notification rows, previous-request rows, updated tags, new-friend results, and friend lists. Sender PFP input is canonicalized before model writes.

Saved content uses a bounded recursive projector that is key-aware for nested media snapshots and provider-aware for external items. `mediaSnapshot` and `authorPfp` are canonicalized at toggle/save input; `mediaSnapshot` and `authorPfp` are projected on list output.

## Activity Projection

**FIXED.** Main friend activity is deep-projected only on the final browser read. Verse activity/discovery/tracker browser payloads are projected at their response boundaries. Job, embedding, moderation, and control-plane payloads were not broadly transformed.

This keeps activity persistence semantics intact while removing Storage URLs from nested actor/media snapshots sent over ordinary HTTP.

## Verse Subaccount Projection

**FIXED.** Historical Verse profile shapes continue to use the existing extractor. The already-extracted PFP/banner values are projected and compatibility aliases remain available; mixed nested response media is cleaned at the final presentation boundary. User search, public profile, Verse entry, chat members, tracker/settings responses, and profile upload responses now emit projected values.

Verse settings patch, replacement, and path-set inputs canonicalize returned media before persistence. Reset/delete have no media input to canonicalize, but their response documents are projected.

## Share Preview Classification

**FIXED.** Share payloads are browser/crawler-facing and anonymously reachable, so publicly shareable Rora media may use the public gateway. The five current share classes—Main post, Verse post, board, profile, and tracker—already perform explicit public/shareability checks. Verse containment is asserted before the final deep projection.

Private posts, private boards, non-public profiles, and non-public trackers fail before payload construction. Board covers use the durable key where present. External provider media remains external. No private Resource Core, Channel Hub, or delegated Showcase capability is placed in public metadata.

## Write-Side Canonicalization

**FIXED.** Twelve receiving boundaries/functions canonicalize browser-returned media:

1. Shared Verse post `buildMediaFromMetaAndFiles` (covers all four identified preserve-media-meta update clients).
2. Verse DM send.
3. Verse chat send.
4. Verse settings patch.
5. Verse settings replacement.
6. Verse setting path set.
7. Main group-thread metadata creation.
8. Main message metadata send.
9. Saved-content toggle snapshots/PFP.
10. Authenticated social notification input.
11. Legacy notification insert helper.
12. Central inbox event insert.

The load-bearing `discoveryLoopBlock.jsx`, `collectionAtlasBlock.jsx`, `AtlasComposer.jsx`, and `DiscoveryLoopComposer.jsx` all post to `/verses/aesthetic/posts/update`. That endpoint converges on `buildMediaFromMetaAndFiles`, which canonicalizes every retained `mediaMeta` item before model persistence. No frontend Storage identity was introduced.

## Frontend Mechanical Adjustments

**FIXED.** `publicMediaDownloadUrl()` was added to `components/threadActions/attachmentSave.js`. If blob fetching fails, only a `/media/v1/o/...` URL on the current/configured Rora backend origin receives `dl=1`; existing query parameters such as `v` survive. Provider URLs and gateway-shaped URLs on foreign origins are unchanged.

**PROVEN NON-APPLICABLE.** `main/utils/safeNavigation.js` has an optional call-site allowlist rather than an active global media-origin allowlist. Existing restricted call sites concern ToS/connectors, not media, so no new allowlist was invented.

**VERIFIED UNCHANGED.** The frozen reference retains its `.ext` suffix. Current saved-content, Main share/feed, shared-post, and Admin media-kind sniffers accept the suffix before `?`/`#`; the frozen contract also tests the extension hint. Duplicate URL helpers were not consolidated.

## External Provider Preservation

**FIXED / VERIFIED.** Provider-aware item projectors leave explicitly non-Supabase items unchanged even if they contain a key-like field. URL classification remains fail-soft: Giphy, Pexels, pinimg, Unsplash, default-avatar providers, ordinary external links, and backend-local `/uploads` values are not proxied.

The live census retained 5,398 provider occurrences and two ordinary external links as their existing classes. The new contract asserts byte-for-byte Giphy and local-fallback URL preservation, including an HTTP wire assertion that the Giphy URL survives unchanged.

## Delegated Image Exclusion

**OPUS-OWNED / EXCLUDED.** `resolveDelegatedImageAccess` and Showcase delegated-image byte authority were not modified. No broad refactor crossed that boundary. The public share projection still runs only after existing shareability and containment decisions; it does not mint or alter delegated access authority.

## Database Persistence Integrity

**FIXED / VERIFIED.** Database rows remain internal/canonical. Gateway URLs are presentation values only.

- Database rows rewritten to gateway URLs: **0**.
- New migrations: **0**.
- Census writes: **0** (the census is read-only).
- Production configuration/environment changes: **0**.
- Live proof writes during this phase: **0**; the test refused the managed host before fixture creation.

The focused contract proves a projected URL canonicalizes back to the same Storage URL and that provider URLs survive the inverse unchanged. Static boundary assertions prove canonicalization happens before the corresponding model insert/update calls.

## Census Results

Command:

```bash
node --env-file=.env scripts/mediaProjectionCensus.mjs
```

Read-only live result:

| State | Rows with URLs | URL occurrences | Rora Storage/reference | Provider | External link | Local | Unresolved |
|---|---:|---:|---:|---:|---:|---:|---:|
| Browser-facing DB columns | 3,489 | 5,948 | 548 | 5,398 | 2 | 0 | **0** |
| Worker/session (not browser contracts) | 14 | 22 | 19 | 0 | 3 | 0 | **0** |

Interpretation: 548 raw Rora-owned occurrences remain in database state by design and are projectable at response time. They are not evidence of an HTTP leak. Provider classification is stable, and no Storage-shaped value is unresolved.

## HTTP/API Leak Assertions

**GREEN for the migrated HTTP boundary.** The new mechanical contract serializes representative Verse post, board, Main message, and provider payloads over a real local HTTP socket and asserts:

- managed/current Storage host occurrences: **0**;
- stale Storage host occurrences: **0**;
- `/storage/v1/object/` occurrences: **0**;
- external provider mutation: **0**.

It also validates the remaining assigned payload shapes before serialization. Existing private contracts passed 13/13 Channel Hub lifecycle checks and 29/29 Resource private-storage checks. The frozen prior live report records zero signed Storage URLs/private bucket-key leaks and 23/23 private live checks.

This is deliberately an HTTP claim, not a browser-wide network claim: raw database rows may still arrive through the current Supabase Realtime path until the separate Realtime migration.

## Tests

| Command / proof | Result | Classification |
|---|---:|---|
| `npm run -s test:media:mechanical` | **13/13** | New response/write/HTTP contract |
| `npm run -s test:media` | **57/57** | Frozen gateway contract |
| `npm run -s check:syntax` | pass | Backend syntax |
| scoped `git diff --check` | pass | Changed-file whitespace |
| ESLint on `attachmentSave.js` | pass | Frontend adjustment |
| self-Verse media foundation | **73/73** | Media feature regression |
| self-Verse media service | **35/35** | Media service regression |
| internal message sharing | **19/19** | Main messaging regression |
| inbox vocabulary | **31/31** | Inbox regression |
| activity privacy/grouping | pass / pass | Activity regression |
| Main feed reliability | pass | Feed regression |
| joined-Verse recipe feed | **20/20** | Recipe/feed regression |
| Channel Hub attachment lifecycle | **13/13** | Private authority regression |
| Resource private storage | **29/29** | Private authority regression |
| Channel Hub profile projection/parity | **52/52 + 20/20** | Profile/media authority regression |

One new test file was added with 13 passing checks. Counting suites that print an explicit assertion total gives 362 passing assertions, plus the pass-only syntax/lint/feed/activity checks.

The current environment points at managed Supabase. `mediaGateway.liveproof.mjs` intentionally refused it with exit code 2 before any write. No self-hosted environment file is present in this workspace. This is an **environment-blocked rerun**, not a product failure; the frozen report's unchanged live evidence remains 36/36 public and 23/23 private.

## Regression

Relevant media, message, feed, inbox, activity, private authority, profile, syntax, and lint checks are green.

Three unrelated/concurrent audit mismatches were observed and not “fixed” outside scope:

- **AUDIT MISMATCH:** `settingsContract.contract.mjs` passed 73/75. It reports an undeclared `privacy.linkedAccountsVisibility` consumer and that DM policy is no longer creation-only. These settings/policy changes pre-existed this media pass and are unrelated to projection.
- **AUDIT MISMATCH:** `profileVerseLibrary.contract.mjs` expects `resolveRenderer`, which the concurrently changed `ProfileVerseLibrary.jsx` no longer contains. This phase did not edit that component.
- **OPUS-OWNED AUDIT MISMATCH:** containment passed 13/14; the new `/rora/realtime` mount has not yet been added to the containment inventory. Realtime is explicitly outside this assignment.

A repository-wide `git diff --check` also reports a pre-existing blank line at EOF in `backend-logic/shared/deploymentVersion.js`; scoped diff checking for this phase is clean.

No regression signature points to the mechanical media changes.

## Known Remaining Media Work

- **DEFERRED:** rerun the unchanged public/private live gateway proofs when a self-hosted test environment file is available.
- **OPUS-OWNED:** finish/freeze the delegated Showcase image authority edge.
- **EXPECTED INTERNAL STATE:** raw Storage URLs remain in database columns until/unless a separate internal-data migration is justified; they are not to be rewritten to gateway URLs.
- **NO ACTION:** extension sniffing and optional navigation allowlists already satisfy current media consumers.

There is no remaining ordinary HTTP payload class from the mechanical handoff.

## Realtime Dependency Boundary

Realtime was not migrated in this phase. Existing browser Supabase clients, anon-key usage, Realtime hosts, and raw row payloads remain outside this report's GREEN claim. A Realtime row can still contain a raw media field even while the same entity's ordinary HTTP response is clean.

The next phase must wait for Opus to freeze `docs/reports/infrastructure/private-data-plane-realtime-gateway-report.md`. Only then should the remaining frontend Realtime call sites, browser Supabase dependency, and final bundle/network assertions be addressed.

## Verdict

**GREEN — mechanical media HTTP migration complete.**

- Payload classes migrated: **13**.
- Backend service/model boundaries modified: **11 modules**.
- Receiving write boundaries canonicalized: **12**.
- Raw Rora-owned browser-column occurrences classified/projectable: **548**.
- Raw provider occurrences left provider-classified: **5,398**.
- Unresolved Rora-owned URLs: **0**.
- Storage host/path occurrences in the new migrated HTTP fixture: **0**.
- Private signed Storage URLs in migrated payloads: **0**.
- Database rows rewritten to gateway URLs: **0**.
- New focused tests: **1 file, 13/13 checks**.

The distinction is explicit: raw database state still carries internal Storage identity; projected ordinary HTTP state is clean; browser-wide state is not yet clean until Realtime migration completes.

Per the stop condition, media work stops here. Realtime migration must not begin until Opus freezes its contract.

## Evidence Index

| Evidence | Location |
|---|---|
| Verse post/message/board projectors | `backend-logic/verseArch/verseService.js:4268` |
| Feed projection and stale-URL avoidance | `backend-logic/verseArch/verseService.js:4377` |
| Verse post write canonicalization | `backend-logic/verseArch/verseService.js:5578` |
| Profile extraction projection | `backend-logic/verseArch/verseService.js:7252` |
| DM/chat write canonicalization | `backend-logic/verseArch/verseService.js:8594`, `:10169` |
| Settings input/output seam | `backend-logic/verseArch/verseService.js:15058` |
| Board response seams | `backend-logic/verseArch/verseService.js:15585` |
| Board durable identity select/plumbing | `backend-logic/verseArch/verseModel.js:2284` |
| Main attachment/message projectors | `backend-logic/roraArch/services/messagingService.js:45` |
| Main metadata canonicalization | `backend-logic/roraArch/services/messagingService.js:690`, `:727` |
| Look Into projection and durable selection | `backend-logic/roraArch/services/lookIntoService.js:127`, `:769` |
| Inbox response projection | `backend-logic/roraArch/services/inboxService.js:1257` |
| Inbox persistence canonicalization | `backend-logic/roraArch/models/inboxModel.js:96` |
| Notification projection/canonicalization | `backend-logic/roraArch/services/socialService.js:53` |
| Saved snapshot projection/canonicalization | `backend-logic/roraArch/services/savedContentService.js:19`, `:87` |
| Friend activity projection | `backend-logic/roraArch/services/friendActivityService.js:406` |
| Share public classification/projection | `backend-logic/shareArch/shareService.js:329`, `:830` |
| Share board durable identity | `backend-logic/shareArch/shareModel.js:110` |
| Trusted `dl=1` fallback | `rora-frontend/src/components/threadActions/attachmentSave.js:38` |
| Optional navigation allowlist | `rora-frontend/src/main/utils/safeNavigation.js:37` |
| New mechanical contract | `backend-logic/tests/mediaMechanicalMigration.contract.mjs:1` |
| Test command | `backend-logic/package.json:85` |
| Read-only census | `backend-logic/scripts/mediaProjectionCensus.mjs:1` |
| Frozen gateway report/live evidence | `docs/reports/infrastructure/private-data-plane-media-gateway-report.md:46` |
