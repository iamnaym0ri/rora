# Phase 3 functional closure — addendum

Addendum to [mobile-construction-phase-03.md](mobile-construction-phase-03.md). Four items,
all four closed in software; the report's one wording error corrected. **Phase 3 is functionally
closed; provider and device verification remain the Phase 8 gate.** Nothing is merged, deployed,
enabled or submitted.

## Provenance

| Item | Value |
| --- | --- |
| Branch / worktree | `track-b/p3-mobile-experience` · `/home/iamnaym0ri/projects/rora-p3-mobile-experience` |
| Phase 3 tip before this pass | `2c45fe582f1c10578ae093cffb92e57a6ac9982f` (the first legal re-record) |
| Closure implementation commit | **`f1d7359d96010ca8587c5ae88f633587bc1ee1a4`** |
| Report-only commit | the commit adding this file (`git log -1 --format=%H -- docs/reports/mobile-construction-phase-03-closure.md`) |
| Legal re-record | the final commit on the branch, bindings only |
| Track A | still merged on `main` at `878d9c4f`; no movement since the report. This pass adds three backend files to the overlap (`mainController.js`, `verseController.js`, `verseService.js`), each an adjacent hunk beside Track A's A2a/A2c mounts |

### Changed paths (this pass, 18: 8 added, 10 modified)

**Added** — `backend-logic/roraArch/contracts/appleReadiness.js`,
`backend-logic/roraArch/contracts/authProviderAvailability.js`,
`backend-logic/verseArch/shared/recipeCompatibilityGate.js`,
`backend-logic/tests/appleReadiness.test.mjs`, `backend-logic/tests/recipeCompatibilityGate.test.mjs`,
`rora-frontend/src/main/contracts/authProviderVisibility.js` (+ `.test.mjs`),
`rora-frontend/src/main/utils/authProviderAvailability.js`.

**Modified** — `backend-logic/roraArch/contracts/installedClient.js`, `roraArch/mainController.js`,
`roraArch/services/authOnboardingService.js`, `verseArch/verseController.js`, `verseArch/verseService.js`,
`backend-logic/tests/installedClient.test.mjs`, `rora-frontend/src/pages/Login.jsx`, `Register.jsx`,
`rora-frontend/src/theme/theme.css`, `rora-frontend/tests/visual/mobile-phase3-experience.spec.ts`;
plus the report, the handoff, the register, the evidence set and `shared/legal/release.json`.

### Context read before changing anything

`AGENTS.md`, the Phase 3 brief and report, the Phase 2 closure addendum, the Phase 4 handoff, the
register, the coordination log; the branch history and dirty state of all four worktrees; the
uncommitted light-theme refinement in the original checkout (`lightRefinements.css`, +80 lines: it
has no rule for any auth, login, signup or gate selector, so nothing here collides with it and
nothing from it was imported); `theme.css`'s authored dark-island list and its generator;
`appleConfig.js`, `appleRevocationService.js` (how it tolerates the missing column), the Apple start
routes and `requireStrategy`, `authOnboardingService.getConnectStatus`; `installedClient.js` on both
sides, `verseRuntimeContext.js`, the enter handler, and every recipe write route in reader, showcase,
channel-hub, design-studio and config-core.

---

## 1. Light-theme authentication — **closed**

**The defect.** The auth shell and the gate overlays paint their own dark canvas (the galaxy, a black
card) but inherited the light theme's dark ink, so at the Phase 2 base a light-theme login was dark
text on black (`base-phase2-login-390-light.png`).

**The smallest change.** `theme.css` already keeps a list of surfaces that stay dark under the light
theme (media, heroes, overlays); `.auth-shell` and `.legal-gate-overlay` are now on it. The ladder
was regenerated with the existing `theme:ladder` script, which copies the authored selector. No
auth stylesheet, component or copy changed; no branding moved. The account-state screens, the legal
consent gate, birthday completion and deletion recovery share those two roots.

**Checked.** `test:theme-contrast` passes (32 pairings). The browser spec now asserts the login
heading and field labels, and the account-state title, have light ink in the light theme
(luminance > 0.6; the base measured `rgba(11,15,25,.89)`), and captures
`login-390-light-125pct.png` and `account-banned-390-light.png`. Dark rendering is unchanged by
construction (the list only applies under `[data-rora-theme="light"]`). `test:theme-dark-parity`
reports one divergence in `main.css` (a lifecycle-modal rule) — **identical on the Phase 2 base**,
predating this branch; inherited, not fixed.

## 2. Apple availability — **closed in code; live enablement still deferred**

| Requirement | Where |
| --- | --- |
| The flag permits; the server establishes readiness | `src/main/contracts/authProviderVisibility.js#visibleAuthProviders`: a provider renders only when the build flag **and** the server's answer agree. Before the server answers (or if it cannot be reached), providers live by default keep their button and Apple waits |
| No working promise from an unconfigured / unavailable / unresolved provider | Same decision; `GET /rora/main/auth/providers` answers `available: false` for an unregistered strategy, and for Apple also when the storage column is absent |
| Correct existing actions and intents | Unchanged: Login → `startOAuth(provider, "login")`, Register → birthday screen → `startOAuth` with the signup intent (native: `startMobileOAuth`), Settings → the server-driven connect list |
| No credentials or configuration in the response | `roraArch/contracts/authProviderAvailability.js#authProvidersProjection`: exactly one boolean per provider; a test asserts nothing else survives |
| Apple stays disabled for live use | Nothing registers Apple, applies the migration or sets the flag. With the column absent, Apple is unavailable at every point it could be offered |
| Live enablement enforces the token-storage prerequisite | `roraArch/contracts/appleReadiness.js`: `appleAvailability()` = configured **and** `appleStorageReady()` (a `select … limit 0` on the column, cached; ready is remembered, not-ready re-probed after 60 s). `requireAppleReady` sits before `requireStrategy` on `/auth/apple/start` and `/auth/connect/apple/start` and answers the existing `oauth_provider_unavailable` redirect; `getConnectStatus`'s connectable list uses the same answer. This guard did not exist; the migration is still written and unapplied |

**Fixtures checked locally** (`tests/appleReadiness.test.mjs`, 6 tests): column absent (`42703`,
`PGRST204`) → not ready, re-probed after the interval; column present → ready, cached; any other
database failure → not ready; unconfigured → `missing: "configuration"`; configured without the
column → `missing: "storage_migration"`; configured with the column → ready; the start-route guard
redirects with `error=oauth_provider_unavailable&provider=apple`; the projection leaks nothing.
`authProviderVisibility.test.mjs` (4 tests) covers enabled/ready, disabled, unresolved and
server-unavailable states. The browser spec proves a server answer of "Google unavailable, Discord
ready, Apple ready" renders Discord only while the Apple flag is off.

## 3. Recipe compatibility — **wired**

| Requirement | Where |
| --- | --- |
| Verdict through the authorized response | `verseService.verse` (`POST /verses/enter/:verseId`) adds `compatibility` from `compatibilityFor(req.installedClient, verseRow.compiled_payload)` — after the existing auth, status and visibility gates, additive to the response |
| Check before unsupported recipe-specific writes | `recipeCompatibilityGate()` mounted in `verseController.js` before the recipe routers; targets `/:id/reader/…`, `/:id/showcase/…`, `/:id/channel-hub/…`, `/:id/design-studio/…`, `/:id/config-core/…` on non-safe methods; answers `409 { code: "update_required", compatibility }` before the handler runs |
| Recipe identity from persisted state | `persistedRecipeKey(payload)` reads the route's Verse row (`fetchVersePayload`), never the request body |
| Identity and payload preserved | The verdict carries the real `recipeKey`; nothing is coerced, rewritten or saved |
| Frontend connected, with fallback | `verseNav.jsx` already prefers `rawPayload.compatibility` and derives from the build's declaration otherwise (Phase 3); unchanged |
| Absent vs explicit empty declaration | `installedClient.js`: an empty `caps=` is now parsed as a real, empty `Set` (supports nothing); a header without `caps` stays `capabilities: null` (supports everything). The old parser dropped the empty value and collapsed the two |
| Ordinary web and older clients unchanged | Undeclared clients pass the gate with no lookup; the enter payload gains one field |
| Capability never grants | The gate only lets through; every handler's auth runs as before. A test asserts a supported write still reaches the handler without the gate touching auth |

**Checked locally** (`tests/recipeCompatibilityGate.test.mjs`, 8 tests): route → Verse id for every
recipe family and none for reads or non-recipe writes; the verdict keeps the real key; an undeclared
client passes with zero payload reads; an explicit empty declaration is refused; a supporting
declaration passes and a non-supporting one is refused before the handler with the verdict body;
GET/HEAD/OPTIONS never gated; an unreadable payload stands aside; the gate grants nothing.
`installedClient.test.mjs` gains the absent-vs-empty case. Not exercised: a real HTTP round trip
against the staging stack (still bound to the Phase 2 worktree).

**Out of scope, stated:** the legacy `/chat/send` lane takes its Verse id from the body and serves
predefined chats that carry no recipe key; it is not gated. Channel Hub self-Verses send through
the gated `/:id/channel-hub/messages/send`.

## 4. Report and handoff — **corrected**

- **`FeedSection.jsx`:** the report called all five lint-error files untouched. `FeedSection.jsx`
  is modified by Phase 3; its four `no-unused-vars` errors are present at the base `dd5b1fda` under
  the same names, so no error was introduced. The report's §6 row now says exactly that.
- The report's §7 rows for the server verdict and the light-theme login now point here as closed.
- `docs/mobile/phase4-handoff.md` §4 (Apple: flag and server both required; storage readiness) and
  §5 (compatibility wired, gate paths, the `/chat/send` exception) updated.
- `docs/mobile/deferred-evidence.md`: the "verdict never attached" carried item is closed; the
  Apple migration row records the guard. Assignments retained: private video/Range, attachment
  saves, camera/photos/files, native sharing and device integration → **Astra, Phase 4**;
  OAuth-only deactivation → separate account-lifecycle follow-up; external setup, live
  integration, physical-device behaviour and device polish → **Phase 8**.

---

## Local checks

| Check | Result |
| --- | --- |
| `backend node --test tests/recipeCompatibilityGate.test.mjs tests/appleReadiness.test.mjs tests/installedClient.test.mjs` | **22/22** |
| `backend node tests/authOAuthContract.mjs` | **88/88** |
| `backend node --test mobileArch/tests/*.test.mjs` | **30 pass, 0 fail, 7 skipped** (Redis-backed, as before) |
| `backend npm run check:syntax` | Pass |
| `npm run test:account-state` | **33/33** (was 29) |
| `npm run test:mobile` | **21/21** |
| `npm run test:theme-contrast` | Pass, 32 pairings |
| `npm run test:theme-dark-parity` | **1 divergence in `main.css`, identical on the Phase 2 base** — inherited |
| Phase 3 browser spec (`playwright.phase3.config.ts`, port 4187) | **21/21** (19 + light-theme readability on login and a gate, + server-gated providers) |
| `npm run build` (prebuild contract, web build, legal guard, private-plane guard) | **Pass** — 66 text assets, 0 forbidden findings |
| `npm run build:mobile` (trial origins) + guard | **Pass** — 65 text assets, 0 forbidden findings |
| `npx cap sync` | **Pass** (android, ios, web); not a compile |
| Android / iOS compilation | **Not run** — toolchain absent (Phase 8) |
| Lint on every changed file | Clean |

## Remaining software assignments and deferred evidence

Unchanged from the register, with the two rows above updated: private video / Range, attachment
saves, camera/photos/files, native share (Astra, Phase 4); OAuth-only deactivation (account
lifecycle); the Apple storage migration (auth owner + shared-table reviewers, now enforced by the
guard); device and provider verification (Phase 8). New for Phase 8: confirm on a device that a
build whose declaration omits a family receives `409 update_required` on a recipe write and the
update-required screen on entry, and that a real Apple registration without the column shows no
Apple button anywhere.

## Shared-zone touches

Logged in `/home/iamnaym0ri/projects/docs/coordination/LOG.md`, reviewer `_pending_`: routing /
Verse runtime (the gate, the enter field, the parser); auth and session (Apple readiness, the
providers endpoint, the connect list, Login/Register); shared UI (theme islands); legal bindings.
No table, column or field added; no migration written or applied.

## Owner actions

1. **Review the closure commit** `f1d7359d` with the branch; route the three backend files that
   also carry Track A hunks (`mainController.js`, `verseController.js`, `verseService.js`) to the
   Track A / Verse owners with the rest of the shared-zone diff.
2. **Apply `TRACK_B_2026-09-22_apple_revocation_token.sql`** with both strategies' sign-off when the
   Apple registration is ready; the guard makes the order safe — Apple appears nowhere until the
   column exists, and `VITE_AUTH_APPLE_ENABLED=true` is the last step.
3. **Decide whether the legacy `/chat/send` lane** should also be gated for Channel Hub self-Verses
   that still use it, or retired in favour of the gated reliable lane.
4. **Issue the Phase 4 brief to Astra** from the updated handoff.

**No hardware acquisition, account enrollment, merge, deployment, store submission or later-phase
execution is requested or performed.**
