You are implementing a system-level transition for Rora’s Backer Badge feature.

Read the existing backer badge system report and treat it as current source-of-truth context for how the feature works today.

This is NOT a badge redesign task.
This is NOT a profile UI redesign task.
This is NOT a “clean up whatever you want” task.

This is a logic and system change only:
we are transitioning the grant path from a single shared env-based backer key to unique one-time claim codes.

The current badge visuals and shared badge rendering are OFF LIMITS.
Do not redesign, restyle, replace, or “improve” the badge UI.
Do not touch the SVG design, badge appearance, gradients, sizing, or visual treatment.
Do not alter the semantic meaning of the badge.
Only modify UI where necessary to support code redemption inputs and error/success handling.

Hard constraint:
- `rora-frontend/src/components/BackerBadge.jsx` is visually off-limits
- `rora-frontend/src/components/BackerBadge.css` is visually off-limits
- existing username rendering surfaces should remain intact unless a contract-preserving code change is absolutely necessary
- preserve the current shared rendering primitive approach (`UsernameWithBadge`)

==================================================
GOAL
==================================================

Replace the current shared `KICKSTARTER_BACKER_KEY` claim model with a secure unique-code claim system while preserving the existing entitlement/display architecture.

The current system already works and has the correct meaning:
- the badge is a permanent account-level entitlement
- display visibility is controlled per subaccount
- the badge appears across subaccount/profile surfaces
- non-backers cannot meaningfully use the visibility toggle
- signup currently accepts optional `backerKey`
- existing users can currently only be granted via internal script

All of that must remain conceptually correct after the transition.

The thing that must change is HOW entitlement is granted.

==================================================
CURRENT INVARIANTS TO PRESERVE
==================================================

Preserve all of the following exactly:

1. Entitlement model
- `rora.is_backer` remains the canonical ownership check
- `rora.backer_badge_tier` remains part of the entitlement contract
- `rora.backer_badge_granted_at` remains the canonical grant timestamp
- `rora.backer_badge_source` remains the canonical grant source
- a valid grant must survive across sessions and profiles

2. Visibility model
- `verse_sub_accounts.show_backer_badge` remains subaccount-specific
- hiding the badge on a subaccount must not revoke main-account entitlement
- new subaccounts must still default to `show_backer_badge = true`
- main account profile should remain permanently badged for entitled users

3. Permission model
- future privilege checks must use `is_backer` and optionally `backer_badge_tier`
- NEVER use `show_backer_badge` or `shouldShowBackerBadge` as a privilege gate

4. API contract behavior
- main profile payload must still expose backer entitlement fields
- subaccount and verse payloads must still expose display-safe derived fields
- `/rora/main/cockpit` row shape must stay compatible
- `/rora/main/cockpit/backer-badge` must remain owner-scoped and entitlement-gated

5. Frontend behavior
- signup flows must continue accepting optional `backerKey`
- `UsernameWithBadge` remains the shared rendering primitive
- existing badge appearance must remain untouched
- non-backers should still not meaningfully interact with the per-subaccount toggle

6. Security rule
- raw codes must never be stored in the database
- avoid introducing code enumeration leaks where possible

==================================================
NEW TARGET MODEL
==================================================

Replace the shared env-key validation path with unique one-time claim codes.

New model:
- each eligible Kickstarter backer gets a unique code
- a code may be redeemed once
- when redeemed successfully, it grants permanent main-account badge entitlement
- code redemption must support:
  A) new users during signup
  B) existing logged-in users from settings/account area
- existing already-granted backers must remain valid and untouched

We are not deleting the entitlement model.
We are replacing the claim mechanism.

==================================================
RECOMMENDED IMPLEMENTATION STRATEGY
==================================================

Implement this in a careful staged way.

----------------------------------
A. Add claim-code persistence
----------------------------------

Create a new table for unique badge claim codes, something like:

`backer_claim_codes`

Recommended fields:
- `id bigserial primary key`
- `code_hash text not null unique`
- `code_prefix text null`
- `code_last4 text null`
- `badge_tier text not null default 'kickstarter_gradient'`
- `grant_source text not null default 'kickstarter_code_v1'`
- `status text not null default 'active'`
- `claimed_by_user_id bigint null`
- `claimed_at timestamptz null`
- `reserved_for_signup_token text null`
- `reserved_at timestamptz null`
- `reservation_expires_at timestamptz null`
- `issued_to_email text null`
- `issued_to_kickstarter_backer_id text null`
- `metadata jsonb not null default '{}'::jsonb`
- `revoked_at timestamptz null`
- `revoke_reason text null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

Use a CHECK constraint or controlled contract logic for valid statuses:
- `active`
- `reserved`
- `redeemed`
- `revoked`
- optional `expired` if you want explicit expiration handling

Store only the hash.
Do not store the raw code.

Add indexes that make sense for:
- code lookup by hash
- status lookups
- claimed_by_user_id
- reservation cleanup

Also add migration SQL in the repo properly.
Do not rely only on live DB edits.

----------------------------------
B. Add claim-code contract helpers
----------------------------------

Extend or add source-of-truth helpers near the current backer badge contract surface.

The current safe contract center is:
- `backend-logic/roraArch/contracts/backerBadge.js`

Build claim-code utilities there or in a closely-related contract module.

Suggested helper responsibilities:
- normalize incoming claim code input
  - trim
  - uppercase/lowercase canonicalization as appropriate
  - optionally strip spaces/hyphens for user-friendly paste behavior
- hash claim code securely
- build new grant values
  - still writes:
    - `is_backer: true`
    - `backer_badge_tier`
    - `backer_badge_granted_at`
    - `backer_badge_source`
- validate claim code state
- reserve a claim code for signup
- finalize a reserved claim code into a redeemed grant
- redeem a claim code directly for an existing authenticated user

Preserve the existing entitlement normalization and display derivation helpers.
Do not destabilize the read/display contracts.

----------------------------------
C. Signup transition model
----------------------------------

The current signup flows accept optional `backerKey`.
Keep that field name for compatibility.
Treat it as the claim code input now.

Critical requirement:
preserve atomic badge entitlement persistence on account creation.

The current report explicitly notes that signup storage behavior is structurally coupled to badge grant behavior.
Do not replace this with a sloppy non-atomic sequence.

Implement a reservation/finalization pattern for signup flows:

For email/password signup completion and OAuth signup completion:
1. if `backerKey` is blank:
   - proceed normally, unchanged
2. if `backerKey` is present:
   - normalize it
   - atomically reserve the claim code against the pending signup token (or equivalent onboarding token)
   - if reservation fails, return a clear invalid/unavailable/already-used error
3. create the user
4. finalize the reservation:
   - mark claim code redeemed
   - set `claimed_by_user_id`
   - set `claimed_at`
   - produce `backerBadgeGrant`
5. persist badge grant on the created user as part of the signup completion path
6. if signup creation fails after reservation, release or expire the reservation safely

Important:
- invalid code should still block only when the field is filled
- blank field should still allow normal signup
- preserve the existing “optional field” semantics

If the current implementation path requires direct insert for atomic badge persistence, preserve that logic.
Do not accidentally regress into a race-prone split flow.

----------------------------------
D. Existing-user self-serve redeem path
----------------------------------

Add a proper self-serve redeem path for users who already have Rora accounts.

Current state:
existing-user remediation is script-based only.
We now want a real account-level claim route.

Implement:
- authenticated backend route for logged-in user backer code redemption
- account/settings surface to submit the code

Rules:
- if user already has `is_backer = true`, reject with a clear already-entitled response
- if code is invalid, used, revoked, or unavailable, return a clear stable error
- if valid, atomically:
  - redeem the code
  - grant the entitlement on `rora`
  - keep the current badge display/toggle system unchanged

This redeem path should be account-level, not verse-specific.
Do not bury it inside verse-only logic.
Use the Rora main/account/settings area.

You may add minimal UI for this claim form.
But this is a logic task, not a visual redesign task.
Keep the UI small and consistent with existing settings patterns.

----------------------------------
E. Existing already-granted backers
----------------------------------

Do not disturb users already marked as backers.

Anyone already granted under the shared-key model must remain valid.
Preserve their existing `backer_badge_source`, likely `kickstarter_key_v1`.

New code-based claims should use a new source value such as:
- `kickstarter_code_v1`

Do not backfill or rewrite existing users unless absolutely necessary.
This is a forward transition, not a destructive migration.

----------------------------------
F. Transitional compatibility / rollout safety
----------------------------------

Implement a temporary rollout mode switch if useful and not overly invasive.

Example:
- `BACKER_CLAIM_MODE=shared_key|codes_only|hybrid`

Preferred rollout behavior:
- default to `codes_only` once complete
- allow `hybrid` temporarily if needed for safe rollout/testing

In hybrid mode:
- unique codes are preferred
- optionally allow legacy shared-key validation only if explicitly enabled

Important:
design this so the shared key path can be retired cleanly after rollout.
Do not leave a messy double-system without a clear off switch.

If hybrid mode adds too much complexity relative to the repo’s patterns, implement `codes_only` cleanly and leave the legacy path removed or isolated.
Use judgment, but optimize for maintainability.

----------------------------------
G. Admin / ops tooling
----------------------------------

Add or update internal tooling for operational use.

Needed tools:
1. batch code generation script
   - generate N unique raw codes
   - store only hashes in DB
   - export raw codes to CSV/JSON for Kickstarter fulfillment
   - support specifying badge tier/source/metadata if helpful

2. code import script
   - allow importing pre-generated codes if needed

3. revoke / inspect / reissue support
   - at minimum, a script or clear path to inspect code state and revoke if needed

4. preserve the existing manual badge grant tooling where useful
   - `grantBackerBadge.js` can still exist as a separate ops override
   - do not remove useful operator tooling without reason

Keep operator tooling internal.
No need to build a whole admin dashboard.

----------------------------------
H. API and payload preservation
----------------------------------

Preserve current read contracts.
Do not casually reshape payloads.

The following backend surfaces currently expose badge state and must remain compatible:
- session/auth payloads
- main profile payload
- `/rora/main/cockpit`
- owned subaccount profile/content payloads
- verse/native profile payloads

Maintain derived display fields:
- `isBacker`
- `backerBadgeTier`
- `showBackerBadge`
- `shouldShowBackerBadge`

The frontend’s tolerance for both snake_case and camelCase is not permission to create drift.
Keep contracts clean.

----------------------------------
I. Frontend scope
----------------------------------

Allowed frontend changes:
- keep signup `backerKey` input working against the new code system
- add minimal existing-user redeem UI in account/settings
- surface backend claim errors/success states cleanly

Not allowed:
- changing badge appearance
- changing badge component styling
- redesigning profile username rendering
- touching badge gradients, shape, SVG, or CSS visuals
- broad UI cleanup unrelated to code redemption

Treat badge visuals as frozen.

----------------------------------
J. Error contract guidance
----------------------------------

Add stable backend error codes for:
- invalid claim code
- claim code unavailable
- claim code already redeemed
- claim code revoked
- user already has entitlement
- reservation expired / reservation invalid
- claim mode unavailable if applicable

Map them cleanly in frontend claim/signup UI.

Be careful about not leaking unnecessary detail that enables enumeration.
But still provide enough clarity for real users/support workflows.

----------------------------------
K. Verification requirements
----------------------------------

You must verify carefully because this change touches auth/onboarding/state ownership.

At minimum verify:

1. Signup flows
- signup without `backerKey` still works
- signup with valid unique code grants badge
- signup with invalid code fails clearly
- signup with already-used code fails clearly
- OAuth completion path works with valid code
- OAuth completion path works without code
- reservation cleanup works if signup fails mid-flow

2. Existing-user redeem
- logged-in non-backer can redeem a valid code
- already-badged user cannot redeem again
- invalid/used/revoked code is rejected
- successful redeem updates session/account state correctly

3. Existing badge invariants
- `is_backer` remains canonical ownership
- `show_backer_badge` toggle still works
- hiding the badge on one subaccount does not affect entitlement
- new subaccounts still default to showing badge
- main account profile remains permanently badged

4. Payload compatibility
- cockpit rows remain usable by overview, verse settings, and self-profile readers
- verse-native payloads still expose badge state correctly
- session contract still exposes `isBacker` and `backerBadgeTier`

5. Tooling
- code generation script works
- export output is usable for Kickstarter fulfillment
- raw codes are not stored in DB
- hashes are stored correctly

6. Builds/checks
- run syntax checks
- run backend tests relevant to the feature
- run frontend build
- note any unrelated pre-existing repo/test noise separately without conflating it with this feature

==================================================
SUGGESTED FILES / SURFACES TO START FROM
==================================================

Backend safe starting points:
- `backend-logic/roraArch/contracts/backerBadge.js`
- `backend-logic/roraArch/services/authOnboardingService.js`
- `backend-logic/roraArch/models/authOnboardingModel.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
- `backend-logic/roraArch/services/subaccountContentService.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/schemas/registerSchema.js`
- `backend-logic/roraArch/schemas/signupCompleteProfileSchema.js`
- existing internal scripts around backer badge grant

Frontend safe surfaces:
- signup pages already using `backerKey`
- account/settings surface for adding minimal claim form
- do NOT alter badge visuals

==================================================
IMPORTANT NON-GOALS
==================================================

Do NOT:
- redesign the badge
- change badge SVG/CSS
- rename the feature semantically into a verification badge
- collapse entitlement into verse/subaccount visibility
- gate privileges using display booleans
- rewrite unrelated auth architecture
- refactor large swaths of frontend just because you are there
- casually change cockpit payload shapes
- remove useful existing operator tooling without replacement

==================================================
DELIVERABLES
==================================================

Please implement the transition fully and provide:

1. Migration SQL / migration files
2. New claim-code schema + model/contract logic
3. Updated signup flow using unique code reservation/finalization
4. Existing-user redeem route + minimal UI surface
5. Internal batch code generation/export tooling
6. Any additional revoke/inspect tooling you add
7. Clear summary of:
   - files changed
   - why each was changed
   - how the old shared-key path was transitioned
   - what invariants were preserved
   - what validation/build/test commands were run
   - any unrelated pre-existing failures/noise

==================================================
IMPLEMENTATION QUALITY BAR
==================================================

This is not a brute-force patch task.
This is a careful system transition.

Think in terms of:
- preserving invariants
- minimizing contract drift
- preventing race conditions
- keeping the current badge meaning intact
- keeping the current badge visuals untouched
- supporting long-term ops and fulfillment sanity

When in doubt, preserve the existing architecture and swap the claim mechanism cleanly rather than inventing a second badge system.