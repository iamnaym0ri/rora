# Channel Hub Subaccount Blueprint

**Branch:** `phase11ux/chat-community`
**Recipe path:** `Rora › Verse System › Self-Verse System › Recipe Library › Chat Community Archetype › Channel Hub Recipe › Subaccount`
**Author:** Claude Design
**Date:** 2026-05-18
**Status:** v1 — subaccount system spec, threaded into the v3A recipe architecture
**Companion documents:** `CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md` (authoritative recipe spec) · the v3A HTML viewing artifact

---

## 0. What This Document Is

The subaccount is the **member's identity inside one Channel Hub Verse instance**. This blueprint defines its design, its data contract, its overlay surface, its manifest policy, its variant-aware account styles, and its implementation phases.

This is a design and product spec. It does not prescribe exact line-by-line code edits. Implementation latitude is preserved for the build agent. Acceptance criteria are concrete and testable.

The subaccount is a **system contract Channel Hub uses**, threaded through the Design Primitive and the recipe's variant layer. It is not a standalone feature.

---

## 1. Core Principle — A Verse-Local Identity, Not A Social Profile

The Channel Hub subaccount is closer to a Discord server profile than to a Rora platform profile. It is:

- a small, verse-local identity card
- visible to the chat, the member rail, action sheets, moderation/audit, invites, and presence
- recipe-owned, overlay-only — never a separate route
- extensible via a JSON contract the recipe controls

It is not:

- a global Rora identity
- a globally-unique username
- a full profile page
- a replacement for Rora platform auth identity
- a member-record across Verses

**Identity invariant.** A Channel Hub member is always resolved by `(verse_id, subaccount_id)` — never by `(user_id, versetype)`. A user can hold multiple Channel Hub subaccounts across different Verses; each is its own identity. The membership row's `subaccount_id` is the only correct linkage.

---

## 2. The Minimum Contract (Locked)

These three fields are required. Every Channel Hub Verse on every variant must satisfy them. Variants cannot remove them.

| Field | Required | Notes |
|---|---|---|
| `displayName` | required, string, 1–80 chars | the human-readable label every chat / rail / sheet renders |
| `pfp` | required as a field; value may be null | when null, render a typographic initial fallback |
| `metadata.identifier` | required, server-owned | shaped `ch-{verseId}-{userId}` for default identifierMode; opaque otherwise |
| `metadata.accountKind` | server-owned default | `"channel_hub_member"` |
| `metadata.recipe` | server-owned default | `"channel_hub"` |

**Why these three are floor.** A chat surface that cannot render a name, an avatar slot, and a disambiguator is not a chat surface. Display names are not globally unique, so the identifier exists for unambiguous referencing in moderation, audit, mentions, and access requests.

---

## 3. The Optional Field Set (Variant-Controlled)

These fields are recognized by the contract. The recipe variant decides whether each is exposed, editable, and public.

| Field | Type | Default presence | Notes |
|---|---|---|---|
| `banner` | string URL/path or null | optional | a wide image at the top of the rich card |
| `bio` | string, max 400 chars | optional | one short paragraph; max 400 to discourage essay-mode |
| `links` | array of `{label, url}`, max 6 entries | optional | label ≤60 chars; url ≤300 chars; must validate as URL or storage path |
| `badges` | array of badge identifiers | optional, system-granted only | never client-editable |
| `status` | short string, max 80 chars | optional, future | "playing X" / "AFK"; never required |
| `pronouns` | short string, max 32 chars | optional, future, per policy | only when variant allows |

**Extra metadata keys.** Variants may extend `metadata.*` with additional JSON-serializable keys (size-limited). These are recipe-owned; the overlay shows them only when the manifest explicitly opts in.

---

## 4. Account Style — How Variants Differ

Each Channel Hub variant maps to an **account style** that drives the visual treatment of the card and the policy on optional fields. The style is one of:

| Style | Card character | Fields exposed by default |
|---|---|---|
| `discord_compact` | small dense card, single column, no banner | displayName · pfp · identifier · role |
| `creator_card` | tall card, banner at top, link strip, bio prominent | + banner · bio · links · badges |
| `anonymous_compact` | identifier suppressed or opaque, no member directory deeplinks | displayName · pfp · (opaque identifier) · role |
| `private_club_card` | refined dark surface, single accent, bio allowed, links optional | + bio · links optionally |
| `workspace_compact` | dense, role-prominent, optional team/handle field | displayName · pfp · identifier · role · (optional pronouns) |

**Mapping to v3A recipe variants.**

| v3A variant | Account style | Why |
|---|---|---|
| **Public Community** (Large) | `creator_card` | public, members will introduce themselves; richer card supports community formation |
| **Private Club** (Medium) | `private_club_card` | curated; bio + links optional; identifier visible |
| **Creator Fan Hub** (Large/Medium) | `creator_card` | identity-forward; banner + bio + links are the whole point |
| **Friend Group** (Small) | `discord_compact` | minimal admin; tiny card; no banner / bio noise |
| **Study / Project Group** (Medium) | `workspace_compact` | dense, role-prominent, low decoration |

**Anonymous / pseudonymous variants** (future) use `anonymous_compact` with `identifierMode = "opaque"` so the identifier never reveals `{verseId}-{userId}` shape.

The owner can override the variant-default style only within the recipe's allowed style set. A `Friend Group` Verse cannot opt into `creator_card` unless the recipe's `allowedAccountStyles` permits it — keeping the recipe's structural intent intact (a one-room friend Verse is not a creator hub even if the owner wants a banner).

---

## 5. Manifest Policy — `runtime.channelHubAccount`

The recipe emits a manifest field that the overlay and the patch endpoints read. The shape:

```js
runtime.channelHubAccount = {
  style:           "creator_card",          // one of: discord_compact | creator_card | anonymous_compact | private_club_card | workspace_compact
  requiredFields:  ["displayName", "pfp", "metadata.identifier"],
  optionalFields:  ["banner", "bio", "links"],
  editableFields:  ["displayName", "pfp", "banner", "bio", "links"],
  publicFields:    ["displayName", "pfp", "metadata.identifier", "banner", "bio", "links"],
  labels: {
    displayName: "Display name",
    pfp:         "Avatar",
    banner:      "Profile banner",
    bio:         "About",
    links:       "Links"
  },
  caps: {
    displayName:  { max: 80 },
    bio:          { max: 400 },
    links:        { max: 6, labelMax: 60, urlMax: 300 }
  },
  metadata: {
    identifierMode: "default"   // default | opaque
  },
  badges: {
    allowed: ["owner", "mod", "steward", "verified", "bot"],
    self_editable: []           // badges are never self-editable
  },
  allowedAccountStyles: ["discord_compact", "creator_card", "private_club_card", "workspace_compact", "anonymous_compact"]
}
```

**Rules the overlay enforces from this policy.**

1. Render only `requiredFields ∪ (optionalFields ∩ available)`.
2. Show edit controls only for self profile, and only for fields in `editableFields`.
3. Apply caps before save; surface inline errors when exceeded.
4. Never render badges that aren't in `badges.allowed`.
5. Never permit client-side change of badges, role, identifier (except server-owned regeneration), `user_id`, `subaccount_id`, membership status.
6. When `identifierMode === "opaque"`, the overlay never shows the raw `{verseId}-{userId}` shape — it shows an opaque token instead.

**Fallback.** When the manifest does not emit `runtime.channelHubAccount`, the overlay falls back to a `discord_compact` minimum: required fields only, no optional fields, edits for self profile on `displayName` and `pfp`.

**Recipe-side declaration.** The compiler resolves the policy from the variant chosen at mint time:

```js
recipe.channelHubAccount = {
  byVariant: {
    public_community: { style: "creator_card", optionalFields: ["banner","bio","links"], … },
    private_club:     { style: "private_club_card", optionalFields: ["bio","links"], … },
    creator_fan_hub:  { style: "creator_card", optionalFields: ["banner","bio","links","badges"], … },
    friend_group:     { style: "discord_compact", optionalFields: [], … },
    study_project:    { style: "workspace_compact", optionalFields: ["bio"], … }
  }
}
```

The compiler emits the resolved set into `runtime.channelHubAccount`. The owner can later toggle within the variant's `allowedAccountStyles` via the Design sheet (Design Primitive) without re-minting.

---

## 6. Overlay Surface — Architecture

**Anchor.** The overlay is opened from any of these triggers, emitting the same intent `OPEN_CHANNEL_HUB_ACCOUNT`:

- click on a member-rail row
- click on a message author chip (avatar or name) in the chat stage
- click on a mention in a message body
- click on an access-request applicant in the access management sheet
- click on a moderation target in the moderation sheet
- click on the current user's chip in the Verse strip (opens self-edit)

**Mount.** Inside the Action Sheet primitive (`actionSheet` overlay system). Not a route. No URL change. Closes on backdrop tap, `Esc`, or back gesture on mobile.

**Component split** (recommended; the production refactor extracts these out of `actionSheetBlock.jsx`):

- `ChannelHubAccountSheet` — the overlay shell; reads policy from `runtime.channelHubAccount`; reads viewer role from `verseRuntimeContext`.
- `ChannelHubAccountCard` — the visual card; renders required + present-optional fields; one of five styles.
- `ChannelHubAccountEditor` — self-only inline editor; one field at a time or grouped, per style.
- `ChannelHubAccountMediaPicker` — pfp/banner upload, reusing `/verses/settings/profile-media`.
- `ChannelHubAccountLinksEditor` — links rows with add/remove, validates URL, caps at 6.

---

## 7. Overlay States

Eight states must render correctly. Each names its data needs and its primary action.

### 7.1 Minimum identity (no optional fields, viewing someone else)

Data: `displayName · pfp-or-initial · identifier · role`.

Treatment: small card, single column. The card is *complete* on its own — no skeletons, no "no bio yet" placeholders that read as missing.

Primary action: `Send DM` (when DMs are reachable) or `Mention in chat`. Secondary: `Close`.

### 7.2 Rich identity (optional fields present, viewing someone else)

Data: minimum + any of `banner · bio · links · badges`.

Treatment: card grows top-down — banner first (if present), then avatar overlapping banner edge, then displayName + identifier, then bio, then links, then role + badges.

Primary action: same as 7.1. Optional surface: copy-identifier action (in default `identifierMode`).

### 7.3 Self-edit (viewing your own card)

Data: same as 7.1/7.2, plus editor controls.

Treatment: pencil affordance per editable field; tapping a field enters inline edit; save / cancel inline. PFP and banner use `ChannelHubAccountMediaPicker` with preview-before-save and an inline error strip on upload failure. Links use `ChannelHubAccountLinksEditor`.

Primary action: `Done` (saves any dirty fields). Secondary: `Cancel` (reverts unsaved changes).

Edit boundaries:
- `displayName`, `pfp`, `banner`, `bio`, `links` editable when listed in `editableFields`.
- `identifier` visible (or hidden in opaque mode), never editable.
- `role`, `badges`, membership status, `user_id`, `subaccount_id` never editable.
- A user who is *not* the subject sees no editor controls — not ghosted, not disabled.

### 7.4 Read-only (viewer is owner/mod looking at another member)

Data: minimum + any present optional, plus role/badge.

Treatment: same as 7.2, plus a `Member tools` action footer that opens the **Member Moderation Sheet** (a separate sheet — mute / kick / ban / make mod / message). Profile fields themselves remain read-only — owner moderation is *not* profile editing.

### 7.5 Loading

Data: subaccount fetch in flight (e.g., overlay opened from a deep mention before rail payload hydrated).

Treatment: card chrome rendered with token-driven low-contrast placeholders for name and avatar. Maximum 200 ms shimmer; thereafter, render whatever fields have already arrived. Never block the whole card on the slowest field.

### 7.6 Error

Data: subaccount fetch failed, or save returned a backend error.

Treatment: card chrome rendered; an inline error strip explains in plain language (`Could not load this member's profile.` / `Display name is too long (max 80).` / `Image upload failed — try a smaller file.`) with a `Retry` button. Never collapse the whole overlay on a single field error.

### 7.7 Deactivated / left member

Data: subaccount row exists but `deactivated_at` is set.

Treatment: card renders the cached `displayName` and `pfp`, with an unobtrusive label `Left this Verse`. Identifier remains visible for moderation/audit. No primary action; secondary `Close`.

### 7.8 Moderation-flagged

Data: subaccount has fields under moderation review (text/links/media flagged by the existing moderation hooks).

Treatment: flagged fields are hidden from non-owners, replaced by `(under review)`. Owners and mods see the flagged content with a labeled banner. Self-user sees their own flagged content with a `Resolve` action that opens the relevant edit field. Never expose flagged content to a generic visitor.

---

## 8. Responsive Behavior

The overlay must work at every viewport. The same overlay component renders differently per breakpoint — driven by the same Design Primitive `density` token used elsewhere in the recipe.

### 8.1 Desktop (≥ 1024 px)

- Centered overlay, max width 440 px.
- Action Sheet primitive's standard backdrop dim.
- Card sits atop the backdrop; `Esc` and click-outside close it.
- Banner image, if present, is full-card-width and 120 px tall.
- Links render as a horizontal chip strip if ≤ 3 entries; vertical list otherwise.

### 8.2 Tablet (768–1023 px)

- Same as desktop but max width 420 px.
- Touch targets ≥ 44 px (every chip, every editable field, save/cancel buttons).
- Self-edit fields use single-line tap-to-edit; never modal-inside-overlay.

### 8.3 Mobile (< 768 px)

- Bottom sheet, not centered modal.
- Sheet height: `auto` up to 88 vh; scrollable inside the sheet.
- Drag handle at top; swipe-down dismisses; back gesture dismisses.
- Avatar centered above name; banner shrinks to 96 px tall; links always render as vertical list.
- Self-edit field tap pushes that field into a focused subsheet (not a popover), with save/cancel pinned to the bottom above the keyboard.
- The composer area below the sheet remains visible at all times unless the focused subsheet uses full height for an active text-input.

**Never** open the overlay as a fullscreen route on any viewport. The overlay is the contract.

---

## 9. The Five Account-Style Variants — Visual Treatment

Each style is a card layout the `ChannelHubAccountCard` component renders. All styles share the same data contract; only the visual hierarchy and which optional fields appear by default differ.

### 9.1 `discord_compact`

- Single column, narrow card.
- Avatar 64 px, top-left.
- Name + identifier + role on the right of avatar.
- No banner, no bio, no links by default. (If variant policy includes them, render below the header in a compact stack.)
- Used by Friend Group default.

### 9.2 `creator_card`

- Banner 120 px at top.
- Avatar 80 px, overlapping the banner's bottom edge.
- Name large, identifier small below.
- Bio next.
- Links as a horizontal chip strip.
- Badges + role at the foot.
- Used by Public Community and Creator Fan Hub defaults.

### 9.3 `anonymous_compact`

- Same chrome as `discord_compact`.
- Identifier is opaque ( `ch-anon-x7q9` or similar) — never reveals `{verseId}-{userId}` shape.
- No copy-identifier action.
- No DM / mention deep-links unless the policy explicitly allows.
- Used by future anonymous Verses.

### 9.4 `private_club_card`

- Refined dark surface (the variant's accent at low alpha as a 1 px hairline).
- Avatar 72 px, top-center.
- Name + identifier + role centered.
- Bio centered, italic.
- Links as a vertical list, max 4 visible without scroll.
- No banner unless variant policy includes it.
- Used by Private Club default.

### 9.5 `workspace_compact`

- Dense card, no banner.
- Avatar 56 px, top-left.
- Name + identifier + role + optional pronouns on the right.
- Bio if present, single line truncated.
- Links as a compact icon-only strip (URL hostnames as label).
- Used by Study/Project Group default.

Each style ships with a single-line description, a 1-line example, and a screenshot reference in the design library so future recipes can reuse them.

---

## 10. The 11 Design Questions — Answered

(Pulled verbatim from the upload's "Design Agent Output Requested" section.)

1. **Account card variants** — five: `discord_compact`, `creator_card`, `anonymous_compact`, `private_club_card`, `workspace_compact`. See §9.
2. **Required vs optional per variant** — §3 / §4 / §5. Floor (`displayName · pfp · metadata.identifier`) is locked; the rest is variant-controlled by `optionalFields`.
3. **Minimum card look with no banner/bio/links** — §7.1 + §9.1. Card is complete; no placeholders. Header is `[avatar][name + identifier + role]`. No "no bio yet" empty strings.
4. **Self-edit mode look** — §7.3. Inline pencil affordances per editable field. PFP/banner use a media picker. Links use a links editor. Save/cancel inline. No full-screen route.
5. **Read-only mode look** — §7.2 (members) / §7.4 (owner-viewing-member). Profile fields are display-only. Owner sees an extra `Member tools` footer that routes to the Member Moderation Sheet — a separate primitive.
6. **Owner/mod/member/badge states** — Role chip top-right of the card; badges below name. Owner sees moderation-flagged content with a review banner; non-owners see `(under review)`. Badge set is gated by `badges.allowed` in the manifest; badges are never client-editable.
7. **Mobile overlay vs desktop** — §8. Desktop = centered overlay (max 440 px). Tablet = centered overlay (max 420 px, 44 px touch targets). Mobile = bottom sheet (88 vh max, swipe-dismiss, focused subsheet for edits).
8. **Empty / loading / error states** — §7.5–§7.7. Loading: 200 ms shimmer max, render whatever has arrived. Error: inline strip with `Retry`, never collapse the overlay. Deactivated: cached `displayName + pfp` with `Left this Verse` label.
9. **What field policy belongs in the manifest** — §5. `runtime.channelHubAccount` carries `style`, `requiredFields`, `optionalFields`, `editableFields`, `publicFields`, `labels`, `caps`, `metadata.identifierMode`, `badges`, `allowedAccountStyles`.
10. **What should never be editable** — §7.3 edit boundaries + §11. `user_id`, `subaccount_id`, membership `role` and `status`, badges, `metadata.identifier` (except server-controlled regeneration/migration), moderation state, audit state.
11. **Account styles → Channel Hub recipe variants** — §4 mapping table. The owner can swap within `allowedAccountStyles` via the Design sheet.

---

## 11. Security & Boundary Rules

These rules are non-negotiable. Implementation that violates any of them is rejected.

1. **Identity linkage** is `(verse_id, subaccount_id)`. The member rail loader, the account read endpoint, and the patch endpoint all resolve subjects by `subaccount_id` first, never by `user_id` alone. The legacy `(user_id, versetype)` path is a regression.
2. **Self-edit only.** The overlay's edit mode is reachable only when `viewerUserId === subaccount.user_id`. Server-side enforcement is the source of truth; UI hiding is the consumer reflection.
3. **Never expose** auth identity (email, platform username, OAuth provider, IP, session token) through the subaccount overlay. The Channel Hub subaccount is intentionally not the main Rora profile.
4. **Never accept** client-side mutation of `user_id`, `subaccount_id`, role, status, `metadata.accountKind`, `metadata.recipe`. The patch schema rejects these keys outright; it does not silently drop them (a silent drop hides bugs).
5. **`metadata.identifier`** is server-owned. Clients may echo it for optimistic UI but the backend never accepts an arbitrary override. Migration / regeneration is a server-side operation.
6. **Public field visibility** is gated by `publicFields`. A field not in `publicFields` is hidden from non-self viewers regardless of presence in the row.
7. **Non-members** receive `403` from the account read endpoint unless the Verse manifest explicitly allows public preview (a future opt-in for `creator_fan_hub` Verses with public outer rooms).
8. **Moderation flags** suppress field rendering for non-owners. Self-user always sees their own flagged fields with a resolve path.
9. **No globally-unique username.** Display names are duplicable across the platform and within a single Verse. Disambiguation lives in `metadata.identifier`.
10. **No deep-link routes.** The overlay is the only surface. No `/accounts/:id` URL exists. Sharing a member identity means linking to a chat message authored by them, not to a profile page.

---

## 12. Backend Contracts

### 12.1 Service helpers (recommended; implementation latitude on names)

```js
getChannelHubAccountPolicy({ verseId })
  // resolves runtime.channelHubAccount from the manifest

getChannelHubAccountForViewer({ verseId, viewerUserId, subaccountId })
  // returns the subaccount serialized through publicFields,
  // with self-fields included when viewer === subject

patchMyChannelHubAccount({ verseId, userId, patch })
  // validates against the per-variant schema, calls
  // updateProfileDataForSubAccId, runs moderation hooks,
  // emits an audit event

normalizeChannelHubAccountProfile({ currentProfile, patch, policy })
  // pure function; deep-merges patch into current while
  // honoring policy caps and forbidden fields

serializeChannelHubAccount({ subaccount, membership, policy, viewerRole })
  // pure function; produces the wire payload
```

### 12.2 Endpoints (recommended; existing `/verses/settings` may continue to work as a compatibility layer until Phase 5)

```
GET   /verses/:id/accounts/:subaccountId
PATCH /verses/:id/accounts/me
POST  /verses/:id/accounts/me/media          (wraps /verses/settings/profile-media)
```

Response shape for `GET /verses/:id/accounts/:subaccountId`:

```js
{
  ok: true,
  account: {
    subaccount_id,
    user_id,                // optional in response; omit for non-self if policy hides it
    role,                   // from verse_memberships, never editable
    status,                 // active | deactivated; never editable
    displayName,
    pfp,
    metadata: {
      identifier,           // opaque or default based on identifierMode
      accountKind,
      recipe
      // …additional variant-owned keys when manifest opts in
    },
    banner,                 // omitted unless in publicFields
    bio,                    // omitted unless in publicFields
    links,                  // omitted unless in publicFields
    badges                  // omitted unless variant exposes them
  },
  policy: { style, editableFields, publicFields }   // helps the FE render edit affordances
}
```

`PATCH /verses/:id/accounts/me` body — validated by a dedicated schema:

```js
{
  displayName?: string,     // 1..80
  pfp?:  string|null,
  banner?: string|null,
  bio?: string,             // ..400
  links?: [{ label?: string, url: string }],   // max 6
  metadata?: { …variant-owned keys… }
}
```

The schema rejects `user_id`, `subaccount_id`, `role`, `status`, `metadata.identifier`, `metadata.accountKind`, `metadata.recipe`, `badges` outright with `400` and a structured `reason`.

### 12.3 Patch schema file

Create `backend-logic/verseArch/schemas/channelHubAccountPatchSchema.js`. Reuse the schema from both the legacy `/verses/settings` compatibility path and the dedicated `/verses/:id/accounts/me` endpoint so caps are applied consistently.

---

## 13. Moderation, Audit & Self-Heal

### 13.1 Moderation

Every patch path runs through the existing moderation hooks. Fields covered:

- `displayName` — text moderation
- `bio` — text moderation
- `links[]` — URL safety + domain blocklist
- `pfp` — media moderation (via the `/verses/settings/profile-media` path)
- `banner` — media moderation (same)
- Any variant-owned metadata key the recipe declares as user-visible

When a field is flagged, the field is hidden from non-owners and shown as `(under review)`. The self-user sees their own flagged value with a resolve action. The moderation flag is read from the existing moderation column; the overlay does not duplicate moderation state in `profiledata`.

### 13.2 Audit events

Profile changes emit one of:

- `channel_hub_account.updated` — field set changed
- `channel_hub_account.media_updated` — pfp or banner changed
- `channel_hub_account.links_updated` — links list changed

Each event carries `{ subaccount_id, changedFields[], mediaChanged, linksChanged }`. **Never** include the full payload — flagged content could leak. Audit is best-effort; a failed audit write does not block a successful profile save.

### 13.3 Self-heal on Verse entry

`POST /verses/enter/:verseId` continues to self-heal Channel Hub subaccounts. Self-heal only adds missing required fields (`displayName`, `pfp` key presence, `metadata.identifier`). It never touches optional fields and never overwrites user-set values. Existing logic in `verseService.js` is correct; this blueprint keeps it.

---

## 14. Roster Refresh — Production-Grade

The current implementation patches `userSubAccount` locally after save but does not refresh `rawPayload.verse.members`. That is acceptable for the MVP, but production requires the rail row to reflect the saved card immediately.

**Implementation contract:**

- After `PATCH /verses/:id/accounts/me` succeeds, the FE issues a `refreshVerseMembers({ verseId })` action.
- `refreshVerseMembers` calls `GET /verses/:id/members` (or `listVerseMembershipsForRail` via the existing rail path) and merges the result into `rawPayload.verse.members`.
- The overlay then closes (if the save was the user's final action) or stays open with the saved card reflected.
- The member rail row in chat author chips, mentions, access-request sheets, and moderation sheets all observe the same source — so the patch propagates everywhere through one refresh.

If a websocket / live channel layer is added later (out of scope for this blueprint), the refresh becomes a server-pushed event; the FE contract does not change.

---

## 15. Integration With v3A Systems

The subaccount is not isolated. It threads into several v3A systems.

### 15.1 Action Sheet primitive (v3A §11.3)

The overlay is an instance of the Action Sheet primitive. The primitive owns the chrome (backdrop, dismiss behavior, slide-in animation, focus trap, accessibility); this blueprint defines only the *content* of one sheet (`channelHubAccount`). New sheet variants (member moderation, access management) coexist as sibling instances of the same primitive.

### 15.2 Design Primitive (v3A §G)

- The card surface, accent, typography, density, and motion are token-driven from `verseRuntimeContext.tokens` — no CSS literals.
- The owner can swap account style within `allowedAccountStyles` via the Design sheet — the same sheet that controls palette, accent, banner, and density for the whole Verse. Account style is one more design control, not a separate setting.

### 15.3 Permission Model (v3A §11.7)

- The role chip on the card reads from `verse_memberships.role`.
- Owner moderation actions live in the **Member Moderation Sheet**, opened from the overlay's `Member tools` footer for owners only.
- Visibility of fields uses the **Visibility Model** (v3A §11.8); `publicFields` is a Channel Hub-specific projection of the global rule.

### 15.4 Suggested Objects, Setup Checklist, Invite Flow

- **Setup Checklist** (v3A §11.11) — a task "complete your profile" appears for first-time Channel Hub members in variants where `creator_card` or `private_club_card` is the default style. Completing it opens the self-edit overlay.
- **Invite Flow** (v3A §11.4) — when a visitor accepts an invite and enters the Verse, the first overlay they see (after the landing channel) is their own subaccount in self-edit mode if `displayName` is the default `name` and `pfp` is null. This is the only auto-opened overlay; subsequent edits are user-initiated.

### 15.5 Whole-Verse Chat Boundary (v3A §11.16)

The subaccount overlay is *always* the same component regardless of how it was opened. Clicking an author chip in the chat stage, a mention in a message, an applicant in the access management sheet, or a row in the member rail all open the same `ChannelHubAccountSheet`. The recipe holds one identity surface, not five.

---

## 16. Acceptance Criteria

The subaccount system is production-grade when:

### 16.1 Data correctness

1. A fresh Channel Hub Verse mint produces a subaccount with exactly `displayName`, `pfp` (nullable), and `metadata.{accountKind, identifier, recipe}` — no extras unless variant policy demands them.
2. `verse_memberships.subaccount_id` always points to the exact `verse_sub_accounts.id` for the member; the rail and overlay both resolve by `subaccount_id`.
3. Existing Channel Hub Verses self-heal: missing `displayName` → backfilled; missing `pfp` key → added as null; missing `metadata.identifier` → backfilled with the canonical shape (default mode) or an opaque token (anonymous mode).
4. Self-heal never overwrites user-set optional fields.
5. Multiple Channel Hub subaccounts for the same user across different Verses do not collide; each is keyed by `(verse_id, subaccount_id)`.

### 16.2 Overlay correctness

6. The overlay opens from the member rail, the chat author chip, a mention, the access-request sheet, the moderation sheet, and the Verse strip — all routing through `OPEN_CHANNEL_HUB_ACCOUNT`.
7. Required fields always render. Optional fields render only when present and when in `optionalFields`.
8. Self-user sees edit controls only for `editableFields`. Non-self user sees no edit controls.
9. Loading, error, deactivated, moderation-flagged states all render per §7.
10. Mobile renders as a bottom sheet, not a centered modal.
11. The overlay is never a route. URL does not change when it opens or closes.

### 16.3 Persistence + policy

12. `PATCH /verses/:id/accounts/me` (or the compatibility `/verses/settings` path) validates against the dedicated schema; rejects attempts to mutate `user_id`, `subaccount_id`, `role`, `status`, `metadata.identifier|accountKind|recipe`, badges.
13. `POST /verses/:id/accounts/me/media` uploads pfp and banner correctly; failed uploads surface inline; successful uploads preview before save commits.
14. After save, the member rail refreshes within one network round-trip; the card on the rail row matches the card in the overlay.
15. `runtime.channelHubAccount` is emitted by the compiler for every Channel Hub Verse. The overlay falls back to the `discord_compact` minimum when the field is missing.

### 16.4 Variants

16. Each of the five v3A variants mints Verses whose subaccount overlay matches its declared account style.
17. The owner can swap between allowed account styles via the Design sheet without a re-mint; existing subaccounts re-render under the new style without losing data.
18. Anonymous mode hides the `{verseId}-{userId}` identifier shape; opaque identifier renders instead.

### 16.5 Security

19. Non-members receive `403` from the account read endpoint unless the manifest explicitly allows public preview.
20. The patch schema rejects any forbidden field with `400` and a structured `reason`.
21. Moderation flags hide flagged content from non-owners.
22. Audit events fire for each visible-field change.

### 16.6 Tests

23. Backend tests cover: default identity shape, self-heal idempotence, rail loader resolution by `subaccount_id`, account read access control, patch schema validation, metadata variant key preservation.
24. Frontend tests cover: overlay opens from each entry point, required fields render when optionals are absent, optionals render when present and allowed, self vs non-self edit visibility, save updates overlay + rail, upload failures show inline error.
25. Tests hit the live API path, not only mocks.

---

## 17. Implementation Order

The build agent works through these phases in order. Each phase is independently verifiable.

1. **Manifest policy contract** — emit `runtime.channelHubAccount` from the compiler per variant; the overlay reads from it; fallback to `discord_compact` minimum. (Phase 1 of the upload's plan.)
2. **Real media upload in the overlay** — pfp and banner via `/verses/settings/profile-media`, preview-before-save, inline error. (Phase 2.)
3. **Roster refresh after save** — `refreshVerseMembers({ verseId })` after every successful patch. (Phase 3.)
4. **Dedicated read endpoint** — `GET /verses/:id/accounts/:subaccountId` with `publicFields` projection and member-only gate. (Phase 4.)
5. **Dedicated patch endpoint + schema** — `PATCH /verses/:id/accounts/me` plus `channelHubAccountPatchSchema.js`. (Phase 5.)
6. **Privacy / visibility gates** — apply `publicFields` everywhere; non-member 403; self-only edit. (Phase 6.)
7. **Moderation coverage verification** — confirm hooks cover text, links, media; ensure `(under review)` rendering. (Phase 7.)
8. **Audit events** — emit `channel_hub_account.updated|media_updated|links_updated`. (Phase 8.)
9. **Role / badge display polish** — role chip from membership; badges from server-granted set; never client-editable. (Phase 9.)
10. **Variant-style mapping + Design sheet swap** — wire the five account styles to the five v3A variants; expose style swap in the Design sheet. (Phase 9.5 — new, ties this blueprint to v3A.)
11. **Tests** — backend + frontend per §16.6. (Phase 10.)

Phases 1, 2, 3, 4, 5 are **P0** for production. Phase 10 (tests) is **P0** for acceptance. Phases 6, 7, 8 are **P0** for security. Phases 9, 9.5 are **P1** but block the v3A variant story — they should land alongside the v3A variant compiler work, not after.

---

## 18. Open Implementation Questions

Resolve during implementation. Do not pretend-settle.

1. **Endpoint dual-write window.** Should `/verses/settings` continue to accept `profile` patches indefinitely, or sunset once `/verses/:id/accounts/me` is shipped? Recommendation: keep `/verses/settings` for one release cycle, then deprecate with a warning header.
2. **Identifier regeneration.** When `identifierMode` flips from `default` to `opaque` (owner toggles via Design sheet), do existing identifiers re-issue? Recommendation: re-issue on next entry; track old identifier in `metadata._previousIdentifier` for audit traceability.
3. **Display-name uniqueness within a Verse.** Recipe-level option only. Default off (display names are not unique). Variants like Workspace may opt in via a future `requireUniqueDisplayName` manifest flag.
4. **DM affordance from overlay.** Should `Send DM` open the platform DM surface (Main V2) or stay inside the Verse as a verse-scoped DM? Recommendation: platform DM; Channel Hub does not own DM.
5. **Badges source.** System-granted only for v1. Owner-granted badges deferred until role editor exists (out of scope here).
6. **Variant-owned metadata keys.** Which keys should the recipe expose as labels in the overlay? Recommendation: a `manifest.runtime.channelHubAccount.extraFields[]` array with `{ key, label, type, editable, public }` so the overlay renders extras generically without component forks.
7. **Public-preview Verses.** Should public Channel Hub Verses allow logged-out visitors to read a subaccount? Recommendation: no for v1; revisit when public discovery surface ships.
8. **Cross-Verse identity collision.** A user holding subaccounts in 12 different Channel Hub Verses sees 12 different overlays. Is there ever a "my profile across all Verses" surface? Recommendation: no — that would conflict with the verse-local identity invariant. Settings under Main V2 can show a list of Verses a user has joined.

---

## 19. Closing

The subaccount is the verse-local identity primitive Channel Hub renders through one overlay surface, threaded through the recipe's variant layer and the Design Primitive. Its floor is three fields. Its ceiling is what the recipe variant declares. Its security boundary is `(verse_id, subaccount_id)`. Its presentation is one of five account-styles mapped to the five v3A variants.

The current implementation is correct in shape — small, JSONB-backed, overlay-only, self-edit-only — and ready to graduate to production through the ten phases in §17. The build agent has implementation latitude on integration points (endpoint names, dual-write window, refresh mechanism) but no latitude on the contract (`(verse_id, subaccount_id)`, `runtime.channelHubAccount`, the five styles, the edit boundaries).

The HTML viewing artifact gains a Subaccount section so the design surface is visible alongside the recipe. This `.md` file is the authoritative spec.

— end of subaccount blueprint —
