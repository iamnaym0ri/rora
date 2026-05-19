# Rora Vault Coverage Audit - 2026-05-14

## Verdict

The current `Rora Vault/` does not truly capture Rora in its entirety.

It captures the bootstrap brief accurately, but the brief was biased toward Channel Hub v3A and life strategy. The result is a vault that is useful as a Channel Hub v3A working packet, but misleading as a complete Rora architecture map.

The biggest issue is visual weighting. `Rora.canvas` makes Channel Hub look like the central platform system, when it is only one recipe inside the larger Self-Verse and Verse Engine roadmap. The actual platform has major systems that are either absent from the canvas, buried in generated notes, or represented by one thin primitive note.

## What The Vault Gets Right

- It correctly identifies Rora as a modular social platform and Verse creation system.
- It preserves the founder-authored Channel Hub v3A strategy without rewriting it.
- It has a live database schema extraction, which is valuable mechanical truth.
- It has a block registry and route map that can ground some future exploration.
- It correctly captures that Channel Hub is the active implementation priority.

Those strengths do not make it a complete map. They make it a focused Channel Hub plus strategy vault.

## Main Misalignment

### 1. Channel Hub Is Over-Centered

Evidence:

- `Rora Command Center.md` lists `Channel Hub Overview`, `Channel Hub v3A Strategy`, `Channel Hub Operating Model`, and `Channel Hub Not Product Complete Until` as product layers, then declares `Channel Hub Overview` as the active recipe.
- `Rora.canvas` gives Channel Hub its own large group, then separate mode and variant groups, while no comparable groups exist for Main V2, the privilege portal, moderation, embedding, Aesthetic Verse, or launch/growth.
- `recipe-state.md` contains only `channel_hub`.

This creates a false picture: Channel Hub appears to be the main system, not one current recipe. The more accurate model is:

`Rora Platform -> Verse Engine / Main App / Safety + Admin / Data + ML / Growth + Ops -> Recipe Library -> Channel Hub`

Channel Hub should be visually lower than the platform systems. It should be marked as active priority, not promoted to root architecture.

### 2. The Vault Has Topic Density, Not System Coverage

The vault has many Channel Hub notes and primitive notes, so it feels complex. But many connections are local to one recipe. That is not the same as manifold Rora system mapping.

Example: `Action Sheets`, `Setup Checklist`, `Suggested Objects`, `Room Stewardship`, and `Role Aware Empty States` are useful primitives, but all are framed through Channel Hub. Meanwhile the actual platform systems that make Rora run are not given first-class notes or canvases.

This is the difference between real complexity and fake complexity:

- Real complexity: `identity -> sessions -> subaccounts -> verse memberships -> renderer context -> moderation hooks -> admin portal -> support policies`
- Current vault complexity: `Channel Hub -> modes -> variants -> primitives`

Both matter, but only the second one is currently visible.

## Major Systems Missing Or Underweighted

### 1. Rora Main V2

The repo has a first-class `roraArch/` backend boundary. Its README describes Main V2 as the backend home for auth, registration, login, profiles, subaccount creation, friends, feed, DMs, settings, Verse discovery, recommendations, and runtime fallback.

Evidence:

- `backend-logic/roraArch/README.md:1` names `roraArch` as the Main Domain Backend.
- `backend-logic/roraArch/README.md:14` through `backend-logic/roraArch/README.md:21` list identity, social, feed, messaging, settings, verse hub, and recommendation services.
- `backend-logic/roraArch/README.md:34` through `backend-logic/roraArch/README.md:39` define `/rora/main` as the primary route mount.

Vault problem:

- No `Rora Main V2` note.
- No Main App canvas.
- No first-class map of auth, profile, friends, feed, DMs, settings, calls, connectors, subaccount cockpit, or Verse Hub.
- These systems only appear as raw route/database/component facts.

Impact:

The vault underrepresents the user-facing product surface. Someone opening the vault would think Rora is mostly Verse Engine plus Channel Hub, when a large amount of the codebase is Main V2 social/product infrastructure.

### 2. Privilege Portal And Admin Operations

The privilege portal is a major system, not a footnote.

Evidence:

- `backend-logic/moderationArch/privilege/privilegeRouter.js:1` through `backend-logic/moderationArch/privilege/privilegeRouter.js:9` identify the hidden portal API for moderation queue, account management, policy management, and emergency controls.
- `rora-admin-portal/src/App.jsx:63` through `rora-admin-portal/src/App.jsx:86` show screens for dashboard, queue, reports, appeals, users, bug reports, feedback, performance, transparency, audit, accounts, policy, emergency, system, reservations, backer codes, readiness, support services, and settings.

Vault problem:

- No `Privilege Portal` note.
- No `Admin Portal` canvas.
- No map of tiers, privileged sessions, step-up, CSRF, audit log, emergency controls, account management, support services, fulfillment, or system settings.
- The phrase "admin/support surfaces" appears in summaries, but the actual architecture is absent.

Impact:

This misses one of Rora's strongest operational systems. It also hides security-critical architecture that future agents should understand before touching moderation, audit, auth, or ops flows.

### 3. Moderation, Reports, Appeals, And Safety

Rora has a real moderation architecture under `backend-logic/moderationArch/`.

Evidence:

- `moderationArch/` contains appeals, bug reports, feedback, moderation decision services, policy service, read filters, reporting service, subject normalizer, privilege services, and shared audit/contracts.
- The privilege router imports moderation repository, policy service, subject normalizer, bug report service, feedback service, appeal service, and seed asset moderation service at `backend-logic/moderationArch/privilege/privilegeRouter.js:20` through `backend-logic/moderationArch/privilege/privilegeRouter.js:34`.

Vault problem:

- There is only a generic `Support State Visibility` primitive.
- No `Moderation Architecture`, `Reports And Appeals`, `Policy Engine`, `Read Filtering`, `Subject State`, or `Audit Trail` note.
- No canvas showing how moderation connects to user content, seed assets, admin actions, support service catalog, and emergency controls.

Impact:

The safety layer is structurally invisible even though it is central to operating a social platform.

### 4. Rora Support Service Catalog / Control Plane

The support/control plane is more than "support state visibility."

Evidence:

- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:1` through `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:10` say the support catalog is the authoritative catalog consulted by owner control overview, privilege admin portal, and Verse preview payload.
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:61` through `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:78` list platform safety floor, policy enforcement, content delivery, moderation pipeline, abuse review, search index, recommendation engine, telemetry health, media embedding, spec upgrades, scale health support, admin intervention, analytics, monetization ads, federation feed, and identity verification.

Vault problem:

- No `Support Service Catalog` note.
- No `Control Plane` note.
- No canvas linking support services to owner controls, admin portal, Verse preview, governance, and live count services.
- `Support State Visibility` is too narrow and Channel Hub framed.

Impact:

The vault misses a major Rora abstraction: platform services that attach to Verses with owner/admin/Rora authority boundaries.

### 5. Embedding Worker, Media Safety, And ML/Data Pipeline

There is a separate Python worker service.

Evidence:

- `embed-worker/rora_embed_worker.py:1` through `embed-worker/rora_embed_worker.py:7` identify it as an HTTP-triggered processor.
- `embed-worker/rora_embed_worker.py:64` through `embed-worker/rora_embed_worker.py:86` show DB/Supabase config, OpenCLIP model controls, Google Vision safety key, worker id, retry controls, embedding version, and label version.
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:70` explicitly names `media_embedding_pipeline` as a Rora support service.

Vault problem:

- `embed-worker/` appears only as a one-line monorepo entry.
- No `Embedding Worker` note.
- No `Seed Asset Pipeline` note.
- No `Recommendation / Search / Embedding` canvas.
- The database has `verse_embedding_jobs` and `verse_seed_embedding_jobs`, but the vault leaves those as flat table entries.

Impact:

Rora's data/ML system is invisible. That is a major omission because Aesthetic Verse, recommendations, search/indexing, seed assets, and moderation safety all depend on this pipeline.

### 6. Aesthetic Verse / Predefined Verse Product

The vault calls Aesthetic Verse a proof area but does not map it.

Evidence:

- `block-registry.md` lists many Aesthetic blocks: `aestheticDiscovery`, `aestheticFeed`, `aestheticProfile`, `aestheticProfileCanvas`, tablet blocks, tracker overlay, seed asset focus, and more.
- `verse-instances.md` only lists `aesthetics` as a small generated entry.
- The codebase has predefined ownership boundaries under `backend-logic/verseArch/predefined/` and many Aesthetic-specific frontend/runtime files.

Vault problem:

- No `Aesthetic Verse` note.
- No `Predefined Verse Architecture` note.
- No canvas showing Aesthetic Verse as the proven existing product area.
- No map of Aesthetic feeds, boards, tracker, seed assets, profile surfaces, and tablet surfaces.

Impact:

The vault overstates future recipe strategy and understates the existing proven product surface.

### 7. Self-Verse Boundary Model

The vault has ontology definitions for Self-Verse, but not the actual implementation boundary model.

Evidence:

- `backend-logic/verseArch/selfVerse/OWNERSHIP.md:1` through `backend-logic/verseArch/selfVerse/OWNERSHIP.md:16` define self-verse-only ownership and constraints.
- `backend-logic/verseArch/shared/OWNERSHIP.md:1` through `backend-logic/verseArch/shared/OWNERSHIP.md:16` define shared core ownership and boundary-aware rules.
- `backend-logic/verseArch/shared/OWNERSHIP.md:23` through `backend-logic/verseArch/shared/OWNERSHIP.md:35` explain what belongs in shared core and what does not.

Vault problem:

- No canvas for `Predefined vs Self-Verse vs Shared Core`.
- No note for `Ownership Boundaries`.
- No map of `predefined/`, `selfVerse/`, `shared/`, `templateCompiler/`, `controlPlane/`, and `verseModel/verseService`.

Impact:

Future agents could misunderstand where changes belong. That is exactly the kind of context loss the vault was supposed to reduce.

### 8. Share, Landing, Waitlist, Fulfillment, And Launch Ops

The repo has launch/growth/ops surfaces:

- `shareArch/` for public share landing and metadata.
- `rora-landing/` and `rora-waitlist/`.
- waitlist and system settings routes.
- username reservations, backer codes, backer badge, email sender mode, signup mode, and waitlist URL controls.

Vault problem:

- These are buried in monorepo/route/database notes.
- No Launch/Ops canvas.
- No notes connecting landing -> waitlist -> signup mode -> username reservations -> backer fulfillment -> admin portal controls.

Impact:

The vault misses the operational path from product to launch and user intake.

## Mechanical Layer Problems

### 1. `component-map.md` Is Not A True Component Map

Evidence:

- It starts with `blockPayload.js`, then spends early entries on `_postponed_avatar3d` files.
- It does not include `rora-admin-portal` components.
- It does not include backend services/controllers.
- Most entries say `Used in: not auto-derived`.

Impact:

It is a frontend block file list, not a system component map.

Fix:

Split into:

- `frontend-component-map.md`
- `admin-portal-component-map.md`
- `backend-service-map.md`
- `worker-map.md`

### 2. `route-map.md` Is Useful But Loses System Shape

The route map extracts many routes, but it flattens them. A route like `/accounts` from the hidden privilege portal and `/accounts` from another router are not visually separated by mounted domain. The note should group routes by mount:

- `/rora/main`
- `/verses`
- `/rora/main/moderation`
- `/p/:portalToken`
- `/api/share`
- `/waitlist`
- `/s`

Without mount grouping, the route map is hard to use as architecture.

### 3. `database-schema.md` Is Accurate But Too Flat

The live schema is valuable, but it should be grouped by domain:

- Identity/auth/session
- Main feed/content/social
- Messaging/DM/calls
- Verse engine/self-verse
- Channel Hub/chat rooms/channels
- Moderation/reports/appeals
- Privilege portal/audit/emergency/system settings
- Embedding/seed assets/recommendations
- Waitlist/backer/fulfillment

Right now it is alphabetic table truth, not architecture truth.

### 4. `recipe-state.md` Is Too Narrow

It only lists `channel_hub`. That is true for current serious recipe extraction, but as a Rora map it should also distinguish:

- predefined Aesthetic Verse as a proven product surface
- scaffolded renderer families like anime/tech/car where relevant
- future recipe library placeholders, clearly marked as future/stub
- `channel_hub` as active recipe, not root system

## Canvas Problems

### Current Canvas Set

There are only two canvases:

- `Rora.canvas`
- `Life Strategy.canvas`

That is not enough for Rora's actual system surface.

### `Rora.canvas` Problem

It is not a full platform map. It is:

`Rora Command Center -> Channel Hub -> modes/variants/primitives -> risks`

It has a generated-layer sidebar, but generated notes are reference files, not system maps. A user cannot visually see the privilege portal, moderation architecture, Main V2 social surface, embed worker, Aesthetic Verse, or support/control plane.

### Canvas Plan That Would Actually Capture Rora

Add these canvases:

1. `Platform Overview.canvas`
   - Rora Platform at center.
   - Major systems: Main V2, Verse Engine, Self-Verse, Recipe Library, Aesthetic Verse, Safety/Moderation, Privilege Portal, Data/ML Pipeline, Launch/Ops, Storage/Database, Frontend Apps.
   - Channel Hub appears under Recipe Library as active recipe.

2. `Verse Engine.canvas`
   - Runtime renderer, block registry, layouts/regions, intents, compiler, manifest, template compiler, behavior contract, diversity catalog, control plane, support attachment.

3. `Self-Verse Boundary.canvas`
   - Predefined verses vs self-verses vs shared core.
   - `predefined/`, `selfVerse/`, `shared/`, `templateCompiler/`, `controlPlane/`, `verseModel`, `verseService`.
   - Shows where boundary-sensitive changes belong.

4. `Main App.canvas`
   - Auth/onboarding, profiles, subaccounts/cockpit, feed/content, friends/social, DMs, settings, calls, connectors, Verse Hub, recommendations.

5. `Safety And Privilege Portal.canvas`
   - Moderation subject state, reports, appeals, bug reports, feedback, policy, read filter, privileged accounts/sessions, audit, emergency controls, support services, system settings.

6. `Data And ML Pipeline.canvas`
   - embed-worker, OpenCLIP, Google Vision safety, embedding jobs, seed assets, promotion service, recommendation service, search/indexing, support catalog media embedding service.

7. `Recipe Library.canvas`
   - Recipe system root.
   - Channel Hub active.
   - Aesthetic/predefined proof area separate from recipe library.
   - Future recipes as stubs, clearly lower confidence.

8. `Launch And Ops.canvas`
   - landing, waitlist, signup mode, waitlist URL, username reservations, backer codes, backer badge, email sender mode, share landing, system controls.

9. `Database Domain Map.canvas`
   - Live DB tables grouped by domain instead of alphabetical.

`Rora.canvas` should become an index canvas pointing to these, not a giant Channel Hub tree.

## Recommended Note Additions

Create first-class notes for:

- `Rora Platform Overview`
- `Main V2 Architecture`
- `Verse Engine Runtime`
- `Template Compiler And Manifest`
- `Self-Verse Boundary Model`
- `Predefined Verse Architecture`
- `Aesthetic Verse`
- `Privilege Portal`
- `Moderation Architecture`
- `Reports Appeals And Feedback`
- `Support Service Catalog`
- `Control Plane`
- `Embedding Worker`
- `Seed Asset Pipeline`
- `Recommendation And Search`
- `Share Architecture`
- `Landing Waitlist And Signup Controls`
- `Backer Fulfillment`
- `System Settings`
- `Database Domain Map`
- `Frontend Apps Map`

These notes should not invent strategy. They should be mechanical/editorial hybrid notes grounded in repo evidence and marked clearly as audit-derived.

## Better Connection Model

The current connection model mostly links Channel Hub to primitives. The vault needs connections like:

- `Main V2 Identity` -> creates/owns -> `User Profiles`, `Sessions`, `Subaccounts`
- `Subaccounts` -> bridge -> `Verse Memberships` and `Verse Runtime Context`
- `Verse Engine` -> uses -> `Block Registry`, `Layouts`, `Intents`, `Compiler`, `Manifest`
- `Self-Verse` -> depends on -> `Template Compiler`, `Control Plane`, `Support Service Catalog`
- `Aesthetic Verse` -> uses -> `Seed Asset Pipeline`, `Embedding Worker`, `Recommendation/Search`
- `Feed/Content` -> passes through -> `Moderation Hooks`, `Read Filters`, `Subject State`
- `Privilege Portal` -> controls -> `Policy`, `Emergency State`, `Accounts`, `Support Services`, `System Settings`
- `Support Service Catalog` -> visible in -> `Owner Control Room`, `Verse Preview`, `Admin Portal`
- `Landing/Waitlist` -> controlled by -> `System Settings` -> surfaced in -> `Privilege Portal`
- `Backer Fulfillment` -> uses -> `Backer Codes`, `Username Reservations`, `Email Sender Mode`

Those are manifold connections. They represent actual implementation boundaries and authority flow.

## What Was Left Out Because Of The Bootstrap Brief

The first vault was constrained to the notes in `docs/parkingLot.md`. That brief explicitly supplied detailed editorial content for Channel Hub and life strategy. It did not supply equally detailed editorial content for Main V2, privilege portal, moderation, support/control plane, embedding worker, Aesthetic Verse, waitlist, landing, share architecture, backer fulfillment, or database domain grouping.

So the omission is not just an execution miss. The source brief was incomplete for the goal "show Rora in its entirety."

## Final Assessment

The current vault is not useless. It is useful for the immediate Channel Hub v3A moment.

But it is not a faithful Rora systems vault yet. It over-centers one active recipe, underrepresents the actual platform, and hides several large systems in generated notes instead of showing them as first-class architecture.

If the founder opens this vault to understand "what is Rora?", they will get a skewed answer:

> Rora is Channel Hub plus primitives, with some generated code references.

The better answer should be:

> Rora is a social platform and Verse creation system made of Main V2 social infrastructure, Verse Engine/runtime/compiler, Self-Verse generation, predefined Aesthetic proof surfaces, safety/moderation/admin operations, support/control plane, data/ML pipelines, launch/ops systems, and a growing recipe library. Channel Hub is the current active recipe inside that larger system.

## Recommended Next Step

Do a second vault pass focused only on coverage correction:

1. Leave the existing Channel Hub notes mostly intact.
2. Demote Channel Hub visually into `Recipe Library.canvas`.
3. Add the missing system notes and canvases above.
4. Regenerate mechanical notes into domain-grouped maps.
5. Keep `Rora.canvas` as a high-level index of systems, not the Channel Hub implementation board.

