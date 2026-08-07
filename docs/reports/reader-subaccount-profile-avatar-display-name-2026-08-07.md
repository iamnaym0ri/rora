# Reader subaccount avatar and display-name implementation report

Date: 2026-08-07  
Status: **FIXED — locally verified; not deployed**

## Outcome

Reader members can now add, replace, and remove the profile picture on their own Reader profile. Reader owners have the same picture controls plus display-name editing in **Edit curator profile**. These writes remain bound to the authenticated Verse subaccount, so the inherited main-account snapshot can diverge independently in each recipe.

The owner mast now mutes its redundant **Profile** control: the owner's Reader subaccount is already represented and edited as the curator. Ordinary members retain the active **Profile** control and self-subaccount editor.

Inherited main-account pictures now render on first use in both Reader and the Channel Hub People surface. New picture writes use Resource Core descriptors rather than persisting new URL strings.

No database schema, migration, Config Core value, Design Studio contract, or recipe presentation state changed.

## Audit result and root cause

The inheritance path was not broken. A read-only production audit found:

- Reader: 3 active instances; 3/3 relevant main profiles and 3/3 owner subaccounts had a picture and display name.
- Channel Hub: 6 active instances; 6/6 relevant main profiles and 6/6 subaccounts had a picture and display name.
- Every audited inherited picture was a historical URL string hosted on the configured Supabase project, not a Resource Core descriptor.

The visible failure was caused by recipe projections:

1. Reader's `safeAvatar` accepted only object descriptors and returned `null` for every inherited string.
2. Reader's browser adapter accepted only `/verses/...` rendition paths, so it would still reject a safe inherited absolute URL even if the backend projected it.
3. Channel Hub's individual profile already supported historical strings, but the People roster deliberately emitted only Resource-backed descriptors and therefore rendered inherited pictures as initials.
4. Reader's existing `avatar: null` branch used the shared deep-merge writer. That writer treats JSON `null` as "keep the current value", so picture removal was a dormant no-op.

This is an **audit mismatch** with the initial symptom: subaccounts were correctly seeded; recipe read compatibility hid the seeded value.

## Fixed

### Reader read compatibility

- Historical string pictures pass the existing account URL policy before projection.
- The browser repeats protocol, credential, protocol-relative, whitespace, and length checks before assigning an image source.
- Resource-backed pictures continue through the authenticated `avatar.sq` rendition gate.

### Reader profile editing

- Added authenticated, rate-limited Reader profile media upload and discard routes.
- Reused the existing member-owned Resource Core profile intake rather than adding direct storage writes.
- Added picture preview, add/replace, remove, upload-pending, cancel cleanup, and save behavior to:
  - the authenticated member's own Reader profile editor;
  - the owner-only curator profile editor.
- Added curator display-name editing with the existing 80-character bound.
- Kept archive identity separate: curator display name and picture modify profile content only, never the Verse name, archive display name, Config Core, or Design Studio state.
- Kept write targeting server-derived:
  - member writes use `context.actorSubaccount.id`;
  - curator writes require the exact Verse owner and use that owner's Verse subaccount;
  - neither route accepts a target user or subaccount from the browser.
- Split the mast capability by role:
  - owner: `canEditOwnProfile: false`, muted/non-focusable Profile control, curator editor remains active;
  - ordinary member: `canEditOwnProfile: true`, active Profile control and complete self-subaccount editor.

### Resource lifecycle and removal

- Explicit removal now stores the legacy document's canonical empty value rather than a swallowed JSON `null`.
- Accepted managed pictures are marked bound to the authenticated subaccount.
- A replaced managed picture is archived and marked replaced.
- Uploads abandoned by cancel/replacement are discarded on a best-effort basis.
- Resource validation still requires an active, clean, same-Verse image created by the same authenticated user and subaccount.

### Channel Hub inherited picture display

- The People projection now supports two strict avatar variants:
  - managed Resource descriptor + authenticated rendition path;
  - historical one-way `mediaRef` + safe HTTPS/account-relative source.
- Backend schema, frontend parser, final presentation adapter, and avatar failure key all recognize the historical variant.
- Unsafe schemes, protocol-relative values, credentials, malformed descriptors, unexpected fields, and insecure absolute HTTP sources still fail closed.

## Partially fixed

None for the requested active Reader and Channel Hub data. The audited inherited values are HTTPS and now map to visible descriptors.

## Deferred by design

- Historical URL strings were not rewritten or bulk-imported into Resource Core. They remain a read-only compatibility lane until a member replaces the picture; the next write is a managed descriptor.
- Insecure historical absolute `http://` pictures remain initials in the Channel Hub bulk People surface. This is an intentional transport-safety boundary, not an unimplemented active-data case.
- No production deployment or authenticated production-browser mutation was performed in this task.

## Verification

All executed checks passed:

1. `node backend-logic/tests/readerParticipationContract.mjs` — **14/14 passed**.
2. `node --test backend-logic/tests/channelHubContextContracts.mjs` with non-secret test Supabase placeholders — **10/10 passed**.
3. `node --test rora-frontend/src/blocks/features/channel-hub/runtime/context/__tests__/contextSystems.contract.mjs` — **10/10 passed**.
4. `node rora-frontend/src/blocks/features/channel-hub/switchboard/__tests__/contextPresentationAdapter.contract.mjs` — **21/21 passed**.
5. `node backend-logic/tests/verseResourcesContract.mjs` with non-secret test Supabase placeholders — **128/128 passed**, including new bind/replace lifecycle coverage.
6. Targeted ESLint over all changed Reader and Channel Hub frontend runtime files — **passed with zero findings**.
7. `npm run build` in `rora-frontend` — **passed**. Vite retained the repository's existing non-blocking large-chunk advisory.
8. `npx playwright test tests/visual/reader-participation.spec.ts` — **4/4 passed**, including member subaccount editing, inherited picture display, real file selection/upload/save, and the muted owner Profile control.
9. `npx playwright test tests/visual/reader-final-polish.spec.ts --grep "owner can open the curator editor"` — **1/1 passed**.
10. `npx playwright test tests/visual/reader-final-polish.spec.ts --grep "whole mast is keyboard reachable"` — **1/1 passed**; the disabled owner Profile control is skipped while the remaining mast order is preserved.
11. `node --check` on changed backend and non-JSX runtime modules plus `git diff --check` — **passed**.

## Data and deployment notes

- The production database audit was read-only.
- No live row, storage object, function, schema, or migration was changed.
- No commit, push, release, or deployment was performed.
