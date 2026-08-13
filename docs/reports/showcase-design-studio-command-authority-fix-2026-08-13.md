# Showcase Design Studio Command Authority Fix

**Date:** 2026-08-13  
**Scope:** `gallery_showcase.showcase_wall` v1 Design Studio Command Panel access

## Outcome

### Fixed

- Registered the exact frozen Showcase binding in the frontend Design Studio
  authority registry.
- Bound, eligible Showcase owner descriptors can now produce exactly one
  `design:studio` command in the Command Panel Design section.
- The same exact descriptor now passes the runtime launch guard.
- Malformed or hash-mismatched Showcase descriptors continue to fail closed.

### Partially fixed

- None.

### Deferred

- Deployment of the frontend build remains an external release action.
- Fleet binding or default-binding policy remains outside this fix.

### Audit mismatch

- The prior Showcase integration registered the contract in the backend
  production registry and added browser Studio catalogs/previews, but omitted
  the exact binding from the frontend command/launch authority registry.
- Existing command regression coverage exercised Channel Hub only, so it did
  not detect that an otherwise valid Showcase server descriptor was rejected
  by the browser.

## Production diagnosis

A read-only inspection of active Showcase Verse 195 confirmed:

- active `gallery_showcase.showcase_wall` v1 recipe instance;
- exact testing-state binding at
  `sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936`;
- backend registry recognition and owner command eligibility;
- successful backend descriptor issuance;
- rejection of that descriptor by the pre-fix frontend validator.

No production data was mutated during diagnosis or implementation.

## Files changed

- `rora-frontend/src/main/utils/channelHubDesignAuthority.js`
- `rora-frontend/src/commands/__tests__/designStudioCommand.contract.mjs`
- `docs/reports/showcase-design-studio-command-authority-fix-2026-08-13.md`

## Verification

| Command | Result |
|---|---:|
| `node src/commands/__tests__/designStudioCommand.contract.mjs` | **8/8 passed** |
| `npm run build` | **passed**, 2,364 modules transformed |
| `node tests/showcaseDesignStudioContract.mjs` | **11/11 passed** |
| `node tests/showcaseDesignStudioIngestion.mjs` | **8/8 passed** |

The production build retained the repository's existing large-chunk advisory;
it produced no build error. The focused command test proves the previously
failing path: the exact Showcase server binding now produces one Design command
and passes runtime launch authorization, while an altered hash produces none.
