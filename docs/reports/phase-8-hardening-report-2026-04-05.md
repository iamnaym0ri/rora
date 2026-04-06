# Phase 8 Hardening Report

Date: 2026-04-05 America/Los_Angeles
Final launch-gate artifact: `/tmp/phase8_launch_gate_results.json`
Final launch-gate run: `runId=1775435167431`
Launch-gate window: `2026-04-06T00:26:07.435Z` to `2026-04-06T00:27:18.006Z`
Result counts: `50 PASS`, `1 PARTIAL`, `3 BLOCKED`, `3 FAIL`, `57 total`

Verification commands run on the current tree:

```bash
cd backend-logic && npm run check:syntax
cd backend-logic && node --check scripts/phase8LaunchGate.mjs
cd backend-logic && node scripts/phase8LaunchGate.mjs
cd rora-frontend && npm run build
```

Build gate result:

```text
vite build: PASS
warnings: large chunks only
```

Process note:

- `docs/parking3.md` says every security fix needs a migration file and forbids raw SQL edits.
- Repo `AGENTS.md` and explicit operator instruction required small/medium Supabase database changes to be applied live with SQL using `backend-logic/.env`.
- This pass followed the repo rule and operator instruction. No new migration files were created for the live RLS and RPC fixes.

## Section 1 — Pre-execution check results

- `CHECK 1` `PASS` — `agent_docs` already contained `doc_key='phase_5_7_report'` with `updated_at='2026-04-05T22:36:31.029Z'`.
- `CHECK 2` `PASS` — confirmed present:
  - `rora-frontend/src/pages/InviteAcceptPage.jsx`
  - `rora-frontend/src/pages/VerseCreatorFlow.jsx`
  - `rora-frontend/src/blocks/features/verseIdentityBlock.jsx`
  - `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`
- `CHECK 3` `PASS` — endpoint fragments exist, but the brief’s grep string is an audit mismatch. `verseController.js` mounts relative router paths such as `/create`, `/mine`, `/join/:token`, `/:id/admin/config`, `/:id/invites` rather than literal `verses/...` strings.
- `CHECK 4` `PASS` — `backend-logic/moderationArch/moderationHooks.js` exists and was read before moderation wiring.
- `CHECK 5` `PASS` — live RPC exists as `get_my_verses(bigint)`.
- `CHECK 6` `PARTIAL` — backend syntax verification passed; frontend `.jsx` files are not valid `node --check` inputs, so the frontend syntax gate was the Vite production build instead.
- `CHECK 7` `PASS` — live predefined rows are:
  - `aesthetics`
  - `anime`
  - `car`
  - `tech`
  All four have `is_predefined=true`, `owner_user_id=NULL`, `visibility='public'`.
- `CHECK 8` `PASS` — eight test identities were provisioned in the final run: owner, outsider, three member accounts, two race accounts, and one rate-limit account.
- `CHECK 9` `PARTIAL` — service-layer multi-user test harness was available and used successfully. Browser-localhost automation was not reliable in this environment, which is why `J4` remained blocked.
- `CHECK 10` `PASS` — both creation paths were exercised:
  - `invite_only` in `B1`
  - `public` in `H3`
- `CHECK 11` `PASS` — backend leave path was identified and validated directly in `F3` and `F5`.

## Section 2 — Security and RLS changes

Migration files created in this pass:

- None.

Reason:

- Live SQL only, per repo `AGENTS.md` and explicit operator instruction.

### 2A — `get_my_verses` RPC security

What was found:

- Live RPC signature is `get_my_verses(bigint)`.
- The existing repo migration file is `supabase/migrations/20260405000048_get_my_verses_rpc.sql`.
- The live `verses` table does not have a `created_at` column, so the original migration body did not match the live schema.

What was changed:

- Replaced the live RPC with an invoker-mode version.
- Patched the body to derive `created_at` from membership timestamps instead of `verses.created_at`.
- Current live definition from `pg_get_functiondef('public.get_my_verses(bigint)'::regprocedure)` has no `SECURITY DEFINER` marker and therefore runs with default invoker behavior.

Current live definition:

```sql
CREATE OR REPLACE FUNCTION public.get_my_verses(p_user_id bigint)
RETURNS json
LANGUAGE plpgsql
AS $function$
declare
  owned_verses json;
  joined_verses json;
begin
  select json_agg(row_to_json(v)) into owned_verses
  from (
    select
      vers.verse_id,
      vers.slug,
      vers.template_key,
      vers.visibility,
      vers.status,
      max(case when vm.user_id = p_user_id and vm.role = 'owner' then vm.joined_at end) as created_at,
      vers.compiled_payload->>'name' as name,
      vers.compiled_payload->'routes' as routes,
      count(vm.id) as member_count
    from public.verses vers
    left join public.verse_memberships vm
      on vm.verse_id = vers.verse_id
     and vm.status = 'active'
    where vers.owner_user_id = p_user_id
      and vers.status = 'active'
    group by vers.verse_id, vers.slug, vers.template_key, vers.visibility, vers.status, vers.compiled_payload
    order by max(case when vm.user_id = p_user_id and vm.role = 'owner' then vm.joined_at end) desc nulls last, vers.verse_id desc
  ) v;

  select json_agg(row_to_json(j)) into joined_verses
  from (
    select
      vers.verse_id,
      vers.slug,
      vers.template_key,
      vers.visibility,
      vers.status,
      vm.joined_at as created_at,
      vers.compiled_payload->>'name' as name,
      vm.role,
      vm.joined_at
    from public.verse_memberships vm
    join public.verses vers on vers.verse_id = vm.verse_id
    where vm.user_id = p_user_id
      and vm.status = 'active'
      and vm.role = 'member'
      and vers.status = 'active'
    order by vm.joined_at desc
  ) j;

  return json_build_object(
    'owned', coalesce(owned_verses, '[]'::json),
    'joined', coalesce(joined_verses, '[]'::json),
    'invited', '[]'::json
  );
end;
$function$
```

### 2B — `verse_sub_accounts` SELECT RLS

What was found:

- The original privacy problem was real: subaccount reads were too broad for private user-created verses.
- The first tightening attempt caused RLS recursion during the A7 probe.

What was changed:

- Replaced broad read behavior with helper-backed policies.
- Added helper functions:
  - `public.has_active_subaccount_for_versetype(...)`
  - `public.shares_active_user_created_verse(...)`
- Replaced the select policy with `owner_or_member_select`.

Current live `verse_sub_accounts` policies:

```text
owner_insert
owner_or_member_select
owner_update
```

Current live `owner_or_member_select` predicate:

```sql
((user_id = get_app_user_id())
 OR ((deactivated_at IS NULL)
     AND (EXISTS (
       SELECT 1
       FROM verses v
       WHERE v.is_predefined = true
         AND ((v.template_key = verse_sub_accounts.versetype) OR (v.slug = verse_sub_accounts.versetype))
     ))
     AND has_active_subaccount_for_versetype(get_app_user_id(), versetype))
 OR ((deactivated_at IS NULL)
     AND shares_active_user_created_verse(get_app_user_id(), user_id, versetype)))
```

Verification:

- `A7` passed in the final run: outsider saw `[]`.
- Predefined entry still passed in `C1`.

### 2C — `verse_invites` RLS

What was found:

- Invite creation and mutation needed DB-enforced owner scoping.
- Public invite preview by token still needed to stay readable.

What was changed:

- Replaced broad invite access with explicit owner-scoped select/insert/update/delete policies.
- Preserved unauthenticated or general token preview through `authenticated_read_invite_by_token`.

Current live `verse_invites` policies:

```text
authenticated_read_invite_by_token
verse_owner_delete_invites
verse_owner_insert_invites
verse_owner_select_invites
verse_owner_update_invites
```

Verification:

- `A2`, `A3`, `B3`, `E2`, `E4`, `G5`, and `J2` all passed.

### 2D — invite-accept rate limit

What was found:

- No join-attempt guard existed on invite acceptance.

What was changed:

- Added `countRecentMembershipJoins(userId)` in `verseModel.js`.
- Added service-layer enforcement in `acceptVerseInvite(...)`.
- New rejection contract: `429` with `code='JOIN_RATE_LIMIT'`.

Verification:

- `2D` passed:
  - `status=429`
  - `code='JOIN_RATE_LIMIT'`

### 2E — noindex invite preview

What was found:

- Invite preview pages needed explicit search indexing suppression.

What was changed:

- Added `noindex, nofollow` meta injection in `InviteAcceptPage.jsx`.

Verification:

- `2E_STATIC` passed.

### Additional security/RLS finding discovered during execution

- `verse_memberships` also needed a recursion-safe helper-backed select predicate.
- Added helper `public.is_active_verse_member(...)`.
- Replaced `member_read_verse_memberships` with:

```sql
((user_id = get_app_user_id()) OR is_active_verse_member(verse_id, get_app_user_id()))
```

This was required to keep `A7` valid after the subaccount policy hardening.

## Section 3 — Moderation hooks

What was wired:

- Added `moderateVerseIdentityField(...)` in `backend-logic/moderationArch/moderationHooks.js`.
- The hook uses the existing write-time moderation engine:
  - `decisionService.moderateAtWriteTime(...)`
  - `SUBJECT_TYPES.VERSE_PROFILE`
  - `ORIGIN_ARCH.VERSE`
- `createVerseInstance(...)` now moderates:
  - `name`
  - `tagline`
  - `description`
  - `slug`
  after slug uniqueness and before compile/persist.
- `updateVerseAdminConfig(...)` now moderates changed identity fields before recompilation.

What the hook produces:

- Clean case: no behavior change.
- Blocked case: service returns `400` with `code='CONTENT_MODERATION_FAILED'` and the failing field name.

Files modified for moderation:

- `backend-logic/moderationArch/moderationHooks.js`
- `backend-logic/verseArch/verseService.js`

Moderation validation result:

- Hook wiring is present and static check passed (`CHECK4`).
- Live blocking validation remained `BLOCKED` for `D1` and `D2` because `policy_config.textBlocklist` did not contain an active term in production config during the run.

Hero image moderation:

- `DEFERRED`.
- Current creator flow exposes a raw `heroImageUrl` string field in `VerseCreatorFlow.jsx`.
- There is no live dedicated image-upload moderation path being exercised for verse hero media in this surface.
- I did not build a new media pipeline in this hardening pass because the brief explicitly forbids feature work.

## Section 4 — Stability fixes

Owner panel reload fix:

- Confirmed in code and by launch-gate static verification.
- `verseNav.jsx` now exposes `refetchVerse` and `applyVerseUpdate`.
- `verseOwnerPanelBlock.jsx` uses those paths instead of `window.location.reload()`.
- `4A_STATIC` passed:
  - `noReload=true`
  - `hasApplyVerseUpdate=true`
  - `hasRefetchVerse=true`

Tone/privacy card rendering:

- `VerseCreatorFlow.jsx` now renders tone description copy as line arrays instead of inline newlines.
- `index.css` now includes `.vc-toneCardDescLine`.
- `4B_STATIC` passed.

Additional stability fixes made during this pass:

- Fixed `builderConfig`/`builder_config` mismatch in verse creation.
- Fixed undefined `sendVerseId` usage in verse chat flow.
- Added owner-only announcement posting enforcement in API and validated it.
- `verse(...)` now rejects archived/non-active verses with `404`.
- `leaveVerse(...)` now resolves membership/subaccount correctly by `verseId`.
- Owners cannot leave their own user-created verse.
- `subAccCreation(...)` now reuses and reactivates an existing subaccount instead of failing on the live `verse_sub_accounts_user_versetype_unique` constraint.
- Replaced a direct `console.error(...)` with the repo logger in `identityModel.js`.

## Section 5 — Test suite results

Summary:

- Final matrix: `57` checks/tests
- `PASS`: `50`
- `PARTIAL`: `1`
- `BLOCKED`: `3`
- `FAIL`: `3`

Suite A:

- `A1` `PASS` — direct outsider entry to invite-only verse returned `403 VERSE_INVITE_ONLY`; outsider membership count stayed `0`.
- `A2` `PASS` — revoked invite preview returned `410 INVITE_REVOKED`.
- `A3` `PASS` — single-use invite allowed one join and rejected the second with `410 INVITE_EXHAUSTED`.
- `A4` `PASS` — member invite creation attempt returned `403`.
- `A5` `PASS` — non-owner admin patch returned `403 NOT_VERSE_OWNER`.
- `A6` `PASS` — duplicate slug returned `409 SLUG_TAKEN`.
- `A7` `PASS` — RLS probe returned `rowsVisibleToOutsider=[]`.

Suite B:

- `B1` `PASS` — verse creation returned `201`; owned membership row was active owner membership; payload version started at `1`.
- `B2` `PASS` — tone compilation behavior matched expectations:
  - intimate => feed `displayMode=stack`, messages atmosphere `intimate`
  - electric => feed `displayMode=grid`, messages atmosphere `open`
- `B3` `PASS` — invite preview and accept flow worked; member got one active membership and one subaccount.
- `B4` `PASS` — owner tone update succeeded; payload version advanced to `2`.
- `B5` `PASS` — `GET /verses/mine` grouped correctly for owner and member after join.

Suite C:

- `C1` `PASS` — predefined aesthetics verse entered successfully; `owner_user_id` remained `NULL`. Audit mismatch: live predefined slug is `aesthetics`, not `grunge`.
- `C2` `FAIL` — predefined join returned `201 Verse joined` and created `predefinedMembershipCount=1`. The brief expected no membership row.
- `C2_LEAVE` `PASS` — predefined leave deactivated the predefined subaccount.
- `C4` `FAIL` — predefined chat routing resolved to `aesthetics-global`, not raw `global`. It did avoid verse-id prefixing, but it did not meet the expected exact channel key.

Suite D:

- `D1` `BLOCKED` — no active moderation blocklist term in live `policy_config.textBlocklist`, so a real blocked create could not be executed.
- `D2` `BLOCKED` — same production moderation-config blocker for update-time moderation.
- `D3` `PASS` — clean create still succeeded after moderation wiring.

Suite E:

- `E1` `PASS` — member entry after join returned live payload successfully.
- `E2` `PASS` — expired invite preview returned `410 INVITE_EXPIRED`.
- `E3` `PASS` — archived verse entry returned `404`.
- `E4` `PASS` — unauthenticated invite preview still returned `200`.
- `E5` `PASS` — `cd rora-frontend && npm run build` completed successfully. Only chunk-size warnings remained.

Suite F:

- `F1_STATIC` `PASS` — non-owner owner-panel affordances are guarded in frontend code.
- `F2_API` `PASS` — announcement mode blocks member posting with `403 ANNOUNCEMENT_OWNER_ONLY`; owner posting still succeeds.
- `F2_STATIC` `PASS` — chat block contains owner-only client guard for announcement mode.
- `F3` `PASS` — member leave set membership inactive, removed joined entry, and deactivated the subaccount.
- `F4` `PASS` — rejoin after leave reused a single membership row and a single subaccount row.
- `F5` `PASS` — owner leave attempt returned `403 VERSE_OWNER_CANNOT_LEAVE`.

Suite G:

- `G1` `PASS` — owner config update propagated into live compiled payload fields:
  - `visibility='unlisted'`
  - name updated
  - tagline updated
  - chat atmosphere updated
- `G2` `PASS` — live verse, `GET /verses/mine`, and invite preview agreed on the updated identity.
- `G3` `PASS` — newly created owner verse appeared immediately in `GET /verses/mine`.
- `G4` `PASS` — joined verse appeared in the member’s joined list and not in owned.
- `G5` `PASS` — invite revoke was reflected in preview and the DB row `revoked_at`.

Suite H:

- `H1` `PASS` — Discover remained predefined-only while My Verses held instance rows.
- `H2` `PASS` — predefined verse owner governance remained guarded by frontend owner checks; predefined verse still had `owner_user_id=NULL`.
- `H3` `PASS` — public user-created verse could be entered directly but still did not appear in Discover. This matches current metadata-registry behavior.
- `H4` `PASS` — invite-only verse stayed out of outsider My Verses and Discover; direct entry blocked; token preview worked.

Suite I:

- `I1` `FAIL` — multi-member shared invite with `max_uses=10` exhausted early. Final run outcome:
  - one success for `membera`
  - three `INVITE_EXHAUSTED` rejections
  - `activeMemberCount=2`
- `I2` `PASS` — simultaneous accept on `max_uses=1` produced one success and one `INVITE_EXHAUSTED`.
- `I3` `PASS` — rapid successive config saves produced sane final state and `payloadVersion=5`.
- `I4` `PASS` — join during config update still produced a coherent final payload and valid membership.
- `I5` `PASS` — My Verses remained structurally sane at light scale.

Suite J:

- `J1` `PASS` — failed create paths returned structured errors:
  - duplicate slug => `409 SLUG_TAKEN`
  - invalid builder payload => `400 COMPILE_ERROR`
- `J2` `PASS` — failed join paths returned structured errors for revoked, expired, and invite-only conditions.
- `J3` `PASS` — failed owner config update paths returned structured errors for non-owner and malformed payload cases.
- `J4` `BLOCKED` — true browser-state recovery after failed create/join/config update could not be executed end-to-end because local browser/localhost automation was unreliable in this environment.

Static checks outside the suite names:

- `2D` `PASS` — join rate limit hit as designed.
- `2E_STATIC` `PASS` — invite preview `noindex` present.
- `4A_STATIC` `PASS` — owner panel no longer hard reloads.
- `4B_STATIC` `PASS` — tone card multiline rendering present.

## Section 6 — All files modified and created

Modified in this hardening pass:

- `backend-logic/moderationArch/moderationHooks.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/roraArch/models/verseHubModel.js`
- `backend-logic/roraArch/services/verseHubService.js`
- `backend-logic/scripts/phase8LaunchGate.mjs`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`
- `rora-frontend/src/pages/InviteAcceptPage.jsx`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/index.css`

Created in this hardening pass:

- `docs/reports/phase-8-hardening-report-2026-04-05.md`

Live database objects changed directly:

- `public.get_my_verses(bigint)`
- `public.has_active_subaccount_for_versetype(...)`
- `public.shares_active_user_created_verse(...)`
- `public.is_active_verse_member(...)`
- `public.verse_sub_accounts` select policy
- `public.verse_memberships` select policy
- `public.verse_invites` select/insert/update/delete policies

No migration files were created for those DB changes in this pass.

## Section 7 — Launch readiness verdict

Direct verdict:

- This system is **not ready for real users**.

Why:

- `C2` is still failing: predefined joins create membership rows even though the brief expects predefined behavior not to use verse-instance membership semantics.
- `I1` is still failing: multi-member invite use accounting exhausts a shared invite prematurely under light multi-user load.
- `D1` and `D2` are blocked: production moderation config does not currently expose an active text blocklist term, so blocked moderation behavior could not be validated live.
- `J4` is blocked: browser failure-recovery behavior was not fully executable in this environment, so launch sign-off is incomplete on the UI failure-state side.

Additional live-production findings that do not belong to the verse code path itself but still matter for a launch:

- Registration logs repeated `PGRST204` errors because Supabase schema cache cannot find `user_profiles.profile_visibility`.
- Tracker tripwire writes fail with `22P02 invalid input syntax for type uuid` when a numeric app user id is used.
- Verse event side-writes emit `Unknown verse: aesthetic_club` warnings for some user-created verse actions.
- `REDIS_URL` is not set, so rate limiting is currently in-memory and not suitable for multi-instance horizontal scale.

What must be true before any real user creates a verse:

- Multi-member invite accounting must be fixed and revalidated.
- Predefined join semantics must be made explicit and correct.
- Moderation rejection must be provably testable in the live policy config.
- Browser failure recovery must be validated in an environment with reliable UI automation or manual QA.
- Registration schema-cache drift should be cleaned up so onboarding is not logging live errors.

## Section 8 — Cross-surface consistency verdict

Verdict:

- For user-created verses, cross-surface consistency is materially improved and mostly correct.

What now agrees:

- `G1`, `G2`, `G3`, `G4`, and `G5` all passed.
- Live verse compiled payload, `GET /verses/mine`, and invite preview agreed on updated identity and visibility after owner edits.
- Owner updates no longer require a hard reload path in the frontend.
- Invite revocation state stayed consistent between preview and DB row state.

Known consistency limitations:

- Public user-created verses remain intentionally absent from Discover because Discover is still metadata-registry/predefined-only. `H3` passed under that current product behavior.
- Predefined surfaces still have unresolved semantics:
  - `C2` membership behavior
  - `C4` routing key exactness
- Browser-state recovery after failures (`J4`) remains unverified.

## Section 9 — Multi-member / lifecycle verdict

Verdict:

- User-created lifecycle behavior is mostly stable after the hardening fixes, but multi-member invite consumption is still not safe enough for launch.

What behaved correctly:

- `F3` member leave correctly inactivated membership and deactivated subaccount.
- `F4` rejoin reused the same membership/subaccount instead of duplicating them.
- `F5` owner stewardship is protected.
- `I2` limited invite race on `max_uses=1` behaved correctly.
- `I3` rapid owner saves produced a coherent final payload.
- `I4` join-during-update settled to one consistent final state.

Remaining lifecycle/concurrency bug:

- `I1` failed repeatedly across reruns. Even with `max_uses=10`, the invite exhausted well before the intended number of joins.
- Final run outcome was worse than earlier runs:
  - expected active members after four joins plus owner: `5`
  - actual active members: `2`
- This is a hard blocker for any real multi-member beta because basic invite sharing is not trustworthy yet.

## Section 10 — Beta-launch blockers vs post-beta follow-ups

Hard blockers before real users:

- `C2` predefined join semantics are wrong for the expected model.
- `I1` multi-member invite exhaustion under light load.
- `D1` and `D2` cannot be proven in production because moderation config lacks a live blocklist term.
- `J4` browser recovery after failures still needs real UI validation.
- Registration schema-cache drift on `user_profiles.profile_visibility`.

Acceptable beta follow-ups only if the blockers above are resolved first:

- `C4` predefined chat routing exact key mismatch, if confirmed not to break historical chat continuity. Current behavior avoids verse-id prefixing but uses `aesthetics-global`.
- Hero image moderation remains deferred because the current surface is a raw URL field and there is no dedicated upload moderation path in this hardening scope.
- Tracker tripwire UUID mismatch.
- Verse event side-write warning `Unknown verse: aesthetic_club`.
- `REDIS_URL` absence, if beta remains single-instance and that deployment assumption is explicit.

## External analysis appendix — notable non-suite findings

- Live `verses` schema still lacks `created_at`; RPC logic had to be patched around that drift.
- The brief contains at least two audit mismatches against live reality:
  - route grep expects literal `verses/...` strings
  - predefined aesthetics slug is not `grunge`
- The final hardening pass improved user-created verse stability significantly, but the remaining failures are concentrated in exactly the places that matter most for launch confidence:
  - predefined special-case semantics
  - shared invite consumption under load
  - live moderation-block verification
  - failure-state QA completeness
