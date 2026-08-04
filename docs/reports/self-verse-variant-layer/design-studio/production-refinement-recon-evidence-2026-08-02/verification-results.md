# Recon verification results

Run 2026-08-02 against revision `9ba86246ee5c6268e1ccfb835d26352107c189ee`.

## Passed

- Frontend Design Studio/Command contracts: **106 passed, 0 failed** across runtime handoff, client, controls, previews, draft store, materialization, preset previews, Command descriptor gate, and Channel Hub authority transition.
- Backend Design Studio/service-boundary checks: **219 passed, 0 failed** across paint, presets, R4 authority/HTTP/Apply, R5 contract/ingestion/runtime/hash/closure, binding lifecycle, registry authority/isolation, production isolation, and four service-boundary parity checks.
- Disposable PostgreSQL: **18 passed, 0 failed** across atomic Apply/CAS/idempotency/role/index proofs and binding-lifecycle migration/role/audit/transition proofs. Both suites launched non-persistent embedded PostgreSQL clusters below `/tmp`, bound only to localhost, shut them down, and never read or wrote Supabase.
- Browser: **66 passed, 0 failed** across `ds-r3-design-studio.spec.ts`, `ds-r4-design-studio-apply.spec.ts`, and `channel-hub-design-studio-authority.spec.ts`.
- Production build: Vite transformed 2,307 modules and built successfully. The literal production Design Studio runtime, control, and preview chunks were emitted.
- Targeted ESLint: **0 errors, 12 warnings**. All warnings are the existing `react-refresh/only-export-components` rule on mixed component/helper exports.
- JSON validation: all four machine-readable ledgers parse successfully with Node.
- Browser matrix scanning: sixteen captures, zero page errors, zero serious/critical axe violations. Moderate landmark findings remain documented; automated green is not treated as an accessibility verdict.

## Commands

```text
node src/designStudio/__tests__/designStudioRuntimeHandoff.contract.mjs
node src/designStudio/__tests__/designControlRegistry.contract.mjs
node src/designStudio/__tests__/designPreviewRegistry.contract.mjs
node src/designStudio/__tests__/designStudioClient.contract.mjs
node src/designStudio/__tests__/designStudioDraftStore.contract.mjs
node src/designStudio/__tests__/designStudioMaterialization.contract.mjs
node src/designStudio/__tests__/switchboardPresetPreview.contract.mjs
node src/commands/__tests__/designStudioCommand.contract.mjs
node src/commands/__tests__/channelHubDesignAuthorityTransition.contract.mjs

node tests/designStudioPaintFoundation.mjs
node tests/designStudioPresetExpansion.mjs
node tests/designStudioR4AuthorityApply.mjs
node tests/designStudioR4HttpContract.mjs
node tests/designStudioR5ChannelHubContract.mjs
node tests/designStudioR5Ingestion.mjs
node tests/designStudioR5RuntimeProjection.mjs
node tests/designStudioR5Closure.mjs
node tests/designStudioBindingLifecycle.mjs
node tests/designStudioRegistryAuthorities.mjs
node tests/designStudioRegistryIsolation.mjs
node scripts/verifyDesignStudioServiceBoundaries.mjs
node tests/designStudioR4PgProof.mjs
node tests/designStudioBindingLifecyclePgProof.mjs

npm run build
npx eslint src/designStudio src/commands/__tests__/designStudioCommand.contract.mjs src/commands/__tests__/channelHubDesignAuthorityTransition.contract.mjs src/main/utils/channelHubDesignAuthority.js
node ../backend-logic/tests/designStudioProductionIsolation.mjs

npx playwright test tests/visual/ds-r3-design-studio.spec.ts tests/visual/ds-r4-design-studio-apply.spec.ts tests/visual/channel-hub-design-studio-authority.spec.ts --reporter=list
```

## Deliberate exclusions

- `ds-r3-design-studio-evidence.spec.ts` was not run because it writes into the accepted historical DS-R3 evidence directory. This recon used a new evidence directory and custom read-only capture scripts instead.
- No production canary endpoint was called. Current source/harness behavior, the owner-supplied symptom, and the existing production-shaped mocked browser seam were sufficient; no owner cookie/session was available or requested.
- No broad repository lint was used as a proxy for the owning surfaces. Targeted lint plus the production build is the smallest realistic scope for this read-only recon.

## Important coverage gap exposed by recon

The green suites do not compare the rollback validator's surface set with dry-run's all-surface semantic validation, and they assert horizontal containment without asserting root height/action reachability or non-zero inspector allocation. The new probes and geometry ledger cover those missing seams and are the evidence for L-001, V-001, and V-002.
