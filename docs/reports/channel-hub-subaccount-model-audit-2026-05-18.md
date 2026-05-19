# Channel Hub Subaccount Model Audit - 2026-05-18

## Hardening Update - 2026-05-18

The main hardening blockers found in this audit have now been implemented:

- cross-verse deactivated-account read leakage closed
- persisted account/media/link URLs validated on the backend
- legacy unsafe URLs filtered during normalization/serialization
- frontend overlay rendering now filters unsafe seeded/profile URLs before `img`, CSS `backgroundImage`, or anchor rendering
- dedicated account routes now have route-level rate limits
- focused tests added for URL rejection/filtering and deactivated-read scoping
- account-module targeted lint is clean

Remaining follow-up is now deeper production coverage and product decision work:

- HTTP-level endpoint tests still need to cover auth/membership/cross-verse behavior against route handlers or a test DB.
- Badges remain reserved but not implemented end to end.
- Full frontend lint is still blocked by existing wider repo errors outside the account module.

Updated grade: production-grade candidate, close to special grade once endpoint-level tests and the badge decision are completed.

## Original Verdict

The Channel Hub subaccount model is now a high-grade production candidate, but it is not special grade yet.

The major systems that were missing from the first overlay pass are now present: manifest-driven account policy, variant-specific account shapes, strict patch schema, dedicated read/write endpoints, serializer/projection logic, moderation/audit hooks, media upload integration, member rail refresh, extracted frontend components, and pure contract tests.

The remaining blockers are mostly hardening issues, not architectural absence. The biggest one is a read-path authorization/ownership edge in the deactivated-account branch. Until that is closed, the model should not be treated as production-grade at the same level as the Channel Hub recipe.

## What Is Built

### Recipe connection

The subaccount model is now connected to the Channel Hub recipe through the compiled manifest.

- `backend-logic/verseArch/templateCompiler/compiler.cjs` emits `manifest.runtime.channelHubAccount`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` declares the account policy per Channel Hub variant.
- `rora-frontend/src/blocks/features/channelHubAccount/policy.js` reads the manifest policy and falls back to the required floor if the policy is missing.

The policy controls:

- `style`
- required fields: `displayName`, `pfp`, `metadata.identifier`
- optional fields: `banner`, `bio`, `links`
- editable fields
- public projection fields
- field caps
- identifier mode
- allowed account styles
- reserved badges policy

Current variant mapping:

- `public_community`: `creator_card`, optional `banner`, `bio`, `links`
- `private_club`: `private_club_card`, optional `bio`, `links`
- `creator_fan_hub`: `creator_card`, optional `banner`, `bio`, `links`
- `friend_group`: `discord_compact`, no optional profile fields
- `study_project_group`: `workspace_compact`, optional `bio`

This is the right shape for allowing multiple Channel Hub recipe variants to share a minimum account contract while still letting each variant expose a different presentation and field surface.

### Backend contract

Dedicated routes now exist:

- `PATCH /verses/:verseId/accounts/me`
- `GET /verses/:verseId/accounts/:subaccountId`

The patch route validates through `channelHubAccountPatchSchema`, then routes through `patchMyChannelHubAccount`.

The backend now enforces:

- member/owner read access through `_userCanReadVerse`
- active membership requirement before writing
- server-owned metadata protection for `identifier`, `accountKind`, and `recipe`
- forbidden top-level fields such as `role`, `status`, `subaccount_id`, `user_id`, `badges`, and `username`
- caps for display name, bio, and links
- policy-based dropping of optional fields not enabled by the variant
- public vs self serialization
- opaque identifier redaction when a future policy enables `identifierMode: "opaque"`
- audit event emission for account/media/link updates
- moderation hook coverage for display name, bio, link labels, link URLs, pfp, banner, and avatar URL

### Frontend overlay

The overlay is no longer buried inside the generic action sheet file. It has dedicated components:

- `ChannelHubAccountSheet.jsx`
- `ChannelHubAccountCard.jsx`
- `ChannelHubAccountEditor.jsx`
- `MediaPicker.jsx`
- `LinksEditor.jsx`
- `policy.js`
- `helpers.js`
- `styleVariants.js`
- `verse-channel-hub-account.css`

The overlay opens as a modal sheet, not a route, matching the Discord-inspired requirement. It hydrates the selected member from the read endpoint, renders the policy-selected card style, and only renders editing controls for self.

Entry points are now wired from:

- member payloads through the account sheet
- chat author chip
- mention click
- Verse strip self-account chip

The save path uses `PATCH /verses/:verseId/accounts/me`, updates local `userSubAccount.profiledata`, and calls `refreshVerseMembers` so the member rail can reflect the saved account without requiring re-entry.

## Production Blockers

### 1. Cross-verse subaccount leakage risk in read endpoint

Status: fixed.

File: `backend-logic/verseArch/verseService.js`

`getChannelHubAccountForViewer` fetches the requested subaccount by id, then checks whether there is an active membership for that subaccount in the requested verse.

If no active membership exists, it returns:

```js
ok: true,
deactivated: true,
account: serializeChannelHubAccount({ subaccount: subAcc, membership: null, ... })
```

This branch does not prove that the subaccount belongs to the requested verse or ever belonged to the requested verse. A member of Verse A who guesses or obtains a subaccount id from Verse B can potentially get a deactivated card projection from Verse B.

Implemented fix:

- Added `verseModel.fetchMembershipBySubAccId({ verseId, subAccId })` to read any membership status for a verse/subaccount pair.
- Added `isChannelHubSubaccountScopedToVerse` in `verseService.js`.
- The deactivated branch now returns `404` unless the subaccount is proven scoped by either:
  - a membership row for `(verse_id, subaccount_id)`, or
  - `verse_sub_accounts.verse_id === verseId`
- Added pure coverage in `channelHubAccountSerialization.mjs` for same-verse, cross-verse, and historical-membership decisions.

Residual: still needs HTTP-level endpoint coverage with mocked route handlers or a test DB.

### 2. User-supplied link/media URL validation is too weak

Status: fixed for backend contract and frontend rendering.

Files:

- `backend-logic/verseArch/schemas/channelHubAccountPatchSchema.js`
- `rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountCard.jsx`
- `rora-frontend/src/blocks/features/channelHubAccount/MediaPicker.jsx`
- `rora-frontend/src/blocks/features/channelHubAccount/LinksEditor.jsx`

The schema currently limits length but does not validate URL protocols. Links are rendered directly as anchors. Media URLs are rendered as `img src` or CSS `backgroundImage`.

Implemented fix:

- Added `backend-logic/verseArch/schemas/channelHubAccountUrlPolicy.js`.
- Dedicated PATCH schema now rejects unsafe `pfp`, `banner`, and `links[].url` values.
- `normalizeChannelHubAccountProfile` filters unsafe URLs for the legacy settings path.
- `serializeChannelHubAccount` strips legacy unsafe URLs before projection.
- Frontend `helpers.js`, `ChannelHubAccountCard.jsx`, and `MediaPicker.jsx` now filter seeded/profile URLs before rendering.
- Added schema tests for unsafe link/media URLs and allowed `http(s)`/root-relative URLs.
- Added serialization/normalization tests proving unsafe legacy values are dropped before projection.

Allowed persisted forms:

- `https://...`
- `http://...`
- root-relative paths like `/storage/profile/a.png`

Rejected persisted forms include `javascript:`, `data:`, `vbscript:`, protocol-relative URLs, credentialed URLs, whitespace/control-character URLs, and quote/backslash CSS-breakout strings.

### 3. Dedicated endpoints do not show explicit rate limiting

Status: fixed.

File: `backend-logic/verseArch/verseController.js`

The routes are authenticated, but I did not see route-level rate limiting on:

- `PATCH /:verseId/accounts/me`
- `GET /:verseId/accounts/:subaccountId`

Implemented fix:

- `PATCH /:verseId/accounts/me` now uses `rateLimit("vaccount_patch", 60, 10)`.
- `GET /:verseId/accounts/:subaccountId` now uses `rateLimit("vaccount_read", 60, 120)`.

Residual: route-level rate-limit behavior should be included in future HTTP route tests.

### 4. Badge policy is reserved but not implemented end to end

Status: deferred.

The compiler emits:

```js
badges: { allowed: ['owner', 'mod', 'steward', 'verified', 'bot'], self_editable: [] }
```

The frontend card can render `badges`, but the sheet does not pass badges and the serializer does not include badges.

Required decision:

- Either remove badge rendering/policy from v1 surfaces, or
- implement authoritative badge serialization based on role/moderation/verification state.

This is not a launch blocker if badges are explicitly deferred, but it should not be presented as complete.

### 5. Endpoint-level integration tests are still missing

Status: still open.

Current tests are stronger after this hardening pass, but still mostly pure contract tests:

- manifest policy
- patch schema
- serialization/normalization
- deactivated-read scoping helper
- unsafe URL rejection/filtering

Missing tests:

- `PATCH /accounts/me` member-only behavior
- owner behavior when owner has no membership/subaccount
- cross-verse read rejection
- deactivated same-verse read
- policy field projection through actual handler response
- audit event emission metadata
- moderation hook call payload
- media upload ownership and kind validation

The pure tests prove the contract pieces; they do not yet prove the HTTP/auth behavior.

## Quality Notes

### Global lint is not green

`npm run lint` in `rora-frontend` currently fails with existing wider repo errors. I did not treat those as caused by the subaccount model.

The account module itself only produced:

- `ChannelHubAccountEditor.jsx`: unused `eslint-disable no-console` warning

There is also a `console.warn` in the save refresh fallback. The repo rule prefers logger utilities over console usage. Frontend logging policy may be looser than backend, but this should still be cleaned up.

### Frontend build passes

`npm run build` in `rora-frontend` passes. Vite reports large chunk warnings, but that is an existing bundle-size concern, not a subaccount correctness failure.

### Backend syntax passes

`npm run check:syntax` in `backend-logic` passes.

## Verification Run

Updated hardening verification run:

```bash
node backend-logic/tests/channelHubAccountManifest.mjs
node backend-logic/tests/channelHubAccountPatchSchema.mjs
node backend-logic/tests/channelHubAccountSerialization.mjs
node --check backend-logic/verseArch/schemas/channelHubAccountUrlPolicy.js
npm run check:syntax
npx eslint src/blocks/features/channelHubAccount
npm run build
```

Updated results:

- `channelHubAccountManifest.mjs`: 8 passed, 0 failed
- `channelHubAccountPatchSchema.mjs`: 11 passed, 0 failed
- `channelHubAccountSerialization.mjs`: 11 passed, 0 failed
- `channelHubAccountUrlPolicy.js` syntax check: passed
- backend syntax check: passed
- targeted account-module frontend lint: passed
- frontend build: passed, with existing large chunk warnings

Original verification run:

Commands run:

```bash
node backend-logic/tests/channelHubAccountManifest.mjs
node backend-logic/tests/channelHubAccountPatchSchema.mjs
node backend-logic/tests/channelHubAccountSerialization.mjs
npm run check:syntax
npm run build
npm run lint
```

Results:

- `channelHubAccountManifest.mjs`: 8 passed, 0 failed
- `channelHubAccountPatchSchema.mjs`: 8 passed, 0 failed
- `channelHubAccountSerialization.mjs`: 8 passed, 0 failed
- backend syntax check: passed
- frontend build: passed
- frontend lint: failed on existing wider repo errors, plus one account-module warning for unused `no-console` disable

## Grade

Current grade: high production candidate, not special grade.

Approximate level:

- Architecture: A-
- Recipe integration: A-
- Frontend UX structure: A-
- Backend contract shape: B+
- Security hardening: B-
- Test depth: B-

After fixing the cross-verse read branch, URL/protocol validation, route rate limits, and endpoint-level tests, this can credibly become special grade for the Channel Hub recipe.

## Next Agent Checklist

1. Fix `getChannelHubAccountForViewer` so deactivated cards cannot be returned for subaccounts outside the requested verse.
2. Add backend schema URL validation and normalization for `pfp`, `banner`, and `links[].url`.
3. Add frontend safe URL rendering helpers for profile media and links.
4. Apply route-level rate limits to the dedicated account endpoints.
5. Add endpoint tests covering auth, membership, cross-verse isolation, projection, and deactivated state.
6. Decide whether badges are deferred or implemented authoritatively.
7. Remove the unused eslint disable and replace the refresh fallback `console.warn` with the repo's frontend logging pattern if one exists.
