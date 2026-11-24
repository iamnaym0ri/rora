# Admin portal: Takedown requests and Held text back in the sidebar (#2797): server report

Server agent, rora-Server, 24 Nov 2026. Source code only, on `server/refine`. Nothing is deployed yet: the fix ships
with the next API deploy (the 2 Dec arming release, or sooner if one is needed). The portal is served by the API from
the committed `backend-logic/priv-portal-dist`.

## Fixed

| Item | Evidence |
|---|---|
| **1. Both destinations moved to "Today"**, right after Review Queue and Reports | `rora-admin-portal/src/portal/destinations.js:88-108`: `workspace: "today"` (was `"moderation"`, which `WORKSPACES` never had). Order in Today: Dashboard, Review Queue, Reports, **Takedown requests**, **Held text**, Child safety, Cloudflare CSAM notice, Appeals, Moderator Performance |
| **2. Guard test** | `backend-logic/tests/adminPortalWorkspaces.test.mjs` (node:test, 4 tests). It checks four things: every destination and child names an existing workspace; an operator with every action sees every destination; both sit in Today after Reports; each is still gated by its own action. Against the old `destinations.js` it fails and names `takedown-requests -> moderation` and `held-texts -> moderation` |
| **3. `priv-portal-dist` rebuilt** | `index-O8T5THG8.js` → **`index-mBAIc8jL.js`**; CSS unchanged (`index-CcOtrPp8.css`). A comma-split diff of the two bundles differs only in the two entries' `workspace` field and their position (28 lines) |
| **3. Bound files** | None of the changed files is in `shared/legal/release.json` sourceBindings. `assertLegalArtifactIntegrity({verifySources:true})` PASS |
| **3. Playwright nav check** | New `portal.spec.ts` test "admin sidebar shows Takedown requests and Held text under Today (#2797)": PASS. The mock admin session in `tests/visual/helpers.ts` now holds `view_takedown_requests` and `view_held_texts`, which `privilegePolicyGate.js:84,88` grant at admin level |

Access is unchanged. The workspace is only a label, and each link still needs its own action
(`view_takedown_requests`, `view_held_texts`, both admin).

## Tests

- `node --test tests/adminPortalWorkspaces.test.mjs` (backend-logic): **4/4**.
- `npx playwright test tests/visual/portal.spec.ts -g "navigation|sidebar|Takedown"` (rora-admin-portal): the new
  #2797 test and the desktop-sidebar test **PASS**; 4 others fail. They are pre-existing failures, listed below.
- `node --test tests/privPortalProductionBoundary.test.mjs`: **9/9** (it serves the rebuilt dist).
- `npx vitest run tests/accountDeletionReview.test.mjs`: **18/18** (it uses `visibleNavigation`).
- `node tests/commandPanelFreeze.contract.mjs`: **9813/9813**.
- `assertLegalArtifactIntegrity({verifySources:true})`: **PASS**.

## Pre-existing (not caused by this change; not fixed)

Four older Playwright nav tests fail the same way on the unchanged `destinations.js`. I re-ran the three quick ones
with the HEAD file, and all three failed.

- **Cause:** they predate the sidebar that shows one workspace at a time. They expect links from other workspaces to
  be visible on `/dashboard` without clicking that workspace's tab: Audit Log (Platform), Emergency Controls
  (Administration), and an "Accounts" link that no longer exists ("Staff Accounts" now).
- **Tests:**
  - "mod navigation is limited to operator tooling";
  - "admin navigation includes policy and account management…";
  - "root navigation includes emergency controls";
  - "iPad layout › uses an icon drawer…".
- **Why not fixed:** a fix needs a decision on what each test should now assert. That is outside #2797.

## Deferred

- **Deploy:** this rides the next API deploy. Until then, production still serves `index-O8T5THG8.js`, and the two
  screens are reachable by URL and from Ctrl+K only.
