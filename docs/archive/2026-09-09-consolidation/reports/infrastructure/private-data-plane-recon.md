# Rora Private Data Plane Recon

**Date:** 2026-08-30
**Phase:** Reconnaissance only
**Overall recon status:** **GREEN**
**Implementation status:** **DEFERRED by phase boundary**

## Executive Summary

Rora is already backend-first for requests, authentication, uploads, and storage mutations. The normal frontend performs **zero direct database reads, zero direct database mutations, zero direct RPC calls, zero direct Supabase Auth calls, zero direct Storage-SDK uploads, and zero direct Storage-SDK mutations**. Admin also performs zero direct database, RPC, Supabase Auth, or Realtime operations. That is the strongest finding in this recon.

Two browser bypass classes remain:

1. **Supabase Realtime:** one lazy browser client creates **9 channel subscriptions at code level**, representing **10 semantic flows** because the message-thread call site selects either `main_messages` or `dm_messages`. Eight call sites register `postgres_changes`; one receives a broadcast. There are no client broadcast sends and no Supabase Presence channels.
2. **Storage byte delivery:** backend responses still expose absolute public or signed Storage URLs. The browser then reads bytes from Storage directly. Public media is one transport mechanism spanning seven normal-product media classes plus Admin moderation media. Private access has two mechanisms: Resource Core and Channel Hub attachments.

All **21 backend multipart route declarations** already receive browser upload bytes. The upload migration is therefore not a new trust boundary; it is hardening and streaming work. The major implementation additions are a Rora media/download gateway and a Rora-owned realtime gateway. Existing backend authority, read APIs, polling fallbacks, storage metadata, RLS claims, and cleanup services can be reused.

Backend and workers are allowed to know the private data plane. Today the backend uses two service-role Supabase clients, one direct PostgreSQL path for the session store, and one Redis client. The embed worker and aesthetic builder are the two production-capable worker components with direct PostgreSQL paths. These connections must later be repointed to the private gateway/Supavisor/Redis over the Tailnet; recon found no application-level Supavisor configuration or confirmed pool mode.

Security finding: `backend-logic/_regression_tests.cjs` and `backend-logic/_phase4_regression_tests.cjs` are tracked and still contain a hardcoded managed-Postgres credential. They are not runtime-imported and are not referenced by npm scripts. The credential is not reproduced here. Rotation, history cleanup, environment-based test configuration, and secret scanning are deferred to the security-closure stage.

No application, database, Supabase, Storage, Docker, DNS, Railway, Tailscale, or production state was changed. The only recon artifact is this report.

## Program Target Architecture

The program target is:

```text
Public browser
    |
    | HTTPS / application WebSocket only
    v
rorasocial.com + api.rorasocial.com
    |
    | least-privilege Tailnet grants
    v
data.rorasocial.com (private infrastructure identity)
    +-- Supabase gateway: PostgREST / RPC / Storage / Realtime
    +-- Supavisor / PostgreSQL
    +-- Redis
```

Required invariant: browser direct Rora-owned data-plane traffic becomes zero. External providers can remain browser-direct only by explicit product/security decision.

The restored self-hosted target is treated as green and immutable during this phase. Program context records PostgreSQL 17.6 restored, `auth.users = 0`, and 460 Storage objects restored: 448 in `rora-media`, 4 in `rora-resource-private`, and 8 in `channel-hub-attachments` (`docs/parking2.md:288-326,468-470`). This recon did not re-run or mutate those restores.

## Repository Scope

Inspected runtime and operational surfaces:

| Surface | Role | Recon result |
|---|---|---|
| `rora-frontend/` | Normal React/Vite application | Backend-first except Storage URL reads and Supabase Realtime |
| `rora-admin-portal/` | Privileged React/Vite portal | Backend-only data/auth; absolute moderation media can still bypass backend |
| `rora-landing/` | Public marketing frontend | Static Rora links and Google Fonts; no private data-plane edge |
| `rora-waitlist/` | Public waitlist frontend | One backend POST plus Google Fonts/optional Instagram link; no Supabase runtime dependency |
| `backend-logic/` | Public API, control plane, in-process workers, scripts | Main private-plane client and authority boundary |
| `embed-worker/` | Embedding/moderation worker | Direct PostgreSQL, Storage/public image HTTP, Google Vision |
| `aestheticBuilder/` | Emergent-seed and maintenance tools | Direct PostgreSQL; optional naming HTTP API |
| `scripts/` and package scripts | Operational support | Reviewed for direct connection mechanisms and credentials |

Generated `dist/`, `node_modules/`, test fixtures, and archived source were excluded from runtime call-site counts, but existing built artifacts were checked for environment exposure. Existing unrelated worktree changes were left untouched.

Classification vocabulary in this report is **CONFIRMED**, **INFERRED**, **NOT FOUND**, and **UNKNOWN**. Counts identify whether the unit is a mechanism, call site, or semantic flow.

## Current Browser Network Architecture

| Application | Browser target | Transport | Data/service | Credential/authority | Classification |
|---|---|---|---|---|---|
| Normal frontend | Rora backend | HTTPS Axios/fetch, cookies, CSRF | All application reads/mutations/uploads/auth | Rora HTTP-only session | RORA BACKEND API |
| Normal frontend | Supabase Realtime | WSS via `@supabase/supabase-js` | 10 semantic push flows | Frontend anon key; most flows add backend-minted 10-minute JWT | REALTIME SUBSCRIPTION |
| Normal frontend | Supabase Storage | HTTPS URL render/fetch/open | Public media and two private signed-URL families | Public URL or signed capability | PUBLIC/PRIVATE STORAGE READ |
| Admin | Same-origin privileged backend | HTTPS fetch, cookies, privileged CSRF | Admin reads/mutations/auth | Privileged Rora session, step-up/intent for protected actions | RORA BACKEND API |
| Admin | Media URL from backend payload | HTTPS image/video | Moderation subject media | Usually public URL; no Admin Storage SDK | PUBLIC STORAGE READ / EXTERNAL PROVIDER |
| Waitlist | `api.rorasocial.com/waitlist` | HTTPS fetch | Waitlist submission | Public endpoint policy | RORA BACKEND API |
| Landing | Static/CDN origins | HTTPS | Fonts and static links | None | STATIC ASSET |
| Product browser | Selected external providers | HTTPS/WSS/navigation | Media, voice, OAuth, share intents | Provider token/capability where applicable | EXTERNAL PROVIDER |

Normal HTTP setup is confirmed in `rora-frontend/src/axios.jsx:8-16,49-75,119-144`. Dev proxying does not change production architecture; production frontend environment points at the public Rora API.

## Normal Frontend Dependency Inventory

| Dependency | File/function | Helper | Network target/service | Operation/data class | Current authority | Existing backend equivalent | Complexity |
|---|---|---|---|---|---|---|---|
| Normal product API | `src/axios.jsx` and feature API modules | Shared Axios instance | Rora backend | Reads, writes, uploads | Cookie session + CSRF | Already the canonical path | NO MIGRATION NEEDED |
| Main/DM realtime | `main/messages/lib/realtimeAdapter.js:20-41,129-389` | Lazy Supabase client | Supabase Realtime | Inbox, unread signal, message CRUD | Backend-minted JWT with `app_user_id`; RLS | Backend reads and polling exist; push transport does not | NUANCED / OPUS |
| Profile activity realtime | `main/profileActivity/lib/realtimeProfileAdapter.js:35-170` | Same client/token bridge | Supabase Realtime | Friend, connector, Verse activity inserts | Same JWT; RLS must scope unfiltered subscriptions | Backend activity reads exist | NUANCED / OPUS |
| Verse config invalidation | `verses/configInvalidation/verseConfigInvalidationAdapter.js:23-48` | Same client | Supabase Realtime | Content-free invalidation broadcast | Owner-gated opaque HMAC topic; anon/shared socket state | Capability and publisher exist; public gateway absent | NUANCED / OPUS |
| Verse chat messages | `blocks/features/chatBlock.jsx:585-683` | Same client | Supabase Realtime | `verse_chat_messages` CRUD events | Shared client token if previously set, otherwise anon/RLS | Backend message API and 2.5s/30s polling exist | NUANCED / OPUS |
| Verse active presence table | `blocks/features/chatroomMembersBlock.jsx:124-201` | Same client | Supabase Realtime | `verse_chat_presence` changes | Shared client token if set, otherwise anon/RLS | Backend active-presence API and 3s/30s polling exist | NUANCED / OPUS |
| Public media | Many renderers; representative `main/sections/ProfileSection.jsx:4136-4266`, `blocks/features/feedBlock.jsx:885-1037` | URL normalization helpers | Supabase Storage host | Images/video/audio/docs | World-readable bucket URL | Object upload/metadata exists; byte route missing | NEW MEDIA STREAM / MODERATE-NUANCED |
| Resource access | `api/verseResourcesCore.js:229-235`; 9 consumer call sites | `getResourceAccess` | Rora backend, then Storage URL | Public or private resource open | Backend membership/visibility check, signed URL for private | Authority and route exist; backend byte stream missing | NEW MEDIA STREAM / MODERATE |
| Channel attachment access | `channel-hub/runtime/send/attachmentAccessTransport.js:53-73` | Access controller | Rora backend, then Storage URL | Open/download/image preview | Backend chat authority + moderation + signed URL | Authority and route exist; backend byte stream missing | NEW MEDIA STREAM / MODERATE |
| External providers | See dedicated section | Provider-specific | Provider/CDN | Media, OAuth, voice, navigation | Provider-specific | Deliberate non-data-plane dependency | DECISION REQUIRED only if “Rora origins only” is adopted |

No direct `/rest/v1/`, `/functions/v1/`, browser `supabase.from`, browser `supabase.rpc`, browser `supabase.storage`, or browser `supabase.auth` runtime path was found.

## Admin Frontend Dependency Inventory

Admin is already correctly backend-mediated for privileged operations.

- `rora-admin-portal/src/lib/runtime.js:1-24` derives a same-origin hidden `/p/:token` base path.
- `rora-admin-portal/src/lib/api.js:64-95,97-159` obtains privileged CSRF and performs credentialed same-origin fetches.
- `rora-admin-portal/src/portal/PortalContext.jsx:36,108,123` uses `/auth/me`, `/auth/login`, and `/auth/logout`.
- Protected actions exchange password/TOTP for a single-use step-up token, then obtain an execution intent (`src/lib/stepUp.js:3-31`).
- The source package has no Supabase dependency/client, no direct database/RPC call, and no WebSocket/SSE subscription.
- `ContentDetailScreen.jsx:103-127,297-329` and `AppealDetailScreen.jsx:118` render media URLs returned in privileged backend payloads. Those URLs may be public Storage or external-provider URLs, so Admin shares the public-media delivery gap.
- The QR and portal appearance images are data/local URLs rather than Rora Storage reads.

Counts: **0 Admin direct DB operations, 0 Admin direct RPC calls, 0 Admin Supabase Auth calls, 0 Admin Realtime subscriptions, 1 public-media pass-through mechanism**.

## Direct Database Access

### Browser

**CONFIRMED: none.** The only browser Supabase client is initialized in `rora-frontend/src/main/lib/supabaseClient.js:1-24`, and its runtime consumers use only `.channel`, `.on`, `.subscribe`, `.removeChannel`, and `realtime.setAuth`. There are no browser PostgREST calls or database SDK calls.

| Metric | Normal frontend | Admin |
|---|---:|---:|
| Direct DB reads | 0 | 0 |
| Direct DB mutations | 0 | 0 |
| Direct `/rest/v1/` requests | 0 | 0 |

### Backend and workers

Normal application data access uses the service-role Supabase gateway. `backend-logic/shared/db.js:73-80` deliberately throws from its legacy `query()` export. One backend exception is the PostgreSQL session store (`server.js:183-228`). Dedicated worker/tool paths are covered below.

## RPC / Function Access

- Browser direct Supabase RPC: **0**.
- Browser direct Supabase Edge Function invocation: **0**.
- Admin direct RPC/function invocation: **0**.
- Backend runtime contains **82 `.rpc(` call sites** outside scripts/tests. These are server-authorized database functions reached through the Supabase gateway; they are allowed in the target architecture and must remain reachable through the private gateway.
- Representative worker RPC: Variant event cursor advancement (`verseArch/configCore/backgroundWorkers.js:55-62`). Representative observer RPC: `control_plane_postgres_stats` (`observerArch/collectors/postgresCollector.js:15`).

No separate Edge Functions runtime dependency was found in browser code.

## Public Storage Access

### Current mechanism

There is **one unique browser transport mechanism**: an absolute URL originates in a database field or backend projection and is assigned to an image/video/audio/link/fetch target. The browser then connects to the Storage host. There is no frontend Storage SDK call and no frontend `getPublicUrl` call.

That mechanism spans **seven normal-product semantic media classes**:

1. user and Verse-member profile image/banner/background;
2. Main and Verse post/feed/saved media;
3. Verse hero/background/design/aesthetic-seed visuals;
4. board covers;
5. Main, DM, and Verse chat media/attachments;
6. public Resource Core files;
7. activity, inbox, notification, and saved-content snapshots.

Admin moderation media is an eighth browser semantic class. Request count is data- and viewport-dependent, so it is not represented as a static call-site count.

The upload helpers generate permanent URLs on the backend (`shared/mediaUpload.js:5-27`; `shared/resourceStorage.js:127-159`). The prior media recon confirms runtime delivery of uploaded posts, Verse visuals, and public resources via absolute Supabase Storage URLs (`docs/reports/media/media-storage-vector-lifecycle-recon.md:282-296`).

### Persisted URL census review

The 22 known persisted reference shapes from the brief were reviewed as contract classes:

| Persisted shape | Browser relevance | Stable object identity status |
|---|---|---|
| `friend_activity_events.payload` | Activity cards can surface nested actor/media URLs | Nested; usually no general object-key contract |
| `rora_posts.media` | Feed/profile/Verse renderers | New uploads include `storagePath`; legacy/provider items can be URL-only |
| `inbox_events.actor_pfp` | Inbox UI | URL-only projection |
| `verse_sub_accounts.profiledata` | Verse identity/profile surfaces | Nested; Resource-backed profiles are better, legacy fields are not |
| `notifications.pfp` | Notification surfaces | URL-only projection |
| `verse_activity_events.payload` | Activity surfaces | Nested, mixed provenance |
| `verse_sub_accounts.acc_settings` | Settings/presentation projections | Nested, mixed provenance |
| `saved_content.author_pfp` | Saved-content UI | URL-only projection |
| `verse_embedding_jobs.payload` | Worker-only in normal product | Job ID exists; not a browser media contract |
| `user_profiles.profile_picture` | Widespread profile rendering | URL-only; no paired object key in this contract |
| `verse_aesthetics_seed.image_url` | Aesthetic/discovery rendering | URL; provider rows intentionally remain external; some Storage rows have other metadata |
| `main_messages.meta` | Message rendering | New attachment objects can contain provider/bucket/key; legacy JSON may be URL-only |
| `user_profiles.banner_picture` | Profile/overview rendering | URL-only |
| `saved_content.media_snapshot` | Saved-content rendering | Snapshot JSON, mixed provenance |
| `session.sess` | Not returned raw; may cache profile URLs inside server session | Session row ID is not media identity |
| `user_profiles.background_image` | Profile/overview rendering | URL-only |
| `verse_boards.cover_image_url` | Board rendering | New board writes also retain cover storage path; legacy rows may not |
| `dm_messages.media_url` | DM rendering | Message rows have storage provider/bucket/key columns for newer uploads |
| `main_messages.attachments` | Message rendering/download | New objects have storage metadata; legacy/provider items may be URL-only |
| `self_verse_target_feature_jobs.payload` | Worker/control-plane, not normal browser media | Job ID exists; payload is not a suitable public identifier |
| `verse_aesthetics_seed.meta` | Aesthetic projection can surface nested URLs | Mixed provider/Storage metadata |
| `verse_user_settings.settings` | Verse presentation/settings can surface nested URLs | Nested, mixed provenance |

**Conclusion:** 19 classes can directly or indirectly enter browser-facing payloads; the two worker payload classes and raw `session.sess` are not normal browser media contracts. A row ID alone is insufficient if the backend cannot map it to bucket/object key. Newer resources, attachments, posts, messages, and boards have usable identity metadata; profile and legacy/nested URL contracts do not consistently do so.

### Required work

Add stable Rora-controlled media references at response projection time before changing persisted data. Where bucket/key already exist, emit a Rora media URL or media ID. For URL-only legacy fields, either retain a bounded internal URL-to-object resolver or add schema-backed object identity. Do not rewrite provider URLs into Storage identities.

## Private Storage Access

There are **2 unique private-read mechanisms**, **10 Resource Core consumer call sites including the helper (9 UI consumers + 1 helper)**, and **2 attachment consumption operations** (open and preview).

| Flow | Permission check | Minting | Browser receives private hostname? | TTL | Bucket/key | Current download |
|---|---|---|---|---|---|---|
| Resource Core | `verseResourceService.getResourceAccess`, including `canViewResource` after context load (`verseResourceService.js:513-565`) | `shared/resourceStorage.js:168-191` | Yes, for private objects | Default 120s; clamped 30-600s | `rora-resource-private`; row `storage_bucket/storage_object_key` | Browser opens/fetches returned URL. Nine UI consumers call the helper (`api/verseResourcesCore.js:229-235`). |
| Channel Hub attachment | Message/attachment target lookup, chat read authority, active recipe identity, and moderation visibility (`attachmentService.js:219-255`) | `privateAttachmentStorage.js:81-95` | Yes | Default 120s; clamped 30-300s | configured `channel-hub-attachments`; `channel-hub/stages/<uuid>/<32hex>` | Controller either opens URL immediately or fetches bytes and retains only a local blob URL (`attachmentAccessController.js:68-131`). |

Both have backend authority already. Required work is **NEW MEDIA STREAM**, not a new authorization model: the access endpoints should eventually return/redirect to a Rora-controlled byte route or stream bytes directly after the same checks.

## Upload Architecture

**CONFIRMED: all browser uploads are `browser -> Rora backend -> Storage/local fallback`; direct browser Storage uploads = 0.**

There are **21 backend multipart route declarations**:

- Main: profile update, canonical content create, legacy post upload, message send, group create/update avatar, Look Into send (7).
- Verse generic: describe-first generation, design visual, DM send, chat send, aesthetic post create/update, Verse profile media, board create/update (9).
- Resource/recipe: Resource Core create, Channel Hub attachment stage, Channel Hub profile media, Reader profile media, Showcase media (5).

Evidence: `roraArch/mainController.js:669-673,987,1004,1047,1061-1063,1249`; `verseArch/verseController.js:309-315,462,495,530-533,578,653-654`; `translation/translationRoutes.js:270-278`; `resources/verseResourceRoutes.js:17`; Channel Hub/Reader/Showcase route files.

| Upload parser | Effective edge policy | MIME/extension validation | Progress/cancel | Storage naming/result |
|---|---|---|---|---|
| `upload` | 8 MiB/file, 6 files (`middlewares/multer.js:130-145`) | JPEG/PNG/WebP/GIF, MP4/WebM | Some composers use Axios `onUploadProgress`; general cancellation not wired | `<feature folder>/<timestamp>-<uuid>.<ext>`; returns public URL + key |
| `uploadChat` | 12 MiB/file, 3 files (`:147-162`) | Images, video, audio, PDF/text | Main UI reports progress; no resumability | Message/Verse prefixes; public URL + provider/bucket/key; local backend fallback exists |
| `uploadResource` | 12 MiB, 1 file (`:164-181`) | Safe images, PDF, text/markdown/CSV/JSON; service rechecks type | Generally no byte progress/cancel | `verse/<id>/resources/...`; public or private by visibility |
| `uploadVerseGeneration` | 12 MiB/file, 3 files (`:183-203`) | Images only | Ordinary request abort only where caller owns controller | Resource-backed generation/design assets |
| `uploadReliableAttachment` | 10 MiB, 1 file (`:205-223`) | Narrow MIME plus extension and magic-byte validation (`attachmentInspection.js:4-15,80-104`) | Axios progress + `AbortController` (`reliableSendTransport.js:135-179`) | `channel-hub/stages/<uuid>/<32hex>`; private receipt, no URL |

Two parser/contract mismatches must be preserved or deliberately reconciled:

- Main content contract advertises up to 10 files, 10 MiB image, 75 MiB video, 100 MiB total (`mainContentContract.js:19-26`), but the shared `upload` parser rejects above 6 files and 8 MiB/file before service validation.
- Chat routes request arrays of up to 4 while `uploadChat` limits total files to 3.

Current uploads are buffered in browser memory/File objects and in backend `multer.memoryStorage()` (`middlewares/multer.js:1-4`). There is no chunking or resumability. Reliable Channel Hub staging is the only fully explicit abort/progress/idempotent stage flow.

## Storage Mutation Architecture

Browser direct Storage mutations: **0 mechanisms, 0 call sites**. UI delete/replace operations call backend routes.

Backend mutation coverage:

- Main content delete/account purge removes owned keys stored in `metadata.storageObjects` (`mainContentService.js:102-119`).
- Main message removal/close paths remove owned attachment keys; forwarding copies bytes to a new owned key (`messagingService.js:179-275,1172`).
- Verse post edit/delete removes stale owned `storagePath` keys (`verseService.js:5502-5525,13688-13692,13743-13764`).
- Board replacement/clear/delete removes the prior owned cover key (`verseService.js:15794-15797,15829-15837`).
- Resource deletion removes bytes, then clears storage metadata on success (`verseResourceService.js:1276-1310`).
- Staged Resource-backed profile media is removed on failed insert or explicit discard (`verseResourceService.js:949-964,990-1050`).
- Channel Hub staging verifies uploaded bytes and removes mismatches; a gated cleanup worker retries abandoned stage deletion (`attachmentService.js:151-201`; `attachmentCleanupWorker.js:18-64`).

Audit mismatches:

- Normal user profile replacement stores only the new URL and does not retain/clean the prior object key (`identityService.js:568-615`). This can orphan old pfp/banner/background objects.
- Some multi-file create flows upload before the database write and do not wrap the whole sequence in compensating cleanup; partial upload or DB failure can orphan objects. Resource/profile/Channel Hub flows are stronger than generic post/profile flows.
- Legacy/provider URL-only media is intentionally never guessed and deleted from a URL. That is safe, but means legacy owned objects require explicit identity backfill before lifecycle cleanup.

These are **deferred implementation findings**, not recon failures.

## Realtime Architecture

### Exact topology

| # | Semantic flow | Channel/topic | Table/event/filter | Consumer | Authority and fallback |
|---:|---|---|---|---|---|
| 1 | Owner config invalidation | Opaque capability channel | Broadcast `config.invalidated` | Verse navigation config controller | Owner-only backend capability; no dedicated JWT call in adapter; refetch semantics |
| 2 | Main inbox | `main-inbox-<user>` | `inbox_events`, INSERT, `user_id=eq.<user>` | `useMainInbox` | Backend JWT + RLS; 60s backend poll floor |
| 3 | Message unread signal | `main-message-signals-<user>` | `message_unread_signals`, INSERT, user filter | `useMessagesUnread` | Backend JWT + RLS; payload is a doorbell; 90s summary poll floor |
| 4 | Main thread messages | `main-messages-<thread>` | `main_messages`, `*`, thread filter | `MessagesSection` | Backend JWT + RLS; backend pagination/read routes |
| 5 | Look Into DM thread | `lookinto-dm-<thread>` | `dm_messages`, `*`, thread filter | `MessagesSection` | Same dynamic call site and JWT; recipe-native discussions remain polling |
| 6 | Friend activity | timestamped profile channel | `friend_activity_events`, INSERT, no client filter | Profile Activity | Backend JWT + RLS; backend snapshot/read |
| 7 | Connector activity | timestamped profile channel | `connector_activity`, INSERT, no client filter | Profile Activity | Same; backend read |
| 8 | Verse activity | timestamped profile channel | `user_verse_activity_events`, INSERT, no client filter | Profile Activity | Same; backend read |
| 9 | Verse chat messages | `verse-chat-<kind>-<target>` | `verse_chat_messages`, `*`, channel/room filter | `chatBlock` | Shared client auth state/RLS; 2.5s poll remains until delivery, then 30s |
| 10 | Verse active presence table | `chat-presence-...` | `verse_chat_presence`, `*`, no filter | `chatroomMembersBlock` | Shared client auth state/RLS; 3s poll remains until delivery, then 30s |

Counts:

- Channel construction/subscription call sites: **9**.
- Semantic subscription flows: **10**.
- `postgres_changes` registrations: **8 call sites / 9 semantic table flows**.
- Broadcast receive registrations: **1**.
- Browser broadcast sends: **0**.
- Supabase Presence channels/events: **0**. The presence feature is a PostgreSQL table change feed, not Realtime Presence.

The one client is lazy and disables Supabase session persistence/refresh (`supabaseClient.js:3-21`). Most product flows call `/rora/main/realtime/token`, set socket auth, and refresh at roughly 75% of its 10-minute TTL (`realtimeAdapter.js:20-63`; backend token claims at `realtimeTokenService.js:52-93`). `clearRealtimeToken()` is defined but has no runtime caller; logout therefore relies on component cleanup/page lifecycle while the in-memory token may remain until expiry or reload. This is an **audit mismatch** to close with the gateway/removal work.

Feature state:

- Main realtime is configured on in checked frontend env (`VITE_MAIN_MESSAGES_ENABLE_REALTIME=1`).
- Profile activity realtime is gated by `VITE_PROFILE_ACTIVITY_ENABLE_REALTIME`; no checked frontend env defines it, so default behavior is dormant unless deployment injects it.
- Config invalidation is gated by `VITE_VARIANT_CONFIG_INVALIDATION` and a backend capability.
- Verse chat/presence attempt subscriptions whenever Supabase is configured. Code comments acknowledge current RLS/membership delivery limitations and deliberately keep fast polling.

Backend coverage: token minting, row authority, read APIs, invalidation publisher, and polling fallbacks exist. No public application WebSocket or SSE server was found. The backend’s raw broadcast publisher (`configCore/invalidationBroadcast.js:26-43`) and observer Realtime canary (`observerArch/collectors/realtimeCollector.js:7-42`) connect to Supabase, not browsers. Classification: **BACKEND AUTHORITY EXISTS / TRANSPORT MISSING** and **NEW REALTIME GATEWAY NEEDED**.

## Authentication Architecture

### Normal browser

- Login: `POST /rora/main/login`; second factor: `POST /rora/main/auth/2fa/verify`; session check: `GET /rora/main/me`; logout: `POST /rora/main/logout` (`rora-frontend/src/Auth.jsx:99-223`).
- Account creation uses Rora signup start/email verification/profile completion routes.
- Google/Discord sign-in and account linking navigate to backend `/rora/main/auth/{provider}/start` or `/auth/connect/{provider}/start`; the backend owns provider exchange and creates the Rora session (`main/utils/authProviders.js:9-27`; Login/Register/Settings call sites).
- Primary session is an HTTP-only secure cookie. Mutations use a Rora CSRF token/header (`axios.jsx:8-16,49-75,119-144`).
- Signup drafts and OAuth return intent can use session/local storage, but these are not Supabase sessions. The Realtime JWT is module-memory only and is not primary auth.
- Account switching was not found as a distinct client auth mechanism; logout/login is the effective boundary.

### Admin

Admin uses a separate privileged backend session, same-origin CSRF, and short-lived step-up/execution-intent flows. It does not use the normal product session as authorization for privileged actions.

Explicit answers:

| Question | Answer |
|---|---|
| Does the normal browser call Supabase Auth? | **No; 0 calls.** |
| Does Admin call Supabase Auth? | **No; 0 calls.** |
| Does any frontend use `supabase.auth`? | **No runtime use found.** |
| Is `auth.users = 0` the basis for this answer? | **No. Runtime auth code was traced independently.** |

## Frontend Environment Exposure

Normal frontend runtime references 15 distinct `import.meta.env` names (including `DEV`). The private-plane-relevant inventory is:

| Variable | Defined in checked env? | Consumed | Bundle exposure | Future status |
|---|---|---|---|---|
| `VITE_SUPABASE_URL` | `.env`, `.env.recon` | `main/lib/supabaseClient.js:3` | Yes; managed host confirmed in existing built assets | Remove after Realtime migration |
| `VITE_SUPABASE_ANON_KEY` | `.env`, `.env.recon` | `main/lib/supabaseClient.js:4` | Yes; configured value confirmed in existing built assets | Remove after Realtime migration |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Not found | Not found | No | None |
| `VITE_MAIN_MESSAGES_ENABLE_REALTIME` | `.env`, `.env.recon` | `realtimeAdapter.js:7` | Yes | Replace/remove with gateway rollout flag |
| `VITE_MAIN_MESSAGES_SHOW_REALTIME_LABEL` | `.env`, `.env.recon` | `MessagesSection.jsx:443` | Yes | Keep only if useful as product debug flag |
| `VITE_PROFILE_ACTIVITY_ENABLE_REALTIME` | Not in checked env | `realtimeProfileAdapter.js:5` | Included as build-time reference/default | Replace/remove |
| `VITE_VARIANT_CONFIG_INVALIDATION` | Deployment value not found in checked env | `verseNav.jsx:5774-5777` | Build-time flag | Replace/remove |
| `VITE_BACKEND_URL`, `VITE_API_BASE_URL` | Defined for deployed app | Shared HTTP and legacy base helpers | Yes, intentionally public | Keep as Rora public origin |

Exact frontend Supabase connection env vars: **2**. Realtime-related frontend flags: **4** (main enable, main label, profile enable, config invalidation). No browser `DATABASE_*`, service-role, Redis, Storage secret, or Supabase JWT secret reference was found.

Vite deliberately embeds `VITE_*` values. The anon key is public by Supabase design, but it is still infrastructure knowledge that violates the target browser boundary.

The waitlist’s `package-lock.json` contains a stale Supabase dependency entry while its `package.json` and source do not use Supabase. This is a **mechanical dependency-lock cleanup**, not a runtime edge.

## Backend Existing Coverage

| Browser dependency | Existing backend classification | Evidence | Missing work |
|---|---|---|---|
| Direct DB/RPC/Auth | NO MIGRATION NEEDED | Browser counts are zero | Preserve contracts |
| Public Storage media | BACKEND SERVICE EXISTS / ROUTE MISSING | Backend owns upload and object metadata | New GET/HEAD/Range stream/proxy and response projection |
| Private Resource Core | BACKEND AUTHORITY EXISTS / TRANSPORT MISSING | Permission-gated access route and signing | Stream bytes through Rora; keep authorization |
| Private Channel attachment | BACKEND AUTHORITY EXISTS / TRANSPORT MISSING | Chat authority, moderation, signed URL | Stream bytes through Rora; retain one-activation UX |
| Main inbox/unread/messages | BACKEND ROUTE ALREADY EXISTS for state; transport missing | Poll/read/summary routes and Realtime token bridge | Public push gateway and reconnect/resync contract |
| Profile activity | BACKEND ROUTE ALREADY EXISTS for snapshot; transport missing | Activity endpoint/hooks | Push gateway or explicit polling decision |
| Verse chat/presence | BACKEND ROUTE ALREADY EXISTS for state; transport missing | Chat/active endpoints and polling | Push gateway; preserve presence decay semantics |
| Config invalidation | Publisher and authority exist; transport missing | Capability route and backend broadcast publisher | Gateway topic authorization and stale/refetch signal |
| Admin operations | NO MIGRATION NEEDED | Privileged backend API | Rewrite returned Rora media URLs only |
| Uploads | BACKEND ROUTE ALREADY EXISTS | 21 multipart declarations | Streaming/hardening and contract mismatch decisions |

## Backend Supabase Usage

Backend runtime has **2 Supabase client instances**:

1. `shared/db.js:18-55`: service-role PostgREST/RPC client with bounded fetch and no auth persistence. It is the application model client and is imported broadly (149 central-client import references found outside scripts/tests).
2. `shared/supabaseAdmin.js:1-9`: service-role admin client, primarily Storage.

Other protocol-specific paths:

- Raw Realtime REST broadcast: `POST ${SUPABASE_URL}/realtime/v1/api/broadcast` with service role (`configCore/invalidationBroadcast.js:26-43`).
- Backend Realtime WebSocket: observer broadcast canary (`observerArch/collectors/realtimeCollector.js:7-42`).
- Storage SDK: upload, public URL, signed URL, download, copy, remove, and bucket-list operations in the shared helpers, messaging, Channel Hub storage, and probes.
- PostgREST/RPC: application models and all nine in-process worker loops described later.

Current checked backend configuration targets the managed Supabase gateway over HTTPS. Future change should be environment/DNS-level where possible, but both clients and the raw broadcast URL must be tested against the private gateway.

## Direct PostgreSQL Usage

| Component | Driver/config | Pooling/mode | Purpose | Count classification |
|---|---|---|---|---|
| Backend web | `connect-pg-simple`, `DATABASE_URL` (`server.js:183-228`) | Library-owned pool; current target is managed pooler port 5432 | Persistent `session` table and pruning | **1 runtime path** |
| Embed worker | Python `psycopg`, `DATABASE_URL` (`rora_embed_worker.py:64,477+`) | Opens connections per operation; explicit transactions for queue work | Claim/update embedding and moderation jobs, vectors, heartbeat | **1 dedicated worker path** |
| Aesthetic builder | Node `pg.Client`, `DATABASE_URL` (`discoverEmergentSeeds.js:52-53,849-890`) | Direct client; long-running analytical/write tool | Emergent seed clustering/persistence | **1 scheduled builder path** |
| Aesthetic maintenance | Python `psycopg` in `expand_canonicals.py`, `hotfix_fairycore_ethereal.py` | Direct utility connections | Canonical expansion/hotfix | **2 additional utility files** |
| Backend operational scripts | Node `pg` | Script-specific | Migrations, proofs, diagnostics, repair/backfill | **42 files** |
| Backend test proofs | Node `pg`/embedded PostgreSQL | Test-specific | Contract/PG proof | **24 files** |
| Root regression scripts | Node `pg.Client` | Direct managed URL hardcoded | Legacy regression | **2 tracked files; security finding** |

The normal backend application model layer does not use raw SQL; `shared/db.js:73-80` blocks it. The session store is the sole web-runtime exception.

The current checked `DATABASE_URL` uses the managed pooler host on port 5432. **INFERRED:** this resembles session-pooler access, but neither URL nor code declares a Supavisor pool mode. Do not encode this inference into grants or deployment without validating the self-hosted Supavisor endpoint.

## Supavisor Usage

**NOT FOUND as an explicit runtime configuration.** No application module names Supavisor, chooses transaction/session mode, or defines a dedicated Supavisor host/tenant. One aesthetic utility strips Supavisor-specific URL parameters for psycopg compatibility, which proves awareness, not current routing.

Required decisions/tests:

- Pick and document endpoints for backend sessions, embed worker, and tooling separately.
- Validate `connect-pg-simple` table creation/pruning and connection behavior through the selected pool mode.
- Validate embed-worker transactions and `SKIP LOCKED` queue claims under concurrency.
- Validate long-running aesthetic-builder behavior.
- Decide whether emergency/maintenance scripts are granted Supavisor access, raw PostgreSQL access, or operator-only ephemeral access.

Protocol/port for the future self-hosted target is **UNKNOWN** until that decision. Current managed pooler port is 5432; no active `:6543` connection was found.

## Redis Usage

There is **1 Redis client**: lazy `ioredis` in `backend-logic/shared/rateLimit.js:15-55` using `REDIS_URL`.

- Operations: `PING`, `INCR`, `EXPIRE`, `TTL`, and `DEL` (`rateLimit.js:105-183`).
- Purpose: distributed API/auth/action rate limits shared by many backend routes.
- Fallback: in-memory `Map` if unconfigured or unavailable; configured failures are throttled and do not bypass limits (`:58-101,127-157`).
- Scope: backend-only. No browser Redis endpoint, credential, protocol, or Redis state leak was found.
- Current checked target is an internal Railway Redis host on TCP 6379. Future target should be a private Redis service identity/grant; TLS/auth details are deployment decisions.

## Worker Network Dependencies

### In-process backend workers

`server.js:606-720` starts or arms **9 semantic worker loops**:

| Worker | Supabase gateway | Storage | Realtime | Redis | External API |
|---|---|---|---|---|---|
| Variant event poller | PostgREST/RPC | No | Realtime REST broadcast | No direct | No |
| Variant drift scan | PostgREST | No | No | No direct | No |
| Channel attachment cleanup | PostgREST/RPC | Delete private object | No | No direct | No |
| Moderation review scheduler | PostgREST/RPC | Indirect media references only | No | No direct | Model provider may be used by service policy |
| Interpretation scheduler | PostgREST/RPC | No direct | No | No direct | No confirmed direct provider in scheduler |
| Observer scheduler | PostgREST/RPC | Read/list through probes | Realtime WSS canary | Health reads rate-limit state indirectly | Google, Discord, Openverse probes; optional model intelligence |
| Automation scheduler | PostgREST/RPC | No direct | No | No direct | No confirmed direct provider |
| Platform heartbeat | PostgREST | No | No | No | No |
| Platform probe | PostgREST | Lists all 3 buckets | No | No | No |

Variant Layer groups three timers but they are counted separately because their grants differ (`configCore/backgroundWorkers.js:48-53,146-186`).

### Standalone/scheduled entrypoints

Eleven reviewed one-shot/scheduled entrypoints either directly import the Supabase client or invoke a service that does: five cleanup/reap scripts, moderation review, account-deletion sweep, notification digests, platform probe, heartbeat writer, and licensed-asset fetcher. The digest path also needs Resend; licensed ingestion needs Pexels and has an optional Storage mirror capability that is currently policy-disabled.

The resident observer process does not connect to Supabase itself; it calls the backend observer API with `RORA_OBSERVER_TOKEN` (`scripts/runResidentObserver.mjs:8-35`).

### Dedicated workers

- Embed worker: direct PostgreSQL; HTTPS reads from Rora Storage public URLs or provider image URLs; optional Google Vision HTTPS; model weights may be downloaded externally (`rora_embed_worker.py:64-78,1526-1558`).
- Aesthetic builder: direct PostgreSQL and optional `NAME_API_URL` HTTPS (`discoverEmergentSeeds.js:52-53,135-137,611-639`).

Quantified worker mechanisms:

- direct PostgreSQL: **2 production-capable worker components** (embed worker, aesthetic builder), plus 2 aesthetic maintenance utilities;
- Supabase gateway: **9 in-process semantic loops** and **11 reviewed one-shot/scheduled entrypoints**;
- Storage: **4 code-capable worker paths** (attachment cleanup delete, platform bucket probe, embed-worker byte GET, licensed-fetcher optional upload), of which the licensed mirror is currently closed;
- Realtime: **2 backend worker mechanisms** (Variant broadcast REST and observer WSS canary).

## External Provider Browser Dependencies

These are not private-data-plane violations. There are **13 browser-direct semantic path classes**: six subresource/socket classes, six provider navigation classes, and one arbitrary external-link class.

| Class | Current browser behavior | Evidence/notes |
|---|---|---|
| Pexels CDN | Direct image GET for provider-backed seeds/posts | Prior recon: 3,140 seeds and 2,968 promoted posts; hotlink-only by license |
| Giphy media CDN | Main renders returned provider URLs; Channel Hub downloads chosen GIF bytes in browser before private upload | Search is backend-proxied; byte fetch at `gifProviderClient.js:158-214` |
| LiveKit | Browser opens provider WSS after backend token mint | `useLiveKitRoom.js:162-205`; `/rora/main/calls/token` at `MessagesSection.jsx:2416-2422` |
| Unsplash | Static/demo image GETs | Explore/car feature constants |
| Pinimg | Default profile image GET | `main/utils/profileDefaults.js:1-3` |
| Google Fonts | Landing/waitlist stylesheet/font GETs | Landing CSS and waitlist HTML |
| Spotify | Browser navigates to allowlisted `accounts.spotify.com`, callback goes to Rora frontend/backend | `useConnectorActivity.js:228-252`; currently forced “coming soon” in UI config |
| Google OAuth | Browser follows backend redirect to Google | Backend owns OAuth exchange/session |
| Discord OAuth | Browser follows backend redirect to Discord | Same |
| Twitter/X | User-initiated share-intent navigation | `ShareSheetModal.jsx:134` |
| Reddit | User-initiated submit navigation | `ShareSheetModal.jsx:138` |
| Instagram | Optional waitlist link navigation | `rora-waitlist/src/lib/waitlistContent.js` |
| Arbitrary resource/source links | User-initiated navigation/download to URL-backed resources | Must remain URL-safe and user-deliberate |

Openverse is currently backend/worker-facing, not a confirmed active browser API call. Provider result URLs could become browser media if ingestion is enabled, but the current licensed fetcher explicitly remains Pexels-only.

Architectural decision: retain this allowlist-style model, or adopt “browser subresources only from Rora origins,” which would materially broaden the media proxy/CDN program and could conflict with provider hotlink/licensing requirements.

## Media Delivery Requirements

A future Rora media endpoint must preserve Storage behavior without buffering large objects into backend memory.

| Requirement | Public media | Private media |
|---|---|---|
| Methods | GET and HEAD | GET and HEAD after authorization |
| Range | Required for video/audio seeking and large PDF/download behavior | Required where private media may be large/seekable |
| Response metadata | `Content-Type`, `Content-Length`, `Accept-Ranges`, stable `ETag`/`Last-Modified` where available | Same, without leaking unauthorized existence |
| Conditional requests | `If-None-Match`, `If-Modified-Since`, and range validators | Support after auth; carefully scope caches |
| Cache policy | Public immutable object keys are CDN-cacheable; aliases/profile IDs need revalidation/purge | `private, no-store` unless a reviewed user-scoped cache is added |
| Disposition | Inline for renderable image/video/audio/PDF; safe attachment filename for download | Derived from authorized metadata, never raw path |
| Authorization | Public logical media ID or allowlisted provider policy | Existing Resource/chat authority and moderation checks |
| Backend implementation | Stream/pass through upstream body; do not materialize full file | Prefer service-to-service streaming or private internal redirect not visible to browser |

HEAD and Range are not optional polish: current videos/audio are rendered directly from Storage/provider origins and inherit their seek behavior. Replacing them with a naive `download()`-to-buffer handler would be a regression and memory risk.

Public-provider media needs a separate policy. Pexels hotlinks are intentional; do not silently copy or proxy in a way that violates attribution/license or creates uncontrolled egress costs.

## Upload Requirements

Preserve:

- multipart form contracts and field names;
- current MIME allowlists, extension/magic-byte checks, ownership/Verse authority, rate limits, and response shapes;
- Axios upload progress on Main/aesthetic/message flows;
- Channel Hub abort, idempotency key, one-file staging receipt, post-upload byte verification, and cleanup retry;
- up to the **effective** current parser limits unless the documented contract mismatch is explicitly fixed;
- database metadata containing provider, bucket, object key, size, MIME, and original filename wherever it exists.

Required hardening:

- replace blanket memory buffering for large media with bounded streaming where compatible with validation;
- define transactional/compensating cleanup for every multi-object upload;
- keep browser uploads terminating at the public Rora backend, then stream privately to Storage;
- propagate abort to upstream Storage write and remove partial objects;
- preserve progress via normal request byte progress; chunking/resumability is **not currently required** by product behavior;
- reconcile the 10-vs-6 and 4-vs-3 file-count mismatches before promising larger limits.

## Schema Impact

No schema change is required merely to:

- repoint backend Supabase/PostgreSQL/Redis connections;
- remove the frontend Supabase client after a gateway exists;
- proxy known bucket/key objects;
- reuse existing private-resource/attachment authority;
- initially relay existing Realtime changes.

Potential schema work is **selective and decision-dependent**:

| Area | Existing identity | Likely impact |
|---|---|---|
| Resource Core / Channel attachments | Explicit bucket + object key + stable row/attachment ID | No schema change for streaming |
| New Main/DM/Verse attachments | Provider/bucket/key metadata exists | Usually backend projection only |
| New Verse posts/boards | `storagePath`/cover storage path exists | Usually backend projection only |
| User profile pfp/banner/background | URL-only columns | Object-identity columns or media-reference table likely needed for clean lifecycle and host-independent delivery |
| Legacy/nested JSON URLs | Mixed and sometimes URL-only | May need backfill/media reference mapping; do not globally rewrite provider URLs |
| Realtime gateway | Existing tables/events and read routes | No schema for best-effort push; durable cursor/replay/ordering guarantees may require an outbox/event-log decision |

Preferred sequence is projection-first: emit Rora media URLs for already-identifiable objects, measure unresolved URL-only cases, then design the smallest schema addition. A universal media table is not yet justified by recon alone.

## Current Data-Flow Diagram

```text
Normal Browser
  +-- HTTPS + cookie/CSRF ----------> Rora Backend
  |                                     +-- HTTPS 443 --> Supabase PostgREST/RPC
  |                                     +-- HTTPS 443 --> Supabase Storage API
  |                                     +-- WSS/REST 443 -> Supabase Realtime
  |                                     +-- TCP 5432 --> managed PG pooler (sessions)
  |                                     +-- TCP 6379 --> Redis (rate limits)
  |                                     +-- HTTPS ----> external providers
  +-- WSS + anon/JWT ---------------> Supabase Realtime
  +-- HTTPS public/signed URL ------> Supabase Storage
  +-- HTTPS/WSS/navigation ---------> selected external providers

Admin Browser
  +-- same-origin HTTPS ------------> Privileged Rora Backend
  +-- HTTPS returned media URL -----> Storage or external provider

Embed Worker
  +-- TCP PostgreSQL ---------------> PG pooler
  +-- HTTPS image bytes ------------> Storage / provider CDN
  +-- HTTPS ------------------------> Google Vision

Aesthetic Builder
  +-- TCP PostgreSQL ---------------> PG pooler
  +-- optional HTTPS ---------------> naming API
```

## Target Data-Flow Diagram

```text
Browser / Admin
  +-- HTTPS API, media, uploads ----> Rora Backend
  +-- WSS or SSE -------------------> Rora Realtime Gateway
  +-- explicitly allowed ----------> external providers only

Rora Backend / Gateway [Tailnet service identity]
  +-- HTTPS/WSS 443 ---------------> data.rorasocial.com / Supabase gateway
  +-- TCP chosen port -------------> Supavisor / PostgreSQL
  +-- TCP 6379 or TLS port --------> private Redis
  +-- HTTPS ------------------------> external providers

Workers [separate least-privilege identities]
  +-- only granted DB/gateway/storage services required by each worker
  +-- external API egress required by that worker

Browser direct Rora-owned Postgres/Storage/Realtime: 0
```

## Browser Dependency Migration Matrix

| Current browser dependency | Current transport | Data/service | Existing backend replacement | Required work | Contract impact | Complexity |
|---|---|---|---|---|---|---|
| Rora API | HTTPS | All ordinary app data | Canonical | None | None | NO MIGRATION NEEDED |
| Supabase Realtime: inbox | WSS postgres changes | `inbox_events` | Inbox count/list routes | Gateway signal + resync | NEW REALTIME CONTRACT | NUANCED / OPUS |
| Supabase Realtime: unread | WSS postgres changes | `message_unread_signals` | `/messages/unread-summary` | Gateway doorbell | NEW REALTIME CONTRACT | NUANCED / OPUS |
| Supabase Realtime: Main/DM | WSS postgres changes | `main_messages`, `dm_messages` | Existing message reads | Gateway CRUD events, auth, reconnect/cursor | NEW REALTIME CONTRACT | NUANCED / OPUS |
| Supabase Realtime: profile activity | WSS postgres changes | Three activity tables | Existing activity reads | Gateway user-scoped signals | NEW REALTIME CONTRACT | NUANCED / OPUS |
| Supabase Realtime: config | WSS broadcast | Opaque invalidation topic | Capability + backend publisher | Gateway refetch signal | SMALL payload, NEW transport | NUANCED / OPUS |
| Supabase Realtime: Verse chat | WSS postgres changes | Chat message table | Chat read + poll | Gateway chat event | NEW REALTIME CONTRACT | NUANCED / OPUS |
| Supabase Realtime: active presence | WSS postgres changes | Presence table | Active endpoint + heartbeat/poll | Preserve expiry/decay semantics | NEW REALTIME CONTRACT | NUANCED / OPUS |
| Public Storage URLs | HTTPS direct | Seven normal media classes | Object metadata/upload services | Rora media GET/HEAD/Range + response projection | Prefer URL host substitution/Rora media ID | MODERATE / NUANCED |
| Private resource signed URL | HTTPS backend then Storage | Resource bytes | Permission route/service | Stream bytes from authorized route | NO/SMALL frontend change | MODERATE |
| Private attachment signed URL | HTTPS backend then Storage | Attachment bytes | Authority/access service | Stream open/preview/download | NO/SMALL frontend change | MODERATE |
| Admin moderation media | HTTPS direct URL | Moderation subject media | Privileged backend payload | Use same public/private media resolver | PAYLOAD FIELD/URL projection | MODERATE |
| Browser uploads | Multipart HTTPS backend | 21 endpoint declarations | Already present | Streaming + cleanup hardening | Preserve current form contracts | MODERATE |
| Supabase frontend env/client | Vite bundle | Realtime infrastructure identity | Removed after gateway | Delete package/client/env refs and verify bundle | None to product | MECHANICAL, last |

## Backend Private-Plane Matrix

| Component | Current target | Protocol/port | Purpose | Future private-network requirement |
|---|---|---|---|---|
| `shared/db.js` application client | Managed Supabase gateway | HTTPS 443 | PostgREST + 82 RPC call sites | Backend tag -> private Supabase gateway HTTPS/WSS |
| `shared/supabaseAdmin.js` | Managed Supabase gateway | HTTPS 443 | Storage admin | Backend tag -> private Storage gateway |
| Config invalidation publisher | `${SUPABASE_URL}/realtime/v1/api/broadcast` | HTTPS 443 | Broadcast invalidation | Backend/worker tag -> private Realtime REST |
| Observer canary | Supabase Realtime | WSS 443 | Delivery health | Observer/backend tag -> private Realtime WSS |
| Session store | Managed pooler | TCP 5432 | `session` table | Backend tag -> selected Supavisor/PG endpoint |
| Redis rate limit | Railway internal Redis | TCP 6379 | Distributed counters | Backend tag -> private Redis only |
| Embed worker | Managed pooler + Storage/provider URLs | TCP 5432 + HTTPS 443 | Queue/vector/moderation/image bytes | Embed tag -> PG and public-media Storage read; no Redis grant |
| Aesthetic builder | Managed pooler | TCP 5432 | Analytical read/write | Builder tag -> selected PG endpoint only |
| Resident observer sidecar | Rora backend | HTTPS configured origin | Trigger observer sweep | Observer tag -> backend internal endpoint; backend owns data-plane grants |
| Maintenance scripts | Managed pooler or Supabase gateway | TCP 5432 / HTTPS 443 | Operator jobs | Ephemeral operator identity; no broad permanent node grant |

## Tailscale-Relevant Service Matrix

| Proposed identity | Needs | Must not need | Grant notes |
|---|---|---|---|
| `tag:rora-backend` | Supabase gateway HTTPS/WSS, session PG/Supavisor, Redis, provider egress | Raw Storage filesystem, unrestricted DB admin | Main app role; separate from operator tools |
| `tag:rora-realtime-gateway` | Private Realtime subscription or event source, backend authority/read APIs | Storage write, DB admin, Redis unless chosen design needs it | Keep browser connection public; private ingestion only |
| `tag:rora-embed-worker` | PG/Supavisor, public Storage/media GET, Google Vision/provider egress | Redis, private resource buckets unless jobs require them | Validate queue transactions through pooler |
| `tag:rora-aesthetic-builder` | PG/Supavisor, optional naming API | Redis, Storage private buckets | Scheduled/ephemeral where possible |
| `tag:rora-observer` | Prefer backend observer API only | Direct PG/Storage if sidecar mode | In-process observer inherits backend identity; do not double-grant sidecar |
| `tag:rora-ops-job` | Task-scoped gateway or PG endpoint | Permanent broad production access | Short-lived auth/device registration and audited invocation |
| `tag:data-supabase` | Accept HTTPS/WSS from allowed services | Public internet ingress | Internal `data.rorasocial.com` identity |
| `tag:data-postgres` / `tag:data-supavisor` | Accept selected PG clients | Browser/backend services without explicit grant | Separate raw PG admin from pooled application access |
| `tag:data-redis` | Accept backend rate-limit client | Browser/workers that do not use Redis | Single least-privilege client today |

Exact tags, ACL/Grants syntax, auth keys, DNS, and bind addresses are implementation decisions and were not configured.

## Known Credential Exposure

| File | Tracked | Hardcoded credential still present | Runtime imported | npm-script referenced | Status |
|---|---:|---:|---:|---:|---|
| `backend-logic/_regression_tests.cjs` | Yes | Yes | No evidence | No | DEFERRED SECURITY CLOSURE |
| `backend-logic/_phase4_regression_tests.cjs` | Yes | Yes | No evidence | No | DEFERRED SECURITY CLOSURE |

An ignored local backend environment backup also contains credential-bearing connection configuration. It is not tracked; it should not be committed and should be removed securely only with explicit destructive-action authorization.

Required later remediation, in order:

1. Replace hardcoded connection strings with fail-fast `DATABASE_URL` loading and safe test skip behavior.
2. Rotate the exposed managed database password/credential after code removal is ready.
3. Assess and scrub Git history if the repository has left a strictly controlled trust boundary.
4. Add repository secret scanning/pre-commit and CI checks; block database URLs with embedded passwords.
5. Verify old and new credentials without logging them, then remove approved local backups.

The credential value was not intentionally reproduced in this report. No rotation or deletion occurred during recon.

## Mechanical Work

- Add response projection that converts already-known bucket/key pairs to Rora media URLs.
- Reuse a shared media reference serializer across Main, Verse, Resource, messaging, and Admin responses.
- Change Resource/attachment frontend access helpers to consume a Rora byte route while preserving their current open/preview APIs.
- Remove stale waitlist lockfile Supabase entries.
- After gateway cutover, remove `@supabase/supabase-js`, `supabaseClient.js`, the two frontend Supabase env vars, and obsolete realtime flags/debug copy.
- Add build/CI assertions that frontend bundles contain no Supabase/data-plane hostname, anon key, `/storage/v1`, `/rest/v1`, or Realtime endpoint.
- Move regression scripts to environment configuration after credential rotation is scheduled.
- Repoint backend/worker env hosts only after private-network reachability is proven.

## Nuanced / Opus Work

- Design one public realtime contract that carries all ten semantic flows without exposing tables or RLS internals.
- Define authentication, topic authorization, reconnect, missed-event resync, ordering, fanout, backpressure, deployment drain, and multi-instance behavior.
- Preserve doorbell-versus-content semantics: unread/inbox/config events should trigger authoritative backend rereads where they do today.
- Preserve presence expiry/heartbeat semantics; a change event alone does not expire stale users.
- Implement media GET/HEAD/Range streaming with cache validation, private non-disclosure, safe disposition, and bounded upstream failure behavior.
- Resolve URL-only legacy/profile media identity without conflating external provider URLs with Rora-owned objects.
- Design multi-file upload compensation/stream validation without weakening MIME/magic-byte/moderation guarantees.
- Choose Supavisor modes and prove session store plus worker queue semantics under failure/concurrency.
- Plan a zero-behavior-change rollout with dual-read/dual-transport observation and fast rollback.

## Architectural Decisions Required

1. **Realtime public protocol:** WebSocket, SSE plus HTTP mutations, or deliberate enhanced polling. WebSocket best matches bidirectional future needs; current browser only receives Rora realtime events.
2. **Realtime ingestion:** private Supabase Realtime relay, PostgreSQL logical/event outbox, or application-emitted events. The current system mixes DB change feeds and one explicit broadcast.
3. **Delivery guarantee:** best-effort signal + backend resync versus durable cursor/replay. Current behavior is mostly best-effort with polling floors.
4. **Media identity:** Rora media URL backed by existing entity IDs, opaque media IDs, or a media-reference table for URL-only fields.
5. **Public media delivery:** backend streaming, internal redirect/CDN, or a Rora-controlled media edge that alone reaches private Storage.
6. **Provider policy:** allow licensed provider/CDN hotlinks, or proxy all subresources through Rora. Pexels licensing and cost must be reviewed before changing current hotlink behavior.
7. **Supavisor topology:** endpoint and pool mode per backend sessions, workers, builder, and operator jobs; whether raw PostgreSQL is ever granted outside the data host.
8. **Upload contract mismatches:** preserve effective 6/3-file limits or raise parser limits to documented 10/4 behavior after capacity testing.
9. **Local fallback storage:** keep backend local-disk fallback for messages or fail closed when private Storage is unavailable. Multi-instance/private-plane architecture makes local disk non-portable.

## Recommended Implementation Order

1. **Security closure preparation:** remove hardcoded credentials from code, add scanning, schedule rotation. This is independent and reduces cutover risk.
2. **Define stable media reference/projection contract:** inventory unresolved URL-only rows from the 22 shapes and choose the minimal identity approach.
3. **Build public/private media gateway:** implement GET/HEAD/Range, cache/private policy, and current Resource/attachment authorization. Verify images, video seek, audio, PDFs, downloads, Admin media, and provider exceptions.
4. **Switch browser-visible Rora-owned media URLs:** migrate backend payload projection and private access helpers. Keep Storage backend connection unchanged during this slice.
5. **Design and implement realtime gateway:** start with signal-style inbox/unread/config flows, then message CRUD, activity, chat, and presence. Keep existing polls during shadow/canary.
6. **Remove browser Supabase dependency:** only after all ten semantic flows pass reconnect/resync tests. Remove client/package/env and assert clean bundle/network traces.
7. **Harden uploads:** streaming, abort propagation, cleanup compensation, parser-contract decisions, and local fallback decision. Browser/backend contracts should remain stable.
8. **Validate private service endpoints:** prove backend, realtime gateway, embed worker, builder, and ops jobs against self-hosted Supabase/Supavisor/Redis with exact protocol requirements.
9. **Apply Tailscale identities, DNS, and least-privilege grants:** after the service matrix is proven, not before.
10. **Rehearse production-equivalent cutover:** browser hostname assertions, unauthorized-node denial, full product integration, rollback, then production environment/DNS switch.

Media precedes frontend Supabase removal because Storage URLs are a distinct browser edge but do not depend on the frontend Supabase client. Realtime must precede client/env removal because it is the only actual consumer of that client. Tailscale grants follow protocol validation so policy encodes observed requirements rather than guesses.

## Quantitative Summary

| Metric | Exact result | Unit/notes |
|---|---:|---|
| Normal frontend direct DB reads | 0 | runtime operations |
| Normal frontend direct DB mutations | 0 | runtime operations |
| Normal frontend direct RPC calls | 0 | runtime operations |
| Admin frontend direct DB operations | 0 | runtime operations |
| Direct public Storage reads | 1 / 8 | unique pass-through mechanism / semantic browser media classes including Admin |
| Direct private Storage reads | 2 / 12 | unique mechanisms / 10 Resource helper+consumer call sites plus 2 attachment operations |
| Direct browser Storage uploads | 0 | SDK/direct network paths; all 21 multipart declarations go to backend |
| Direct browser Storage mutations | 0 | SDK/direct network paths |
| Direct Realtime subscriptions | 9 / 10 | channel call sites / semantic flows |
| Realtime postgres-change subscriptions | 8 / 9 | call sites / semantic table flows |
| Browser Realtime broadcasts | 0 send / 1 receive | broadcast operations |
| Supabase Presence channels | 0 | semantic channels |
| Direct Supabase Auth calls | 0 normal / 0 Admin | runtime calls |
| Frontend Supabase env vars | 2 | URL + anon key; both bundled |
| Frontend realtime-related flags | 4 | main enable/label, profile enable, config invalidation |
| Backend Supabase clients | 2 | runtime `createClient` instances |
| Backend runtime direct PostgreSQL paths | 1 | session store |
| Backend runtime RPC call sites | 82 | outside scripts/tests |
| Worker direct PostgreSQL paths | 2 | embed worker + aesthetic builder components |
| Additional aesthetic PG utilities | 2 | expand/hotfix files |
| Backend operational direct-PG files | 42 | scripts |
| Worker Supabase gateway paths | 9 + 11 | in-process semantic loops + reviewed one-shot entrypoints |
| Worker Storage paths | 4 | 3 active/configurable + 1 currently closed optional mirror |
| Redis clients | 1 | backend `ioredis` |
| Browser-direct external provider paths | 13 | 6 subresource/socket + 6 navigation + 1 arbitrary-link class |
| Hardcoded tracked DB credential files | 2 | not runtime/npm referenced |
| Restored Storage objects | 460 | inherited verified program state; not re-queried |

## Acceptance Matrix

| Recon criterion | Result | Evidence/status |
|---|---|---|
| Every direct browser data-plane edge inventoried | PASS | Realtime + public/private Storage are the only confirmed classes |
| DB read/mutation/RPC separated | PASS | All browser counts zero; backend/worker paths separately mapped |
| Public/private/upload/mutation Storage separated | PASS | Dedicated sections and exact mechanisms |
| Every semantic Realtime flow mapped | PASS | 10-flow topology, 9 call sites, flags/fallbacks/authority documented |
| Actual Auth architecture known | PASS | Normal and Admin runtime routes traced; Supabase Auth explicitly zero |
| Frontend Supabase environment accounted for | PASS | 2 connection vars, 4 realtime flags, bundle exposure verified |
| Backend replacement coverage assessed | PASS | Migration and private-plane matrices |
| Backend/worker private-plane dependencies mapped | PASS | Supabase, PG, Supavisor unknowns, Redis, Storage, Realtime, providers |
| External providers separated | PASS | 13 semantic path classes, not counted as violations |
| Exact counts with units | PASS | Quantitative summary distinguishes mechanisms/call sites/flows |
| Mechanical vs nuanced work separated | PASS | Dedicated implementation sections |
| Media/upload streaming requirements captured | PASS | GET/HEAD/Range/cache/auth and multipart/progress/abort/limits |
| Credential exposure reconfirmed safely | PASS | Tracked/runtime/npm/hardcoded state; value omitted |
| No application/database/infrastructure/prod mutation | PASS | Only this report was added |

## Final Recon Verdict

**GREEN FOR RECON.** Rora’s browser private-plane gap is fully bounded to Supabase Realtime and Storage byte delivery. No frontend database, RPC, Storage SDK, or Supabase Auth migration is needed. All uploads and mutations already cross the backend authority boundary.

Implementation is **not** green or started. The program needs two substantive platform capabilities: a media gateway that behaves like a real HTTP media origin, and a realtime gateway that preserves ten semantic behaviors with reconnect/resync and authority. Backend private-plane repointing is straightforward in shape but must wait for confirmed Supavisor modes, service ports, identities, and integration proofs.

Status distinction:

- **Fixed in this phase:** none; recon was read-only.
- **Partially fixed before this phase:** backend mediation for all app requests/uploads/mutations; private permission checks and cleanup; polling fallbacks; service-role backend abstraction.
- **Deferred by instruction:** media/realtime implementation, schema changes, env changes, Tailscale, database/Storage/prod mutation, credential rotation.
- **Audit mismatches:** tracked hardcoded DB credential in two scripts; frontend Realtime token clear function unused; stale config-invalidation comment claiming no client listener; upload parser/documented-limit mismatches; profile replacement lacks old-object identity cleanup; generic upload compensation is uneven; waitlist lockfile retains stale Supabase dependency.

Stop condition reached: this report is complete. No migration or infrastructure implementation follows in this phase.

## Evidence Index

| Topic | Primary evidence |
|---|---|
| Program state/instructions | `docs/parking2.md:288-326,347-365,468-470,790-1618,1620-1882` |
| Browser Supabase client | `rora-frontend/src/main/lib/supabaseClient.js:1-24` |
| Main realtime/token/fallback | `rora-frontend/src/main/messages/lib/realtimeAdapter.js:20-104,129-389`; `useMessagesUnread.js:1-69`; `main/inbox/useMainInbox.js:11-14,299-335` |
| Profile realtime | `rora-frontend/src/main/profileActivity/lib/realtimeProfileAdapter.js:35-170`; `hooks/useProfileActivityRealtime.js:8-52` |
| Config invalidation | `rora-frontend/src/verses/configInvalidation/verseConfigInvalidationAdapter.js:16-48`; `backend-logic/verseArch/configCore/invalidationBroadcast.js:23-43` |
| Verse chat/presence realtime | `rora-frontend/src/blocks/features/chatBlock.jsx:585-683`; `chatroomMembersBlock.jsx:124-201` |
| Browser HTTP/CSRF | `rora-frontend/src/axios.jsx:8-16,49-75,119-144` |
| Normal Auth | `rora-frontend/src/Auth.jsx:99-223`; Login/Register/Settings OAuth callers |
| Realtime JWT | `backend-logic/roraArch/services/realtimeTokenService.js:1-93`; route `mainController.js:2129` |
| Admin HTTP/Auth | `rora-admin-portal/src/lib/runtime.js:1-24`; `lib/api.js:64-159`; `portal/PortalContext.jsx:36,108,123`; `lib/stepUp.js:3-31` |
| Admin media pass-through | `rora-admin-portal/src/screens/ContentDetailScreen.jsx:103-127,297-329`; `AppealDetailScreen.jsx:118` |
| Public Storage helpers | `backend-logic/shared/mediaUpload.js:5-27`; `shared/resourceStorage.js:28-47,113-211` |
| Resource private access | `backend-logic/verseArch/resources/verseResourceService.js:513-565`; `rora-frontend/src/api/verseResourcesCore.js:229-235` |
| Attachment private access | `backend-logic/verseArch/channelHub/attachments/attachmentService.js:219-255`; `privateAttachmentStorage.js:14-24,81-95`; frontend access transport/controller |
| Upload policies/routes | `backend-logic/middlewares/multer.js:1-223`; route files enumerated in Upload Architecture |
| Storage cleanup | `mainContentService.js:102-119`; `messagingService.js:179-275,1172`; `verseService.js:5502-5525,13688-13692,13743-13764,15794-15797`; `verseResourceService.js:1276-1310`; attachment cleanup files |
| Backend Supabase | `backend-logic/shared/db.js:18-80`; `shared/supabaseAdmin.js:1-9`; config broadcast and observer canary |
| Backend PostgreSQL session | `backend-logic/server.js:183-228` |
| Redis | `backend-logic/shared/rateLimit.js:15-55,105-183` |
| Worker startup | `backend-logic/server.js:606-720`; `verseArch/configCore/backgroundWorkers.js:48-53,146-186` |
| Embed worker | `embed-worker/rora_embed_worker.py:64-78,477+,1526-1558` |
| Aesthetic builder | `aestheticBuilder/discoverEmergentSeeds.js:52-53,135-137,611-639,849-890` |
| LiveKit | `rora-frontend/src/main/messages/vc/hooks/useLiveKitRoom.js:162-205`; `MessagesSection.jsx:2416-2422` |
| Spotify | `rora-frontend/src/main/profileActivity/hooks/useConnectorActivity.js:21-22,228-252`; `pages/SpotifyConnectorCallback.jsx:14-54` |
| GIF provider bytes | `rora-frontend/src/main/messages/lib/gifProviderClient.js:105-214`; backend `gifProxyService.js` |
| Prior media/object census | `docs/reports/media/media-storage-vector-lifecycle-recon.md:9-19,81-107,185-296,391-398` |
| Credential exposure | tracked files `backend-logic/_regression_tests.cjs`, `_phase4_regression_tests.cjs`; repository tracking and package-script checks performed without reproducing values |
