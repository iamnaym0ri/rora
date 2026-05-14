---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Overview]]
  - [[Large Room Network]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Creator Fan Hub Variant]]
---

# Verse Design Profile

## Definition

The reusable customization primitive that lets a Verse owner configure the look and feel of a Verse within recipe-safe boundaries.

It is not a CSS file. It is not a theme picker. It is a platform-level design configuration model.

## Controls

- palette
- accent
- background image
- banner image
- typography style
- density
- layout skin
- navigation style
- room rail style
- channel row style
- surface hierarchy
- glyph style
- profile card style
- media treatment

## Data Flow

owner control panel → builder_config.designProfile → recipe.allowedDesignControls validation → compiler → manifest.runtime.themeTokens / layoutTokens / mediaTokens → blocks consume tokens

## Why It Matters

Every recipe will need customization, but every recipe should not invent customization from scratch. Design Profile lets Rora support customization without breaking product coherence.

## Channel Hub Dependency

- Large mode: design keeps a large network coherent
- Medium mode: design expresses club identity
- Small mode: design is especially important because the Verse may be intimate and identity-heavy

## Future Reuse

- forum recipes
- collection/gallery recipes
- creator hub recipes
- project/workgroup recipes
- aesthetic/community spaces

## Product-Complete Checks

- owner can edit allowed design controls
- invalid controls are rejected
- compiled payload receives tokens
- blocks consume tokens safely
- design changes do not break layout
- each mode has sensible defaults

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]

### Depends On
- [[Recipe Blueprint]]
- [[Mode System]]

### Grounded By
- [[component-map]]
- [[recipe-state]]

### Unlocks
- safe design personalization
- stronger product differentiation
