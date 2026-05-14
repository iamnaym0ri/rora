---
source: editorial
type: ontology
status: active
related:
  - [[Verse Design Profile]]
  - [[Rora System Hierarchy]]
  - [[Recipe Blueprint]]
  - [[Mode System]]
  - [[Rora Command Center]]
---

# Rora Ontology

This note defines Rora's core concepts and how they relate. It is the semantic dictionary for the rest of the vault.

## Rora

Rora is the platform that owns the shared infrastructure: accounts, hosting, authentication, database, media storage, moderation/support, admin portal, Verse creation system, recipe library, shared runtime/renderer, cross-Verse account structure.

Rora's relationship to a Verse: Rora maintains infrastructure and safety systems. The Verse owner controls the social domain within the bounds Rora allows.

## Verse

A Verse is a generated social domain. It has an owner, members, recipe, compiled payload, layout, regions, blocks, behaviors, identity model, support attachment, design profile, governance/permission model, activity model.

A Verse is the user-facing unit of ownership.

Examples: Aesthetic Verse, Channel Hub / Room Network Verse, future generated Verses from other recipes.

## Verse Engine

The Verse Engine is the runtime + compiler architecture that makes Verses possible. It includes payload-driven rendering, block registry, layout system, region rendering, regionOverride, overlayOverride, intent-based navigation, compiler/manifest system, support attachment, behavior catalog, recipe compilation, payload versioning, instance rows.

## Self-Verse

Self-Verse is the product path where users create their own Verse. It is not merely "create a server." It is "generate a social domain from a recipe and configuration."

Self-Verse uses: recipe selection, mode/variant selection, builder_config, owner choices, allowed controls, compiler, manifest, compiled_payload, support attachment, identity/profile schema, design profile, setup checklist, owner/admin controls.

Current state: architecture is significantly advanced but generated UX still needs polish and coherence.

## Archetype

An archetype is a broad category of social product. Example: chat_community. Future archetypes might include forum_discussion, collection_gallery, creator_hub, marketplace/community hybrid, project/workgroup, learning/community, event/community.

An archetype contains recipes.

## Recipe

A recipe is a reusable blueprint for a kind of Verse. A recipe defines core promise, layout model, social object model, default blocks, allowed modes, allowed variants, allowed design controls, permission model defaults, identity/profile schema defaults, support systems, setup tasks, suggested starter objects, owner controls, QA gates.

Current serious recipe: channel_hub under archetype chat_community.

A recipe is not a UI skin. A recipe is a product behavior pattern.

## Mode

A mode is an operational scale/version inside a recipe. For Channel Hub: Large Room Network, Medium Managed Club, Small One Room World.

A mode answers: How big is this Verse supposed to be? Who can create spaces? How many rooms/channels are expected? How much owner oversight is needed? How complex should navigation be? How strong should onboarding be? How visible should activity monitoring be? How much control should members have?

A mode is not a visual theme. It is an operating model.

## Variant

A variant is a use-case flavor inside a mode. Variants preconfigure modes for specific use cases. Variants are not random themes.

Channel Hub variants include Public Community Variant, Private Club Variant, Creator Fan Hub Variant, Friend Group Variant, Study Project Group Variant.

## Skin / Design Profile

The visual identity and customization layer. See [[Verse Design Profile]].

## Primitive

A primitive is a reusable capability used across recipes. Primitives are platform-level systems, not recipe-specific code.

Primitive layers:
1. Concept layer: what problem it solves
2. Data layer: what it stores
3. Runtime layer: how it behaves
4. UI layer: what users see
5. Control layer: who can configure it
6. Recipe binding layer: how recipes opt into it
7. QA layer: how to prove it works

Example: Action Sheets is a primitive because many recipes need create/edit/invite/settings sheets. Verse Design Profile is a primitive because every recipe needs safe customization. Visibility Model is a primitive because many social objects need public/private/request/hidden/archive states.

## Block

A block is a runtime/frontend unit rendered by the Verse renderer. A block can represent a rail, list, feed, chat, composer, profile card, setup drawer, member list, suggested object list, support panel, empty state, overlay.

Blocks belong to layouts, regions, recipes, primitives.

Blocks are implementation artifacts. Primitives are reusable conceptual/product capabilities. A primitive may use several blocks.

## Region

A region is a layout slot in a Verse screen. Examples: topbar, left rail, center, right rail, overlay, drawer.

Regions matter because Rora is payload-driven: recipe/compiler chooses which blocks land in which regions.

## Intent

An intent is a frontend action signal emitted by a block and handled by VerseNav/navigation/runtime logic. Examples: SELECT_CHANNEL, OPEN_POST_MODAL, CLOSE_OVERLAY, SET_FEED_SEED, FOCUS_AESTHETIC, OPEN_DMS, CREATE_ROOM (future), OPEN_INVITE_SHEET (future), OPEN_CHANNEL_SETTINGS (future).

Intents connect UI actions to navigation, overlays, state updates, and backend-triggering flows.

## Behavior

A behavior is a rule/pattern in the generated Verse. Examples: members can create rooms; only stewards can create channels; public rooms are discoverable; invite-only rooms require invite flow; owner can archive a room; slow mode limits posting frequency; read receipts update unread markers; setup tasks complete when required actions occur; support state appears for owner/admin; role-aware empty state changes based on user role.

Behaviors should be recipe-configurable but powered by primitives.

## Support System

Support systems are Rora's moderation/help/admin layers attached to Verses. May include moderation state, reports/appeals, support queue, owner-visible support status, admin portal connection, platform-level intervention, safety enforcement.

Rora maintains the infrastructure and safety boundary, but the Verse owner runs the domain within allowed boundaries.

## Connection Map

### Children
- [[Rora System Hierarchy]]
- [[Recipe Blueprint]]
- [[Mode System]]

### Used By
- [[Rora Command Center]]
- [[Rora Current State]]
- [[Channel Hub Overview]]
- (every editorial note that uses these terms)
