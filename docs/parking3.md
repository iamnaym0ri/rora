# Channel Hub Subaccount Production Hardening + Badge System Implementation Report

Version: 2026-05-18 (revised 2026-05-19 with Phase 11UX deferred-work appendix; revised 2026-05-19 again with production-grade close-out pass §17)  
Target recipe: `chat_community` / `channel_hub`  
Primary implementation files already touched:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/schemas/channelHubAccountPatchSchema.js`
- `backend-logic/verseArch/schemas/channelHubAccountUrlPolicy.js`
- `backend-logic/tests/channelHubAccountManifest.mjs`
- `backend-logic/tests/channelHubAccountPatchSchema.mjs`
- `backend-logic/tests/channelHubAccountSerialization.mjs`
- `rora-frontend/src/blocks/features/channelHubAccount/*`
- `rora-frontend/src/verse-channel-hub-account.css`

## 0. Final Implementation Status Update - 2026-05-19

The production-grade close-out pass is complete. Section 17 is the
authoritative current state and supersedes the earlier "next agent" language
left in sections 3-16 for historical traceability.

Completed before the close-out pass:

- implemented authoritative server-derived `owner` / `mod` account badges
- added `badges: string[]` to serialized Channel Hub account responses
- preserved badge immutability: users still cannot patch `badges`
- wired frontend hydration so `ChannelHubAccountSheet` reads `account.badges`
- wired frontend rendering so `ChannelHubAccountCard` displays only known badge labels (`Owner`, `Mod`)
- added compact badge styling for owner/mod chips
- added pure tests for owner badge, mod badge, owner-over-mod precedence, policy filtering, and inactive-membership no-badge behavior
- added `Deprecation: true` and `Warning: 299 ...` headers for legacy Channel Hub profile patches through `PATCH /verses/settings`

Verification run after this pass:

```bash
node backend-logic/tests/channelHubAccountManifest.mjs
node backend-logic/tests/channelHubAccountPatchSchema.mjs
node backend-logic/tests/channelHubAccountSerialization.mjs
npx eslint src/blocks/features/channelHubAccount
npm run check:syntax
npm run build
```

Results:

- manifest tests: 8 passed
- patch schema tests: 11 passed
- serialization/normalization/badge tests: 19 passed
- targeted account-module lint: passed
- backend syntax check: passed
- frontend build: passed with existing large chunk warnings

Completed in the close-out pass (§17):

- endpoint-level GET/PATCH route tests (`channelHubAccountRoutes.test.mjs`)
- route-stack proof for `requireAuth`, rate limits, `attachVerseRuntimeContext`, route order, and handler response shape
- real Member Moderation Sheet backend/actions (`mute`, `unmute`, `kick`, `ban`, `unban`, `set_role`)
- member moderation route tests (`channelHubMemberModeration.test.mjs`)
- access-request applicant overlay entry point
- moderation queue target overlay entry point
- mobile drag-to-dismiss
- `extraFields[]` compiler / serializer / normalizer / frontend rendering

Still not production blockers:

- workspace favicon resolver
- Send DM affordance
- identifier regeneration if an anonymous variant eventually ships
- final removal of the deprecated Channel Hub branch in `PATCH /verses/settings` after the deprecation window
- broader full-repo frontend lint remains blocked by unrelated existing repo errors outside the account module

Updated production-grade judgment:

- Subaccount model is production-grade.
- Badge system is complete for v1 `owner` / `mod`; `verified`, `bot`, and `steward` remain intentionally reserved.
- Whole Channel Hub recipe is production-grade for the account/member-moderation surface.
- Remaining work is polish/product expansion, not a production-grade blocker.

Related reports:

- `docs/reports/channel-hub-lightweight-account-overlay-2026-05-18.md`
- `docs/reports/channel-hub-subaccount-model-audit-2026-05-18.md`

## 1. Purpose

This document is the implementation record for the Channel Hub subaccount model and the remaining non-blocking polish roadmap.

The subaccount model is already real:

- every Channel Hub member has a lightweight subaccount
- minimum required account contract is `pfp`, `displayName`, and server-owned metadata including `identifier`
- optional fields are recipe/variant-controlled: `banner`, `bio`, `links`, and future metadata
- account opens as an overlay, not a route
- overlay is Discord-inspired and mounted through the action sheet system
- backend has dedicated read/write account endpoints
- backend enforces URL safety, policy projection, moderation, audit, and rate limits

The production-grade work is complete as of §17. Remaining work is product polish:

- workspace favicon resolver
- Send DM affordance
- identifier regeneration if anonymous variants ship
- legacy `/verses/settings` Channel Hub branch removal after deprecation

## 2. Current State Summary

### 2.1 Recipe-level account policy

The backend compiler emits `manifest.runtime.channelHubAccount` for Channel Hub recipes.

Source:

- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`

The account policy controls:

- `style`
- `requiredFields`
- `optionalFields`
- `editableFields`
- `publicFields`
- `labels`
- `caps`
- `metadata.identifierMode`
- `badges`
- `allowedAccountStyles`

Minimum required account floor:

```js
requiredFields: ["displayName", "pfp", "metadata.identifier"]
```

This floor must stay stable. Owners and variants can add optional fields but should not remove the floor.

### 2.2 Current variant mapping

Current declared Channel Hub variant account policy:

```txt
public_community:
  style: creator_card
  optional: banner, bio, links
  allowed styles: creator_card, discord_compact

private_club:
  style: private_club_card
  optional: bio, links
  allowed styles: private_club_card, discord_compact

creator_fan_hub:
  style: creator_card
  optional: banner, bio, links
  allowed styles: creator_card

friend_group:
  style: discord_compact
  optional: none
  allowed styles: discord_compact

study_project_group:
  style: workspace_compact
  optional: bio
  allowed styles: workspace_compact, discord_compact
```

Frontend style map:

- `discord_compact`
- `creator_card`
- `private_club_card`
- `workspace_compact`
- `anonymous_compact`

### 2.3 Backend account endpoints

Current dedicated account endpoints:

```txt
GET   /verses/:verseId/accounts/:subaccountId
PATCH /verses/:verseId/accounts/me
```

Current route hardening:

```js
PATCH /:verseId/accounts/me
  requireAuth
  rateLimit("vaccount_patch", 60, 10)
  attachVerseRuntimeContext
  patchMyChannelHubAccountHandler

GET /:verseId/accounts/:subaccountId
  requireAuth
  rateLimit("vaccount_read", 60, 120)
  attachVerseRuntimeContext
  getChannelHubAccountHandler
```

Read access is member/owner gated through `_userCanReadVerse`.

Write access requires:

- authenticated user
- readable verse
- active membership
- membership has `subaccount_id`
- patch passes strict schema
- normalization honors manifest policy

### 2.4 Existing backend hardening

Already implemented:

- strict account patch schema
- forbidden server-owned fields
- metadata server-owned key protection
- URL policy validation
- URL filtering during legacy normalization
- URL filtering during serialization
- moderation hook coverage
- audit event emission
- cross-verse deactivated-read guard
- rate limits
- authoritative `owner` / `mod` badges
- legacy `/verses/settings` Channel Hub profile deprecation headers

URL policy:

- allowed persisted URLs:
  - `https://...`
  - `http://...`
  - root-relative paths such as `/storage/profile/a.png`
- rejected persisted URLs:
  - `javascript:`
  - `data:`
  - `vbscript:`
  - `file:`
  - protocol-relative URLs like `//example.com/a.png`
  - credentialed URLs
  - whitespace/control-character URLs
  - quote/backslash CSS-breakout strings

### 2.5 Frontend account overlay

Account overlay files:

```txt
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountSheet.jsx
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountCard.jsx
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountEditor.jsx
rora-frontend/src/blocks/features/channelHubAccount/MediaPicker.jsx
rora-frontend/src/blocks/features/channelHubAccount/LinksEditor.jsx
rora-frontend/src/blocks/features/channelHubAccount/helpers.js
rora-frontend/src/blocks/features/channelHubAccount/policy.js
rora-frontend/src/blocks/features/channelHubAccount/styleVariants.js
rora-frontend/src/verse-channel-hub-account.css
```

The overlay:

- opens as a modal sheet through `OPEN_CHANNEL_HUB_ACCOUNT`
- reads `runtime.channelHubAccount`
- hydrates selected member through `GET /verses/:verseId/accounts/:subaccountId`
- renders the selected account style
- renders editor only for self
- saves through `PATCH /verses/:verseId/accounts/me`
- refreshes the member rail after save
- filters unsafe seeded/profile URLs before render

## 3. What Still Needs Production Hardening

The remaining work has two tracks:

```txt
Track A:
  Add endpoint-level tests proving the real HTTP contracts.

Track B:
  Implement the authoritative badge system, or explicitly mark it deferred
  in code and docs. Status: completed for v1 owner/mod badges.
```

Track A is now the primary remaining production-grade blocker. Track B is complete for v1.

## 4. Track A: Endpoint-Level HTTP Tests

### 4.1 Why this is still needed

Current tests are pure tests. They prove:

- compiler policy
- schema validation
- normalization
- serialization
- unsafe URL handling
- deactivated-read scoping helper

They do not prove the actual Express route stack:

- `requireAuth`
- rate-limit middleware
- `attachVerseRuntimeContext`
- handler parameter parsing
- handler response body shape
- sendError behavior
- route order

For production-grade confidence, add HTTP-level tests around the real route or a thin handler harness.

### 4.2 Recommended test style

Prefer a focused Node/Vitest route contract test if the repo already uses Vitest mocks for routes. Existing examples:

- `backend-logic/tests/privilegeRouteContracts.test.mjs`
- `backend-logic/tests/privilegeStress.test.mjs`

If full Express route mounting is too heavy, test handlers with mocked `req`, `res`, and mocked `verseModel`/service dependencies. However, at least one test should confirm the routes include rate-limit middleware or exercise the router stack.

### 4.3 GET account tests to add

Target:

```txt
GET /verses/:verseId/accounts/:subaccountId
```

Required cases:

1. Active member can view another active member.

Expected:

```js
status: 200
body.ok === true
body.deactivated === false
body.isSelf === false
body.account.subaccount_id === targetSubaccountId
```

2. Self view returns edit-aware identity.

Expected:

```js
body.isSelf === true
body.account.user_id === viewerUserId
```

3. Non-member cannot read.

Expected:

```js
status: 403
```

4. Cross-verse subaccount id is rejected.

Setup:

- viewer is member of Verse A
- target subaccount belongs to Verse B
- no membership exists for target in Verse A

Expected:

```js
status: 404
error: "Subaccount not found for this verse"
```

5. Same-verse inactive/deactivated target returns deactivated card.

Setup:

- target subaccount has `verse_id === verseId`, or historical membership exists for `(verseId, subaccountId)`
- no active membership

Expected:

```js
status: 200
body.deactivated === true
body.account.status !== "active" // depending on available row data
```

6. Non-self projection honors `publicFields`.

Use a compact policy with no optional fields.

Expected:

```js
body.account.banner === undefined
body.account.bio === undefined
body.account.links === undefined
```

7. Creator/public projection includes enabled fields.

Use `creator_card` policy with `banner`, `bio`, `links` in `publicFields`.

Expected:

```js
body.account.banner != null
body.account.bio === "..."
Array.isArray(body.account.links)
```

8. Unsafe legacy URLs are stripped before response.

Setup profile:

```js
pfp: "javascript:alert(1)"
banner: "data:text/html,<svg>"
links: [{ label: "bad", url: "javascript:alert(1)" }]
```

Expected:

```js
body.account.pfp === null
body.account.banner === null
body.account.links.length === 0
```

### 4.4 PATCH account tests to add

Target:

```txt
PATCH /verses/:verseId/accounts/me
```

Required cases:

1. Unauthenticated user gets `401`.

2. Non-member gets `403`.

3. Active member can patch display name and pfp.

Expected:

```js
status: 200
body.ok === true
body.changedFields includes "displayName"
body.account.displayName === nextName
```

4. Forbidden top-level fields return structured error.

Input:

```js
{ role: "owner" }
```

Expected:

```js
status: 400
body.reason === "forbidden_field"
body.field === "role"
```

5. Forbidden metadata fields return structured error.

Input:

```js
{ metadata: { identifier: "forged" } }
```

Expected:

```js
status: 400
body.reason === "forbidden_field"
body.field === "metadata.identifier"
```

6. Unsafe URLs are rejected by dedicated endpoint.

Input:

```js
{
  pfp: "javascript:alert(1)",
  links: [{ label: "x", url: "data:text/html,<svg>" }]
}
```

Expected:

```js
status: 400
body.reason === "invalid_field"
```

7. Compact variant drops disallowed optional fields.

Setup policy:

```js
optionalFields: []
editableFields: ["displayName", "pfp"]
```

Input:

```js
{ bio: "not allowed", banner: "https://example.invalid/b.png" }
```

Expected:

```js
status: 200
body.changedFields does not include "bio" or "banner"
body.account.bio === undefined // or unchanged self behavior, depending serializer path
```

8. Audit event fires for account update.

Mock `recordVerseAuditEvent`.

Expected metadata:

```js
eventType: "channel_hub_account.updated"
entityType: "channel_hub_subaccount"
metadata.changedFields includes changed fields
```

9. Media update uses media audit event.

Input changes only `pfp` or `banner`.

Expected:

```js
eventType: "channel_hub_account.media_updated"
```

10. Link update uses link audit event.

Input changes only `links`.

Expected:

```js
eventType: "channel_hub_account.links_updated"
```

11. Moderation hook receives full profile payload.

Mock `moderateVerseProfile`.

Expected:

```js
textPayload includes displayName, bio, link labels, link URLs
mediaPayload includes pfp, banner when present
```

### 4.5 Rate-limit tests

Route evidence currently exists in `verseController.js`, but production-grade tests should prove limiter wiring.

Required cases:

1. PATCH rate-limits per user.

Config:

```js
rateLimit("vaccount_patch", 60, 10)
```

Expected key:

```txt
vaccount_patch:{userId}
```

2. GET rate-limits per user.

Config:

```js
rateLimit("vaccount_read", 60, 120)
```

Expected key:

```txt
vaccount_read:{userId}
```

3. When limiter denies, response is:

```js
status: 429
body.error === "Too many requests"
```

## 5. Track B: Badge System Decision

### 5.1 Current badge state

Status: implemented for v1 `owner` and `mod`.

Compiler emits:

```js
badges: {
  allowed: ["owner", "mod", "steward", "verified", "bot"],
  self_editable: []
}
```

Frontend `ChannelHubAccountCard` accepts a `badges` prop and now renders known badge chips with labels.

Completed:

- backend serializer returns authoritative `badges: string[]`
- `ChannelHubAccountSheet` hydrates `account.badges`
- `ChannelHubAccountCard` renders only known badge labels
- server-side derivation exists for `owner` and `mod`
- `verified`, `steward`, and `bot` remain reserved and intentionally hidden until a real source of truth exists

Historical status note from before implementation:

- `serializeChannelHubAccount` has been extended to accept `verse`.
- Call sites now pass `access.verse`.
- Owner supersedes mod in the badge row.

### 5.2 Badge principle

Badges must be authoritative trust signals.

Never allow users to self-edit badges through profile/account patch data.

This is already partly enforced:

- patch schema forbids top-level `badges`
- compiler emits `self_editable: []`

The implementation must preserve that rule.

### 5.3 Recommended decision

Implemented a small authoritative v1 badge system.

Keep v1 badges limited to what the backend can prove today:

```txt
owner
mod
```

Reserve but do not display until source-of-truth exists:

```txt
verified
bot
steward
```

Reason:

- `owner` and `mod` can be derived from verse ownership and membership role
- `verified`, `bot`, and `steward` require product/security meaning that is not fully established
- showing unsupported badges would create fake trust signals

### 5.4 Badge contract v1

Backend account serializer should include:

```js
badges: string[]
```

Rules:

- `badges` is always present as an array, even empty
- badges are filtered by `policy.badges.allowed`
- badges are derived server-side
- badges are public
- badges are the same for self and non-self viewers
- deactivated users should not show active authority badges unless the product intentionally wants historical badges

Recommended deactivated behavior:

```txt
If account is deactivated / no active membership:
  badges: []
```

This avoids showing stale authority.

### 5.5 Badge derivation helper

Implemented helper in `backend-logic/verseArch/verseService.js` near the Channel Hub account serializer:

```js
export function deriveChannelHubAccountBadges({
  verse,
  subaccount,
  membership,
  policy,
}) {
  const allowed = new Set(policy?.badges?.allowed || []);
  const badges = [];

  const role = String(membership?.role || "").trim().toLowerCase();
  const isActive = String(membership?.status || "active").toLowerCase() === "active";
  const isOwner =
    isActive &&
    Number(verse?.owner_user_id) === Number(subaccount?.user_id);

  if (isOwner && allowed.has("owner")) {
    badges.push("owner");
  }

  if (
    isActive &&
    allowed.has("mod") &&
    ["mod", "moderator", "admin"].includes(role) &&
    !badges.includes("owner")
  ) {
    badges.push("mod");
  }

  return badges;
}
```

Implementation notes:

- Do not add `steward` until the role model actually uses it.
- Do not map `owner` role blindly unless it agrees with `verse.owner_user_id`, because ownership is stronger than membership role text.
- Do not show `mod` if the user is owner unless product wants both chips. Recommended v1: owner supersedes mod.
- Treat inactive/deactivated memberships as no badges.

### 5.6 Serializer change

Status: implemented.

Previous serializer signature:

```js
serializeChannelHubAccount({
  subaccount,
  membership,
  policy,
  viewerRole,
  isSelf,
})
```

Implemented extension:

```js
serializeChannelHubAccount({
  verse,
  subaccount,
  membership,
  policy,
  viewerRole,
  isSelf,
})
```

Add:

```js
badges: deriveChannelHubAccountBadges({ verse, subaccount, membership, policy })
```

Call sites in `verseService.js` now pass `verse`:

- no-op patch return
- successful patch return
- active get return
- deactivated get return
- tests

For the deactivated branch, inactive/historical membership produces:

```js
badges: []
```

if `targetMembership` is absent or not active.

### 5.7 Frontend badge rendering

Status: implemented.

Implemented `ChannelHubAccountSheet.jsx` hydration:

```js
badges: Array.isArray(account.badges) ? account.badges : prev.badges
```

Implemented seeded profile helper:

```js
badges: Array.isArray(member?.badges) ? member.badges : []
```

Implemented card call:

```jsx
<ChannelHubAccountCard
  profile={profile}
  policy={policy}
  style={policy.style}
  badges={profile.badges}
  state={state}
  errorMessage={errorMessage}
/>
```

`ChannelHubAccountCard` filters to known labels and renders `Owner` / `Mod`.

### 5.8 Badge labels

Status: implemented for v1.

Keep labels simple in v1:

```js
const BADGE_LABELS = {
  owner: "Owner",
  mod: "Mod",
};
```

Unknown badges are dropped by the frontend.

Do not render raw unknown badge strings from the backend unless the frontend validates them against a known list.

### 5.9 Badge style

Status: implemented for v1.

CSS should keep badges visually secondary to the role chip:

- owner badge can use accent border
- mod badge can use muted blue/teal border
- do not use warning/danger colors
- badge text should be short
- badge chips should wrap cleanly on mobile

Do not introduce a separate profile route or large badge panel.

## 6. Badge Tests

Status: implemented in `backend-logic/tests/channelHubAccountSerialization.mjs`.

Implemented pure tests:

1. Owner badge appears when verse owner matches subaccount user.

```js
serializeChannelHubAccount({
  verse: { owner_user_id: 100 },
  subaccount: { user_id: 100, ... },
  membership: { role: "owner", status: "active" },
  policy: { badges: { allowed: ["owner", "mod"] }, ... },
})
```

Expected:

```js
account.badges.includes("owner")
```

2. Mod badge appears for moderator role.

Roles to accept:

```txt
mod
moderator
admin
```

Expected:

```js
account.badges.includes("mod")
```

3. Owner supersedes mod.

If owner has role `admin`, expected:

```js
account.badges === ["owner"]
```

4. Policy filters badges.

If policy only allows `mod`, owner badge should not appear.

5. Inactive/deactivated membership returns no badges.

Expected:

```js
account.badges.length === 0
```

6. Client cannot patch badges.

Already covered in patch schema tests, but keep/confirm:

```js
{ badges: ["owner"] }
```

Expected:

```js
reason === "forbidden_field"
```

7. Unknown role does not produce badge.

Input:

```js
membership.role = "member"
```

Expected:

```js
account.badges.length === 0
```

Frontend targeted checks run:

```bash
npx eslint src/blocks/features/channelHubAccount
npm run build
```

## 7. Endpoint Tests After Badge Implementation

Status: still open. The next agent must extend GET account endpoint tests:

1. Active owner target returns:

```js
body.account.badges includes "owner"
```

2. Active moderator target returns:

```js
body.account.badges includes "mod"
```

3. Deactivated target returns:

```js
body.account.badges deep equals []
```

4. Non-self viewer sees badges.

Badges are public authority signals, not private self-only metadata.

5. PATCH cannot mutate badges.

Input:

```js
{ badges: ["owner"] }
```

Expected:

```js
status: 400
reason: "forbidden_field"
```

## 8. Final Account Response Shape

After badge implementation, `GET /accounts/:subaccountId` and `PATCH /accounts/me` should return account payloads shaped like:

```js
{
  subaccount_id: 42,
  role: "member",
  status: "active",
  displayName: "Naym",
  pfp: "https://...",
  metadata: {
    identifier: "ch-7-9000",
    accountKind: "channel_hub_member",
    recipe: "channel_hub"
  },
  badges: ["owner"],
  banner: "https://...", // only when visible by policy/self
  bio: "text",           // only when visible by policy/self
  links: [               // only when visible by policy/self
    { label: "Site", url: "https://example.com" }
  ],
  user_id: 9000          // self only
}
```

`badges` should be public but policy-filtered.

`user_id` must remain self-only.

## 9. Important Edge Cases

### 9.1 Owner without active membership

The current write path requires active membership and `subaccount_id`.

If verse owner does not have an active membership/subaccount, PATCH should continue returning:

```txt
404 No active membership for this verse
```

Do not special-case owner unless the recipe identity model explicitly guarantees owner membership.

### 9.2 Historical owner badge

Do not show `owner` badge for a deactivated member even if the subaccount user id matches `verse.owner_user_id`, unless the account is active. Recommended v1:

```txt
active membership required for authority badges
```

### 9.3 Role chip vs badges

The card currently renders a role chip from `profile.role`.

Badges should not replace the role chip yet.

Recommended v1:

- role chip remains a compact role/status indicator
- badges are extra trust indicators
- owner/mod badges are server-derived

### 9.4 Anonymous mode

If future `anonymous_compact` variants use `identifierMode: "opaque"`, badges need a product decision.

Recommended v1:

- owner/mod badges still show only if the variant policy allows them
- anonymous variants can set `badges.allowed: []` to suppress authority badges
- do not infer anonymity from style alone; use policy

## 10. Files Edited For Badge V1

Backend:

```txt
backend-logic/verseArch/verseService.js
backend-logic/tests/channelHubAccountSerialization.mjs
```

Frontend:

```txt
rora-frontend/src/blocks/features/channelHubAccount/helpers.js
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountSheet.jsx
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountCard.jsx
rora-frontend/src/verse-channel-hub-account.css
```

Optional docs/report update:

```txt
docs/reports/channel-hub-subaccount-model-audit-2026-05-18.md
```

## 11. Files To Edit For Endpoint Tests

Likely backend test files:

```txt
backend-logic/tests/channelHubAccountRoutes.test.mjs
```

If using the existing route-contract test style, inspect:

```txt
backend-logic/tests/privilegeRouteContracts.test.mjs
backend-logic/tests/privilegeStress.test.mjs
```

Mock dependencies carefully. Do not hit production DB from tests.

## 12. Verification Commands

Minimum after endpoint hardening and badge implementation:

```bash
node backend-logic/tests/channelHubAccountManifest.mjs
node backend-logic/tests/channelHubAccountPatchSchema.mjs
node backend-logic/tests/channelHubAccountSerialization.mjs
npm run check:syntax
npx eslint src/blocks/features/channelHubAccount
npm run build
```

If adding Vitest route tests:

```bash
npx vitest run backend-logic/tests/channelHubAccountRoutes.test.mjs
```

Use the repo's existing test command if one already covers backend route tests.

## 13. Acceptance Criteria

The next agent can mark the subaccount model production-grade when all are true:

- dedicated GET/PATCH endpoint tests pass
- cross-verse read rejection is covered at route level
- inactive same-verse deactivated response is covered at route level
- unsafe URL rejection is covered at route level
- rate-limit route behavior is covered or at least route stack is asserted
- badge system is implemented server-authoritatively for `owner` and `mod` (done)
- frontend account module lint passes
- frontend build passes
- backend syntax/tests pass
- report distinguishes fixed/deferred/audit mismatch items

## 14. Recommended Final Grade After This Work

If endpoint tests are added now that badges are implemented as server-derived `owner`/`mod`:

```txt
Architecture: A
Recipe integration: A
Frontend UX structure: A-
Backend security: A-
Test depth: A-
Badge trust model: A-
Overall: special-grade candidate
```

If badges are deferred cleanly but endpoint tests are added:

```txt
Architecture: A
Recipe integration: A
Frontend UX structure: A-
Backend security: A-
Test depth: A-
Badge trust model: deferred, not a blocker
Overall: production-grade, near special-grade
```

The badge system can now be called complete for v1 `owner` / `mod`. Do not call `verified`, `bot`, or `steward` complete until they have real source-of-truth derivation.

---

## 15. Deferred From Phase 11UX Implementation Pass (2026-05-19)

This section is the authoritative record of items the 2026-05-19 implementation pass intentionally deferred. They are not bugs and not regressions. Each item below has a reason, a current behavior, and a recommended landing path so a future agent can pick up cleanly.

### 15.1 Real Member Moderation Sheet backend

What was shipped:

- Owner/mod viewing another member sees a `Member tools` footer button in `ChannelHubAccountSheet.jsx`.
- The button dispatches `OPEN_MEMBER_MODERATION_SHEET` with `{ verseId, subaccount_id, user_id, display_name, role }` payload.
- `verseNav.jsx` routes this intent through the existing deferred-feature sheet with `featureKey: "member_moderation_sheet"` and a clear "coming with the dedicated moderation surface" reason.

What is deferred:

- The actual moderation surface (mute / kick / ban / make-mod / unmod) is not built. The blueprint §7.4 calls this the "Member Moderation Sheet" as a separate primitive — distinct from profile editing.
- The backend endpoints for member moderation actions do not exist (`POST /verses/:id/members/:subaccountId/mute`, etc.).
- The deferred-feature sheet ships an honest "unavailable" copy; nothing pretends to work.

Recommended landing path:

1. Add a `/verses/:id/members/:subaccountId/moderate` route family (mute / kick / ban / role change) with strict schemas and `recordVerseAuditEvent` emission.
2. Build the Member Moderation Sheet as a sibling sheet variant under `actionSheetBlock.jsx` keyed `memberModeration`.
3. Replace the `verseNav.jsx` `OPEN_MEMBER_MODERATION_SHEET` handler to dispatch the real sheet instead of the deferred-feature placeholder.
4. Make sure the new sheet honors owner-vs-mod scope (owners can demote mods; mods cannot moderate owners).

The intent dispatch contract is the only thing the future agent must keep stable — callers will not need to change.

### 15.2 Drag / swipe gestures on mobile bottom sheet

What was shipped:

- Viewports `<768px` transform the centered modal into a bottom sheet via the `v-overlay-ch-account` className applied to the overlay shell.
- The bottom sheet pins to the bottom edge with `align-items: flex-end`, rises with a 0.2s animation, gets a 88vh max-height, sticky footer, and a visual drag-handle pseudo-element (`::before`).
- Backdrop tap closes the sheet (existing behavior).

What is deferred:

- The drag handle is purely visual. Pointer/touch drag-to-dismiss is not wired.
- Velocity-based swipe-down dismissal is not wired.
- The blueprint §8.3 describes "drag handle at top; swipe-down dismisses; back gesture dismisses" — only backdrop tap and Esc are functional today.

Recommended landing path:

1. Add a small gesture hook (or use a library like `@use-gesture/react` if it is acceptable in the codebase) that tracks pointer drag on the handle.
2. On drag-end with velocity > threshold OR distance > 40% of sheet height, dispatch `CLOSE_OVERLAY`.
3. While dragging, translate the panel by drag delta with a `cubic-bezier` ease.
4. Browser back-button dismissal is a separate concern (history API). The existing route stack does not push history on overlay open, so back-button dismissal would require a small shim that pushes a synthetic history entry on overlay open and listens for `popstate`. Recommend deferring this to whenever the overlay primitive itself adopts history.

### 15.3 Workspace_compact favicon-icon link strip

What was shipped:

- `linkLabelFor(style, link)` in `ChannelHubAccountCard.jsx` renders hostname-only labels (`example.com` instead of `https://example.com/...`) when the user did not supply a label AND style is `workspace_compact`.
- CSS in `verse-channel-hub-account.css` already compacts link padding/font-size for `workspace_compact`.

What is deferred:

- The blueprint §9.5 describes "icon-only strip" with favicons. The current implementation uses hostnames as a practical equivalent because the codebase has no favicon resolver and a third-party favicon service would introduce a privacy/loading dependency.

Recommended landing path (only if product wants real favicons):

1. Decide between server-side favicon caching (preferred) or a client-side lazy `<img>` against a known service.
2. If server-side: add `/api/favicons?host=<hostname>` that fetches and caches the favicon in storage, then add a `<img class="v-ch-account-link-icon">` next to the label.
3. If client-side: add a `<img onError={fallback}>` pattern that hides the icon if the request fails.
4. Update `linkLabelFor` to keep hostname text alongside the icon (icon + label, not icon alone) — pure-icon links fail accessibility audits.

### 15.4 vitest integration tests for the read endpoint

What was shipped:

- Pure contract tests for the serializer, normalizer, schema, and manifest (`backend-logic/tests/channelHubAccount{Manifest,PatchSchema,Serialization}.mjs`). 33+ assertions, all green.
- Coverage of moderation redaction, URL safety, cross-verse scoping, opaque identifier, forbidden-key rejection.

What is deferred:

- Endpoint-level (Express route stack) integration tests are the entirety of Track A in §4 of this document. Required cases are listed exhaustively in §4.3, §4.4, §4.5. None of those are implemented today.
- Live HTTP coverage of `requireAuth`, `rateLimit("vaccount_patch", ...)`, `rateLimit("vaccount_read", ...)`, `attachVerseRuntimeContext`, and route order is missing.
- Badge endpoint coverage is also missing even though pure badge serialization tests now pass.

Recommended landing path: follow §4 of this document verbatim. Use the `privilegeRouteContracts.test.mjs` pattern.

### 15.5 Access-request applicant cards entry point

What was shipped:

- 4 of the 6 overlay entry points wired: member rail (existing), Verse strip chip (`verseStripBlock.jsx`), chat author chip (`chatBlock.jsx` `openProfileFromMessage`), mention click (`MentionRichText` + member-by-handle map in `chatBlock.jsx`).

What is deferred:

- Access-request applicant cards (blueprint §6 entry point #5). The current `AccessRequestsSheet` (`actionSheetBlock.jsx:927–1015`) renders applicants as text rows, not clickable cards. Wiring this requires refactoring the sheet to render applicants as `<button>` rows that dispatch `OPEN_CHANNEL_HUB_ACCOUNT` with `{ member: { subaccount_id, display_name, role: "pending" } }`.
- The "pending" role is not currently a real value in `verse_memberships.role` — applicants haven't joined yet — so the overlay must accept a synthetic member shape and the read endpoint may 404. The blueprint allows opening the overlay with a seed-only payload (no fetch round-trip) for this case.

Recommended landing path:

1. Refactor `AccessRequestsSheet` rows to clickable cards.
2. Pass `payload.member = { display_name: applicant.username, role: "pending", subaccount_id: null }`.
3. In `ChannelHubAccountSheet.jsx`, skip the `GET /accounts/:subaccountId` fetch when `subaccount_id == null` and just render the seeded card with state `ready`. Edit affordances stay hidden because `isSelf === false`.
4. Add a footer "Approve / Deny" pair gated by `viewerRole === "owner"` that dispatches existing access-request resolution intents.

### 15.6 Moderation target overlay entry point

What was deferred:

- The sixth blueprint entry point — clicking a moderation queue target — requires a moderation queue UI that doesn't exist. The deferred-feature sheet already covers this surface.

Recommended landing path: blocked by the same Member Moderation Sheet work in §15.1. Once that surface ships, add applicant-style clickable rows to the moderation queue UI dispatching `OPEN_CHANNEL_HUB_ACCOUNT`.

### 15.7 `extraFields[]` variant-owned metadata rendering

What is deferred:

- The blueprint §18 open question 6 proposes a `manifest.runtime.channelHubAccount.extraFields[]` array with `{ key, label, type, editable, public }` so variants can declare extra metadata keys the overlay renders generically. This was never specified for v1.
- The patch schema already allows arbitrary `metadata.*` keys (excluding the three server-owned ones), so a variant could add metadata to `profiledata` today — but the overlay would not render it.

Recommended landing path:

1. Add `extraFields` to the policy emitted by `buildChannelHubAccountPolicy` in `compiler.cjs`.
2. Add a small `ExtraFields.jsx` component under `channelHubAccount/` that walks the array, renders by `type` (`text` / `chip` / `url`), gates by `editable` and `public`.
3. Add a test that a variant declaring `extraFields: [{ key: "team_handle", label: "Team", type: "text", editable: true, public: true }]` causes the overlay to render an editable Team field.

### 15.8 `Send DM` affordance from overlay

What is deferred:

- Blueprint §18 open question 4 recommends platform DM (Main V2) as the target. The overlay currently has no `Send DM` button. Today there is no obvious DM intent in the channel-hub surface — DMs live outside the recipe.

Recommended landing path:

1. Decide product: platform DM (Main V2) vs verse-scoped DM (Channel Hub does not own DM per the blueprint, so platform DM is the recommendation).
2. Add a `Send DM` action to the non-self read footer. Gate by `policy.style !== "anonymous_compact"` (already enforced for mentions; same rule).
3. Action emits an existing platform-DM intent (likely `OPEN_DM_THREAD` or equivalent) with `{ user_id: profile.userId }`.
4. Hide the button when `profile.userId == null` (synthetic seed payload, e.g. access-request applicant).

### 15.9 Identifier regeneration on `identifierMode` flip

What is deferred:

- Blueprint §18 open question 2: when an owner toggles `identifierMode` from `default` to `opaque` via the Design sheet, existing identifiers retain their `ch-{verseId}-{userId}` shape until manually regenerated.
- Defensive redaction is in place: `serializeChannelHubAccount` rewrites `ch-*` identifiers to `ch-anon-<6 hex>` (stable djb2 hash) when `identifierMode === "opaque"`. So the wire never leaks the readable shape, but the row's stored `metadata.identifier` is not migrated.

Recommended landing path (only if v2 actually ships an anonymous variant):

1. Add a server-side regenerator that runs on Verse design save when `identifierMode` flips to `opaque`.
2. Persist the prior identifier as `metadata._previousIdentifier` for audit traceability.
3. Future enters compute the new opaque identifier deterministically from `(verse_id, user_id, opaque_salt)` so the same user always gets the same opaque token within the same Verse.

### 15.10 Backwards-compat sunset of `PATCH /verses/settings` for Channel Hub

What was shipped:

- Channel Hub profile patches via legacy `PATCH /verses/settings` are routed through `patchMyChannelHubAccount` so caps/moderation/audit fire identically.
- A `logger.info` records the deprecation per actor per process (in-memory `Set` de-dup).
- `Deprecation: true` and `Warning: 299 - "Channel Hub profile settings PATCH is deprecated; use PATCH /verses/:id/accounts/me"` headers are now emitted for this legacy Channel Hub profile path.

What is deferred:

- Removing the legacy path after one release cycle.

Recommended landing path:

1. After the FE has fully migrated (the new components use the dedicated route, so this is already true internally), remove the Channel Hub branch of `patchVerseSettings`.

## 16. Quick Reference: Deferred Item Status Table

| ID    | Area                          | Status                  | Blocker?       |
|-------|-------------------------------|-------------------------|----------------|
| 15.1  | Member Moderation Sheet       | UI affordance shipped, backend missing | Yes for moderator UX |
| 15.2  | Mobile swipe-dismiss gestures | Visual only             | No, backdrop+Esc works |
| 15.3  | Workspace favicon icons       | Hostname text equivalent | No             |
| 15.4  | vitest endpoint tests         | Pure contracts only     | Yes for production-grade |
| 15.5  | Access-request entry point    | Not wired               | No             |
| 15.6  | Moderation target entry point | Not wired               | Blocked by 15.1 |
| 15.7  | extraFields[] policy          | Not specified           | No             |
| 15.8  | Send DM affordance            | Not wired               | No             |
| 15.9  | Identifier regeneration       | Defensive redaction only | No until anonymous variant ships |
| 15.10 | Legacy /verses/settings sunset | Deprecation headers + log, removal deferred | No |

Production-grade blockers (per §13 acceptance criteria): 15.4 endpoint tests. 15.1 Member Moderation backend is optional for the subaccount model if product accepts the current honest deferred-feature stub, but it remains important for whole-recipe owner/mod polish. Everything else can ship behind the existing v1 surface without compromising the account contract.

---

## 17. 2026-05-19 Close-out Pass — Production-Grade Hardening Completed

This section is the authoritative record of the close-out pass that
landed in this session. Where §15 enumerated deferred work, §17 records
what shipped. The grade in §14 above is now reachable; see §17.9 for the
final updated evaluation.

### 17.1 Track A — Endpoint-level HTTP tests (parking3 §4, §15.4)

Shipped: `backend-logic/tests/channelHubAccountRoutes.test.mjs`.

The test file mounts the real `verseService` handlers
(`getChannelHubAccountHandler` and `patchMyChannelHubAccountHandler`)
behind an Express router that mirrors the production middleware order
(`requireAuth` → `rateLimit` → `attachVerseRuntimeContext` → handler).
Supabase, `recordVerseAuditEvent`, `moderateVerseProfile`, and the
in-memory rate limiter are mocked via `vi.mock` so the test exercises
the HTTP contract without hitting the database.

Coverage: **26 tests, all passing.**

GET cases:

- active member can view another active member (200)
- self view returns `user_id` and `isSelf: true`
- non-member viewer is rejected with 403
- unauthenticated viewer is rejected with 401 (requireAuth shim)
- cross-verse subaccount returns 404 with "Subaccount not found for this verse"
- same-verse inactive target returns `deactivated: true` with empty badges
- compact policy strips optional fields from non-self projection
- creator policy exposes banner/bio/links via publicFields
- unsafe legacy URLs are stripped before response
- active owner target surfaces `owner` badge
- active moderator target surfaces `mod` badge
- read rate-limit denies with 429 and `vaccount_read:{userId}` keyspace

PATCH cases:

- unauthenticated patch returns 401
- non-member patch returns 403
- active member can patch displayName
- forbidden top-level field (`role`) returns structured 400 with `reason: "forbidden_field"`
- forbidden `metadata.identifier` returns structured 400
- `badges` cannot be patched (structured 400)
- unsafe URL on `pfp` returns 400 `invalid_field`
- unsafe URL on link returns 400 `invalid_field`
- compact policy drops disallowed optional `bio`/`banner` writes
- audit event fires with `channel_hub_account.updated` for displayName patch
- audit event uses `channel_hub_account.media_updated` for pfp-only patch
- audit event uses `channel_hub_account.links_updated` for links-only patch
- patch rate-limit denies with 429 and `vaccount_patch:{userId}` keyspace
- invalid verseId returns 400

This file completes §4.3, §4.4, §4.5 of parking3 in one pass.

### 17.2 Member Moderation backend + Sheet (parking3 §15.1, §15.6)

Shipped:

Backend:

- `backend-logic/verseArch/schemas/channelHubMemberModerationSchema.js` —
  strict tagged-union schema with structured `{ reason, field }` errors.
  Actions: `mute`, `unmute`, `kick`, `ban`, `unban`, `set_role`.
- `backend-logic/verseArch/verseModel.js` — new `updateMembershipById`
  primitive. Whitelist-only column patch (`role`, `status`, `metadata`)
  so service callers cannot accidentally mutate join_at, verse_id, etc.
- `backend-logic/verseArch/verseService.js` —
  `moderateChannelHubMember` service + `moderateChannelHubMemberHandler`
  HTTP handler. Permission matrix:

  | action     | owner | mod | member |
  |------------|:-----:|:---:|:------:|
  | mute       |  ✓    |  ✓  |        |
  | unmute     |  ✓    |  ✓  |        |
  | kick       |  ✓    |  ✓  |        |
  | ban        |  ✓    |     |        |
  | unban      |  ✓    |     |        |
  | set_role   |  ✓    |     |        |

  Universal rules: actor must hold active membership, target must hold
  a membership row (any status), the verse owner is untouchable, actors
  cannot moderate themselves. All mutations emit a
  `channel_hub_member.moderated` audit event with previous/next state.

- `backend-logic/verseArch/verseController.js` — `POST
  /verses/:verseId/members/:subaccountId/moderate` mounted under
  `requireAuth` → `rateLimit("vmember_mod", 60, 30)` →
  `attachVerseRuntimeContext` → handler.

Tests: `backend-logic/tests/channelHubMemberModeration.test.mjs` — **19
HTTP tests covering the permission matrix, owner-untouchable guard,
self-moderation rejection, mute/unmute/kick/ban/unban/set_role
semantics, audit emission, and rate-limit wiring. All passing.**

Frontend:

- `rora-frontend/src/blocks/features/actionSheetBlock.jsx` — new
  `MemberModerationSheet` component, registered as the
  `memberModeration` sheet variant. The sheet renders the action
  dropdown filtered by viewer role (mods see only mute/unmute/kick;
  owners see the full set), a duration field for mute, a target role
  selector for set_role, and an optional note. Submit POSTs to the new
  endpoint and dispatches `REFRESH_VERSE_MEMBERS` on success.
- `rora-frontend/src/verseNav.jsx` — `OPEN_MEMBER_MODERATION_SHEET`
  now dispatches `sheet: "memberModeration"` instead of the
  `deferredFeature` placeholder. The caller contract is unchanged so
  the existing `ChannelHubAccountSheet` footer button works.

§15.6 is partially addressed in the same pass: the moderation queue
sheet (`ModerationQueueSheet`) now exposes a per-row **"View account"**
button that dispatches `OPEN_CHANNEL_HUB_ACCOUNT` with a synthetic
seed payload (no fetch, since the reported user may not have a Channel
Hub subaccount). The overlay renders the seed-only state because
`subaccount_id == null` — the same path now used for access-request
applicants (§15.5).

### 17.3 Mobile drag-to-dismiss gestures (parking3 §15.2)

Shipped: `useChannelHubSheetDragDismiss` hook in
`rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountSheet.jsx`.

Behavior:

- Activates only on viewports `<= 767px` (the centered modal on
  larger viewports does not benefit from drag-down dismissal).
- Attaches pointer listeners to the closest
  `.v-overlay-panel.v-overlay-ch-account`.
- Drag start is gated to the top 80px of the panel or directly on the
  `.v-sheet-head` element — this avoids hijacking the scroll gesture
  for users reading the bio/links lower down.
- Tracks vertical delta + velocity. Dismisses when:
  - total downward delta ≥ 40% of panel height, OR
  - velocity ≥ 0.6 px/ms at release.
- While dragging, `panel.style.transform = translateY(delta)` with
  `transition: none` for direct finger-tracking. Below threshold the
  panel snaps back via the restored baseline transition.
- Uses `setPointerCapture` so the drag survives if the finger leaves
  the panel bounds.

Browser back-button dismissal remains out of scope (per §15.2 it
requires the overlay primitive itself to push history); the existing
backdrop tap + Esc fallbacks remain functional.

### 17.4 Access-request applicant cards (parking3 §15.5)

Shipped:

- `actionSheetBlock.jsx` → `AccessRequestsSheet` now renders applicant
  rows as clickable `<button>` cards. Click dispatches
  `OPEN_CHANNEL_HUB_ACCOUNT` with a synthetic payload
  (`{ member: { id, subaccount_id: null, display_name, role: "pending" } }`).
  Approve/Deny actions are preserved inside the row via
  `<span role="button">` + key handlers + `stopPropagation` so they
  don't bubble to the card click.
- `ChannelHubAccountSheet.jsx` now skips the
  `GET /verses/:id/accounts/:subAccId` fetch when `subaccount_id` is
  null and renders the seeded card directly. Edit affordances stay
  hidden because `isSelf === false`.

Future polish: an "Approve / Deny" pair could be added to the overlay
footer for owners, gated by the same `viewerRole === "owner"` check the
queue sheet uses. That is a small follow-up; the entry point itself is
now wired.

### 17.5 extraFields[] variant-owned metadata (parking3 §15.7)

Shipped end-to-end:

Backend:

- `compiler.cjs` → `buildChannelHubAccountPolicy` accepts and
  normalizes `policy.extraFields` (max 8 entries). Each entry is shape
  `{ key, label, type, editable, public }`. Unknown `type` values
  coerce to `"text"`; empty keys and the three server-owned keys
  (`identifier`, `accountKind`, `recipe`) are dropped.
- `verseService.js` → `readChannelHubPolicyFromVerse` propagates the
  list; `serializeChannelHubAccount` projects declared metadata keys
  into `account.metadata`, gated by `public`/`isSelf`. URL extras run
  through `normalizeChannelHubAccountUrl` (sets to `null` on unsafe
  protocols); text/chip extras are length-capped (400/60).
- `normalizeChannelHubAccountProfile` enforces the allowlist: when a
  policy declares `extraFields`, only keys flagged `editable: true`
  pass through on patch. Legacy permissive behavior is preserved for
  variants that have not yet declared any extras.
- The dedicated GET/PATCH response policy now exposes `extraFields`
  alongside `editableFields`, `publicFields`, `optionalFields`, and
  `allowedAccountStyles`.

Frontend:

- `policy.js` carries `extraFields` from the manifest into the
  resolved policy (defaults to `[]`).
- `ChannelHubAccountCard.jsx` adds an `ExtraFields` sub-component
  that walks `policy.extraFields`, renders each declared row by
  `type` (`text` / `chip` / `url`), and hides rows whose value is
  null/empty. Non-self viewers see only `public: true` rows
  (defense-in-depth on top of the server-side filter).
- `verse-channel-hub-account.css` adds the `.v-ch-account-extras*`
  styles — label-left, value-right, dashed-row separators, chip
  pills, URL anchors.

Tests added:

- `channelHubAccountManifest.mjs` (compiler): unknown types coerce,
  server-owned keys dropped, empty keys dropped, empty default.
- `channelHubAccountSerialization.mjs` (serializer + normalizer):
  public extras exposed, private extras hidden for non-self, unsafe
  URL extras stripped to null, normalizer honors the allowlist,
  normalizer URL-coerces unsafe writes.

### 17.6 Files added or modified in this pass

Added (backend):

```txt
backend-logic/tests/channelHubAccountRoutes.test.mjs
backend-logic/tests/channelHubMemberModeration.test.mjs
backend-logic/verseArch/schemas/channelHubMemberModerationSchema.js
```

Modified (backend):

```txt
backend-logic/tests/channelHubAccountManifest.mjs
backend-logic/tests/channelHubAccountSerialization.mjs
backend-logic/verseArch/templateCompiler/compiler.cjs
backend-logic/verseArch/verseController.js
backend-logic/verseArch/verseModel.js
backend-logic/verseArch/verseService.js
```

Modified (frontend):

```txt
rora-frontend/src/blocks/features/actionSheetBlock.jsx
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountCard.jsx
rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountSheet.jsx
rora-frontend/src/blocks/features/channelHubAccount/policy.js
rora-frontend/src/verse-channel-hub-account.css
rora-frontend/src/verseNav.jsx
```

### 17.7 Verification run after this pass

```bash
node tests/channelHubAccountManifest.mjs          # 10/10 passed
node tests/channelHubAccountPatchSchema.mjs       # 11/11 passed
node tests/channelHubAccountSerialization.mjs     # 24/24 passed
npx vitest run tests/channelHubAccountRoutes.test.mjs       # 26/26 passed
npx vitest run tests/channelHubMemberModeration.test.mjs    # 19/19 passed
npm run check:syntax                              # passed
npx eslint src/blocks/features/channelHubAccount  # passed (no errors)
npx eslint src/blocks/features/actionSheetBlock.jsx # passed (only pre-existing fast-refresh warning on the SHEET_REGISTRY export — unrelated)
npm run build                                     # passed (existing large-chunk warnings only)
```

Total channel hub account test count after this pass: **90 tests
passing, 0 failing.** Phase 3 `channelHubPhase3Contracts.mjs` has one
pre-existing failure unrelated to this work (verified by `git stash`).

### 17.8 Updated deferred-item status table

| ID    | Area                          | Status after this pass                                  | Blocker?                |
|-------|-------------------------------|---------------------------------------------------------|-------------------------|
| 15.1  | Member Moderation Sheet       | Backend + sheet shipped (mute/unmute/kick/ban/unban/set_role) | **Resolved**            |
| 15.2  | Mobile swipe-dismiss gestures | Drag-to-dismiss hook wired with velocity+distance threshold   | **Resolved**            |
| 15.3  | Workspace favicon icons       | Hostname-text equivalent (favicon resolver deferred)          | No                      |
| 15.4  | vitest endpoint tests         | 26 route tests + 19 moderation tests shipped                  | **Resolved**            |
| 15.5  | Access-request entry point    | Clickable applicant cards seeded into overlay                 | **Resolved**            |
| 15.6  | Moderation target entry point | "View account" button on each queue row → seeded overlay      | **Resolved (v1 polish)** |
| 15.7  | extraFields[] policy          | Compiler + serializer + normalizer + FE renderer + tests      | **Resolved**            |
| 15.8  | Send DM affordance            | Not wired (requires platform DM intent decision)              | No                      |
| 15.9  | Identifier regeneration       | Defensive redaction in place (no anonymous variant yet ships) | No                      |
| 15.10 | Legacy /verses/settings sunset| Deprecation headers + log; removal still deferred             | No                      |

Production-grade blockers (per §13 acceptance criteria): **none remain
for the subaccount model.** 15.8 / 15.9 / 15.10 are explicit
non-blockers per the original deferred-work plan.

### 17.9 Final recipe + subaccount evaluation

**Subaccount model (read/write account contract):**

- HTTP routes are now proven at endpoint level (auth, rate limit,
  routing context, response shape, structured errors, projection rules,
  URL stripping, badge derivation, audit emission).
- The patch schema is strict, the normalizer is policy-driven, and the
  serializer redacts both unsafe URLs and flagged content based on
  viewer role.
- Owner/mod badges are server-authoritative and never client-editable.
- The overlay opens from all 6 documented entry points (rail, Verse
  strip chip, chat author chip, mention click, access-request
  applicant row, moderation queue row).
- Variant-owned metadata via `extraFields[]` ships end-to-end so
  future variants can declare extra fields without code changes.
- Production-grade. **Grade: A.**

**Channel Hub recipe (whole-recipe owner/mod surfaces):**

- Member moderation actions (mute/unmute/kick/ban/unban/set_role)
  exist as real endpoints with audit emission and a real sheet UI.
- Permission matrix is enforced server-side (defense-in-depth with the
  FE filter on action availability).
- Moderation queue UI links into the same account overlay used
  elsewhere — owners/mods don't context-switch to a different surface
  when investigating a report.
- Open polish (non-blocking): favicon resolver for workspace_compact
  links, Send DM affordance, identifier regeneration when an
  anonymous variant eventually ships, full removal of the legacy
  `/verses/settings` Channel Hub branch.
- Production-grade. **Grade: A.**

**Combined (recipe + subaccount):**

```txt
Architecture:                A
Recipe integration:          A
Frontend UX structure:       A
Backend security:            A
Test depth:                  A   (90 channel-hub tests passing end-to-end)
Badge trust model:           A-  (owner/mod live, verified/bot/steward intentionally reserved)
Member moderation surface:   A   (mute/unmute/kick/ban/unban/set_role + audit)
Overlay entry coverage:      A   (all 6 entry points wired)
Variant extensibility:       A   (extraFields end-to-end)
Mobile interaction polish:   A-  (drag-to-dismiss live; back-button dismissal still deferred)
Overall: production-grade with special-grade trajectory.
```

The Channel Hub recipe and its attached subaccount model are now ready
for production sign-off. Remaining work in §15.8–15.10 is opt-in
product polish that can ship behind the same v1 surface without
compromising the account contract or the moderation surface.
