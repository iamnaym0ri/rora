---
source: hybrid
type: primitive
status: scaffolded
related:
  - [[Global Primitives Overview]]
  - [[Channel Hub Overview]]
---

# Design Primitive

## Definition

A global primitive is a reusable product/system capability shared across recipes regardless of archetype or mode. **Design Primitive** is tracked here as a platform-level primitive, not as a private Channel Hub feature.

## Why It Exists

It keeps generated Verses coherent by centralizing a cross-cutting capability instead of letting each recipe invent an incompatible local version.

## When It Becomes Global

A primitive becomes global when it is used by three or more recipes, or when it is platform-cross-cutting enough that all recipes must integrate with it safely.

## Used By

- [[Channel Hub Overview]]
- Future recipes where the same capability appears

## Recipe Binding Contract

A recipe declares that it uses the primitive, constrains the allowed configuration, and receives runtime data/tokens through the compiler and Verse runtime. The primitive remains reusable and should not become a one-off recipe hack.

## Data/config Layer

- builder_config
- manifest / compiled_payload
- live database rows where applicable
- owner/admin settings where applicable

## Runtime Behavior

Runtime behavior is supplied by backend services, compiled manifest data, route state, and frontend blocks.

## UI/control Surface

The UI/control surface may be a block, owner panel, action sheet, settings page, admin portal surface, or generated Verse shell affordance.

## Permissions

Permissions must be explicit. Owner, admin, steward, moderator, member, guest, and platform authority should not be collapsed.

## Current Repo Implementation State

Status: **scaffolded**.

## Design Primitive Data Flow

Owner edits design settings → `builder_config.designProfile` → compiler validates against recipe-safe controls → manifest emits `runtime.themeTokens` and layout tokens → blocks consume tokens → Verse renders with custom identity.

## Control Vocabulary

- palette
- accent color
- background image
- banner image
- typography family/style bucket
- density
- surface style
- border radius
- blur/glass intensity
- navigation skin
- room rail style
- channel row style
- member card style
- profile card style
- button style
- glyph/icon style
- empty state style
- media/card treatment
- motion intensity

## Current Repo State

The repo has theme token emission and Channel Hub CSS token consumption, but a full owner-facing `allowedDesignControls` validation and edit flow is scaffolded rather than complete.


## Channel Hub Usage

Channel Hub needs recipe-safe design controls, theme tokens, and owner-editable identity without turning design into per-recipe CSS hacks.

## Future Recipe Reuse

Future recipes should consume this primitive through recipe-safe contracts rather than duplicating Channel Hub-specific logic.

## Acceptance Criteria

- Concept, data/config model, runtime behavior, UI surface, permissions, and recipe binding are all documented.
- Repo implementation surfaces are linked.
- Future work is marked honestly as partial/scaffolded/planned/future.

## Preserved v2 Content

> This note has moved to [[Design Primitive]].

New path: `04 Global Primitives/Design Primitive.md`.


## Repo Evidence

- `backend-logic/verseArch/templateCompiler/compiler.cjs` — Compiler emits manifest/runtime data used by primitives.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Recipe/archetype catalog and Channel Hub starter data.
- `rora-frontend/src/verseContext.js` — Frontend runtime context consumed by blocks.
- `rora-frontend/src/blocks/features` — Block implementations for UI/control surfaces.

## Verification Status

status: scaffolded
notes:
- Design Primitive needs end-to-end product acceptance beyond static repo evidence where marked partial or scaffolded.

## Connection Map

### Parent
- [[Global Primitives Overview]]

### Children
- none

### Depends On
- [[Template Compiler And Manifest]]
- [[Verse Engine Runtime]]

### Used By
- [[Channel Hub Overview]]
- [[Recipe Library Overview]]

### Grounded By
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `rora-frontend/src/verseContext.js`
- `rora-frontend/src/blocks/features`

### Unlocks
- Reusable recipe capability instead of one-off recipe code.

### Risks / Gaps
- Primitive may be overfit to Channel Hub if future recipe bindings are not enforced.
