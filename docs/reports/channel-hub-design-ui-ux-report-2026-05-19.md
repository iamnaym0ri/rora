# Channel Hub Recipe + Subaccount Model Design/UI/UX Report

Date: 2026-05-19  
Branch observed: `phase11ux/chat-community`  
Scope: Channel Hub recipe (`chat_community` archetype + `channel_hub` recipe) and the Channel Hub subaccount/account overlay model.

## 1. Executive Design Read

Channel Hub is a Discord-inspired, conversation-first recipe. The current design is usable and production-grade at the account/member-moderation surface, but its design polish is not yet fully harmonized across every sheet and recipe control. The strongest parts are the core four-region chat shell, message density, member rail/account overlay connection, and policy-driven subaccount variants. The weaker polish areas are mostly visual consistency in secondary action sheets, iconography, form styling inside member moderation, and a few pending product affordances like DM.

The product shape is:

- A full-viewport chat app, not a marketing or card layout.
- Desktop: topbar + server rail + channel list + conversation + member rail.
- Tablet: conversation stays primary, channel list moves behind the drawer path, member rail remains in the right column.
- Mobile: conversation becomes full-width; rooms/channels move into a drawer; account opens as a bottom sheet.
- Member identity is not a separate profile route. It is a Discord-like account overlay/action sheet.

Important current judgment: the subaccount model is now production-grade for v1. The design agent should polish it rather than redesign the model from scratch.

## 2. Core Design Language

The Channel Hub recipe is scoped under:

```css
.verse-surface[data-region-policy="four_region_chat"]
```

Primary style:

- Default background is pure black: `--rora-bg-base: #000000`.
- Stage, rail, and elevated surfaces also default to black.
- Hairlines use white alpha: `rgba(255,255,255,0.1)`.
- Text hierarchy is pale white/grey:
  - base: `#e8eaf0`
  - dim: `rgba(232,234,240,0.62)`
  - faint: `rgba(232,234,240,0.4)`
- Accent defaults to black/white behavior, intentionally minimal. Owners can override via runtime `themeTokens`.
- Buttons and rows are dense, flat, and operational.
- Radius is mostly 6-10px, except circular avatars and pill links.
- Typography defaults to Inter/system, with mono used for metadata, pills, identifiers, and labels.

Design intent:

- Discord-inspired density without cloning Discord exactly.
- Flat rows instead of stacked cards.
- Hairline separation instead of large panels.
- Honest empty/restricted states instead of fake data.
- No decorative gradients/orbs as primary design language.

## 3. Recipe Shell Layout

Source:

- `rora-frontend/src/verse-channel-hub.css`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`

Desktop layout:

```text
topbar: 56px
body: 64px rail | 264px channel list | fluid conversation | 280px member rail
```

CSS grid:

```css
grid-template-rows: 56px minmax(0, 1fr);
grid-template-columns: var(--railW) var(--leftW) minmax(0, 1fr) var(--rightW);
```

Regions:

- `topbar`: Verse strip, current-user chip, invite/access/settings command entry.
- `rail`: chatroom/server rail.
- `left`: channel list.
- `center`: channel stage/conversation.
- `right`: member rail.

The recipe owns the viewport: no outer rounded app card, no page-level marketing chrome.

## 4. Responsive Behavior

Breakpoints in current CSS:

- Desktop `>=1024px`: four columns visible.
- Tablet `641px-1023px`: server rail + conversation + right column. Channel list collapses into drawer access.
- Mobile `<=640px`: only conversation visible; rail/channel/member regions hidden; drawer button appears in the topbar.

Account overlay-specific breakpoint:

- Desktop/tablet: centered modal, max around 440px.
- Mobile `<=767px`: bottom sheet, max-height `88vh`, rounded top corners, drag handle, drag-to-dismiss hook.

Current mobile account behavior:

- The action sheet panel receives class `v-overlay-ch-account`.
- CSS transforms it into bottom sheet.
- JS hook `useChannelHubSheetDragDismiss` supports drag down past 40% height or velocity `>0.6 px/ms`.
- Footer is sticky inside the sheet on mobile.

Design implication: account polish should be tested separately at `<=640px`, `641-767px`, `768-1023px`, and desktop because the recipe shell and account overlay have different breakpoint thresholds.

## 5. Topbar / Verse Strip

Source:

- `rora-frontend/src/blocks/features/verseStripBlock.jsx`
- `rora-frontend/src/verse-channel-hub.css`

Current elements:

- Drawer button, visible tablet/mobile.
- Verse glyph, 28x28, rounded 10px.
- Verse name, 18px semibold, ellipsized.
- Recipe/state pill, mono uppercase.
- Invite / owner controls.
- Current-user account chip opens the account overlay in `self_edit` mode.
- Owner access request pill can open access requests.

UX contract:

- The current user should not need to find themselves in the member rail to edit account details.
- Access requests are owner-only and visible as a count/entry from the topbar.

Polish notes:

- The topbar already fits the recipe language.
- Design agent can refine iconography and spacing, but should preserve the current direct operational density.

## 6. Server Rail / Room Rail

Source:

- `verse-channel-hub.css` `.v-chatroom-rail*`

Current design:

- 64px fixed rail.
- 44x44 room buttons.
- Active room has subtle background plus a left active marker.
- Locked room uses restriction red.
- Add room button is dashed.
- Service status dot appears in the rail foot.

Current UX:

- Mirrors Discord server rail concept.
- Avoids over-labeling; uses compact glyphs/initials.
- Dense, touch-compatible at 44px.

Polish notes:

- The current default pure-black rail can feel visually severe. If polish adds softer surfaces, keep it token-driven so `none_black/void` remains available.
- Room glyph affordance could use a consistent icon/initial strategy.

## 7. Channel List

Source:

- `verse-channel-hub.css` `.v-channel-list*`

Current design:

- Left column width 264px.
- Header with room title and edit button.
- Section labels are mono uppercase, 10px.
- Rows are 32px high by default.
- Active row uses accent-soft background and a left active marker.
- Suggested channel rows use dashed borders.
- Channel policies appear as compact pills.

UX contract:

- Channel rows should be scannable and dense.
- Suggested channels are clearly suggestions, not real channels, through dashed borders.
- Restricted policies should be visible without pretending users have access.

Polish notes:

- The row treatment is solid. Polish should focus on icon consistency, hover states, and reducing inline-style one-offs in nearby sheets.

## 8. Conversation Stage / Chat Messages

Source:

- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `verse-channel-hub.css` `.v-chat*`

Current design:

- Flat Discord-like message rows.
- No per-message card borders.
- 40px avatar gutter.
- Inline display name, handle, timestamp, and hover actions.
- Message hover uses `rgba(255,255,255,0.035)`.
- New just-sent state has subtle background and left accent line.
- Reply/report actions appear as text buttons on row hover/focus.
- Composer is a flat input row with 40px attach/send buttons.

Account connection:

- Clicking a message author in Channel Hub emits `OPEN_CHANNEL_HUB_ACCOUNT`.
- Mention clicks also open the account overlay unless the account style is `anonymous_compact`.
- Anonymous mode suppresses deep-links so identifiers are not leaked through overlay behavior.

Polish notes:

- Message row density is one of the recipe's strongest Discord-inspired surfaces.
- Hover-only actions need keyboard/focus validation in polish.
- Report and reply currently share low-emphasis text treatment. A design agent may choose icons/tooltips, but should keep row density.

## 9. Member Rail

Source:

- `rora-frontend/src/blocks/features/memberListBlock.jsx`
- `verse-channel-hub.css` `.v-member-*`

Current design:

- Right column width 280px.
- Header: title + count.
- Groups: `OWNERS`, `MODS`, `MEMBERS`.
- Member rows are 32px tall, flat, hover-highlighted.
- Avatar is 22px circular image or initials.
- Owner/mod role chips are tiny uppercase mono chips.
- Invite tile is pinned at the foot.

UX contract:

- Members are first-class in Channel Hub.
- Clicking any member row opens the same account overlay.
- The rail does not fake presence. Presence dot only renders when real presence exists.
- Current owner/user row is injected if needed so the rail never hides the actual viewer.

Polish notes:

- The rail is functional but could use stronger avatar/name alignment and clearer current-user state.
- If adding presence later, keep the current "do not fake presence" rule.

## 10. Drawer Surface

Source:

- `verse-channel-hub.css` `.v-drawer[data-mode="channel-hub"]`

Current design:

- Drawer width `75vw`, max `360px`.
- Uses same black rail background and hairlines.
- Rooms are horizontal 44px buttons at the top.
- Channels are 44px touch rows.
- Owner action appears as dashed full-width button in footer.

UX contract:

- On tablet/mobile, channel navigation is still reachable through drawer instead of silently hidden.
- Drawer is a navigation replacement, not a separate route.

Polish notes:

- This is acceptable but still basic. It would benefit from visual parity with the desktop channel list and clearer active room/channel hierarchy.

## 11. Action Sheet Primitive

Source:

- `rora-frontend/src/blocks/features/actionSheetBlock.jsx`
- `verse-channel-hub.css` `.v-sheet*`

Current design:

- Reusable modal/sheet container.
- Header with title and close button.
- Body uses 16px padding and 12px gap.
- Inputs are 8px radius, dark transparent fill, 1px hairline.
- Footer uses right-aligned buttons.
- Primary button uses `var(--rora-accent)` with black text.
- Secondary button uses translucent white fill.
- Danger button is red outline.

Sheets using this primitive include:

- invite
- room/channel create/edit
- request access
- access requests
- pinned panel
- design customize
- command panel
- member list
- member moderation
- Channel Hub account
- moderation queue
- report target
- audit history

Polish notes:

- The primitive is coherent.
- Several sheet internals still use inline styles and raw `select`/`textarea` styling instead of `.v-sheet-input`. Member moderation and access requests are the biggest polish targets.

## 12. Subaccount Model: Product Purpose

The Channel Hub subaccount is the member identity inside a Channel Hub verse. It is intentionally lighter than a full global profile and intentionally not its own route.

Required data:

- `displayName`
- `pfp`
- metadata identifier

Optional data, variant-dependent:

- `banner`
- `bio`
- `links`
- `extraFields[]` metadata rows

Server-owned metadata:

- `metadata.identifier`
- `metadata.accountKind`
- `metadata.recipe`

Role/badge state:

- owner/mod badges derived by server.
- role chip displays member/mod/owner role state.

UX principle:

- Users do not need unique usernames in this recipe. They can share display names because the backend emits an identifier. The identifier is metadata, not a primary social handle.

## 13. Account Overlay Entry Points

All account opens go through the same intent:

```js
OPEN_CHANNEL_HUB_ACCOUNT
```

The overlay is hosted by the action sheet system:

```js
sheet: "channelHubAccount"
className: "v-overlay-ch-account"
width: "min(440px, 94vw)"
maxHeight: "86vh"
```

Current entry points:

- Member rail row click.
- Chat message author click.
- Mention click, gated off for `anonymous_compact`.
- Verse strip current-user chip, opens in `self_edit`.
- Access request applicant row, seed-only pending card.
- Moderation queue reported account row.

Design implication:

- The card must work with partial seed payloads and full server-hydrated payloads.
- Loading/error/seed-only states are part of the actual UX, not edge cases.

## 14. Account Overlay Structure

Source:

- `rora-frontend/src/blocks/features/channelHubAccount/ChannelHubAccountSheet.jsx`
- `ChannelHubAccountCard.jsx`
- `ChannelHubAccountEditor.jsx`
- `MediaPicker.jsx`
- `LinksEditor.jsx`
- `policy.js`
- `styleVariants.js`
- `helpers.js`
- `verse-channel-hub-account.css`

Runtime shape:

```text
ActionSheet
  Header: "Member account"
  Body: ChannelHubAccountSheet
    Read card
    Optional editor when self + editing
    Footer buttons
```

Read card elements:

- Optional moderation/self-review banner.
- Optional banner image or under-review placeholder.
- Avatar or initials.
- Display name.
- Identifier.
- Role chip.
- Deactivated state.
- Bio.
- Links.
- Badges.
- Extra metadata fields.

Footer behavior:

- Self read mode: `Close` + `Edit account`.
- Self edit mode: editor form + `Cancel` / `Save`.
- Other member: optional `Member tools` for owner/mod + `Close`.
- Deactivated member: `Close`.

## 15. Account Visual Variants

Source:

- `styleVariants.js`
- `verse-channel-hub-account.css`
- `diversityCatalog.cjs`

All variants share one JSX contract. CSS changes layout through:

```css
.v-ch-account[data-account-style="..."]
```

### `discord_compact`

Used by:

- Friend Group.
- Default fallback.

Design:

- No banner.
- 64px avatar.
- Row layout.
- Horizontal links.
- Tight Discord-like identity card.

Good for:

- Small/private/friend spaces.
- Minimal identity.

### `creator_card`

Used by:

- Public Community.
- Creator/Fan Hub.

Design:

- Banner-led.
- 120px desktop banner.
- Avatar overlaps banner, 80px.
- Stronger display name.
- Horizontal links.
- Richest v1 card.

Good for:

- Public-facing spaces.
- Creator/community identity.

### `private_club_card`

Used by:

- Private Club.

Design:

- No banner by default.
- Centered header.
- 72px avatar.
- Italic centered bio.
- Vertical links.
- Slight accent border.

Good for:

- Private/invite-only spaces.
- Slower, more curated identity.

### `workspace_compact`

Used by:

- Study / Project Group.

Design:

- No banner.
- 56px avatar.
- Dense row layout.
- Single-line truncated bio.
- Compact links. If link label is omitted, display hostname instead of full URL.

Good for:

- Work/study groups.
- Dense utility identity.

Remaining polish:

- Workspace favicon/icon link resolver is still non-blocking future polish.

### `anonymous_compact`

Reserved future variant.

Design:

- Compact row.
- Opaque identifier treatment.
- Links hidden.
- Mention/deep-link opening suppressed from chat.

Important:

- No anonymous Channel Hub variant ships in v1 yet.
- If shipped later, identifier regeneration/opaque ID policy needs product/system follow-up.

## 16. Variant Mapping From Recipe

Source:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`

Current variant defaults:

| Recipe variant | Account style | Optional fields | Allowed style overrides |
| --- | --- | --- | --- |
| `public_community` | `creator_card` | `banner`, `bio`, `links` | `creator_card`, `discord_compact` |
| `private_club` | `private_club_card` | `bio`, `links` | `private_club_card`, `discord_compact` |
| `creator_fan_hub` | `creator_card` | `banner`, `bio`, `links` | `creator_card` |
| `friend_group` | `discord_compact` | none | `discord_compact` |
| `study_project_group` | `workspace_compact` | `bio` | `workspace_compact`, `discord_compact` |

Design sheet can expose "Member card style" only when:

- recipe design controls allow `accountStyle`
- active variant exposes more than one `allowedAccountStyles`

## 17. Account Policy Contract

Source:

- Backend compiler: `buildChannelHubAccountPolicy`
- Frontend resolver: `resolveChannelHubAccountPolicy`

Default policy:

```js
{
  style: "discord_compact",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: [],
  editableFields: ["displayName", "pfp"],
  publicFields: ["displayName", "pfp", "metadata.identifier"],
  caps: {
    displayName: { max: 80 },
    bio: { max: 400 },
    links: { max: 6, labelMax: 60, urlMax: 300 }
  },
  metadata: { identifierMode: "default" },
  badges: { allowed: [], self_editable: [] },
  allowedAccountStyles: ["discord_compact"],
  extraFields: []
}
```

Backend policy emission:

- Only emits for `recipeKey === "channel_hub"`.
- Resolves style from variant default or owner `designProfile.accountStyle`.
- Owner override is only accepted if included in variant `allowedAccountStyles`.
- Required fields always include display name, pfp, and metadata identifier.
- Optional fields come from the active recipe variant.
- Editable fields are display name, pfp, and optional fields except badges.
- Public fields are required public fields plus optional fields.
- Badges are server-derived. `self_editable` is empty.
- `extraFields[]` supports variant-owned metadata extensions.

Frontend policy behavior:

- Missing manifest falls back to the minimum `discord_compact` contract.
- Unknown styles fall back to `discord_compact`.
- `extraFields[]` supports `text`, `chip`, and `url`.

## 18. Account Editor UX

Source:

- `ChannelHubAccountEditor.jsx`
- `MediaPicker.jsx`
- `LinksEditor.jsx`

Editor fields:

- Display name, always required.
- Avatar upload, if editable.
- Banner upload, if optional+editable.
- Bio textarea, if optional+editable.
- Links editor, if optional+editable.

Editor behavior:

- Client enforces display name required before submit.
- Client trims display name and caps by policy.
- Client strips empty link rows before submit.
- Save endpoint: `PATCH /verses/:verseId/accounts/me`.
- Media upload endpoint: `POST /verses/settings/profile-media`.
- Save updates local `userSubAccount`, refreshes member rail, and refreshes legacy settings consumers.

Media picker:

- Replaces raw URL entry with file upload.
- Shows preview via blob URL while uploading.
- Revokes blob URLs.
- Inline upload errors.
- Supports remove/replace.

Links editor:

- Repeating rows: label + URL + remove.
- Add row button and `n/max` count.
- Caps from policy.

Polish notes:

- Editor is functionally production-grade.
- The remove icon is currently the multiplication symbol `x`; design agent may replace with the shared icon set if desired.
- More refined image crop/position controls are not implemented for subaccount media. Current behavior is object-cover/background-cover.

## 19. Account Read States

States in card/sheet:

- `loading`: shimmer card.
- `ready`: normal card.
- `error`: red alert card if no seed fallback.
- `deactivated`: card plus "Left this verse".
- seed-only pending/reported applicant: no fetch when `subaccount_id` is missing.

Moderation visual states:

- Owner/mod viewing flagged member sees a red-tinted moderation banner.
- Self viewing flagged profile sees an amber self-review banner.
- Non-mod/non-self viewers see `(under review)` placeholders for redacted fields.
- Flagged fields set data attributes for styling.

Design implication:

- The card must be polished in flagged and redacted states, not just happy path.
- Placeholder text currently reads literally `(under review)`. If design agent changes copy, preserve meaning and compactness.

## 20. Badge System Design

Current badge labels:

- `owner` -> `Owner`
- `mod` -> `Mod`

Backend derives badges through role/membership/ownership. Frontend normalizes and renders only known badges.

Design:

- Badges render as small uppercase chips below links/bio.
- Owner: white/neutral emphasis.
- Mod: blue-tinted emphasis.
- Badges are not self-editable.

Purpose:

- Provides trust/context inside the account overlay.
- Keeps role identity separate from user-provided bio/display name.
- Prevents owners/users from faking official role labels through profile fields.

Polish notes:

- Current badge visuals are adequate but plain.
- If design agent adds icons, keep them restrained and do not turn badges into large profile awards.
- Future badges listed server-side (`steward`, `verified`, `bot`) are allowed in backend policy but not rendered by the frontend v1 label map. That is a future product decision, not a current blocker.

## 21. Member Moderation UX

Source:

- `MemberModerationSheet` in `actionSheetBlock.jsx`
- Account overlay `Member tools` footer

Entry:

- Owner/mod opens another member account.
- Account footer shows `Member tools`.
- Click dispatches `OPEN_MEMBER_MODERATION_SHEET`.

Actions:

- Mods: mute, unmute, kick.
- Owners: mute, unmute, kick, ban, unban, set role.

Form:

- Target summary.
- Action select.
- Duration input for mute.
- New role select for set-role.
- Optional note textarea, max 280.
- Apply/Close footer.

Current design issue:

- This sheet uses several inline styles and raw form controls instead of fully using `.v-sheet-label` and `.v-sheet-input`.
- It is functional, but less polished than the account editor.

Design polish recommendation:

- Convert labels/selects/textarea to the action-sheet form classes.
- Add clearer destructive styling for ban/kick.
- Add confirmation copy only where needed; avoid slowing down common mod actions too much.

## 22. Access Requests UX

Source:

- `AccessRequestsSheet` in `actionSheetBlock.jsx`
- `verseStripBlock.jsx`

Behavior:

- Owner can open access requests from topbar.
- Request rows open applicant account overlay on row click.
- Applicants may not have subaccounts yet, so overlay gets a synthetic pending member payload.
- Approve/deny buttons stop propagation so they do not open the overlay.

Important product rule:

- Approving an access request marks the request resolved.
- It does not automatically grant access. Owner still needs invite or visibility change.

Current design issue:

- Request rows are rendered as buttons with inline border/background styles.
- Approve/deny are spans with `role="button"` inside a button row, which is functional but not ideal UI semantics.

Design polish recommendation:

- Extract a reusable sheet row/card style for actionable rows.
- Avoid nested interactive controls if possible.
- Preserve the "row opens account" behavior, but provide separate explicit View account affordance if needed.

## 23. Moderation Queue UX

Source:

- `ModerationQueueSheet` in `actionSheetBlock.jsx`

Behavior:

- Owner/mod can filter reports by status.
- Reports show target type, reason, severity, channel/user/reporter metadata.
- Reported user row can open account overlay through `View account`.
- Backend unavailable state is shown honestly.

Current design:

- Uses general sheet fields plus pin-body rows.
- `View account` creates a direct bridge into account overlay.

Polish notes:

- Queue rows need stronger visual hierarchy for status/severity.
- Report actions can be grouped better.
- Keep "View account" because it closes the loop between moderation reports and member identity.

## 24. Recipe Design Controls

Source:

- `DesignCustomizeSheet` in `actionSheetBlock.jsx`
- `diversityCatalog.cjs`
- `compiler.cjs`

Allowed controls for Channel Hub:

- palette
- accent
- surface
- density
- typography
- railStyle
- channelRowStyle
- memberRailStyle
- navigationSkin
- banner
- accountStyle

Important:

- `navigationSkin` currently supports `rails` and `rails_dense`.
- Deferred `tabs` renderer is intentionally not exposed.
- `accountStyle` is constrained by active variant's allowed account styles.

Design agent guidance:

- Do not assume every account style is available for every variant.
- Do not add controls that the compiler will drop.
- If a new visual option is needed, add it to the compiler/diversity catalog contract and frontend resolver together.

## 25. Recipe Variants and Design Posture

### Public Community

Purpose:

- Large/medium public room network.

Default look:

- `none_black` palette.
- `void` surface.
- compact density.
- hairline rail.
- dense rails navigation.
- creator account card.

Design polish direction:

- Should feel public, clear, and scalable.
- Creator card gives members visible identity without requiring usernames.

### Private Club

Purpose:

- Medium/small invite-only community.

Default look:

- comfortable density.
- private club account card.
- centered account identity and italic bio.

Design polish direction:

- Slightly quieter/slower.
- Avoid making it too ornate; keep operational chat readability.

### Creator/Fan Hub

Purpose:

- Public creator community.

Default look:

- creator card locked.
- tag-like channel row style.
- suggested fan-art/announcement channels.

Design polish direction:

- Strongest case for banner/avatar identity.
- Keep account cards richer, but do not let overlays become full profile routes.

### Friend Group

Purpose:

- Small invite-only friend space.

Default look:

- spacious density.
- minimal channel rows.
- initials member rail.
- discord compact account.

Design polish direction:

- Keep it lightweight.
- Avoid too many optional profile fields.

### Study / Project Group

Purpose:

- Work/study coordination.

Default look:

- mono display typography.
- compact density.
- minimal channels.
- workspace compact account.

Design polish direction:

- Favor utility, readable metadata, links/resources.
- The non-blocking favicon resolver would most improve this variant.

## 26. Technical Class/Component Map

Core recipe CSS:

- `verse-channel-hub.css`
  - `.layout-chat-hub`
  - `.region-topbar`
  - `.region-rail`
  - `.region-left`
  - `.region-center`
  - `.region-right`
  - `.v-verse-strip*`
  - `.v-chatroom-rail*`
  - `.v-channel-list*`
  - `.v-member-*`
  - `.v-drawer*`
  - `.v-sheet*`
  - `.v-chat*`

Account CSS:

- `verse-channel-hub-account.css`
  - `.v-overlay-ch-account`
  - `.v-ch-account`
  - `.v-ch-account-card`
  - `.v-ch-account-banner`
  - `.v-ch-account-main`
  - `.v-ch-account-avatar`
  - `.v-ch-account-title`
  - `.v-ch-account-bio`
  - `.v-ch-account-links`
  - `.v-ch-account-badges`
  - `.v-ch-account-extras`
  - `.v-ch-account-media-picker`
  - `.v-ch-account-links-editor`

Account React module:

- `ChannelHubAccountSheet.jsx`: overlay shell, hydration, edit/read mode, member tools.
- `ChannelHubAccountCard.jsx`: read card, visual states, badges, extras.
- `ChannelHubAccountEditor.jsx`: self-edit form.
- `MediaPicker.jsx`: avatar/banner upload.
- `LinksEditor.jsx`: link row editor.
- `policy.js`: manifest policy resolver/fallback.
- `styleVariants.js`: visual style registry.
- `helpers.js`: URL/link/profile normalization.

Backend account policy/data:

- `compiler.cjs`: emits `manifest.runtime.channelHubAccount`.
- `diversityCatalog.cjs`: declares variant defaults.
- `verseService.js`: serializes account, derives badges, normalizes patches, handles moderation redaction.
- `channelHubAccountPatchSchema.js`: validates patch body.
- `channelHubAccountUrlPolicy.js`: URL safety.
- `channelHubMemberModerationSchema.js`: moderation action schema.

## 27. Current Polish Priority List

High-value, lower-risk design polish:

1. Normalize Member Moderation form styling to `.v-sheet-label`, `.v-sheet-input`, `.v-sheet-error`, and consistent button states.
2. Replace inline styles in Access Requests and Moderation Queue rows with reusable sheet-row classes.
3. Add visual hierarchy to moderation queue statuses/severity.
4. Improve mobile drawer parity with desktop channel list.
5. Replace text-only hover actions in chat with consistent icon/text affordances if this does not harm density.
6. Improve current-user visual treatment in member rail.
7. Add workspace compact link favicon/icon resolver when product decides source/risk policy.
8. Add `Send DM` affordance when messaging contract is defined; hide/gate it for `anonymous_compact`.
9. Add frontend labels/styles for future `verified`, `bot`, `steward` badges only after product decides meaning.

Do not treat these as production blockers:

- Workspace favicon resolver.
- Send DM action.
- Anonymous identifier regeneration.
- Future badge expansion beyond owner/mod.
- Legacy settings branch removal.

## 28. Design Risks / Things Not To Break

- Do not turn account overlay into a route. It is intentionally an overlay.
- Do not make usernames required. The system is display-name + identifier based.
- Do not make badges self-editable.
- Do not fake presence.
- Do not expose anonymous account deep-links until opaque ID behavior is finished.
- Do not let optional fields appear outside the active policy.
- Do not bypass backend policy for editable/public fields.
- Do not make mobile account a full-screen page unless product explicitly changes the Discord-like sheet model.
- Do not hide channel navigation on tablet/mobile without a replacement drawer or tab.
- Do not style the recipe outside `[data-region-policy="four_region_chat"]`.

## 29. Recommended Design Agent Starting Plan

1. Audit screenshots for desktop, tablet, and mobile:
   - normal public community
   - creator card account
   - compact account
   - mobile bottom sheet
   - member moderation sheet
   - access requests sheet
   - moderation queue sheet

2. Polish the weakest secondary surfaces first:
   - Member Moderation form.
   - Access Request rows.
   - Moderation Queue rows.

3. Then polish account variants:
   - Tighten avatar/banner spacing.
   - Validate long display names and identifiers.
   - Validate no-banner, no-bio, no-links states.
   - Validate flagged/redacted states.

4. Then polish recipe shell:
   - Drawer.
   - member rail current-user row.
   - command/topbar icon consistency.

5. Keep all changes token-scoped and variant-aware:
   - Use existing `--rora-*` tokens.
   - Scope Channel Hub CSS to the recipe.
   - Use `data-account-style` for account variant changes.

## 30. Verification Snapshot From Prior System Check

The current account/member-moderation implementation was verified before this design report:

- Account manifest tests passed.
- Account patch schema tests passed.
- Account serialization tests passed.
- Account route/member moderation Vitest tests passed when rerun with permission for local listener binding.
- Backend syntax check passed.
- Targeted frontend lint for account module passed.
- Frontend build passed.

This report is design/UX documentation only; it does not change runtime code.
