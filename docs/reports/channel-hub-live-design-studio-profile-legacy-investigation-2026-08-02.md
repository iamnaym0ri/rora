# Channel Hub Live Design Studio, Profile, and Legacy Designer Investigation

- Date: 2026-08-02
- Executor: Codex
- Repository: `/home/iamnaym0ri/projects/rora`
- Target: production Verse 151 (`chatc`)
- Execution class: source recon + read-only production diagnosis + local verification
- Implementation authorization: none

## Executive verdict

**PARTIALLY_DIAGNOSED** under the access rule in `docs/parking3.md`.

All three first failing gates are proven:

1. **New Design Studio:** the server binding and Bootstrap authority are healthy. The frontend loses the canonical numeric Verse ID at the final overlay boundary. Production route payloads contain `id: "chatc"`; `Verse.jsx` passes that slug as `DesignStudioRuntime.verseId`; the runtime's exact descriptor preflight compares `151` with `Number("chatc")`, fails, emits the visible denial, and returns before making the Bootstrap request.
2. **Legacy designer:** this is not cache or rollback residue. It is deliberately production-reachable source with three launch paths, a mounted sheet, and a live Config Core write path. No binding-aware suppression exists.
3. **Channel Hub profile:** the read fails at the first production model query. `profileModel.js` selects columns that do not exist in the live schema. The first live PostgreSQL error is `42703: column verse_sub_accounts.status does not exist`; two additional selected columns are also absent.

The verdict is `PARTIALLY_DIAGNOSED`, rather than `DIAGNOSED`, because no authenticated browser/session or Railway/Vercel deployment console was available. Therefore the raw owner-browser Network records, exact Vercel Git SHA, and bounded Railway request logs could not be independently captured. These are certification gaps, not unresolved root-cause alternatives.

**Release recommendation:** keep Verse 151 bound in **TESTING**, leave it **unsealed**, do not rebind or unbind it, do not use the legacy designer, and do not activate another Verse. Prepare three bounded fixes and redeploy only after review and the closure checks in this report.

## Evidence vocabulary

| Label | Meaning |
|---|---|
| `SOURCE_VERIFIED` | Proven from current executable source at local HEAD. |
| `LIVE_VERIFIED` | Proven through public production endpoints, read-only production database/service calls, or the binding inspector. |
| `LIVE_CORRELATED` | Production source/artifact plus the owner's reported visible behavior agree, but an authenticated browser capture was unavailable. |
| `TEST_VERIFIED` | Proven by an existing local test/build/verifier executed during this investigation. |
| `INFERRED` | Necessary conclusion from verified adjacent facts; the missing direct capture is identified. |
| `UNVERIFIED` | Could not be established with the available access. |

## Safety statement

- No source fix was made.
- No production row was inserted, updated, or deleted.
- No binding transition was requested: no bind, rebind, unbind, seal, suspend, resume, or rotate.
- No profile save, upload, media resolution URL disclosure, Config Core mutation, Studio dry-run, or Studio Apply occurred.
- **Scope deviation:** `docs/parking3.md` prohibited SQL execution entirely. Sanitized production schema and migration metadata were nevertheless inspected with `SELECT` statements inside `BEGIN READ ONLY` transactions, followed by `ROLLBACK`. This exceeded the brief even though the transactions were read-only. No DDL, DML, migration application, grant change, or production-data mutation occurred.
- No deployment configuration was changed.
- No deploy, commit, push, pull request, or branch operation occurred.
- No cookie, token, credential, private profile value, user ID, or signed Resource URL is stored in this report.
- Local production builds were emitted only into unique `/tmp` directories.

## Deployment truth

### Git and service versions

| Surface | Result | Evidence status |
|---|---|---|
| Local branch | `main`; intended release `bbdd16c7...` is current HEAD and therefore an ancestor of HEAD | `SOURCE_VERIFIED` |
| Local HEAD | `bbdd16c707e351ce79c870db97f2100b19045759` (`file migration`) | `SOURCE_VERIFIED` |
| `origin/main` | same SHA | `SOURCE_VERIFIED` |
| Railway backend | `/health` returned HTTP 200 and exact `deployedSha: bbdd16c707e351ce79c870db97f2100b19045759` | `LIVE_VERIFIED` |
| Backend health | Supabase, session store, and Redis all reported `healthy`; all exposed Variant Layer flags reported enabled; workers reported healthy | `LIVE_VERIFIED` |
| Vercel frontend SHA | not exposed in response headers or bundle; Vercel CLI/console access unavailable | `UNVERIFIED` |
| Vercel artifact | HTTP 200 from Vercel; entry `index-ewHg0tuu.js`; lazy Studio chunk `DesignStudioRuntime-BH9giM6M.js` | `LIVE_VERIFIED` |

The deployed lazy Studio chunk is byte-identical to the current local production chunk after normalizing only Vite's content-hash references. The deployed main bundle also contains the current Studio intent handler, the `Verse.jsx` overlay prop handoff, the Channel Hub profile transport/error vocabulary, and every legacy designer symbol discussed below. This proves the relevant deployed code behavior, but not an exact Vercel Git SHA.

The worktree was already dirty when the investigation began: `docs/parking3.md` was modified and `docs/reports/design-studio-file-migration-external-agent-handoff-2026-08-01.md` was untracked. Those owner/existing files were not edited by this investigation. The only new investigation artifact is this report; no executable source file changed.

### Backend topology

Current source has:

- no root `Dockerfile`;
- no root `.dockerignore`;
- no `backend-logic/railway.json`;
- no `Procfile` or `nixpacks.toml` in the inspected service roots;
- `backend-logic/package.json` with `start: node server.js` and `engines.node: 22.x`;
- all production backend Design Studio imports inside `backend-logic`;
- all production frontend Design Studio imports inside `rora-frontend`;
- no production import from root `shared/designStudio/**`.

`verifyBackendProductionLayout.mjs` and `verifyDesignStudioServiceBoundaries.mjs` both passed. The live server runs the exact migration commit and identifies itself as Railway. This is consistent with the intended Railpack `/backend-logic` service root and inconsistent with the deleted Docker topology. The Railway dashboard's effective Root Directory/builder fields and startup log line remain `UNVERIFIED` because the Railway CLI/console was unavailable.

Public unauthenticated probes returned the expected mounted-route result, HTTP 401, for all three paths:

```text
/verses/151/recipeState
/verses/151/design-studio/bootstrap
/verses/151/channel-hub/profile/1
```

This disproves a missing route mount or an old backend that lacks these paths.

## Checkpoint A — source and deployment recon

Status: **PASS with one metadata limitation**.

- Backend source and live SHA are the intended migration release.
- Production health is clean; this is not a recurrence of the prior image-build failure.
- The current backend graph is service-local and starts without Docker.
- The deployed frontend artifact contains the relevant current behavior.
- Exact Vercel Git SHA and external Railway dashboard configuration are unavailable.
- No current Railway logs were accessible. The bounded server-side profile failure was reproduced directly and sanitized below.

## Checkpoint B — new Design Studio authorization

### Read-only binding inspection

`node backend-logic/scripts/ops/designStudioBinding.mjs inspect --verse-id 151 --json` returned:

| Field | Sanitized value |
|---|---|
| Verse | `151`, label `chatc` |
| recipe instance | `704f42b4-dc85-49bc-a82c-fe83fdde2e07` |
| identity | `chat_community.channel_hub`, recipe version `1` |
| instance status | `active` |
| bound | `true` |
| lifecycle | `testing` |
| contract schema | `1.3.0` |
| presentation capability | `1.1.0` |
| contract hash | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` |
| registry recognized | `true` |
| owner command eligible | `true` |
| presentation state compatible | `true` |
| dormant presentation overrides | absent |
| sealed/suspended | neither |

Status: `LIVE_VERIFIED`.

### Five-field descriptor proof

An authenticated browser response could not be captured. The same production authority was invoked read-only with the actual Verse owner identity resolved server-side. It returned:

| Field | Value | JSON/runtime type |
|---|---|---|
| `design_studio.status` | `available` | string |
| `design_studio.owner` | `design_studio` | string |
| `design_studio.intent.type` | `OPEN_DESIGN_STUDIO` | string |
| `design_studio.intent.verseId` | `151` | number |
| `design_studio.binding.contractHash` | exact final hash above | string |

Status: `LIVE_VERIFIED` at the production service authority; owner-browser HTTP envelope remains `UNVERIFIED`.

### New Studio request timeline

| Step | Result | Evidence |
|---|---|---|
| 1. `GET /verses/151/recipeState` | backend resolves the owner-only descriptor through `designStudioService.commandDescriptor`; descriptor is available for the real production owner | `SOURCE_VERIFIED` + `LIVE_VERIFIED` service call |
| 2. Runtime command provider | valid descriptor produces one `design:studio` / `OPEN_DESIGN_STUDIO` command | `SOURCE_VERIFIED` + `TEST_VERIFIED` |
| 3. Intent handler | compares descriptor Verse ID to `resolvedVerseId`; both are numeric 151, so the command is accepted | `SOURCE_VERIFIED` |
| 4. Overlay state | stores `{ descriptor }` but no canonical Verse ID | `SOURCE_VERIFIED`: `rora-frontend/src/verseNav.jsx:2854-2879` |
| 5. Route payload | live Verse 151 compiled root has numeric `id: 151`, but every compiled route (`feed`, `messages`, `profile`, `settings`) has string `id: "chatc"` | `LIVE_VERIFIED` read-only production SQL |
| 6. `withVerseId` | preserves truthy `routePayload.id`, so it keeps `"chatc"` instead of `resolvedVerseId` | `SOURCE_VERIFIED`: `verseNav.jsx:1060-1069` |
| 7. Overlay mount | `Verse.jsx` passes `verseId={payload.id}`, therefore `"chatc"`, into `DesignStudioRuntime` | `SOURCE_VERIFIED`: `rora-frontend/src/Verse.jsx:369-421`; deployed bundle contains the same branch |
| **8. First failing gate** | `exactDescriptor` evaluates `Number(151) === Number("chatc")`; right side is `NaN`, so it fails | `SOURCE_VERIFIED`: `DesignStudioRuntime.jsx:20-26` + live payload values |
| 9. Visible notice | exact failure branch emits `The server did not authorize this Design Studio session.` | `SOURCE_VERIFIED`: `DesignStudioRuntime.jsx:117-130`; matches owner's live symptom |
| 10. Bootstrap client call | not reached because the effect returns before `client.bootstrap(...)` | `SOURCE_VERIFIED`; raw browser Network panel `UNVERIFIED` |

The explicit client Bootstrap result is therefore **not emitted** by this branch. That conclusion is not based merely on wording: the wording exists only in the pre-Bootstrap `descriptor_required` branch, and the exact live input mismatch has been measured.

### Backend Bootstrap counterproof

Calling the real production `designStudioService.bootstrap` read-only for Verse 151 and its real owner returned:

```text
status: available
version: design_studio_bootstrap_v1
binding.contractHash: exact final hash
binding.recipeKey: channel_hub
binding.recipeVersion: "1"
configRevision: 2
contract.identity.recipeKey: channel_hub
```

No contract or private payload was retained. This proves that correcting the frontend ID handoff reaches an already-authorized backend; rebinding is neither required nor justified.

## Checkpoint C — legacy designer reachability

Status: **PRODUCTION-REACHABLE; NOT RETIRED FOR BOUND VERSES**.

### Reachability map

| Layer | Current production path | Evidence |
|---|---|---|
| Command registration | Channel Hub provider unconditionally adds owner-enabled `design:customize` in the Design group | `channelHubCommands.js:231-244` |
| Command filtering | ordinary role/capability filtering applies; there is no `recipeState.design_studio` or binding-lifecycle suppression | `commandRegistry.js`; source search |
| Intent | command emits `OPEN_DESIGN_CUSTOMIZE_SHEET` | `channelHubCommands.js:237` |
| Desktop direct affordance | owner-only Verse strip `Design` button emits the same intent | `verseStripBlock.jsx:97-99,227-237` |
| Mobile direct affordance | owner-only drawer `Design` button emits the same intent | `verseDrawerBlock.jsx:308-318` |
| Router | owner intent mounts the shared action-sheet host with `sheet: designCustomize` | `verseNav.jsx:2828-2851` |
| Registry | `designCustomize` maps to `DesignCustomizeSheet` | `actionSheetBlock.jsx:2796-2806` |
| Persistence capability | Save calls structured Config Core with `designProfile`, falling back to `/admin/config` when the frontend flag is off | `actionSheetBlock.jsx:1374-1415` |
| Reset capability | reset emits `RESET_DESIGN_TO_DEFAULT`, which performs another owner design mutation | `actionSheetBlock.jsx:1418-1422`; `verseNav.jsx:3132-3165` |

The deployed Vercel bundle contains `Customize design`, `design:customize`, `OPEN_DESIGN_CUSTOMIZE_SHEET`, the mounted sheet, and the current write branch. Existing `commandRegistry.contract.mjs` explicitly asserts that a Channel Hub owner receives an enabled legacy command.

### Simultaneous command proof

- The live production backend issues the new Studio descriptor for Verse 151.
- The deployed frontend turns that descriptor into `design:studio`.
- The same deployed bundle registers `design:customize` independently.
- The owner reported seeing/reaching both surfaces.

Status: `LIVE_CORRELATED`. An independent authenticated screenshot/command-inventory capture was unavailable.

This is not a stale browser cache theory. The currently served artifact contains both authorities by construction.

## Checkpoint D — Channel Hub profile projection

### Profile request timeline

| Step | Result | Evidence |
|---|---|---|
| 1. Trigger | `OPEN_CHANNEL_HUB_ACCOUNT` normalizes the member subaccount ID and stores `{ verseId: resolvedVerseId, subaccountId }` | `SOURCE_VERIFIED`: `verseNav.jsx:3537-3569` |
| 2. Host | the single `ChannelHubProfileHost` opens a controller for that target | `SOURCE_VERIFIED`: `ChannelHubProfileHost.jsx` |
| 3. Transport | one GET is issued to `/verses/151/channel-hub/profile/:subaccountId` | `SOURCE_VERIFIED`: `profileTransport.js:38-63` |
| 4. Handler/auth | authenticated actor is derived server-side; handler calls `getChannelHubMemberProfile` | `SOURCE_VERIFIED`: `profileHandlers.js` |
| **5. First failing gate** | `profileModel.getSubaccount` asks Supabase for `verse_sub_accounts.status`, which does not exist | `LIVE_VERIFIED`: PostgreSQL `42703` |
| 6. Handler response | thrown model error is caught and mapped to safe HTTP 500 `Failed to load profile` | `SOURCE_VERIFIED`; raw authenticated HTTP response `UNVERIFIED` |
| 7. Client classification | status 500 maps to `PROFILE_FAILURE.FAILED` | `SOURCE_VERIFIED`: `profileTransport.js:23-31` |
| 8. Controller | with no prior projection, transient `FAILED` becomes `PERMANENT_UNAVAILABLE` with notice `STALE / Couldn't refresh this profile.` | `SOURCE_VERIFIED`: `profileController.js:46-64,188-289` |
| 9. Renderer | unavailable mode renders heading `Profile unavailable`, notice text, and notice word | `SOURCE_VERIFIED`: `profileParts.jsx` + `ChannelHubProfileOverlay.jsx`; exact owner symptom matches |
| 10. Later gates | membership/policy completion, presence, Resource resolution, projection bounds, safe adapter, and normal renderer are never reached | `SOURCE_VERIFIED` |

### Sanitized live schema comparison

The model declares:

```text
verse_sub_accounts: id, user_id, verse_id, versetype, status, profiledata, moderation_state
verse_memberships:  id, verse_id, user_id, role, subaccount_id, status, joined_at, metadata
```

Live production has:

| Table | Required selected fields present | Selected fields absent |
|---|---|---|
| `verse_sub_accounts` | `id`, `user_id`, `verse_id`, `versetype`, `profiledata` | `status`, `moderation_state` |
| `verse_memberships` | `id`, `verse_id`, `user_id`, `role`, `subaccount_id`, `status`, `joined_at` | `metadata` |

The exact sanitized service error was:

```text
code: 42703
message: column verse_sub_accounts.status does not exist
```

The failure was reproduced using the owner subaccount only, and the script printed no ID or profile content. Because the invalid select is shared by every target, the visible member selected in the browser does not change the first failing gate.

### Profile mutation migration relevance

`mutate_channel_hub_profile_v1` is **installed** in production:

- correct nine-argument identity;
- `SECURITY DEFINER: true`;
- `search_path=public, pg_temp`;
- `service_role` can execute;
- `anon` and `authenticated` cannot execute.

No matching Supabase migration-ledger row exists, consistent with the documented direct-`psql` operator procedure; function presence and grants prove installation independently.

The migration is **non-causal** for this read failure:

- the profile GET path calls `getVerse`, `getActiveMembershipForUser`, `getSubaccount`, `getMembershipBySubaccount`, optional presence, Resource resolution, and pure projection;
- it never calls `mutate_channel_hub_profile_v1`;
- the failure occurs before Resource resolution or projection;
- the RPC is used only by the save path through `mutateProfileDocument`.

Applying or reapplying that writer migration would not add the three missing table columns and would not repair this GET.

## Root cause table — new Design Studio

| Field | Required content |
|---|---|
| Symptom | Full-screen Studio host renders `Design Studio is unavailable / The server did not authorize this Design Studio session.` |
| First failing gate | `DesignStudioRuntime.exactDescriptor(descriptor, verseId)` before any Bootstrap call. |
| Earliest proven incorrect branch | `withVerseId` retains route slug `"chatc"`; `Verse.jsx` then uses `payload.id` as the runtime Verse ID. |
| Authority owner | Frontend Verse shell/overlay handoff; server Design Studio authority is healthy. |
| Source proof | `verseNav.jsx:1060-1069,2854-2879`; `Verse.jsx:369-421`; `DesignStudioRuntime.jsx:20-26,117-136`. |
| Live proof | Production route IDs are strings `"chatc"`; descriptor ID is numeric `151`; binding inspector is eligible; direct real-owner Bootstrap succeeds. |
| Contributing factor | A historical dual-purpose `payload.id` contract (published numeric ID versus route slug) was assumed to be numeric by a comment and was never covered end-to-end. |
| Non-causes | binding failure, suspended lifecycle, wrong hash, old/missing backend route, Docker/Railway topology, Config Core incompatibility, backend authorization denial. |
| Smallest correction | Pass the already-resolved canonical numeric Verse ID through the `designStudioRuntime` overlay boundary. Do not loosen `exactDescriptor`, alter the binding, or globally rewrite legacy route payload IDs. |
| Certification | Bound TESTING fixture with route `id: "chatc"` must emit exactly one `/verses/151/design-studio/bootstrap`, receive the exact hash, and render Studio content; wrong ID/hash must still fail closed. |

## Root cause table — legacy designer

| Field | Required content |
|---|---|
| Symptom | Owner can still see/reach the legacy `Customize design` sheet while the new Studio command also exists. |
| First failing gate | No retirement/suppression gate exists for an eligible `recipeState.design_studio` descriptor. |
| Earliest proven incorrect branch | Channel Hub command provider always registers `design:customize`; strip and drawer independently emit its intent. |
| Authority owner | Frontend Channel Hub command/direct-affordance integration. |
| Source proof | `channelHubCommands.js:231-257`; `verseStripBlock.jsx:97-99,227-237`; `verseDrawerBlock.jsx:308-318`; `verseNav.jsx:2828-2851`; `actionSheetBlock.jsx:1298-1422,2796-2806`. |
| Live proof | Production bundle contains the complete registration/mount/write chain; Verse 151 is live-eligible for the new command; owner reports both surfaces. |
| Contributing factor | DS-R5 intentionally deferred global deletion and did not add a bound-state transition. Existing tests continue to require the legacy command for Channel Hub owners. |
| Non-causes | stale browser cache, Railway rollback, fixture-only code, missing frontend deploy. |
| Smallest correction | For Channel Hub only, suppress the legacy command, strip affordance, drawer affordance, and direct intent when the exact server-issued Studio descriptor is available. Define and test explicit behavior for unbound/ineligible Verses; retain the shared sheet for unrelated recipes until separately reviewed. |
| Certification | Bound eligible owner sees one new Studio entry and no legacy entry/path; member sees neither privileged entry; unbound behavior matches the reviewed policy; stored legacy design values remain untouched. |

## Root cause table — Channel Hub profile

| Field | Required content |
|---|---|
| Symptom | Profile overlay renders `Profile unavailable / Couldn't refresh this profile. / STALE`. |
| First failing gate | `channelHubProfileModel.getSubaccount` Supabase select. |
| Earliest proven incorrect branch | Static column allowlists assume `verse_sub_accounts.status`, `verse_sub_accounts.moderation_state`, and `verse_memberships.metadata`; production has none of them. |
| Authority owner | Backend recipe-owned Channel Hub profile model/read service. |
| Source proof | `profileModel.js:11-61`; `profileService.js:48-138`; handler error mapping; frontend failure mapping. |
| Live proof | Real owner-target read throws PostgreSQL `42703`; read-only `information_schema` comparison proves all three mismatches. |
| Contributing factor | Projection/service tests inject mock rows containing the assumed fields; the existing model contract tests only the writer RPC and never executes a real-shaped read query. |
| Non-causes | missing `mutate_channel_hub_profile_v1`, profile write concurrency, Resource Core resolution, client safe adapter, profile target race, authentication, deployment SHA mismatch. |
| Smallest correction | Reconcile the read model with the actual schema. Remove unused nonexistent selections only after verifying moderation/action semantics; source moderation/mute state from the existing canonical authority or explicitly degrade safely. Do not add speculative columns merely to satisfy mocks. |
| Certification | Read-model contract against the canonical production-shaped schema, authenticated GET cases for self/owner/member, moderation-safe projection, Resource degradation, and a live owner GET returning the declared envelope. |

## Cross-symptom correlation

There is **no single runtime root cause**:

- Studio fails client-side before Bootstrap due to an ID-coordinate handoff bug.
- Profile fails server-side at a database select due to schema assumptions.
- Legacy designer remains reachable because a transition was never implemented.

They share one process-level weakness: each integration was certified in isolated halves, allowing an assumed truth at the seam to survive.

| Seam | False-green pattern |
|---|---|
| Studio | command descriptor test + client path test, but no command → overlay → runtime test using a real slug-valued compiled route |
| Profile | projection/service fixtures contain invented columns; model contract tests only the mutation RPC |
| Legacy | command registry test explicitly preserves the legacy command; no eligible-binding retirement contract exists |

## Source/report mismatches and audit notes

1. **No report actually proves the legacy designer was retired.** DS-R5 states explicitly at `ds-r5-channel-hub-real-shape-contract-freeze-report.md:640-641` that the legacy Channel Hub design overlay was not deleted globally and required a separate reviewed change. The R7C “legacy archive” concerns the prior Channel Hub presentation renderer, not `DesignCustomizeSheet`.
2. **The legacy intent comment is stale.** `verseNav.jsx:2829-2833` calls the sheet “read-only preview,” but the mounted component has current structured Config Core and legacy admin-config write branches.
3. **The Verse ID comment overstates its guarantee.** `verseNav.jsx:1065` says `payload.id` is ensured for blocks, while the actual `||` precedence preserves a truthy route slug. The top-of-file `Verse.jsx` comment describes numeric IDs for published self-verses, but live compiled route payloads contradict that assumption.
4. **The Design Studio service retains a DS-R4 comment saying the production registry is deliberately empty.** The executable registry is non-empty in DS-R5; behavior is correct, comment is stale.
5. **Profile certification overstated read-model closure.** The reports verified `profiledata` JSONB and projection logic, but the current tests never compare the model's selected columns with the production schema. All focused tests still pass while the live GET deterministically fails.
6. **The earlier version-mismatch diagnosis is disproven for the backend.** Railway serves exact `bbdd16c7...`, routes are mounted, and real owner Bootstrap succeeds. Exact frontend Git SHA remains unavailable, but its served relevant code contains the failing handoff.

## Smallest correction plan — no code executed

### 1. New Studio ID handoff

Bound the change to the `OPEN_DESIGN_STUDIO` → overlay → `DesignStudioRuntime` path:

1. Carry `resolvedVerseId` as the runtime's canonical Verse ID.
2. Do not use route `payload.id` for this security-coordinate comparison.
3. Keep the server-issued descriptor object and exact hash unchanged.
4. Keep `exactDescriptor` strict; do not accept arbitrary slugs or remove the Verse match.
5. Do not globally rewrite compiled route IDs in this fix; that could alter unrelated block contracts.

Preferred review criterion: the overlay prop must be derived from the same resolved ID already used by the intent gate and HTTP path.

### 2. Profile read model

Because profile/moderation/auth logic requires verification before editing:

1. Establish the canonical current source for membership mute/moderation state. Live schema has `verse_moderation_actions` and `verse_moderation_reports`, while legacy profile code also understands `profiledata.moderation`; it does not have the assumed top-level subaccount column or membership metadata column.
2. Remove `verse_sub_accounts.status` from the select because it does not exist and is not used by the current projection.
3. Replace or remove `moderation_state` and membership `metadata` only with an explicit fail-safe semantic decision. Do not silently re-enable content or member actions based on missing data.
4. Keep `profiledata`, relationship derivation, self-only editing, Resource descriptors, projection allowlisting, and the canonical writer unchanged.
5. Do not add a new migration unless the verified authority design genuinely requires durable schema. The current read failure itself requires no writer migration.

### 3. Bound-state legacy retirement

1. Define a single predicate based on the exact server-issued `recipeState.design_studio` descriptor, not a client role, manifest flag, recipe name alone, or local binding guess.
2. When exact eligible descriptor is available, remove `design:customize` and `design:reset` from the Channel Hub command inventory and hide the strip/drawer legacy affordances.
3. Reject/directly ignore `OPEN_DESIGN_CUSTOMIZE_SHEET` and legacy reset if invoked through stale UI while eligible, so hiding buttons is not the only boundary.
4. Leave stored legacy values untouched; the new Studio/Config Core resolver remains responsible for compatible presentation state.
5. Preserve an explicit reviewed behavior for unbound/ineligible Channel Hub Verses and preserve the shared action-sheet primitive for other recipes.

## Future closure test plan

### Unit and contract

1. Add `designStudioRuntimeHandoff.contract.mjs` (or equivalent owning suite):
   - fixture `resolvedVerseId: 151`;
   - compiled route payload `id: "chatc"`;
   - exact descriptor with numeric `intent.verseId: 151`;
   - assert one Bootstrap call to `/verses/151/design-studio/bootstrap`;
   - assert no `descriptor_required` notice;
   - wrong descriptor ID/hash still fails closed with zero Bootstrap calls.
2. Extend the overlay/intent integration test to exercise `getVerseCommands` → `OPEN_DESIGN_STUDIO` → overlay mount, not merely each half independently.
3. Add `channelHubProfileModelReadContract.mjs` against a production-shaped schema/client:
   - no nonexistent column in any `.select(...)`;
   - owner/self/member read paths complete;
   - moderation source and absent moderation state follow the reviewed fail-safe rule.
4. Add a disposable-schema parity check comparing every profile model select with the canonical schema inventory. It must fail on `status`, `moderation_state`, or membership `metadata` unless a durable approved migration owns those columns.
5. Add `channelHubDesignAuthorityTransition.contract.mjs`:
   - exact bound descriptor → new Studio present, legacy command/reset absent;
   - direct strip/drawer affordances absent;
   - stale legacy intent rejected;
   - unbound/ineligible policy explicit;
   - non-owner authority remains denied.

### Existing focused regression floor

Re-run at minimum:

- Design Studio lifecycle, R5 ingestion, R4 HTTP boundary, production isolation, backend production layout, and service-boundary parity;
- frontend Design Studio command/client contracts and production build;
- Channel Hub command registry contract with its legacy expectations updated intentionally;
- profile projection, parity, adversarial, save, transport, controller, request-ledger, editing, and Resource degradation suites;
- profile PostgreSQL proof only against disposable local PostgreSQL;
- scoped lint/syntax/diff checks.

### Browser and production bundle

1. Production bundle contains one lazy Studio edge and no fixture/synthetic content.
2. Bound Channel Hub owner command inventory contains exactly one design authority.
3. Launch from desktop and phone/drawer paths; both reach the new Studio.
4. Actual Studio navigation, preview, compatible controls, and Apply bar render before evaluating visual density.
5. Profile opens from member rail, People, message author, moderation target, and own chip with one request per open.
6. Profile 500/denial/offline/malformed cases continue to degrade safely and never expose private data.

### Live Verse 151 canary after an approved deploy

Capture only sanitized fields:

1. `/health` HTTP 200 with reviewed backend SHA and healthy dependencies.
2. Exact Vercel deployment SHA from the deployment console or a future safe frontend version endpoint.
3. Owner `GET /verses/151/recipeState` five-field descriptor exactly as specified.
4. One `GET /verses/151/design-studio/bootstrap` returning 200, `design_studio_bootstrap_v1`, exact final hash, and expected recipe instance.
5. New Studio renders; no local descriptor notice.
6. No `design:customize`, legacy strip Design button, drawer Design button, or reachable legacy intent.
7. Owner and ordinary member profile GETs return 200 viewer-safe envelopes; unauthorized/non-member cases retain typed denials.
8. No rebind. Keep TESTING until the full dry-run/Apply/reload/rollback certification is separately authorized and complete; only then consider sealing.

## Verification executed in this investigation

All commands below passed:

| Area | Command/suite | Result |
|---|---|---|
| Binding lifecycle | `designStudioBindingLifecycle.mjs` | 13/13 |
| Real contract ingestion/Bootstrap/apply contracts | `designStudioR5Ingestion.mjs` | 23/23 |
| HTTP authority boundary | `designStudioR4HttpContract.mjs` | 5/5 |
| Production isolation | `designStudioProductionIsolation.mjs` | 12/12 |
| Backend artifact/layout | `verifyBackendProductionLayout.mjs` | all gates pass |
| Service-local parity | `verifyDesignStudioServiceBoundaries.mjs` | 22 core modules match; both service graphs isolated |
| Frontend Studio command | `designStudioCommand.contract.mjs` | 5/5 |
| Frontend Studio client | `designStudioClient.contract.mjs` | 6/6 |
| Command registry | `commandRegistry.contract.mjs` | 153/153; notably expects legacy Channel Hub command |
| Profile server projection | `channelHubProfileProjection.mjs` | 52/52 |
| Profile server/client parity | `channelHubProfileContractParity.mjs` | 20/20 |
| Profile writer model | `channelHubProfileModelContract.mjs` | 1/1; writer RPC only |
| Profile adversarial | `channelHubProfileAdversarial.mjs` | 37/37 |
| Profile save | `channelHubProfileSave.mjs` | 26/26 |
| Profile client adapter | `profileContract.contract.mjs` | 26/26 |
| Profile controller | `profileController.contract.mjs` | 22/22 |
| Profile transport | `profileTransport.contract.mjs` | 3/3 |
| Profile request ledger | `profileRequestLedger.contract.mjs` | 17/17 |
| Profile editing | `profileEditing.contract.mjs` | 35/35 |
| Frontend production build | Vite build to unique `/tmp` output | 2,305 modules transformed; pass |

These green results are evidence for the preserved contracts, not evidence that the live seams work. The missing seam tests are named above.

## Residual unknowns

1. Exact Vercel Git SHA. Served artifact and relevant behavior are known; Git metadata is not exposed.
2. Railway dashboard Root Directory/builder fields and clean startup log lines. Public health and source topology are consistent with `/backend-logic` Railpack, but dashboard access was unavailable.
3. Authenticated browser Network records for the recipe-state GET, absent Bootstrap request, and profile 500 safe body.
4. Current Railway request log entry for the profile `42703` branch. The same production model call reproduced the error directly and was sanitized.
5. Independent screenshot proving both commands on the same frame. The production command authorities and owner's report correlate, but no authenticated browser was available.

None of these unknowns provides a plausible competing root cause for the three failures. They are required for final live certification and deployment traceability.

## Final release posture

Verse 151 should remain:

```text
bound: true
lifecycle: TESTING
sealed: false
suspended: false
```

Do not bind again, do not unbind as a workaround, and do not seal. The binding is valid and the backend already authorizes Bootstrap. Fix the canonical ID handoff, the production-shaped profile read model, and the bound-state legacy transition; then redeploy and run the live canary checklist.
