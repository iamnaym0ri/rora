# Showcase Design Studio Default-Binding Activation

**Date:** 2026-08-13  
**Recipe:** `gallery_showcase.showcase_wall` v1  
**Contract:** `sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936`

## Outcome

### Fixed

- Added the exact frozen Showcase v1 contract to the server-owned Design
  Studio default-binding policy.
- Future active, non-predefined, non-synthetic Showcase recipe instances now
  receive `runtime_flags.designStudio` in the same transaction as recipe
  instance creation.
- The shared policy also covers canonical recipe migration into Showcase.
- New bindings intentionally start in lifecycle state `testing`.
- Unsupported versions, predefined instances, synthetic instances, and
  inactive instances remain unbound.

### Partially fixed

- The only eligible production Showcase, Verse 195, was already bound in
  `testing`; no fleet bind mutation was needed.

### Deferred

- Sealing Verse 195 remains deferred until live-owner certification and a
  configured `DESIGN_STUDIO_OPERATOR_ID` provide truthful audit metadata.
- Automatic sealing at recipe-instance birth was not introduced. Sealing is a
  post-certification lifecycle transition, not a creation default.

### Audit mismatch

- The frozen Showcase contract was production-registered, but the default
  binding policy previously covered only Channel Hub and Reader. Registration
  alone does not stamp a recipe instance.

## Implementation

- `backend-logic/verseArch/designStudio/designStudioDefaultBindingPolicy.js`
  now requires and materializes the exact Showcase default.
- Policy tests certify the binding bytes and fail-closed exclusions.
- The disposable PostgreSQL creation proof verifies atomic persistence through
  `create_verse_with_recipe_instance` and confirms lifecycle state `testing`.

## Production impact

No production row or SQL function was changed by this source edit. The existing
creation RPC already accepts server-derived runtime flags; deploying the backend
activates the policy for future creation and canonical recipe migrations.

## Verification

| Command | Result |
|---|---:|
| `node tests/designStudioDefaultBindingPolicy.mjs` | **7/7 passed** |
| `node tests/designStudioDefaultBindingCreationPgProof.mjs` | **8/8 passed** |
| `node tests/showcaseDesignStudioContract.mjs` | **11/11 passed** |
| `node tests/showcaseDesignStudioIngestion.mjs` | **8/8 passed** |

The PostgreSQL proof used a disposable local cluster and confirmed atomic
Showcase binding persistence, rollback on malformed runtime flags, and no
duplicate binding on a replayed creation request.
