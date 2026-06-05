# Rora Whole Product Current-State Report

Date: 2026-06-03  
Audience: semi-technical readers who need a practical view of what Rora is, what it can do today, and which areas are live, scaffolded, or dependent on production configuration.

## Scope And Evidence

This report is based on a static repository audit of the Rora workspace, including the frontend app, backend API, admin portal, landing page, waitlist app, and supporting service code. It does not include a live production database audit, manual browser QA, or a production traffic review.

Primary evidence reviewed:

- `rora-frontend`: main user app, Verse runtime, profiles, feed, messages, settings, creator flows, share landing.
- `backend-logic`: Express API, auth, Main services, Verse services, moderation, admin/privilege routes, share routes, waitlist routes.
- `rora-admin-portal`: privilege portal UI and API client flows.
- `rora-landing`: public marketing/positioning site.
- `rora-waitlist`: public waitlist intake app.
- `aestheticBuilder` and `backend-logic/verseArch`: Verse builder, manifests, recipes, runtime contracts, and Aesthetic Verse support.

Because this is a static code audit, anything that depends on environment variables, live Supabase tables, storage buckets, external APIs, or seeded production data is described as code-supported rather than live-confirmed.

## Executive Summary

Rora is currently structured as a social-world platform rather than a single social feed. Its product surface is split into six major areas:

1. A main social app for accounts, profiles, friends, feed posts, messaging, calls, settings, and support.
2. A Verse runtime that renders different social worlds from manifests and block payloads.
3. A live Aesthetic Verse experience with its own mobile shell, feeds, profiles, boards, tracker, chat, search, and activity patterns.
4. A self-verse creator and compiler, currently centered on an `aesthetic_club` template and a Channel Hub recipe for room/channel-based communities.
5. A hidden admin/privilege portal for moderation, reports, appeals, users, emergency controls, system settings, readiness, reservations, backer codes, and support-service operations.
6. Public launch surfaces: landing page, waitlist signup, legal pages, appeals, and share links with bot-friendly metadata.

The strongest implemented areas are Main social networking, the Aesthetic Verse, Channel Hub self-verse infrastructure, and moderation/admin tooling. The repo also contains scaffolded or early predefined Verse categories for Anime, Car, and Tech. Those categories have metadata, blocks, and starter UI concepts, but they should be treated as scaffolded unless live product data and route QA prove otherwise.

Architecturally, Rora is Supabase/Postgres-first, with an Express backend, React/Vite frontends, session-based auth, CSRF protection, structured service modules, storage-backed media, optional local upload fallback, LiveKit-backed calls, OAuth onboarding, Giphy proxying, Spotify connector support, and a manifest-driven Verse runtime.

## Product Model In Plain Terms

Rora has two social layers.

The first layer is Main. Main is the global account layer: users register, log in, build a profile, add friends, post content, send messages, join calls, manage privacy, and discover or enter Verses.

The second layer is Verses. A Verse is a focused social world with its own design, layout, blocks, content rules, subaccounts, rooms, channels, boards, feed behavior, moderation, and analytics. A Verse can be predefined by Rora, like Aesthetic Verse, or created by a user through the self-verse builder.

Technically, the Verse system is manifest-driven. A manifest describes the surfaces, regions, blocks, design tokens, behavior, and support configuration for a Verse. The frontend runtime reads those manifests and renders blocks such as feeds, chats, profiles, owner panels, boards, discovery rails, channel stages, member lists, and overlays. The backend keeps Verse identity, membership, runtime context, moderation, recipe state, and instance-specific data separate from the global Main layer.

## Repository Product Map

### `rora-frontend`

The main React app. It contains:

- Login, registration, OAuth completion, legal pages, appeals, share landing.
- Main shell with Feed, Messages, Verse Hub, Overview, Profile, Settings, and Verse Settings.
- Composer for creating posts and short text updates.
- Public and private profiles.
- Verse runtime under `/verse/:verseName/*`.
- Self-verse creator flow.
- Aesthetic Verse phone/tablet/desktop experiences.
- Content interaction flows: likes, comments, replies, saves, shares, delete, batch delete.
- Messaging, calls, GIFs, attachments, and Look Into cross-verse messaging.

### `backend-logic`

The Express backend. It contains:

- Main API routes under `/rora/main`.
- Verse API routes under `/verses`.
- Public share routes under `/s` and `/api/share`.
- Waitlist routes under `/waitlist`.
- Public moderation submission routes under `/rora/main/moderation`.
- Hidden privilege portal routes under `/p/:token` when configured.
- Services for auth, settings, feed, content, messaging, calls, moderation, recommendation, Verse hub, Verse runtime, analytics, audit, admin operations, and support-service management.

### `rora-admin-portal`

The hidden staff portal. It supports:

- Dashboard and review queue.
- Reports, appeals, users, bug reports, feedback.
- Performance, transparency, audit log.
- Reservations, backer codes, platform readiness, support services.
- Privileged accounts, policy management, emergency controls, system controls, and settings.

### `rora-landing`

The public marketing site. It presents Rora as a platform for creating social worlds, explains Verses, highlights Aesthetic Verse, and states that verse creation is in controlled testing.

### `rora-waitlist`

A standalone waitlist intake app with email validation, optional name/social/reason fields, duplicate handling, and backend rate limiting.

## Main App Capabilities

### Account Creation And Login

Rora supports modern account onboarding through:

- Email/password signup with verification code.
- Username and display-name completion.
- Legal acceptance during signup.
- Optional backer claim code handling.
- Google OAuth.
- Discord OAuth.
- OAuth profile completion when the provider account does not map to a complete Rora profile.
- Login with username or email.
- Logout.
- Signup mode gating controlled by backend system settings.
- Waitlist redirect behavior when signup is closed.

The legacy direct `/register` backend shortcut exists, but it is blocked in production. The production path is the multi-step email verification/onboarding flow.

### User Profiles

Profiles are a major product surface, not just an account detail page. They support:

- Public profile routes like `/profile/:username`.
- Own-profile routing and redirect behavior.
- Profile avatar and banner media.
- Display name, username, bio, and profile settings.
- Public, friends-only, or private visibility behavior.
- Profile activity/timeline views.
- Saved-content views.
- Friend panels and friend actions.
- Direct-message start from profile.
- Focused post views from profile links.
- Guest-aware share/profile handling.

Profile pages also connect deeply into content interactions: users can like, comment, reply, save, share, open verse content, and delete their own content.

### Social Graph And Friends

The Main layer includes a friend system with:

- Friend requests.
- Accept/reject flows.
- Cancel request.
- Remove friend.
- Friends list.
- Prior friend-request state lookup.
- Friend-request policy checks.
- Notification and inbox events for friendship activity.
- Blocked-user filtering in messaging/contact contexts.

Privacy settings influence who can send friend requests. The backend contains policy checks for request handling rather than leaving the rule only to the frontend.

### Feed

The Main feed is a mixed social surface. It can show:

- Main posts.
- Short text posts/tweets.
- Joined-Verse feed packets.
- Friend activity.
- Friends Corner content.
- Moderation notice states.
- Saved-content state.

Users can:

- Like posts.
- Comment.
- Reply to comments.
- Open full post overlays.
- Navigate media carousels.
- Save and unsave content.
- Share content inside Rora.
- Generate or track external shares.
- Appeal moderated content where supported.
- Delete their own content.

The backend supports moderation-aware read filtering, friend-prioritized ranking, interaction counters, and inbox events for likes, comments, mentions, and shares.

### Composer And Content Creation

The composer supports two primary content types:

- `tweet`: short text content with a 280-character cap.
- `post`: richer media-first content.

Creation capabilities include:

- Text body.
- Media uploads.
- Up to 10 media files.
- Image upload support for JPEG, PNG, and WebP.
- Video upload support for MP4, WebM, and QuickTime.
- Per-file and total upload-size policies.
- Hashtags.
- Mentions.
- Visibility selection.
- Reply permissions.
- Allow/disallow likes.
- Allow/disallow comments.
- Image editing and text overlays in the frontend.
- Video trim and cover metadata in the frontend.

The backend canonicalizes content through the Main content contract, validates content policy, stores media, and shapes responses consistently for frontend consumers.

### Messaging

Main messaging is implemented as a full messaging product rather than a thin DM form. It supports:

- Contacts.
- Direct threads.
- Group threads.
- Thread lists.
- Thread creation.
- Sending messages.
- Attachments.
- GIFs.
- Emoji UI.
- Replies.
- Shared post cards inside messages.
- Read receipts/read markers.
- Unread counts.
- Polling and realtime fallback behavior.
- Mobile, tablet, and desktop layouts.

Messaging contacts are filtered through friendship and blocking logic. Attachments are stored through Supabase storage when available, with a local upload fallback path for environments that need it.

### Calls And Voice/Video Sessions

Rora includes LiveKit-backed calls for Main and Verse scopes. The backend supports:

- Create call.
- Join call.
- Mint participant token.
- End call.
- Leave call.
- Active call lookup.
- Webhook ingestion.

Call rooms are named by scope, such as Main message threads or Verse thread contexts. Participant identity is scoped to either main users or Verse subaccounts.

### Inbox And Notifications

The inbox service centralizes product events such as:

- Friend request received.
- Friend request accepted or rejected.
- Post liked or unliked.
- Post commented.
- Content shared.
- Mentioned.
- Verse invite received.
- Moderation notice.

Users can:

- Fetch inbox items.
- Fetch unread counts.
- Mark individual items read.
- Mark all read.
- Dismiss items.
- Dismiss batches.
- Take inbox actions where defined.

### Settings

The settings system is broad and schema-driven. It includes:

- Account name, username, and email controls.
- Username change cooldown.
- Email change and confirmation.
- Legal consent status.
- Privacy: profile visibility, friend-request policy, online status.
- Notifications: friend requests, mentions, verse activity, direct messages.
- Social/feed behavior: prioritize friends in feed.
- Platform preferences: dashboard density and quick-switch pinned verses.
- Verse preferences: default Verse, auto-sync subaccounts, favorite Verses.
- Intelligence preferences: recommendations and explanation settings.
- Connected accounts.
- Backer ads preference.
- Support: bug reports and feedback submission.
- Blocked users.

Some settings are product-ready controls, while others are durable preferences whose full behavioral effect depends on the surrounding feature surface.

### Legal, Appeals, Bug Reports, And Feedback

Rora has public and authenticated support/trust entry points:

- Terms page.
- Privacy page.
- Appeal page.
- Authenticated appeal submission.
- Bug report submission.
- Feedback submission.
- Moderation report submission.

Submission routes are validated and rate-limited. The admin portal has matching queues and detail screens for bug reports, feedback, reports, and appeals.

## Verse System Capabilities

### What A Verse Is

A Verse is an instance of a social world. In implementation terms, it combines:

- A Verse identity.
- Membership.
- Subaccounts.
- A manifest.
- Surfaces and regions.
- Blocks.
- Design tokens.
- Behavior flags.
- Optional recipe state.
- Content, chat, board, moderation, analytics, and audit records.

In product terms, a Verse is a community space that can look and behave differently from Main. One Verse can be a visual aesthetic club; another can be a room/channel community; future ones can use anime, tech, car, or other layouts.

### Predefined Verses

The repo contains predefined Verse configurations for:

- Aesthetic Verse.
- Anime Verse.
- Car Verse.
- Tech Verse.

Aesthetic Verse is marked and treated as the live predefined experience. Anime, Car, and Tech have scaffolded configs and blocks, but their readiness should be treated as scaffolded unless production data and route QA prove them fully active.

### Aesthetic Verse

Aesthetic Verse is the most developed predefined Verse. It includes:

- A dedicated mobile phone shell.
- Tablet and desktop handling.
- Aesthetic feed.
- Discovery surfaces.
- Profile canvas and profile expansion.
- Guidance surfaces.
- Outfit registry concepts.
- Seed asset focus.
- Post focus.
- Boards and saves.
- Search history.
- Tracker overlay and refresh flows.
- Chatrooms.
- Activity.
- Settings.
- Comments, views, likes, and post interactions.

The Aesthetic experience is also wired into Verse navigation, mobile/tablet-specific UI, and specialized blocks. It is not just a generic feed with a theme applied.

### Self-Verse Creation

Rora has a self-verse creator flow. The current implemented creation path is centered on an `aesthetic_club` compiler/template. The flow walks a creator through:

- Verse identity.
- Slug.
- Tagline.
- Description.
- Archetype.
- Style profile.
- Hero treatment.
- Accent and palette.
- Tone.
- Showcase text and imagery.
- Recipe selection.
- Variant.
- Mode.
- Starter structure.
- Design choices.
- Structure review.
- Final create step.

Creator-controlled configuration includes:

- Privacy mode.
- Feed sorting.
- Feature flags like boards, chat room, and discovery rail.
- Feed family.
- Feed composition mode.
- Layout preset.
- Drawer/navigation behavior.
- Default surface.
- Recipe.
- Variant.
- Starter.
- Design profile.

The builder supports a compile-preview endpoint, so creators can see a generated manifest before creating the Verse.

### Builder Catalog

The builder catalog includes several conceptual building blocks.

Archetypes:

- Hybrid club.
- Media social.
- Boards and collections.
- Chat community.
- Editorial journal.
- Gallery showcase.

Style profiles:

- Minimal.
- Editorial.
- Dense command.
- Gallery.
- Social dark.
- Soft community.

Default surfaces:

- Feed.
- Messages.
- Profile.
- Settings.
- Board.

The strongest implemented recipe is Channel Hub under the chat-community family.

### Channel Hub Self-Verses

Channel Hub is the major self-verse recipe in the current repo. It creates a room/channel-based community experience with:

- Rooms.
- Channels.
- Channel list.
- Channel stage.
- Member list.
- Suggested channels.
- Owner setup.
- Restricted composer.
- Verse strip.
- Command panel.
- Channel top tabs.
- Channel pills.
- Bottom tabs.
- Action sheets.
- Room rules overlay.
- User display overlay.
- Post curation overlay.
- Activity overlay.

Channel Hub supports different modes:

- Small: one-room world.
- Medium: managed club.
- Large: room network.

It also supports variants such as:

- Public community.
- Private club.
- Creator fan hub.
- Friend group.
- Study/project group.

Starter structures include:

- Cozy crew.
- Topic network.
- Staff and stage.

These starters can generate initial rooms and channels such as welcome areas, announcements, rules, introductions, general chat, drops, questions, planning, and private staff spaces.

### Verse Rooms, Channels, And Ownership

The backend supports extensive room/channel operations:

- Create, update, and delete rooms.
- Create, update, and delete channels.
- Accept suggested channels.
- Mark channels read.
- Complete owner setup tasks.
- Migrate recipe state.
- Inspect recipe state.
- List members.
- Create and delete pins.
- Dismiss suggestions.
- Create and resolve access requests.
- Manage private-room members.
- List eligible private-room members.

This is a substantial owner/moderator toolkit for self-verse communities.

### Verse Membership And Subaccounts

Users participate in Verses through subaccounts. This lets a user maintain a global Rora identity while still having Verse-specific presentation and state.

Capabilities include:

- Enter Verse.
- Join Verse.
- Leave Verse.
- Rejoin/reactivate.
- Deactivate.
- Set default Verse.
- Pin Verse.
- Favorite Verse.
- View joined Verses.
- View subaccounts.
- Update subaccount profiles.
- Upload Verse profile media.
- Follow or request connections between subaccounts.
- Search users inside Verse contexts.

Subaccounts are important because they let Rora separate Main identity from in-world identity.

### Verse Feeds And Posts

The Verse backend supports:

- Fetch Verse feed.
- Fetch item detail.
- Create Aesthetic posts.
- Update Aesthetic posts.
- Like Verse posts.
- Comment on posts.
- View posts.
- Fetch watch page.
- Explore content.
- Record feed and seed events.
- Search history submit/delete.

For self-verses, the code uses an instance-aware content substrate so numeric Verse IDs and predefined Verse keys do not collapse into the same storage model.

### Verse Messaging And Chat

Verse communication includes:

- Verse direct-message threads.
- Group messages.
- Message attachments.
- Read state.
- Delete and leave flows.
- Add/remove group members.
- Chat messages.
- Chat presence heartbeat.
- Chat summary.
- Active member lists.
- Verse-to-Main bridge replies.
- Look Into cross-verse messaging in Main.

This means a Verse can have both persistent DM-like communication and room/channel/chat-style interaction.

### Verse Boards And Saves

Verse boards support:

- List boards.
- List own saves.
- View board detail.
- Create board.
- Update board.
- Delete board.
- Add items to board.
- Remove items from board.
- Save posts.
- Fetch subaccount posts.

This gives Verses a collection/curation layer beyond a simple chronological feed.

### Verse Moderation, Audit, And Analytics

The Verse moderation routes support:

- Member-created reports.
- Owner/mod report lists.
- Owner/mod report resolution.
- Audit event listing.
- Analytics summary.
- Per-channel analytics.

The moderation service validates targets such as Verse, channel, message, and user. The analytics service can report windows such as 24 hours, 7 days, 30 days, or all time. It tracks counts like messages, active senders, channel counts, pins, open/resolved reports, and access requests.

Several Verse operational services are intentionally graceful if optional tables are missing. That is useful during phased rollout, but it also means static code support does not guarantee every moderation/audit/analytics table is currently present in production.

## Verse Hub, Discovery, And Overview

The Main app includes a Verse Hub and Overview layer that connects users back into their Verses.

Verse Hub capabilities:

- Joined Verses.
- Owned self-verses.
- Discover tab.
- My Verses tab.
- Recommendations.
- Directory.
- Search.
- Browse stats.
- Like/favorite behavior.
- Join and leave behavior.
- Feedback.
- Open creator flow.

Overview capabilities:

- Cockpit across subaccounts.
- Slot editing.
- Five-slot visible layout.
- Default/pin/deactivate/reactivate.
- Panel data.
- Recent feed.
- Messaging summary.
- Recent activity.
- Boards.
- Activity read/read-all.
- Main unread count.
- Mobile/tablet detail panels.

The Hub is for discovery and management. The Overview is for operating across worlds after the user has joined them.

## Public Share System

Rora has a public share system under `/s/:type/:id/:slug?` with matching JSON APIs.

Supported share types include:

- Main post.
- Verse post.
- Board.
- Profile.

The backend resolves share records and can return bot-friendly Open Graph HTML for crawlers. Human visitors are redirected into the frontend share route. The frontend then routes to the right destination:

- Main post share opens a profile-focused post view.
- Verse post share opens the relevant Verse and focused post.
- Board share opens a Verse board destination.
- Profile share opens the profile route.

Public profile share can support guest viewing prompts, while richer post/board destinations are generally auth-gated.

## Waitlist And Landing

The public landing app positions Rora as a way to create social worlds rather than ordinary communities. It explains:

- What Rora is.
- What a Verse is.
- Why Rora exists.
- Verse archetypes.
- The manifest-based system under the hood.
- Aesthetic Verse as the current highlighted Verse.
- Controlled testing for creation.

The waitlist app supports:

- Email signup.
- Optional name.
- Optional Instagram handle.
- Optional reason.
- Duplicate-safe submission.
- Disposable email denial.
- Rate limiting.
- Public no-auth submission.

This gives Rora a clean public acquisition surface while keeping full product signup controlled by backend mode settings.

## Admin And Privilege Portal

The admin portal is hidden behind a configured privilege path token. Its backend uses a privilege auth system with:

- Username/password login.
- TOTP support.
- IP rate limits.
- Username rate limits.
- Account lockout.
- Root/admin IP allowlist enforcement.
- High-entropy sessions.
- Session expiration and inactivity handling.
- Step-up authorization for dangerous actions.
- Tiered privilege gates.

Portal areas include:

- Dashboard.
- Review Queue.
- Reports.
- Appeals.
- Users.
- Bug Reports.
- Feedback.
- Performance.
- Transparency.
- Audit Log.
- Reservations.
- Backer Codes.
- Platform Readiness.
- Support Services.
- Accounts.
- Platform Policy.
- Emergency Controls.
- System Controls.
- Settings.

### Moderation And Review

Moderation capabilities include:

- Pending queue.
- Flagged queue.
- Queue item detail.
- Clear.
- Soft-hide.
- Quarantine.
- Remove.
- Restore.
- Batch actions.
- Assign queue items.
- Report list/detail.
- Resolve reports.
- Escalate reports.
- Appeal review.
- Uphold appeal.
- Overturn appeal.
- Escalate appeal.

### User Safety And Account Actions

User administration includes:

- User search.
- User detail.
- Restrict.
- Suspend.
- Ban.
- Lift ban.
- Erase user.
- Purge records.
- Case notes.
- User history.

The policy gate splits actions by moderation, admin, and root authority. High-risk actions require step-up.

### Platform Operations

Operational portal areas include:

- Platform readiness.
- Support service counts and policies.
- Performance metrics.
- Transparency reports and export.
- Audit logs.
- Emergency writes-disabled mode.
- Full lockdown.
- Main app deactivate controls.
- Mass session revoke.
- Signup mode.
- Waitlist URL.
- Backer claim mode.
- Email sender mode.
- Mail health and test send.

### Backer And Reservation Operations

The portal also supports:

- Reservation search/detail.
- Reservation import.
- Process/reissue claim.
- Release expired reservations.
- Confirmation blasts.
- Reopen blasts.
- Backer code stats.
- Generate backer codes.
- Inspect code.
- Revoke code.
- Cleanup reservations.
- Grant badge.

This confirms that backer/reservation operations are a first-class operational concern, not only a frontend label.

## Trust, Safety, And Policy Controls

Rora has multiple trust-and-safety layers:

- Public/authenticated moderation submissions.
- Rate-limited report, bug, feedback, and appeal routes.
- Main content moderation filtering.
- Inbox moderation notices.
- Verse moderation reports.
- Admin review queues.
- Appeals.
- User restrictions, suspensions, bans, and erasure.
- Policy versioning and activation.
- Transparency reporting.
- Audit logs.
- Emergency controls.

The codebase treats moderation and platform safety as cross-product infrastructure, spanning Main, Verses, public support, and privileged operations.

## External Integrations

Rora has code support for these external integrations:

- Supabase/Postgres for primary data.
- Supabase storage for media.
- Local upload fallback paths for some media flows.
- LiveKit for calls/realtime call rooms.
- Google OAuth.
- Discord OAuth.
- Spotify connector.
- Giphy proxy.
- Email sender support for signup and system controls.

These integrations depend on environment variables, credentials, and production configuration. The repo supports them, but this static audit does not verify external service health.

## Technical Architecture

### Backend Shape

The backend is an Express app with:

- Helmet security middleware.
- CORS allowlist handling.
- Session cookies.
- Optional Postgres-backed session store.
- CSRF token handling.
- Static upload serving.
- Structured route mounting.
- Main service modules.
- Verse service modules.
- Privilege/admin modules.
- Share and waitlist modules.
- Emergency middleware.
- Request IDs and logger utilities.

Routes are mostly organized around service modules rather than large inline controllers. This is helpful because auth, content, settings, messaging, Verse runtime, admin, and trust/safety behaviors can evolve separately.

### Frontend Shape

The frontend is React/Vite with route-level composition:

- Public auth/legal/share routes.
- Protected Main shell.
- Dedicated Verse runtime route.
- Protected settings.
- Protected Verse settings.
- Mobile/tablet/desktop responsive surfaces.

The Main app uses context and shell components to coordinate active sections, overlays, profile routing, inbox focus, composer state, and verse-hub intents.

### Data Model Themes

The code implies these core data families:

- Users and profiles.
- Sessions and auth onboarding.
- Main posts/content/media.
- Comments, likes, mentions, shares, saves.
- Friends, blocks, notifications, inbox.
- Main message threads and messages.
- Calls and participants.
- Verses, memberships, subaccounts, manifests.
- Verse rooms/channels/pins/access requests.
- Verse posts, boards, chat, activity.
- Moderation reports/actions.
- Audit events.
- Admin accounts/sessions/policies.
- Waitlist signups.
- Reservations and backer codes.
- Settings and legal consent.

## What Different People Can Do

### A New Visitor

A visitor can:

- Read the public landing site.
- Join the waitlist.
- Open public share links.
- View legal pages.
- Start signup if signup mode allows it.
- Use Google or Discord OAuth entry points.
- Submit an appeal route where applicable.

### A Registered Member

A registered member can:

- Log in.
- Build a profile.
- Manage privacy and account settings.
- Add friends.
- Post text or media.
- Like, comment, reply, save, and share content.
- Use feed and Friends Corner.
- Send DMs and group messages.
- Send attachments and GIFs.
- Join calls.
- Join Verses.
- Browse and search Verses.
- Use Overview to manage Verse activity.
- Enter Aesthetic Verse.
- Participate in supported Verse chats, feeds, boards, profiles, and activity.
- Submit bug reports, feedback, reports, and appeals.

### A Creator Or Verse Owner

A creator/owner can:

- Open self-verse creation.
- Configure identity, style, archetype, recipe, starter, and design.
- Preview compiled output.
- Create a self-verse.
- Manage rooms and channels for Channel Hub-style Verses.
- Accept suggested channels.
- Manage access requests.
- Manage private-room members.
- Pin channel content.
- Complete owner setup tasks.
- Inspect members.
- Use owner/mod moderation surfaces.
- View Verse analytics.
- View audit events.

### A Moderator Or Admin

A privileged user can:

- Review content queues.
- Act on reports.
- Act on appeals.
- Review users and history.
- Restrict, suspend, ban, or lift bans within tier permissions.
- Handle bug reports and feedback.
- Review transparency, audit, and performance surfaces.
- Manage support services and readiness.

### A Root Operator

A root-level operator can:

- Manage privileged accounts.
- Configure platform policy.
- Activate policy versions.
- Use emergency controls.
- Change signup/waitlist/backer/email modes.
- Manage reservations and backer codes.
- Generate backer codes.
- Perform mass session revocation.
- Use high-risk account and platform controls with step-up requirements.

## Current Maturity Assessment

### Strongly Implemented

- Main app shell and navigation.
- Account login/onboarding structure.
- Main profiles.
- Main feed and composer.
- Main messaging.
- Main calls integration.
- Settings and legal consent.
- Verse Hub and Overview.
- Aesthetic Verse runtime.
- Self-verse builder foundation.
- Channel Hub recipe and room/channel infrastructure.
- Admin/privilege portal.
- Trust/safety report, appeal, audit, and moderation flows.
- Public landing, waitlist, and share routing.

### Implemented But Configuration-Dependent

- LiveKit calls.
- Google and Discord OAuth.
- Spotify connector.
- Giphy proxy.
- Email verification and sender behavior.
- Supabase storage buckets.
- Admin hidden portal path.
- Production signup mode.
- Backer claim behavior.
- Emergency platform modes.
- Optional analytics/audit/moderation tables.

### Scaffolded Or Early

- Anime Verse.
- Car Verse.
- Tech Verse.
- Some predefined Verse block families beyond Aesthetic.
- Some builder archetypes/styles that are catalog-supported but may not have equally deep runtime experiences.
- Some settings whose behavioral effect is likely partial or future-facing.

### Not Verified In This Audit

- Actual production row counts.
- Current live user-facing feature flags.
- Production Supabase schema completeness.
- Storage bucket permissions.
- OAuth provider configuration.
- LiveKit room/token health.
- Email sender health.
- Giphy/Spotify key health.
- Browser rendering and responsive QA.
- End-to-end signup, creator, moderation, or admin flows.

## Risks And Product Notes

The largest product complexity is the split between global Main behavior, predefined Verse behavior, and self-verse instance behavior. The repo has service boundaries to manage that split, especially around Verse runtime context and content substrate, but every new Verse feature needs to preserve the separation between predefined `verseType` data and numeric self-verse `verseId` data.

The self-verse builder is powerful, but the current implementation is not a general infinite builder. It is a controlled compiler/catalog system. That is a strength for quality, but the product should describe it as guided creation rather than completely arbitrary app generation.

The admin portal is unusually broad for this stage of product. It covers moderation, operations, readiness, support, reservations, backers, and system controls. That is valuable, but it also means production safety depends heavily on privilege auth, step-up behavior, audit logging, and route policy gates remaining correct.

Some services intentionally degrade gracefully when optional tables or features are missing. That supports phased deployment, but it can hide partial rollout states unless operational readiness checks are run regularly.

## Status Classification

Fixed: Not applicable. This was a documentation and audit task, not a code-fix task.

Partially fixed: Not applicable.

Deferred: Live database verification, browser QA, external integration health checks, and production feature-flag confirmation were not performed as part of this static report.

Audit mismatch items: No direct code/document mismatch was confirmed during the static audit. The main caution is product-readiness labeling: Aesthetic Verse appears live, while Anime, Car, and Tech should be described as scaffolded until live verification says otherwise.

## Bottom Line

Rora today is best described as a social-world platform with a functioning Main social network, a mature Aesthetic Verse, a serious self-verse/Channel Hub foundation, and a broad operational safety portal. It is not only a landing page or prototype. The codebase already contains the core product loops for users, creators, moderators, and operators.

The main caveat is that several advanced capabilities are environment-dependent or scaffolded. A product explanation should confidently describe Main, Aesthetic Verse, Channel Hub creation, public sharing, waitlist, and admin tooling as code-supported current capabilities, while being careful to label Anime/Car/Tech and some builder variants as scaffolded until production QA confirms they are live.
