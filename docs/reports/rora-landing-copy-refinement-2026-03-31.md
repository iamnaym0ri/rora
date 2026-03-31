# Rora Landing Copy Refinement Report

Date: 2026-03-31

## Objective

Refine the explanatory content of the standalone Rora landing page so it speaks more clearly to three audiences at once:

- curious users
- skeptical technical readers
- early investors and operators

The requested constraint was to keep the existing landing-page visual system, motion language, CTA placement, and general structure intact while substantially improving the copy and clarifying what exists today versus the longer-term direction.

## Scope Completed

- Rewrote the hero copy to position Rora as a modular social platform rather than a generic social app.
- Shifted the core framing toward Verses as self-contained social environments.
- Added clearer references to:
  - Rora Main
  - Verse engine
  - adaptive blocks
  - blueprints
  - Verse-specific identities / sub-identities
- Rewrote the "What is Rora" section to explain the Verse model directly and concretely.
- Rewrote the architecture section so the technical structure reads as real platform design rather than marketing abstraction.
- Reframed the "potential" section around why the model matters for communities, creators, and the platform itself.
- Added a dedicated future / direction section to distinguish:
  - what is taking shape now
  - what belongs to the longer-term roadmap
- Updated CTA language from `Go to Rora` to `Enter Rora` for consistency with the new narrative.
- Added explicit product-availability messaging that the current Rora product is intended for larger screens and that a mobile UI is not yet live.

## Implementation Details

### Files changed

- `rora-landing/src/lib/landingContent.js`
- `rora-landing/src/App.jsx`
- `rora-landing/src/components/SiteHeader.jsx`
- `rora-landing/src/index.css`
- `rora-landing/tests/visual/landing.spec.ts`

## Content changes by section

### 1. Hero

The hero now states the central product thesis directly:

- Rora is not one social app
- it is a system for building many
- Verses are the main organizing concept

The supporting paragraph now explains the runtime model:

- Verse engine
- adaptive building blocks
- blueprint-driven behavior

This makes the hero more credible for technical readers while still remaining readable for non-technical visitors.

### 2. Signal strip

The strip was reduced from three broader marketing cards to one tighter model statement:

- one platform
- many social forms
- different identities and interaction systems where needed

This better matches the content brief and keeps the page from diluting the core idea too early.

### 3. What is Rora

This section now explains the actual product model instead of speaking in general terms about identity and discovery.

The three cards now map to:

- Verses
- adaptive architecture
- layered identity

That makes the section closer to a platform explanation and less like a generic social-product value page.

### 4. Architecture

The architecture section now focuses on platform capability rather than visual or experiential language.

It explicitly frames:

- Rora Main as the central platform layer
- the Verse engine as the runtime assembly system
- sub-identities as environment-specific identity support
- blueprint-driven worlds as structure + behavior, not just styling

This is materially stronger for technical readers and investors because it points to extensibility as an architectural property, not just a branding idea.

### 5. Why it matters

The potential section now answers a more strategic question:

- why this architecture changes the ceiling of the platform

The cards now focus on:

- communities
- creators and culture
- the platform itself
- future intelligence as a longer-term direction, not a present-state claim

### 6. Future / direction

This section was added as a small content-driven structure change because the brief required clearer separation between the current foundation and the future platform direction.

It states plainly that:

- the system is taking shape in production today
- the bigger vision is a broader ecosystem of Verse types and tooling
- user-created Verses belong to the longer-term direction

### 7. Product availability clarification

New note copy was added near the direct entry points so users understand the current product boundary before leaving the landing page:

- the current Rora experience is intended for desktop and larger tablet screens
- a mobile UI is not yet live

This was added in both the hero CTA area and the final CTA area so the limitation is visible wherever the user chooses to enter the product.

## Fixed

- Landing copy now clearly communicates the Verse model.
- The page now distinguishes present state from longer-term direction.
- AI is framed as future direction instead of the center of the current pitch.
- CTA language is more consistent and professional.
- The product's larger-screen-only availability is now stated explicitly and professionally.
- Visual structure and motion system were preserved while the content became more precise.
- Visual tests were updated to match the revised copy and are passing.

## Partially Fixed

- The architecture is clearer, but the landing page still compresses a complex platform model into marketing-length sections.
- That is intentional. Going much deeper would require adding new diagrams, longer technical documentation, or linked reference material, which was outside this editing pass.

## Deferred

- No change was made to deployment configuration.
- No change was made to Vercel routing or domains.
- No change was made to the actual `rorasocial.com` product UI to enforce larger-screen access; this pass only clarifies it in landing-page copy.

## Audit Mismatch

- None identified within the scope of the requested content refinement.

## Verification

Executed:

- `npm run build` in `rora-landing/`
- `npm run test:visual` in `rora-landing/`

Result:

- build passed
- visual test suite passed after updating stale selectors to the new CTA and heading copy
