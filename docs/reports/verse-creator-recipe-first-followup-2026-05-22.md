# Verse Creator Recipe-First Follow-up

Date: 2026-05-22

## Finding

The previous handoff was mostly executed on the backend compiler/catalog path, but the creator UI was still legacy-first:

- Stage 3 still showed `Layout preset`, `One region`, `Three region`, feed family, feed posture, and navbar posture before recipe/variant selection.
- The Channel Hub variant selector existed, but it was buried later in the flow and only appeared after the live catalog loaded.
- The right-side preview still described the build as `one region` / `three region` instead of recipe, variant, mode, starter, rooms, channels, and suggestions.
- Variant cards had labels and a few metadata hints, but not clear user-facing use cases, owner/member loops, or examples.

## Fix Applied

Updated [VerseCreatorFlow.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/VerseCreatorFlow.jsx:1) so archetypes with recipes, especially `chat_community`, are now recipe-first:

- Stage 3 switches to `Choose the recipe and variant`.
- Chat Community no longer starts with generic layout/feed/navbar controls.
- Channel Hub variant cards now explain use case, best fit, example build, suggested channels, owner loop, and member loop.
- Starter selection explains rooms/channels and launch structure.
- The side preview now shows recipe, variant, mode, starter, generated room/channel counts, suggestions, and examples for recipe-backed builds.
- Legacy structure controls remain only for archetypes without recipes.
- When the builder catalog loads after an archetype selection, the default recipe/variant/mode/starter is auto-selected.

## Verification

Commands run:

```bash
node backend-logic/tests/channelHubVariantValidation.mjs
node backend-logic/tests/channelHubPhase3Contracts.mjs
node backend-logic/tests/channelHubAccountManifest.mjs
npm run build
```

Results:

- `channelHubVariantValidation`: 56/56 passed.
- `channelHubPhase3Contracts`: 51/51 passed.
- `channelHubAccountManifest`: 10/10 passed.
- `rora-frontend` production build passed.

## Remaining Work

- Browser-test the modal in the running local app and add a Playwright screenshot/assertion for Chat Community creation.
- Consider moving the variant use-case copy into the backend builder catalog so future recipes can ship copy from the same source as modes/variants/starters.
