# Channel Hub Lightweight Account Overlay - 2026-05-18

## Summary

Implemented a lightweight Channel Hub member account model and Discord-inspired overlay without adding a new route or a new database table.

The account contract is intentionally small:

- Required default fields: `displayName`, `pfp`, `metadata.identifier`.
- Required metadata defaults: `metadata.accountKind = "channel_hub_member"`, `metadata.recipe = "channel_hub"`, and a stable identifier shaped like `ch-{verseId}-{userId}`.
- Optional fields: `banner`, `bio`, `links`, and any additional metadata keys future Channel Hub recipe variants need.

This uses the existing `verse_sub_accounts.profiledata` JSONB model and `verse_memberships.subaccount_id` link. No SQL migration was added.

## Fixed

### 1. Channel Hub subaccounts now get minimal required defaults

File: `backend-logic/verseArch/selfVerse/selfVerseIdentity.js`

`createSelfVerseIdentity(...)` now detects `template_key === "channel_hub"` and creates profile data with only:

```js
{
  displayName,
  pfp,
  metadata: {
    accountKind: "channel_hub_member",
    identifier: `ch-${verseId}-${userId}`,
    recipe: "channel_hub"
  }
}
```

Why: Channel Hub account identity should not force username, banner, bio, or links. Those are variant/owner-discretion fields, not base account requirements.

### 2. Existing Channel Hub subaccounts self-heal on verse entry

File: `backend-logic/verseArch/verseService.js`

On `/verses/enter/:verseId`, after the subaccount is loaded or created, Channel Hub rows are backfilled only when required fields are missing:

- Adds `displayName` if absent.
- Adds `pfp` only if the key is absent.
- Adds `metadata.identifier` if absent.
- Leaves optional `banner`, `bio`, `links`, and variant metadata untouched.

Why: Some existing Channel Hub verses may already have subaccounts but fail to show useful account identity. This repairs the minimum contract without overwriting user or future variant data.

### 3. Member rail now resolves the exact linked subaccount

File: `backend-logic/verseArch/verseModel.js`

`listVerseMembershipsForRail({ verseId })` previously loaded profile data by `user_id`. That can pick the wrong profile when a user has multiple verse subaccounts. It now loads by `verse_memberships.subaccount_id`.

The rail payload now includes:

- `subaccount_id`
- `display_name`
- `avatar_url`
- optional `banner_url`
- optional `bio`
- optional `links`
- `metadata.identifier`

Why: Channel Hub is instance-based. The visible account card must be tied to the membership's actual subaccount, not whichever profile appears first for the same user.

### 4. Profile settings can persist optional Channel Hub account fields

Files:

- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/schemas/patchVerseSettingsSchema.js`

The existing `/verses/settings` patch path now accepts `verseId`, plus profile `links` and `metadata`.

Details:

- `links` are normalized to up to 6 `{ label, url }` entries.
- `metadata` preserves existing and variant-owned keys, while normalizing `identifier`, `accountKind`, and `recipe`.
- Existing profile save behavior for `displayName`, `pfp`, `banner`, and `bio` remains in place.

Why: Reusing `/verses/settings` avoids a second account-write API and keeps the contract scoped to the user's own subaccount.

### 5. Added overlay account UI, not a route

Files:

- `rora-frontend/src/blocks/features/memberListBlock.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/verse-channel-hub.css`

Clicking a member row in the Channel Hub member rail now opens `OPEN_CHANNEL_HUB_ACCOUNT`, which mounts an `actionSheet` overlay with `sheet: "channelHubAccount"`.

The overlay displays:

- Profile image or initial.
- Display name.
- Metadata identifier.
- Role chip.
- Optional banner.
- Optional bio.
- Optional links.

The current viewer can edit their own lightweight account in the overlay. Non-self profiles are read-only.

Why: The user requested Discord-style account behavior: small, overlay-based, and not a separate page. This keeps it inside the existing overlay/action-sheet system.

## Partially Fixed

### PFP editing is URL-based in this overlay

The overlay currently edits `pfp` as a URL field. The backend already has `/verses/settings/profile-media` for image upload, and the fuller settings UI uses that path, but I did not wire direct file upload controls into this new overlay.

Reason: The requested model is lightweight, and adding upload UX inside the overlay would be a larger UI pass. The data model and persistence path are ready for it.

### Variant-level field policy is not manifest-driven yet

The base overlay shows optional `banner`, `bio`, and `links` when present and lets the self user edit them. It does not yet read a recipe/starter/variant manifest field like `accountProfile.allowedFields`.

Recommended next step for another agent:

- Add a manifest/runtime field, for example:

```js
runtime.channelHubAccount = {
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: ["banner", "bio", "links"],
  editableFields: ["displayName", "pfp", "banner", "bio", "links"]
}
```

- Have `ChannelHubAccountSheet` hide or disable optional controls based on that field.

## Deferred

### No new table or migration

No `channel_hub_accounts` table was created. The system continues to use `verse_sub_accounts.profiledata`.

Reason: The requested account model is lightweight and already maps cleanly to the existing subaccount architecture. A new table would add sync and permission complexity without a clear need yet.

### No owner/mod account administration

Owners cannot edit another member's account from this overlay. The overlay only allows self-edit.

Reason: Profile identity is user-owned. Owner-level role/admin tools should be handled separately from profile editing.

### No live roster refresh after self-edit

After saving, the current `userSubAccount` is patched locally. The member rail payload from `rawPayload.verse.members` is not re-fetched automatically.

Impact: The overlay self-view updates immediately, but the member rail row may keep the old name/avatar until verse data refreshes.

Recommended next step:

- Add a light `refetchVerse()` or member-list refresh after account save, or patch `rawPayload.verse.members` locally.

## Verification

Ran:

```bash
node --check backend-logic/verseArch/selfVerse/selfVerseIdentity.js
node --check backend-logic/verseArch/verseModel.js
node --check backend-logic/verseArch/verseService.js
node --check backend-logic/verseArch/schemas/patchVerseSettingsSchema.js
npm run check:syntax
npm run build
```

Results:

- Backend syntax checks passed.
- `backend-logic` `npm run check:syntax` passed.
- `rora-frontend` `npm run build` passed.
- Vite still reports the existing large chunk warning. No new build failure.

## Worktree Note

The repository already had many modified and untracked Channel Hub/backend files before this task. I did not revert or normalize those. This report only describes the account-overlay work above.

## Production-Grade Implementation Plan For Next Agent

This section is the recommended next build plan to make Channel Hub subaccounts match the maturity of the Channel Hub recipe.

The current implementation is the foundation:

- Data lives in `verse_sub_accounts.profiledata`.
- Membership identity is tied by `verse_memberships.subaccount_id`.
- Overlay UI exists through `actionSheet` and `OPEN_CHANNEL_HUB_ACCOUNT`.
- Required default model is intentionally small: `displayName`, `pfp`, `metadata.identifier`.
- `banner`, `bio`, `links`, and extra metadata are optional and should stay recipe-variant controlled.

The next agent should not replace this with a large social-profile system. Build production systems around this lightweight model.

## Design And Logic Context For Subaccount Blueprint

This section is written for a design agent or implementation agent that needs to design the Channel Hub subaccount model cleanly.

### Mental Model

Channel Hub is a chat-community recipe. The member account should behave closer to a Discord server profile than a full social-network profile.

The subaccount is the member's identity **inside one Channel Hub verse instance**.

It is not:

- A global Rora account.
- A globally unique username.
- A full profile page.
- A separate route.
- A replacement for `rora` auth identity.

It is:

- A small verse-local identity card.
- A visible member identity for chat, member rail, access requests, moderation, invites, and presence.
- A recipe-owned overlay surface.
- An extensible profile JSON contract controlled by Channel Hub recipe policy.

### Current Data Model

Primary row:

```txt
verse_sub_accounts
```

Relevant columns:

```txt
id             -> subaccount id
user_id        -> global Rora user id
versetype      -> "channel_hub"
verse_id       -> Channel Hub verse instance id
profiledata    -> JSON account/profile data
acc_settings   -> broader subaccount settings
```

Membership row:

```txt
verse_memberships
```

Relevant columns:

```txt
verse_id
user_id
role
status
subaccount_id
```

The important production invariant:

```txt
verse_memberships.subaccount_id must point to the exact verse_sub_accounts.id used for this member in this verse.
```

Do not resolve a Channel Hub member profile by `(user_id, versetype)` alone. A user can have multiple Channel Hub or same-template self-verse identities. Always prefer `(verse_id, subaccount_id)`.

### How A Channel Hub Subaccount Is Made

Entry flow:

1. User enters a Channel Hub verse through `/verses/enter/:verseId`.
2. Backend loads the verse row and detects:

```js
template_key === "channel_hub"
is_predefined === false
```

3. Backend resolves the user's subaccount through the shared runtime substrate:

```js
fetchSubAccountUserForRequest({
  userId,
  verseType: "channel_hub",
  verseId,
  modeOverride: "self-verse"
})
```

4. If no subaccount exists, backend calls:

```js
subAccCreation(user, "channel_hub", verseId, "member")
```

5. That delegates to:

```js
createSelfVerseIdentity(user, verse, role)
```

6. `createSelfVerseIdentity` inserts a `verse_sub_accounts` row and upserts `verse_memberships`.

Current Channel Hub default `profiledata`:

```js
{
  displayName: "User Display Name",
  pfp: "<nullable image url>",
  metadata: {
    accountKind: "channel_hub_member",
    identifier: "ch-{verseId}-{userId}",
    recipe: "channel_hub"
  }
}
```

This default is intentionally smaller than other verse profile shapes.

### Why The Default Is Small

The user clarified the production direction:

> default subaccount model is pfp and display name plus required metadata, everything else is optional and up to the owner's discretion, to allow multiple Channel Hub recipe variant combos.

That means:

- `displayName` is required because chats/member lists need a human-readable label.
- `pfp` is required as a field, but its value may be null/empty if the user has not set an image.
- `metadata.identifier` is required because display names are not unique.
- `banner`, `bio`, and `links` are optional because not every Channel Hub variant needs profile-card richness.

Design implication:

- The base overlay must look good with only displayName + pfp/initial + identifier.
- Optional fields should enhance the card, not make the base card feel broken.

### How The Subaccount Connects To The Recipe

Channel Hub recipe controls the product shell:

- room rail
- channel list
- chat stage
- member rail
- action sheets
- command panel
- owner setup
- access requests
- moderation/reporting surfaces

The subaccount is the identity primitive these surfaces read from.

Current connections:

1. **Member Rail**

File:

```txt
rora-frontend/src/blocks/features/memberListBlock.jsx
```

Backend source:

```js
rawPayload.verse.members
```

Loaded through:

```js
verseModel.listVerseMembershipsForRail({ verseId })
```

Member rail rows show:

- pfp/avatar
- display name
- role chip
- presence dot only if real presence exists

Clicking a row emits:

```js
OPEN_CHANNEL_HUB_ACCOUNT
```

2. **Account Overlay**

File:

```txt
rora-frontend/src/blocks/features/actionSheetBlock.jsx
```

Route behavior:

```txt
No route. Overlay only.
```

Intent:

```js
OPEN_CHANNEL_HUB_ACCOUNT
```

Sheet:

```js
sheet: "channelHubAccount"
```

The overlay displays required fields and optional fields when present.

3. **Settings / Persistence**

Current write path:

```txt
PATCH /verses/settings
```

Payload:

```js
{
  verseType: "channel_hub",
  verseId,
  patch: {
    profile: {
      displayName,
      pfp,
      banner,
      bio,
      links,
      metadata
    }
  }
}
```

This writes into:

```txt
verse_sub_accounts.profiledata
```

4. **Moderation**

Profile update eventually calls:

```js
updateProfileDataForSubAccId(...)
```

That function triggers moderation hooks for profile content. Production work should verify that links/media/metadata fields are fully covered.

5. **Membership Roles**

Roles come from:

```txt
verse_memberships.role
```

Roles do not belong in editable profile metadata.

The overlay can display role, but self-edit must never modify role.

### How Recipe Variants Should Influence Account Shape

Channel Hub may have multiple recipe/starter variants. Examples:

- small friend server
- creator community
- support community
- private club
- classroom/study server
- project/workspace server
- anonymous/low-identity server

Each variant may want a different member card.

The account system should support this through manifest policy, not through separate code forks.

Recommended recipe policy:

```js
runtime.channelHubAccount = {
  style: "discord_compact",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: ["banner", "bio", "links"],
  editableFields: ["displayName", "pfp", "banner", "bio", "links"],
  publicFields: ["displayName", "pfp", "metadata.identifier", "banner", "bio", "links"],
  labels: {
    displayName: "Display name",
    pfp: "Avatar",
    banner: "Profile banner",
    bio: "About",
    links: "Links"
  }
}
```

Possible variant policies:

```js
// Small private server
{
  style: "discord_compact",
  optionalFields: [],
  editableFields: ["displayName", "pfp"],
  publicFields: ["displayName", "pfp", "metadata.identifier"]
}
```

```js
// Creator community
{
  style: "creator_card",
  optionalFields: ["banner", "bio", "links"],
  editableFields: ["displayName", "pfp", "banner", "bio", "links"],
  publicFields: ["displayName", "pfp", "metadata.identifier", "banner", "bio", "links"]
}
```

```js
// Anonymous / pseudonymous server
{
  style: "anonymous_compact",
  optionalFields: [],
  editableFields: ["displayName", "pfp"],
  publicFields: ["displayName", "pfp", "metadata.identifier"],
  metadata: {
    identifierMode: "opaque"
  }
}
```

### What Can Change Safely

Safe to change by recipe variant:

- whether `banner` appears
- whether `bio` appears
- whether `links` appear
- labels for optional fields
- visual style of account card
- badge display rules
- which optional fields are editable
- whether account cards are compact or richer
- whether public preview is allowed

Safe to add later:

- status text
- pronouns/custom short tags if policy allows
- badges
- owner-assigned roles display
- theme/accent on card
- per-server nickname display
- activity hints if privacy allows

Should not change casually:

- required `displayName`
- required `pfp` field
- required `metadata.identifier`
- `verse_memberships.subaccount_id` as the identity linkage
- no globally unique Channel Hub username requirement
- overlay-not-route behavior
- self-owned edit boundary

Should never be client-editable:

- `user_id`
- `subaccount_id`
- membership `role`
- membership `status`
- `metadata.identifier` except server-controlled generation/migration
- moderation state
- audit state

### Overlay Design Requirements

The base overlay should work in three states.

State 1: Minimum identity only

Available:

```txt
displayName
pfp or initial fallback
metadata.identifier
role
```

The card should still feel complete.

State 2: Optional rich identity

Available:

```txt
banner
bio
links
badges
```

These should layer in without changing the fundamental overlay structure.

State 3: Self-edit

Available:

```txt
edit displayName
upload/change pfp
optional edit banner/bio/links depending on policy
```

Design should make clear:

- identifier is visible but not editable
- role is visible but not editable
- display name is not globally unique

### Backend Design Requirements

The production backend should expose account logic explicitly.

Suggested service helpers:

```js
getChannelHubAccountPolicy({ verseId })
getChannelHubAccountForViewer({ verseId, viewerUserId, subaccountId })
patchMyChannelHubAccount({ verseId, userId, patch })
normalizeChannelHubAccountProfile({ currentProfile, patch, policy })
serializeChannelHubAccount({ subaccount, membership, policy, viewerRole })
```

Suggested route set:

```txt
GET   /verses/:id/accounts/:subaccountId
PATCH /verses/:id/accounts/me
POST  /verses/:id/accounts/me/media
```

The media route can wrap existing `/verses/settings/profile-media`, or the frontend can keep using the existing media endpoint. The important part is that account-specific behavior should be tested as account behavior.

### Frontend Design Requirements

The frontend should avoid creating a separate profile page.

Keep:

```txt
member rail -> click member -> account overlay
```

Recommended component split:

```txt
ChannelHubAccountSheet
ChannelHubAccountCard
ChannelHubAccountEditor
ChannelHubAccountMediaPicker
ChannelHubAccountLinksEditor
```

Current implementation lives inside `actionSheetBlock.jsx`. A production pass may extract these into dedicated files once the API contract is stable.

### Data Flow Diagram

```txt
User enters Channel Hub verse
  -> /verses/enter/:verseId
  -> fetch or create verse_sub_accounts row
  -> ensure verse_memberships.subaccount_id links to it
  -> self-heal required profiledata
  -> return rawPayload.verse.members
  -> memberListBlock renders member rail
  -> user clicks member row
  -> OPEN_CHANNEL_HUB_ACCOUNT
  -> actionSheet renders ChannelHubAccountSheet
  -> self user edits allowed fields
  -> PATCH /verses/settings or future PATCH /verses/:id/accounts/me
  -> update verse_sub_accounts.profiledata
  -> moderation/audit hooks run
  -> member rail refreshes
```

### Design Agent Output Requested

A design agent should produce a blueprint that answers:

- What are the account card variants?
- Which fields are required vs optional per variant?
- How does the minimum card look with no banner/bio/links?
- How does self-edit mode look?
- How does read-only mode look?
- How are owner/mod/member/badge states displayed?
- How does mobile overlay differ from desktop?
- What are empty/loading/error states?
- What field policy belongs in the manifest?
- What should never be editable?
- What exact account styles map to Channel Hub recipe variants?

That blueprint can then be translated into the manifest contract and implementation phases below.

### Phase 1 - Manifest-Driven Account Policy

Add a runtime contract emitted by the Channel Hub recipe/compiler.

Suggested manifest shape:

```js
runtime.channelHubAccount = {
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: ["banner", "bio", "links"],
  editableFields: ["displayName", "pfp", "banner", "bio", "links"],
  publicFields: ["displayName", "pfp", "metadata.identifier", "banner", "bio", "links"],
  style: "discord_compact"
}
```

Implementation targets:

- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`

Expected behavior:

- The overlay reads `verseManifest.runtime.channelHubAccount`.
- Required fields always render.
- Optional controls render only when policy allows them.
- Editable controls render only for self profile and only when listed in `editableFields`.
- Missing policy falls back to the current compact default.

Why this matters:

- Channel Hub variants can choose mini Discord identity, creator cards, support-community cards, private-club cards, etc. without forking the account system.

### Phase 2 - Real PFP And Banner Upload In Overlay

Replace URL-only editing for `pfp` and `banner` with file upload controls inside `ChannelHubAccountSheet`.

Use the existing endpoint:

```txt
POST /verses/settings/profile-media
```

Request shape:

```txt
multipart/form-data
file=<image>
verseType=channel_hub
verseId=<numeric verse id>
kind=pfp | banner
```

Then patch settings:

```txt
PATCH /verses/settings
{
  "verseType": "channel_hub",
  "verseId": 123,
  "patch": {
    "profile": {
      "pfp": "<uploaded url>",
      "banner": "<uploaded url>"
    }
  }
}
```

Implementation targets:

- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- Reuse the upload behavior from `rora-frontend/src/blocks/features/settingsBlock.jsx`

Expected behavior:

- Self user can upload pfp.
- Banner upload is visible only if manifest policy allows `banner`.
- Upload preview appears before save.
- Failed upload shows an inline overlay error.
- Non-self user never sees upload/edit controls.

Verification:

- Build passes.
- Manual test: upload pfp, save, close overlay, reopen overlay, pfp remains.
- Manual test: upload banner only when allowed by manifest policy.

### Phase 3 - Roster Refresh After Account Save

After saving account changes, update the member rail immediately.

Preferred implementation:

- Add a `refreshVerseMembers` helper in `verseNav.jsx`.
- Call `GET /verses/:id/members`.
- Patch `rawPayload.verse.members` or trigger `refetchVerse()` if that is the safer local pattern.

Implementation targets:

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`

Expected behavior:

- Save display name/pfp in overlay.
- Member rail row updates immediately without page reload.
- Overlay self-card and rail agree.

Why this matters:

- Current implementation patches `userSubAccount`, but not the hydrated member list. The experience is functional but not production-grade.

### Phase 4 - Dedicated Public Account Read Endpoint

Do not rely forever on the rail payload as the account payload.

Add a focused read endpoint:

```txt
GET /verses/:id/accounts/:subaccountId
```

Alternative acceptable route:

```txt
GET /verses/:id/members/:subaccountId/account
```

Backend requirements:

- Require auth.
- Verify requester can read the verse.
- Load `verse_sub_accounts` by `id`.
- Confirm the subaccount is attached to an active `verse_memberships` row for this `verse_id`.
- Return only fields allowed by `runtime.channelHubAccount.publicFields`.

Suggested response:

```js
{
  ok: true,
  account: {
    subaccount_id,
    user_id,
    role,
    displayName,
    pfp,
    metadata: { identifier, accountKind, recipe },
    banner,
    bio,
    links
  }
}
```

Implementation targets:

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`

Expected behavior:

- Overlay can open with rail payload immediately, then hydrate full account from endpoint.
- Endpoint blocks non-members unless the verse/manifest explicitly allows public account preview.

### Phase 5 - Dedicated Account Patch Schema

Move Channel Hub account validation into a schema instead of leaving it spread across normalizers.

Create:

```txt
backend-logic/verseArch/schemas/channelHubAccountPatchSchema.js
```

Validate:

- `displayName`: required on save, string, 1-80 chars.
- `pfp`: nullable URL string or storage path.
- `banner`: nullable URL string or storage path.
- `bio`: optional string, max 400 chars.
- `links`: array max 6.
- `links[].label`: optional string, max 60 chars.
- `links[].url`: required valid URL/path, max 300 chars.
- `metadata`: object only.
- `metadata.identifier`: server-owned; clients may echo but not overwrite with arbitrary values.
- `metadata.accountKind` and `metadata.recipe`: server-owned defaults.
- Extra metadata keys: allowed, but JSON-serializable and size-limited.

Preferred write endpoint:

```txt
PATCH /verses/:id/accounts/me
```

This can internally reuse `updateProfileDataForSubAccId`, but it gives Channel Hub accounts a clear production contract.

Why not only `/verses/settings`:

- `/verses/settings` is broad and useful for the MVP.
- A dedicated account endpoint makes tests, audit, permissions, moderation, and future recipe variants easier.

### Phase 6 - Privacy And Visibility Rules

Add policy gates for account visibility.

Minimum rules:

- Self: can view and edit own account fields allowed by policy.
- Verse members: can view public account fields.
- Owners/mods: can view public fields plus role/moderation-relevant flags, not private user data.
- Non-members: blocked unless verse policy allows public preview.

Implementation targets:

- Account read endpoint from Phase 4.
- Account patch endpoint from Phase 5.
- `runtime.channelHubAccount.publicFields`.

Important:

- Do not expose global account email, username, auth identity, or private main-profile data.
- Channel Hub display names are not unique. Do not build username uniqueness into this account model.

### Phase 7 - Moderation And Safety

Verify and harden moderation coverage for account fields.

Required moderation inputs:

- `displayName`
- `bio`
- `links`
- `pfp`
- `banner`
- user-visible metadata keys if variants expose them

Implementation targets:

- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- existing moderation hooks around `updateProfileDataForSubAccId`

Expected behavior:

- Account profile changes trigger moderation hook.
- Unsafe links/media are reviewed or blocked according to existing moderation architecture.
- Moderation failures are logged with existing logger utilities, not `console`.

### Phase 8 - Audit Events

Record account profile changes in the Channel Hub audit trail.

Suggested event types:

- `channel_hub_account.updated`
- `channel_hub_account.media_updated`
- `channel_hub_account.links_updated`

Metadata should include:

- `subaccount_id`
- changed field names
- whether media changed
- whether links changed
- never include full private payload if it could contain sensitive data

Implementation target:

- Reuse `recordVerseAuditEvent(...)` if available.

Expected behavior:

- Owners can later inspect visible identity changes.
- Audit remains best-effort and does not block successful profile save unless the existing audit pattern requires it.

### Phase 9 - Role And Badge Display

Make role/badge rendering production-grade while keeping edit boundaries clean.

Rules:

- Roles come from `verse_memberships.role`, not editable profile metadata.
- Badges can come from membership, system grants, or future recipe policy.
- Self-edit must never allow role/badge mutation.

Suggested overlay display:

- owner
- mod
- member
- optional system/verified/bot badges later

Implementation targets:

- `listVerseMembershipsForRail`
- dedicated account read endpoint
- `ChannelHubAccountSheet`

### Phase 10 - Tests And QA Gates

Add focused tests before calling this production-grade.

Backend tests:

- New Channel Hub identity defaults contain only required fields plus metadata.
- Existing Channel Hub subaccount self-heals missing `metadata.identifier`.
- Existing optional fields are not overwritten during self-heal.
- Member rail loads profile data by `subaccount_id`, not by first `user_id` match.
- Account read endpoint blocks non-members.
- Account patch endpoint rejects invalid links/oversized metadata.
- Metadata variant keys are preserved.

Frontend tests:

- Member row opens account overlay.
- Required fields render when optional fields are absent.
- Optional fields render when present and policy allows.
- Self user sees edit controls.
- Non-self user does not see edit controls.
- Saving updates overlay and member rail.
- Upload failures show inline error.

Suggested files:

- `backend-logic/tests/channelHubAccountContracts.mjs`
- `rora-frontend/tests/visual/channel-hub.spec.ts`

### Recommended Build Order

1. Manifest policy contract.
2. Real pfp/banner upload in overlay.
3. Roster refresh after save.
4. Dedicated account read endpoint.
5. Dedicated account patch endpoint + schema.
6. Privacy/visibility gates.
7. Moderation verification.
8. Audit events.
9. Role/badge display polish.
10. Backend and frontend tests.

### Acceptance Criteria

The subaccount system should be considered production-grade when:

- A fresh Channel Hub member gets `displayName`, `pfp`, and `metadata.identifier` automatically.
- The overlay opens from the member rail on desktop/tablet/mobile.
- Self user can update allowed fields without leaving the route.
- Other users can view only fields allowed by policy.
- Optional fields can be enabled/disabled by recipe variant policy.
- Roster updates after save.
- Account read/write APIs are tested.
- Moderation hooks cover text, links, and media fields.
- Audit events are emitted for visible identity changes.
- No global usernames are required or assumed unique.
