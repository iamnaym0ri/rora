# Mobile construction Phase 1 — foundation consolidation and authorization repair

**Construction complete; device verification deferred.** The demonstrated Main private-post disclosure is repaired and locally verified. Bundled Capacitor remains the selected construction architecture. Web/native bundles and Android debug/unsigned release builds pass. Human shared-zone integration review, provider integration, iOS compilation and physical-device verification remain pending. This is not store readiness, a deployment, or authorization to execute Phase 2.

## Provenance and review boundary

- Worktree: `/home/iamnaym0ri/projects/rora-p1-foundation`; branch: `track-b/p1-foundation`.
- Original B2 base: `f83748693d7decb0c9b7fdd2a02265e07e8b241f`.
- B2 tested implementation: `557c77ea3ec9fca348e5bb2f19e28a308054ac35`.
- Verified complete B2 tip / Phase 1 base: `ac332b68aad541790544f286c23b6b0f6791fc6d`.
- Independently reviewable privacy commit: `4a3057bcb1afdb615153fcb148a13fe16f94aaaa`.
- Final implementation commit: **`47ccaecaeba2d144c5299e383decf00f0a353b16`**. The subsequent report-only closure commit does not change implementation; obtain its delivery SHA with `git log -1 --format=%H -- docs/reports/mobile-construction-phase-01.md`.
- Original checkout remains on Track A `track-a/a2a-preview-system`, inspected at `e1308d2ffb2fa1ecb7d3b7a2cfee4bf3849455a7`. No merge, reset, production mutation, schema migration or deployment occurred. Its parking/theme/visual/concurrent work was preserved.

Authority is the **current original checkout's** September 22 construction brief in `docs/parking2.md`, which supersedes B2's stop-before-conversion instruction. The B1/B2 reports, evidence, staging/native instructions and repository rules were reviewed. The September 20 context and September 21 parallel launch packets were located at `/home/iamnaym0ri/projects/docs/p1.md` and `p2.md`; content/date and hashes were verified against the retained B2 inputs. Recipe identity/compiler invariants, private backend data plane, 16+ minimum, deletion controls and Track A ownership remain intact. [Input hashes](mobile-construction-phase-01-evidence/inputs.json) distinguish the actual instruction file from the older parking file inherited in this branch.

[Exact Phase 1 paths](mobile-construction-phase-01-evidence/changed-files.txt), [all B2 paths and dispositions](../mobile/p1-b2-inventory.md), and [Track A reconciliation](mobile-construction-phase-01-evidence/track-a-reconciliation.json) accompany this report. The inventory includes every B2 addition and modified file; retained historical evidence was not rewritten.

## Retained and corrected foundation

Retained: React UI and Supabase architecture; Capacitor 8.5.2 platform/CLI shell; pinned plugins; separate bundled `dist-mobile`; strict HTTPS/origin configuration; provisional `com.rorasocial.trial` identity; native-only postponed-avatar exclusion; system browser handoff; account reset/request cancellation; native back/share/link adapters; local Compose schema/fixtures; legal release guard. Ordinary web assets remain intact. No monorepo migration, broad adapter framework, mobile redesign or native feature expansion was introduced.

Corrected: Main audience enforcement and derived snapshots; the Main `friends` request/database vocabulary mismatch; legacy feed identity projection; handoff completion/expiry checks; native lifecycle use of the shared realtime adapter; three stale inherited assertions with additional behavioral/caller evidence; compatible dependency advisories; fresh-install instructions. Development-only OAuth/push helpers remain disabled by default and require explicit staging configuration. Temporary login-only flow, proof push, full-document account cleanup, branding and association placeholders remain explicit later-phase work.

## Main privacy repair

### Root cause and actual authority

B2's synthetic post 1 persisted as owner 1 / `visibility=private` / Main. An unrelated authenticated account received HTTP 200 and post body through `GET /rora/main/content/1`. Phase 1 reproduced that unchanged B2 path **before editing**: [before evidence](mobile-construction-phase-01-evidence/before-http.json), 15 passing checks and this one failure. No real private user posts were inspected and no production incident is claimed.

`mainContentModel.listContent/getContentById` omitted visibility and had no viewer audience predicate. The service applied moderation, which is a different authority. Service-role database access meant client RLS was not a substitute. Parent reads/mutations and copied share/save previews also needed a current source decision.

`mainPostAudience.js` now uses persisted row identity, authenticated viewer and database relationships. Owner reads remain permitted, public reads retain existing endpoint authentication requirements, private/unknown Main audiences deny other viewers, and null is the explicit historical public fallback already used by public share/profile queries. Current schema is NOT NULL, so null is unit-covered rather than created by altering the fixture schema. Verse rows continue through existing Verse branches; this repair does not establish a new Verse authority.

**Audit mismatch found and fixed:** the Main request schema accepts `public/friends/private`, while the retained database CHECK permits `public/followers/verse_only/private`. The existing `authorize_owned_media_v4` defines Main `followers` as **mutual friendship**, not a following/settings flag. Main creation now translates the unchanged `friends` request into that persisted value. Read queries and source resolution require both friendship rows for this audience. Reverse-only/pending relationships never grant it. `verse_only` on a Main row remains owner-only. No new schema, product audience or migration was invented.

### Affected-path inventory

| Surface | Repair / evidence |
| --- | --- |
| Main detail and canonical list | Select authority fields; shared audience predicate before projection and before SQL limit/cursor. Owner/public/outsider and two-page cursor checks pass. Protected endpoints remain 401 for anonymous callers. |
| Legacy `/posts` feed | Same SQL audience restriction for Main rows, preserving the existing Verse branch. Its profile query also referenced nonexistent `user_profiles.username/name`; it now joins the existing `rora` identity source in a batch without changing the DTO. Real legacy list now succeeds without private bodies. |
| Friends Corner / profile counts | Main friend-post query filters before pagination; existing moderation filter remains. Profile aggregate counts include only Main rows visible to the viewer; public-to-private changes affect the count. |
| Canonical, legacy and V2 interactions | Check current parent before reading comments/like actors, liking, creating/editing/deleting comments. Main V2 handlers reuse existing Main policy enforcement and keep their response shapes. A reply parent must belong to the same post. Existing Verse branches retain their prior contracts. |
| Direct / external shares | Resolve persisted source and sender/recipient authority before creating a conversation, message or counter mutation. Public external sharing requires anonymous-public authority. Public share JSON/HTML add no-store and recheck moderation/lifecycle for Main posts. |
| Saved items, saved status, profile saves | Recheck post authority for the actual viewer, replace Main display snapshots from current source, strip forged source/media metadata, scan to fill an authorized page/lookahead. Client flags do not grant access. Existing content identity used by toggle is preserved. |
| DM history, thread previews, forwarding | New Main shares store a reference. Historical shared cards reload the current source on reads; inaccessible sources become an unavailable card without old body/media. Thread last-message queries now carry the metadata needed to recognize old cards. Forwarding checks source and destination authority before writes. Historical `source=main` cards are protected even with a nonstandard old contentType. Ordinary user-authored message text is not reclassified as a post. |
| Inbox / friend activity | Resolve referenced posts before returning preview/event payloads. Inbox scans authorized events before deriving page/cursor/hasMore. Friend activity filters Main references before its returned window; its totalFriendCount remains a relationship count. Aggregate unread badge counts remain counts of the recipient's own notification records, not a post content count. |
| Media / cache | Reused existing owned-media authority, erasure/moderation/lifecycle fences, storage isolation and generation invalidation. SQL proof checks anonymous/outsider denial, owner access and generation advancement after visibility changes. No public-object workaround or local gate bypass. |

Genuinely unaffected by the Main audience defect: user search (`identityService`, no Main post body search endpoint); existing anonymous profile Main preview/count queries already restrict to public/null; board preview posts already require public visibility; joined-Verse feeds require Verse subaccounts/instance scope; look-into discussions, recommendation metrics and Verse membership/metadata counts are instance/subaccount scoped. The unbounded legacy feed helper has only its compatibility wrapper and no current route caller; the live feed uses the corrected paginated function. No unrelated Verse authorization was refactored.

### Before/after and limits

The original smoke assertion is unchanged and now passes: outsider HTTP **404**, owner **200**; [after evidence](mobile-construction-phase-01-evidence/after-http.json) contains 16 passes, zero failures. The broader [real HTTPS + local database proof](mobile-construction-phase-01-evidence/privacy-integration.json) passes all **9 groups**:

1. Persisted private ownership, permitted owner and denied member/outsider; anonymous authentication boundary.
2. Canonical/legacy/V2 reads and denied mutations/shares/saves, with database row/counter/message/thread snapshots proving no unauthorized effects.
3. Persisted followers audience, mutual acceptance and reverse-only denial.
4. Legitimate public access, anonymous share cache headers and preserved V2 comment/like response contracts.
5. Normal Main `friends` creation persists `followers`; outsider denied.
6. Quarantine, deletion and wrong-post comment parent restrictions.
7. Owned-media audience transitions and delivery-generation advancement.
8. Canonical cursor pagination, legacy feed and profile audience counts.
9. Saved cards, conversation history, thread previews and inbox after public/private changes; access returns after reopening public.

Fixtures are synthetic, created through normal APIs except explicitly local visibility/moderation/media transitions. Main has no current visibility-update endpoint; none was invented for testing. Initial harness failures exposed the real schema vocabulary/NOT NULL mismatch and legacy feed column defect; the schema was not loosened to satisfy the tests. Focused unit tests cover unknown/null values, relationship lookup failure, query predicates and historical share types.

Main/profile/share responses now use no-store. Existing media SQL triggers advance invalidation generation; caller tests distinguish ordinary anonymous-public media from independent review expiry. Local media runtime is still operationally closed without its external dependencies. **No served-media byte test or remote CDN purge is claimed.** Already delivered/copied content cannot be recalled; Phase 8 must verify remote cache/transform/old-URL behavior using real provider configuration. See the [narrow local-media design](../mobile/media-local-design.md).

## Auth-state and adapter review

A rotated session alone was insufficient evidence of successful provider completion. The trial callback now requires a fresh marker for the matching Google/Discord `existing_identity_login`, `intent=login`, OAuth identity match and matching user ID, in addition to rotation and no pending 2FA. Redemption rechecks that state and a finite unexpired source cookie. Negative tests cover signup, linking, pending 2FA, wrong user/provider, stale marker, missing user/marker and malformed/expired lifetime.

Redemption validates the source user without stale-cache/failure allowance, destroys the temporary browser session, rotates the app session and copies only account identity; it does not copy cached legal/moderation/device/OAuth decisions. Existing `requireAuth` continues fresh eligibility/legal/deletion/recovery/account restrictions. The legal/auth and age-derivative tests pass. This proves boundary enforcement, not successful live provider integration. Signup/linking/2FA completion/Apple remain Phase 2 work.

Real Redis tests prove challenge/state/provider and both-cookie binding, expiry/cancellation and one successful redemption among ten concurrent attempts. Local HTTPS checks prove exact-origin CORS, HttpOnly/Secure/SameSite cookies, CSRF, ordinary login/legal acceptance/logout and credentialed SSE. Push tests prove missing designation/wrong account fail closed, no arbitrary recipient selection, encrypted transient registration and same-session removal. No provider token was sent or actual push delivered.

[Phase 2 handoff](../mobile/phase2-handoff.md) documents exact auth, Axios origin/CSRF, lifecycle, links, share, permission and account-cleanup functions. It identifies Fable's navigation/mobile primitive files and proposes an additive installed-client capability boundary. Current generic renderer/provider fallbacks are not a compatibility guarantee: unknown persisted recipe IDs should retain identity/payload and disable unsupported mutations behind an explicit unsupported/update state. No wholesale version system or recipe rewrite was implemented.

## Verification and reproducibility

[Verification results](mobile-construction-phase-01-evidence/verification.json), [fresh installs](mobile-construction-phase-01-evidence/installs.json), and [build hashes/sizes](mobile-construction-phase-01-evidence/builds.json) are retained.

| Check | Result |
| --- | --- |
| Root/backend/frontend final-lockfile `npm ci` | All pass; three real node_modules directories, no dependency symlinks |
| Focused Vitest: audience, push, media cache, legal/auth, age | 27 tests, 5 files pass |
| Legal artifact + handoff account-state Node tests | 4 pass |
| Existing OAuth contract / real Redis handoff | 72 / 2 pass, Redis zero skips |
| Frontend mobile boundary/config tests | 7 pass |
| Media / realtime / recipe CRUD / sharing contracts | 57 / 10 / 7 / 19 pass |
| Backend syntax; changed frontend lint; diff whitespace | Pass |
| Ordinary web build + private plane guard | Pass; 66 text assets, zero forbidden findings |
| Native bundle + same guard | Pass; 65 text assets, zero forbidden findings |
| Capacitor sync | Android/iOS project sync passes; this is not iOS compilation |
| Android JDK 21 / API 36 / Gradle 8.14.3 | Debug and unsigned release pass, 495 tasks; debug APK signature verified |
| iOS | Plist/config/Swift source inspected; compilation/signing/device execution deferred |

Host build tooling used Node 24.14.1; local API runs Node **22.23.2** in the retained container. Instructions use existing independent package directories. Native assets remain about **18.3 MiB**, web assets about **123.9 MiB**; APKs are approximately 19.8 MB debug / 18.1 MB unsigned release (decimal bytes in evidence). These are artifact sizes, not measured device performance. Existing Vite chunk-size and native build deprecation warnings remain non-blocking maintenance items.

Compose retains the `rora-b2-trial` volumes and schema-only input SHA `f4d8606e63ef319c2650e5f6ece11bbd0c1a56cfe75e69e6fd2a544836627d53`, with 229 public tables and synthetic accounts/Reader fixtures. No production recapture occurred. Only loopback HTTPS gateway port 8443 is exposed; database/Redis/PostgREST/Storage administration stays internal. Restricted `.local` is mode 0700, credential files 0600 and ignored. API/frontend bind mounts now use this worktree; [local health](mobile-construction-phase-01-evidence/health.json) reports the exact final implementation SHA with database, session store and Redis healthy. [Reproduction instructions](../mobile/README.md) and [staging instructions](../mobile/staging/README.md) include exact origins, install/build commands and retained-schema setup.

Legal source bindings were refreshed for authorized changed files only: Main controller, Main content service, messaging service and backend lockfile. B2's other bindings remain retained. Artifact integrity tests pass; policy bytes, selection, prerequisites and `activationAllowed=false` are unchanged. The release-activation readiness command still rejects unresolved prerequisites by design; this is not a request to activate upcoming policies.

## Inherited findings and remaining risks

| Finding | Disposition, evidence and next action |
| --- | --- |
| Media cache-policy test | **Audit mismatch fixed.** `publicCacheControl` caps public TTLs; `deliveryCacheControl` distinguishes actual public authority and independently reviewed objects. The old assertion incorrectly made absence of review imply private for all public uploads. Corrected it and added direct caller tests for private, unreviewed/invalid independent, valid independent and ordinary public delivery. Existing invalidation tests and local SQL generation proof pass. Remote purge remains deferred, owned by media/Phase 8. |
| Realtime interval assertion | **Stale assertion fixed.** Actual profile polling uses a 30-second tick and five-minute live floor, with transport/topic health and other-profile fallback. The test now executes the actual tick callback with controlled clock/state, verifies refresh behavior and cleanup. Full B2 source also exposed a native direct-client import violating the adapter rule; that bounded B2 regression is corrected. |
| Recipe Trash2 assertion | **Stale assertion fixed.** Switchboard delegates sender-owned edit/delete to MessageRow → ThreadMessageActions, which owns the Trash2 confirmation UI. The contract now follows that wiring and ownership props. No renderer cosmetic rewrite. |
| Dependency advisories | **Partially fixed, residual explicit.** Root 2→0; backend 5→0; frontend 7→3, with no high/critical remaining. Compatible lockfile updates include ws/fflate, humanfs, brace-expansion, nanoid, postcss and Vitest. Exact versions are in [dependency updates](mobile-construction-phase-01-evidence/dependency-updates.json). Remaining three entries represent one uuid issue through development CLI/xcode. No forced major upgrade or audit-suggested CLI downgrade. |
| Notification/pagination maintenance | Main audience filtering occurs before SQL pagination/counts; saved/inbox scans prevent restricted references truncating a visible page. Existing timestamp-only saved/inbox cursors retain their prior tie semantics, and long bookmark scans can need future pagination/performance work. No large-account performance claim. Phase 6 owner. |
| Provider/native evidence | **Deferred.** No hardware, enrolled consoles, signing identities, provider integration or compiled iOS artifact. Detailed actions/owners are consolidated in the register; these do not block Phase 1 construction. |

Advisory reachability was assessed against installed code rather than counts alone. The retained [uuid maintainer advisory](https://github.com/uuidjs/uuid/security/advisories/GHSA-w5hq-g745-h8pq) affects external-buffer v3/v5/v6 methods; installed xcode's `lib/pbxProject.js` calls `uuid.v4()` without a buffer. No affected call was found in that chain, which is build tooling rather than bundled runtime. This is a bounded reachability finding, not zero risk. Compatible fixes also address the [ws maintainer advisory](https://github.com/websockets/ws/security/advisories/GHSA-58qx-3vcg-4xpx) and [fflate security release](https://github.com/101arrowz/fflate/releases/tag/v0.8.3); audits and all before/after dependency details are retained. Recheck supported CLI/xcode fixes before distribution.

## Phase 2 recommendation

Issue the separate Opus 5 authentication/networking brief using the [concrete handoff](../mobile/phase2-handoff.md). Preserve this privacy commit, reconcile shared Track A changes, then complete account state transitions and a coherent WebView API/media/SSE transport. Prepare provider configuration and unknown-recipe behavior without inventing final IDs or treating Node-cookie success as WebView proof. Give Fable stable account/error/platform interfaces for Phase 3. No irreversible product choice blocks that independent work; final seller/IDs/regions and transport decisions requiring device evidence remain explicit future decisions.

The [single deferred register](../mobile/deferred-evidence.md) assigns exact setup/proof actions and needed-by phases for providers, signing/Mac, devices, links, push, media, branding and release evidence. Physical-device acquisition/testing remains Phase 8.

## Shared-zone touches

`mainController.js`, Main model/service, shared legacy model, feed/share/save/message/inbox/friend projections, mobile handoff, realtime adapter, dependency locks, tests and legal fingerprints changed as enumerated in the path manifest. Coordination was recorded before edits in [the coordination record](../mobile/p1-coordination.md). Actual Track A overlap is the Main controller, Friends Corner and friend activity. Preserve its outreach draft gates/Verse counts while integrating this Main audience filter; adjacent imports/router initialization require human reconciliation. No shared-table migration was introduced. Review remains pending; this report does not invent sign-off.

## Owner actions

Review the two implementation commits and route the shared-zone diff to the actual Track A/Main/auth owners before integration. Decide whether to issue the separate Phase 2 brief to Opus 5. No merge, release or later-phase execution was performed. **No hardware acquisition or account enrollment is requested for Phase 1.** Configuration templates, build instructions and the deferred setup register are already prepared for their later phases.
