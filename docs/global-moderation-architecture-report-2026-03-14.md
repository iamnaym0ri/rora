# Global Moderation Architecture Report

Date: 2026-03-14

## Purpose

This report is for the next agent that will design or implement a platform-wide moderation and reporting system for Rora.

The main requirement is not "add moderation to one verse." The requirement is:

- one moderation system that works across every verse at once
- one moderation system that also reaches Rora Main
- one reporting system that can be triggered from either architecture
- one enforcement model that is not defeated by the current Main <-> Verse integration style

The most important conclusion up front is this:

Rora does not have separate isolated products called "Main" and "Verse" in the backend. It has one backend runtime, one auth/session layer, and several shared data substrates. Verse is a shared experience engine. Main is a shell/control-plane architecture that directly reads from and writes into Verse-linked data. A moderation system that only lives in Verse UI, only in Main UI, or only at one route layer will be bypassed.

## Executive Summary

- `backend-logic/server.js` runs one Express app with shared session auth, CSRF, and middleware.
- `backend-logic/routes.js` mounts both `/rora/main` and `/verses` into that same app.
- Verse is already centralized. It is mostly a shared backend service plus a payload-driven frontend runtime, not a set of duplicated per-verse apps.
- Main is modular and contract-driven, but it is not isolated from Verse. Main services directly import Verse models and query shared tables.
- Main-native content and Verse-origin content both converge on `rora_posts`.
- Comments and likes are also shared across architectures through `rora_comments` and `rora_post_likes`, with shared RPC-backed helpers in `backend-logic/shared/sharedModels.js`.
- Verse DMs and Verse chat are separate from Main DMs:
  - Main DMs use `main_message_threads` and `main_messages`
  - Verse DMs use `dm_threads`, `dm_members`, and `dm_messages`
  - Verse live chat uses `verse_chat_messages`
- There is no existing platform-wide moderation or reporting domain in the repo right now. Existing safety primitives are mostly block lists, privacy, visibility, and a few per-post controls.
- The correct place for a global moderation system is a new shared backend domain that both Main and Verse call into, plus read-side filtering on shared content/message retrieval.

## Repo-Level System Map

### Runtime map

- Backend root: `backend-logic/`
- Frontend root: `rora-frontend/`
- Main backend entry: `backend-logic/roraArch/mainController.js`
- Verse backend entry: `backend-logic/verseArch/verseController.js`
- Shared route mount: `backend-logic/routes.js`
- Shared app bootstrap: `backend-logic/server.js`

### Route boundaries

`backend-logic/routes.js` mounts:

- `/rora/main` -> Main controller
- `/verses` -> Verse controller
- `/shell` -> legacy compatibility path in non-production

This means Main and Verse are separate controller domains but not separate deployments.

### Auth boundary

Both architectures share:

- Express session auth
- the same user session cookie
- the same CSRF strategy
- the same backend process

That matters because moderation can assume one authenticated platform identity, while still respecting Verse subaccount identities where relevant.

## How Verse Actually Works

### Verse is already a shared engine

The user request assumes Verse may be a collection of separate algorithms per verse that would require copy/paste moderation logic. That is not how the current architecture works.

The central Verse backend is:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`

Most verse operations route through the same shared service and model layer, including:

- entering a verse
- resolving verse identity
- feed retrieval
- feed event logging
- post creation and updates
- likes and comments
- verse DMs
- verse chatroom messages
- activity events
- board saves
- search history
- settings

This is already the place where "all verses at once" behavior should be attached.

### Verse bootstrap flow

Frontend entry:

- `rora-frontend/src/main.jsx` routes `/verse/:verseName/*` to `VerseNav`
- `rora-frontend/src/verseNav.jsx`

Backend entry:

- `POST /verses/enter/:verseId`

Flow:

1. `VerseNav` resolves the verse name through `GET /verses/resolve/:verseName`.
2. `VerseNav` then loads the verse through `POST /verses/enter/:verseId`.
3. `backend-logic/verseArch/verseService.js` function `verse(req, res)`:
   - validates the authenticated user
   - looks up the user's `verse_sub_accounts` row for that verse type
   - creates the subaccount through `subAccCreation(...)` if it does not exist
   - fetches the verse payload from the `verses` table through `fetchVersePayload`
   - returns both `subAcc` and `verse`

This is the fundamental Verse identity bootstrap. It means every Verse session is rooted in:

- root user account
- verse subaccount
- verse payload

### Verse frontend runtime

The Verse frontend is a runtime renderer, not a collection of hardcoded verse apps.

Core files:

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/blocks/blockPayload.js`

`Verse.jsx` expects a payload with:

- `layout`
- `features`
- `regions`

It then maps each `feature.type` to a registered block in `blockPayload.js`.

This is the key architectural point:

- verse individuality is largely expressed through payload data, block selection, metadata, and some verse-specific feature blocks
- the runtime is centralized

That means moderation should not be implemented by copying report buttons or filtering code into every verse block separately unless the agent is deliberately adding UI affordances. Enforcement itself belongs lower in the stack.

### Verse backend data model

Important Verse-linked tables visible in `verseModel.js`:

- `verses`
- `verse_sub_accounts`
- `rora_posts`
- `rora_post_likes`
- `dm_threads`
- `dm_members`
- `dm_messages`
- `verse_chat_messages`
- `verse_chat_presence`
- `verse_activity_events`
- `verse_boards`
- `verse_board_items`
- `verse_feed_events`
- `verse_feed_post_features`
- `verse_feed_user_profiles`
- `verse_search_history`
- `verse_aesthetics_seed`
- `verse_embedding_jobs`

### Verse content model

Verse content is not stored in a verse-only posts table.

Verse posts also use `rora_posts`.

What distinguishes Verse-origin posts from Main-native posts is mainly:

- `verse_type`
- `verse_subaccount_id`
- sometimes verse-specific metadata and post type conventions

This is the strongest reason a global moderation system should anchor to shared data and not to a single controller namespace.

### Shared interaction helpers already used by Verse

Verse comment and like flows already route through shared helpers in `backend-logic/shared/sharedModels.js`.

Examples:

- `verseModel.createInteraction(...)` delegates to `sharedModels.createInteraction(...)`
- `verseModel.toggleLike(...)` delegates to `sharedModels.toggleLike(...)`

This is a strong integration opportunity:

- shared moderation hooks can be attached at or around these shared write surfaces
- that would cover both Main and Verse interaction paths more reliably than UI-level filtering

### Important Verse service flows

The high-value moderation targets in `backend-logic/verseArch/verseService.js` are:

- `createAestheticPost`
- `updateAestheticPost`
- `createVersePostComment`
- `sendDmMessage`
- `sendChatMessage`
- `getFeed`
- `getFeedItem`
- `getAestheticPost`
- `getVersePostComments`
- `getDmMessages`
- `getChatMessages`

These are the real write-side and read-side enforcement surfaces for harmful Verse content.

## How Rora Main Actually Works

### Main is a shell plus modular service architecture

Frontend entry:

- `rora-frontend/src/App.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContent.jsx`
- `rora-frontend/src/main/MainContext.jsx`

Top-level Main frontend sections:

- Feed
- Messages
- Verse Hub
- Overview
- Profile

Backend entry:

- `backend-logic/roraArch/mainController.js`

Main controller covers a broad set of domains:

- auth and identity
- inbox and notifications
- Main-native content
- Main messaging
- settings
- block list
- verse hub and joined-verse management
- joined-verse feed delivery
- Look Into message bridge
- overview and cockpit polling
- verse thread preview and reply bridge
- saved content
- profile aggregation

### Main-native content model

Main-native content is handled by:

- `backend-logic/roraArch/services/mainContentService.js`
- `backend-logic/roraArch/models/mainContentModel.js`
- `backend-logic/roraArch/contracts/mainContentContract.js`

Main content is also stored in `rora_posts`.

Main-native rows are separated from Verse-origin rows mainly by:

- `verse_type = null`
- `verse_subaccount_id = null`

Comments and likes use shared substrates:

- `rora_comments`
- `rora_post_likes`

Main content also has a per-post `metadata.contentPolicy` contract with:

- `allowLikes`
- `allowComments`
- `replyPermission`

This is useful to note, but it is not a real moderation system. It is an author-configurable interaction policy.

### Main messaging model

Main DMs are separate from Verse DMs.

Main messaging files:

- `backend-logic/roraArch/services/messagingService.js`
- `backend-logic/roraArch/models/messagingModel.js`

Main messaging tables:

- `main_message_threads`
- `main_message_participants`
- `main_messages`

This means moderation must cover both:

- Main messages
- Verse messages

It cannot assume one unified message table.

### Main's Verse-facing integration style

Main does not only link out to Verse. It reaches into Verse data directly.

Important Main services:

- `backend-logic/roraArch/services/contentDeliveryService.js`
- `backend-logic/roraArch/services/feedInteractionService.js`
- `backend-logic/roraArch/services/lookIntoService.js`
- `backend-logic/roraArch/services/verseBridgeService.js`
- `backend-logic/roraArch/services/subaccountContentService.js`
- `backend-logic/roraArch/services/overviewService.js`

These services prove that Main and Verse are coupled through backend contracts and shared models, not only through browser navigation.

### Main consumes Verse through contracts

Main-side contract surfaces include:

- `backend-logic/roraArch/contracts/contentPacket.js`
- `backend-logic/roraArch/contracts/rendererRegistry.js`
- `backend-logic/roraArch/contracts/verseMetadataRegistry.js`
- `backend-logic/roraArch/contracts/statePanelRegistry.js`
- `backend-logic/roraArch/contracts/verseCapabilityGate.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`

Important behavior:

- `contentDeliveryService` reads Verse-origin posts from `rora_posts`
- it converts them into content packets
- Main renderers are selected through `rendererRegistry`
- Main does not import Verse frontend blocks directly

This pattern should be copied for moderation state:

- expose moderation state as data contracts
- do not solve moderation by trying to reuse Verse UI inside Main

## How Main and Verse Interact

### 1. Shared auth and runtime

Both architectures live in one backend runtime and use the same authenticated session.

Implication:

- moderation can use one root user identity model
- but it still needs to preserve Verse subaccount context for verse-origin actions

### 2. Shared identity stack

There are two meaningful identities in the system:

- root platform user
- verse subaccount

Verse membership is represented through `verse_sub_accounts`.

When a user joins or enters a verse, the system resolves or creates the relevant subaccount.

Implication for moderation:

- moderation rows should store both `user_id` and `verse_subaccount_id` when available
- reports should also record both when the action originates from Verse

### 3. Shared content substrate

This is the most important shared seam in the whole repo.

Both Main and Verse use:

- `rora_posts`
- `rora_comments`
- `rora_post_likes`

That means:

- the same post may be written in Verse and read in Main
- the same verse-origin post may be liked or commented from Main
- the same comment/report/removal state must apply in both places

If a harmful Verse post is hidden only in Verse, Main can still surface it through joined-verse feed delivery. If it is hidden only in Main, Verse can still surface it in its feed. Enforcement must therefore sit on shared write/read layers.

### 4. Direct backend imports across the boundary

Main services import Verse model functions directly.

Examples:

- `verseBridgeService` imports DM helpers from `verseArch/verseModel.js`
- `lookIntoService` imports Verse DM helper functions from `verseArch/verseModel.js`
- `feedInteractionService` writes interactions to shared Verse-linked content using shared tables
- `subaccountContentService` reads verse subaccount content/profile for Main Overview

This means the true boundary is not "HTTP Main vs HTTP Verse." The true boundary is:

- shared tables
- shared models
- backend contracts
- read/write service paths

The moderation design has to respect that.

### 5. Main acts as control plane, Verse acts as experience plane

The current repo direction is:

- Main is the shell, hub, cross-verse aggregator, and control surface
- Verse is the experience runtime and local social/content environment

Implication:

- moderation policy management, report queues, reviewer tools, and cross-platform safety controls naturally fit in Main or a platform-level domain
- content/message enforcement still has to reach Verse read/write flows directly

## Existing Safety and Policy Surfaces

The repo already contains some safety-adjacent systems, but they are not a moderation platform.

### User block list

Files:

- `backend-logic/roraArch/models/blockModel.js`
- `backend-logic/roraArch/services/blockService.js`

Storage:

- `user_blocks`

Behavior:

- user-level block relationships
- used in Main settings
- also checked in some messaging flows, including Verse-linked bridge flows

Why this matters:

- blocks are a personal safety control
- they are not content moderation
- they do not provide global harmful-content review, quarantine, removal, reporting, or platform policy enforcement

### Privacy and visibility

The codebase contains privacy logic for:

- profile visibility
- saved content visibility
- verse DM eligibility
- subaccount discovery and relationship checks
- private account access to some Verse content

Why this matters:

- privacy rules affect who may see content
- moderation rules affect whether content is allowed on the platform at all
- the systems should cooperate, but they are not the same

### Per-post Main content policy

Main content policy currently supports:

- likes on/off
- comments on/off
- reply permission rules

This is user preference, not trust-and-safety enforcement.

### Verse root settings

Files:

- `backend-logic/roraArch/services/verseRootSettingsService.js`
- `backend-logic/roraArch/contracts/verseRootSettingsSchema.js`
- `backend-logic/roraArch/models/settingsModel.js`

Storage:

- `rora_main_settings`

Current Verse root settings support user-level knobs such as:

- `verseSystem.data.allowPersonalization`
- `verseSystem.data.allowCooccurrenceLearning`
- `verseSystem.data.allowTasteLearning`
- `verseSystem.privacy.defaultProfileVisibility`
- `verseSystem.privacy.defaultAllowDMs`

Why this matters:

- this is evidence that the repo already has a centralized control-plane settings pattern
- user-facing safety preferences could extend this pattern
- platform-wide admin moderation policy should probably not be stored only as per-user settings

### What does not exist yet

Searches through the repo do not show a real moderation/reporting domain. There is no obvious existing backend surface for:

- content reports
- moderation queue
- moderation decisions
- automated harmful-content state
- user mute/report controls across Main and Verse
- moderation audit history

There is prior documentation in `docs/settings-beta-readiness-deep-scan-2026-03-07.md` explicitly noting that moderation/report/mute controls are not present.

## Architectural Implications for a Global Moderation System

### The wrong places to put it

Do not make moderation primarily depend on:

- Verse block components in `rora-frontend/src/blocks/`
- Main card components only
- only `/verses/*` HTTP route checks
- only `/rora/main/*` HTTP route checks
- only feed ranking logic
- only client-side hiding

Why:

- Main can read Verse content directly from shared tables
- Main can send Verse DM replies through bridge services
- Verse and Main share core post/comment tables
- older content and alternate retrieval surfaces would bypass UI-only or route-only enforcement

### The right place to put it

The moderation core should be a new shared backend domain used by both Main and Verse.

Two viable placements:

1. `backend-logic/shared/moderation/`
2. `backend-logic/moderationArch/` plus shared imports from both Main and Verse

The critical requirement is not the folder name. The requirement is:

- both architectures call the same moderation APIs
- moderation state is stored in architecture-neutral tables
- both read paths and write paths respect the same state

### Enforcement must happen at both write time and read time

Write-time only is not enough because:

- older content already exists
- some paths use direct model imports or RPC-backed writes
- async media scanning may flag content after creation

Read-time only is not enough because:

- harmful content would still be stored and propagated freely
- notifications, rankings, embeddings, and downstream actions could already be created

The design must include both:

- pre-write or immediate-post-write moderation evaluation
- read-side filtering and state-aware rendering

### Shared-substrate-first design is the key

The moderation model should anchor first to the shared substrate, then to architecture-specific surfaces.

That means prioritizing:

- `rora_posts`
- `rora_comments`
- `main_messages`
- `dm_messages`
- `verse_chat_messages`
- possibly profile/subaccount profile updates

before worrying about per-screen UI.

## Recommended Moderation Architecture

### 1. Create an architecture-neutral moderation domain

Recommended core modules:

- `moderationPolicyService`
- `moderationDecisionService`
- `moderationRepository`
- `moderationSubjectNormalizer`
- `moderationReadFilter`
- `reportingService`
- `moderationContracts`

Responsibilities:

- normalize content/message/profile subjects into one internal shape
- evaluate text/media/profile payloads against policy
- persist moderation state and audit events
- expose helper functions used by Main and Verse service code
- filter or annotate read responses

### 2. Normalize every moderatable object into one subject model

Recommended canonical fields:

- `subject_type`
- `subject_id`
- `origin_architecture` with values like `main` or `verse`
- `verse_type` nullable
- `user_id`
- `verse_subaccount_id` nullable
- `content_kind` such as `post`, `comment`, `main_dm`, `verse_dm`, `verse_chat`, `profile`
- `text_payload`
- `media_payload`
- `metadata_snapshot`
- `created_at`

The important part is not the exact names. The important part is that the moderation system can talk about one object model even though storage is split across several tables.

### 3. Add dedicated moderation storage instead of overloading every content table

A dedicated cross-entity moderation table is preferable to scattering moderation columns across every content table.

Recommended tables:

- `moderation_subject_state`
- `moderation_events`
- `content_reports`
- `moderation_policy_versions`

Recommended `moderation_subject_state` shape:

- `subject_type`
- `subject_id`
- `origin_architecture`
- `verse_type`
- `owner_user_id`
- `owner_subaccount_id`
- `visibility_state` such as `visible`, `soft_hidden`, `quarantined`, `removed`
- `decision_state` such as `clean`, `flagged`, `pending_review`, `actioned`
- `reason_codes`
- `confidence_scores`
- `policy_version`
- `created_at`
- `updated_at`

Recommended `content_reports` shape:

- `id`
- `reporter_user_id`
- `reporter_subaccount_id` nullable
- `subject_type`
- `subject_id`
- `origin_architecture`
- `verse_type`
- `reason_code`
- `details`
- `status`
- `created_at`

Recommended `moderation_events` shape:

- `subject_type`
- `subject_id`
- `event_type`
- `actor_type` such as `system`, `user`, `moderator`
- `actor_user_id` nullable
- `payload`
- `created_at`

Why this matters:

- one post can appear in both Main and Verse
- one Verse DM can be accessed from Verse UI and Main Look Into flows
- one moderation state needs to apply globally regardless of where the user saw the content

### 4. Keep user-facing safety preferences separate from admin policy

Use two levels of configuration:

#### Platform policy

Use a dedicated policy table or service-level config for:

- category thresholds
- auto-hide thresholds
- auto-remove thresholds
- review queue routing
- classifier enablement
- policy versioning

#### User safety preferences

Use `rora_main_settings` or a sibling settings surface for:

- hide sensitive content
- stricter DM filtering
- report confirmation preferences
- safety mode preferences

Why:

- `rora_main_settings` is per-user
- platform moderation policy is global/admin-managed

The existing `verseSystem` pattern is useful as a control-plane precedent, but it should not be mistaken for a complete admin moderation config system.

### 5. Put write-time moderation in the actual service entry points

These are the important write paths to intercept.

#### Main write paths

- `backend-logic/roraArch/services/mainContentService.js`
  - `createContent`
  - `createInteraction`
- `backend-logic/roraArch/services/messagingService.js`
  - `sendMessage`
- `backend-logic/roraArch/services/feedInteractionService.js`
  - `createInteractionV2`
- `backend-logic/roraArch/services/lookIntoService.js`
  - `sendLookIntoMessage`
- `backend-logic/roraArch/services/verseBridgeService.js`
  - `replyToVerseDm`

#### Verse write paths

- `backend-logic/verseArch/verseService.js`
  - `createAestheticPost`
  - `updateAestheticPost`
  - `createVersePostComment`
  - `sendDmMessage`
  - `sendChatMessage`

#### Shared write paths worth centralizing further

- `backend-logic/shared/sharedModels.js`
  - `createInteraction`
  - `createVersePost`
- `backend-logic/verseArch/verseModel.js`
  - wrappers around shared interactions and Verse DM/chat writes
- `backend-logic/roraArch/models/mainContentModel.js`
  - Main post creation to `rora_posts`

Recommended behavior:

- normalize the submission
- call moderation decision service before persistence when possible
- if decision is block or quarantine, stop or mark accordingly
- persist moderation metadata and audit event
- return structured machine-readable reason codes

### 6. Add read-side filtering anywhere content is fetched or rendered cross-system

These read paths should check moderation state or exclude moderated items.

#### Main read paths

- `backend-logic/roraArch/services/mainContentService.js`
  - `listContent`
  - `getContent`
- `backend-logic/roraArch/services/contentDeliveryService.js`
  - `getJoinedVerseFeed`
- `backend-logic/roraArch/services/feedInteractionService.js`
  - interaction retrieval for comments on verse-origin posts
- `backend-logic/roraArch/services/messagingService.js`
  - thread retrieval for Main DMs
- `backend-logic/roraArch/services/lookIntoService.js`
  - summary and thread retrieval for Verse DMs shown inside Main
- `backend-logic/roraArch/services/verseBridgeService.js`
  - Verse thread preview from Main
- `backend-logic/roraArch/services/subaccountContentService.js`
  - Overview content/profile bridges

#### Verse read paths

- `backend-logic/verseArch/verseService.js`
  - `getFeed`
  - `getFeedItem`
  - `getAestheticPost`
  - `getVersePostComments`
  - `getDmMessages`
  - `getChatMessages`
  - any board-add or saved-content surface that exposes moderated posts

Recommended behavior:

- hide removed or quarantined content from normal viewers
- optionally show "removed" or "under review" placeholders to authors/moderators
- ensure Main packet generation never emits content that Verse would have hidden
- ensure Verse feed ranking excludes moderated content from candidate pools

### 7. Attach moderation state to contracts that cross the Main/Verse boundary

This is especially important for Main.

Good places to extend:

- content packet contract
- Look Into summary/thread contract
- Overview content/profile packets

Useful contract fields:

- `moderationState`
- `reportable`
- `reportTarget`
- `viewerVisibility`
- `removalReasonCode` for moderator/owner contexts only

This keeps Main renderer logic data-driven and avoids leaking moderation knowledge into many unrelated UI components.

### 8. Build a unified reporting system around canonical subjects

The reporting system should not care where the user saw the object. It should care what the object is.

Examples:

- a verse-origin post seen in Main joined-feed is still a report on the same `rora_posts.id`
- a Verse DM message seen in Main Look Into is still a report on the same `dm_messages.id`
- a comment created in Verse but later surfaced in Main is still the same comment subject

Recommended report targets:

- posts
- comments
- Main DM messages
- Verse DM messages
- Verse chat messages
- user profiles
- verse subaccount profiles

Recommended report flow:

1. User triggers report in Main or Verse UI.
2. UI sends a canonical subject payload.
3. Backend normalizes and validates subject ownership/type.
4. Backend writes `content_reports`.
5. Backend updates or creates `moderation_subject_state` if thresholds or policy require it.
6. Read paths begin respecting new state immediately.

### 9. Do not let moderated content poison recommendation and activity systems

This is especially important in Verse.

Verse has ranking and taste-learning infrastructure through:

- `verse_feed_events`
- `verse_feed_post_features`
- `verse_feed_user_profiles`
- embedding and aesthetic tracker flows

Main also has popularity/recommendation surfaces through joined verses and metadata/recommendation services.

Implication:

- removed or quarantined content should not continue to feed training, ranking, popularity, or recommendation signals
- user reports should be available as a ranking dampener or review signal
- content hidden for moderation should not keep generating downstream activity/inbox noise

### 10. Support both synchronous and asynchronous moderation

Not all moderation can happen inline.

Recommended split:

- synchronous checks for text, obvious patterns, blocklists, rate/abuse heuristics, and basic policy
- asynchronous scanning for media and higher-cost classifiers

Result model:

- content may be initially visible and then quarantined after async review
- read-side filtering is what makes this safe

## Concrete Integration Guidance

### Highest-value first integration points

If the next agent needs the shortest path to meaningful coverage, start here:

1. `rora_posts`
2. `rora_comments`
3. `main_messages`
4. `dm_messages`
5. `verse_chat_messages`

Then hook these service functions first:

1. `mainContentService.createContent`
2. `mainContentService.createInteraction`
3. `messagingService.sendMessage`
4. `verseService.createAestheticPost`
5. `verseService.createVersePostComment`
6. `verseService.sendDmMessage`
7. `verseService.sendChatMessage`
8. `contentDeliveryService.getJoinedVerseFeed`
9. `verseService.getFeed`
10. `lookIntoService.getLookIntoThread`

This covers the broadest harm surface quickly.

### Recommended subject mapping

Suggested normalization table:

- `rora_posts` row -> `subject_type = post`
- `rora_comments` row -> `subject_type = comment`
- `main_messages` row -> `subject_type = main_dm_message`
- `dm_messages` row -> `subject_type = verse_dm_message`
- `verse_chat_messages` row -> `subject_type = verse_chat_message`
- root profile row -> `subject_type = user_profile`
- `verse_sub_accounts` profiledata row -> `subject_type = verse_profile`

Also store:

- `origin_architecture = main` for Main-native content/messages
- `origin_architecture = verse` for Verse-origin posts and Verse messaging
- `verse_type` whenever the object belongs to a verse context

### Recommended read-side policy defaults

For normal viewers:

- `removed` -> do not return body/media
- `quarantined` -> do not return item
- `soft_hidden` -> omit from feeds and search, optionally keep reachable by owner/moderator only
- `pending_review` -> configurable, but safest default is hidden from other users

For owners:

- allow a lightweight "under review" state when useful

For moderators:

- allow full retrieval plus audit fields

### Recommended UI scope

The report system should appear in both architectures, but the enforcement logic should remain backend-centralized.

Minimum UI surfaces:

- Main content cards
- Main content detail
- Main message thread items
- Main joined-verse feed cards
- Verse post focus and feed items
- Verse comments
- Verse DM messages
- Verse chat messages
- profiles and subaccounts

The UI should send canonical report targets, not embed policy logic.

## Suggested Implementation Order

1. Create moderation tables and repository layer.
2. Create subject-normalization contract.
3. Add synchronous write-time moderation hooks to the highest-volume write paths.
4. Add read-side filtering to joined-verse feed, verse feed, Main content list, and message retrieval.
5. Add report creation endpoints and canonical report target payloads.
6. Extend contracts so Main renderers and Verse runtime can show report actions and moderation state.
7. Add async media review if needed.
8. Backfill moderation state for existing content if policy requires it.

## Important Warnings

### Warning 1: Do not solve this only at the Verse layer

Even if the original product idea is "make moderation live in the Verse architecture," Verse-only enforcement is insufficient because Main reads Verse-origin content directly and can bridge into Verse messaging.

The correct interpretation is:

- use shared Verse architecture where appropriate because it already centralizes most verse behavior
- but put the actual moderation core at a platform-shared backend layer so Main cannot bypass it

### Warning 2: Do not treat block lists as moderation

`user_blocks` is user safety tooling. It is not a moderation queue, removal system, or report system.

### Warning 3: Do not attach enforcement only to packets

Content packets are a Main rendering boundary, not the source of truth for content safety. They should carry moderation state, not be the only place moderation is applied.

### Warning 4: Shared RPC-backed writes may require wrapper discipline

Some shared operations already use RPCs through `sharedModels.js`. The next agent should be careful not to introduce a path where one service calls moderation and another service calls the same write primitive without moderation.

That likely means:

- central wrappers
- or mandatory moderation calls immediately before shared writes

## Key Files the Next Agent Should Read First

Core routing and runtime:

- `backend-logic/server.js`
- `backend-logic/routes.js`

Verse backend:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`

Shared data helpers:

- `backend-logic/shared/sharedModels.js`

Main backend:

- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/mainContentService.js`
- `backend-logic/roraArch/models/mainContentModel.js`
- `backend-logic/roraArch/services/messagingService.js`
- `backend-logic/roraArch/models/messagingModel.js`
- `backend-logic/roraArch/services/contentDeliveryService.js`
- `backend-logic/roraArch/services/feedInteractionService.js`
- `backend-logic/roraArch/services/lookIntoService.js`
- `backend-logic/roraArch/services/verseBridgeService.js`
- `backend-logic/roraArch/services/subaccountContentService.js`
- `backend-logic/roraArch/services/overviewService.js`
- `backend-logic/roraArch/services/verseHubService.js`
- `backend-logic/roraArch/services/verseRootSettingsService.js`

Main/Verse contracts:

- `backend-logic/roraArch/contracts/contentPacket.js`
- `backend-logic/roraArch/contracts/rendererRegistry.js`
- `backend-logic/roraArch/contracts/verseMetadataRegistry.js`
- `backend-logic/roraArch/contracts/statePanelRegistry.js`
- `backend-logic/roraArch/contracts/verseCapabilityGate.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
- `backend-logic/roraArch/contracts/verseRootSettingsSchema.js`

Frontend architecture:

- `rora-frontend/src/main.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContent.jsx`

Existing related docs:

- `docs/deepArchitechtureWork.md`
- `docs/rora-main-v2-step1-handoff.md`
- `docs/verse-settings-ui-handoff-2026-03-07.md`
- `docs/settings-beta-readiness-deep-scan-2026-03-07.md`

## Final Conclusion

If the next agent understands only one thing, it should be this:

Rora already has a shared Verse architecture, but the platform boundary that matters for moderation is even lower than Verse. Main and Verse share runtime, identity context, and content/message substrates, and Main sometimes reaches into Verse data directly. The moderation system therefore needs to be a platform backend domain with shared storage, shared decisioning, shared read filters, and contract-level state exposure. Verse is one important integration surface. It is not the only one.
