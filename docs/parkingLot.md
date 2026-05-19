# Channel Hub — Corrective Report

**Document ID:** REC/CH-001  
**Date:** 2026-05-19 · v1  
**Branch:** `phase11ux/chat-community`  
**Scope:** `.verse-surface[data-region-policy="four_region_chat"]`  
**Files of record:** `verse-channel-hub.css` · `verse-channel-hub-account.css` · `verseStripBlock.jsx` · `actionSheetBlock.jsx`  
**Out of scope:** backend schema · new endpoints · new tables

---

## Polishing the Channel Hub recipe to production grade

The architecture is correct. The polish is not. This is the authoritative pass an implementation agent must execute — no improvisation, no scope creep — to land the recipe at Discord-grade fit and finish across every surface, with a particular focus on the topbar header and the member subaccount overlay.

---

## Contents

- §0 — Brief to the agent
- §1 — Issue ledger
- §2 — Operating rules
- §3 — The header — banner as background, controls on glass
- §4 — The subaccount — make it feel like an account
- §5 — Tokens — fix the cascade, layer the surfaces
- §6 — Radius, spacing, alignment
- §7 — Per-surface punchlist
- §8 — Responsive gates
- §9 — Acceptance criteria
- §10 — Recipe variants — what each one ships, what changes after
- §11 — Out of scope

---

## § 0 · Brief to the agent

Read this report once, from top to bottom, before making any change. Then execute in section order. **The header (§3) ships first; the subaccount (§4) ships second;** the rest fall out of the tokens and the radius scale and can land in a third pass.

The Channel Hub recipe is structurally correct: four-region grid, scoped under `.verse-surface[data-region-policy="four_region_chat"]`, lightweight subaccount model behind a single `OPEN_CHANNEL_HUB_ACCOUNT` overlay intent, manifest-driven account policy at `runtime.channelHubAccount`. Do not redesign any of that. This report touches only visual polish, color cascade, element hierarchy, and the two surfaces called out below.

> **Header first. Subaccount second. Everything else follows.**

Every prescription in this report references a class, file, or token that already exists in the repository on `phase11ux/chat-community`. Where new tokens are needed, they are added to the existing `.verse-surface[data-region-policy="four_region_chat"]` token block in `verse-channel-hub.css` — not in a new file, not inline.

---

## § 1 · Issue ledger

Six observed defects. Each is referenced by ID throughout the rest of the report. Severities below drive landing order; the two High items ship in their own PRs.

### D-01 · Topbar banner is amputated · **HIGH** · fix §3

**Observed.** The verse banner is being painted as a fragment in the top-right ~55% of the 56px topbar. The verse glyph, name, recipe pill, Invite/Design buttons, account chip, and Owner menu sit to its left on raw `#000`. The strip reads as a broken layout, not a header.

**Root cause.** There is no `v-verse-strip-banner` element in `verseStripBlock.jsx`. The image is being rendered by an out-of-scope path that doesn't know about the strip's geometry.

### D-02 · Subaccount sheet reads as a form, not an account · **HIGH** · fix §4

**Observed.** "Member account" opens directly into a settings layout: identity strip, then `DISPLAY NAME` input, then small avatar with `Replace` / `Remove`, then `Cancel` / `Save`. No banner, no bio, no links, no identifier line, no role chip, no metadata.

**Root cause.** Read mode is being skipped. `ChannelHubAccountSheet` drops the viewer straight into `ChannelHubAccountEditor` when policy permits any edit. Read mode is the default for every viewer; edit is opt-in via footer button.

### D-03 · Save button is mint green inside an orange recipe · Med · fix §5

**Observed.** The `Save` button in every action sheet renders `#3DD1B3` (mint). This is jarring against the orange accent the owner has chosen for the verse.

**Root cause.** In `verse-channel-hub.css`: `.v-sheet-btn.primary { background: var(--rora-accent, #3DD1B3); }`. The fallback fires when the recipe-scoped `--rora-accent` token doesn't cascade into the portal'd overlay panel. Either the cascade gets fixed or the fallback gets removed.

### D-04 · Border-radius drift across primitives · Med · fix §6

**Observed.** Inputs are 8px, sheet buttons are 8px, the verse glyph is 10px, the chatroom rail items are 10px, the close button is 6px, the channel-list pill is 4px, the Customize Design native `<select>`s render at the OS default (~4px on Chrome). At least four different radii compete on one screen.

**Root cause.** No radius scale enforced. Inline `border-radius` values used in lieu of tokens; native selects unstyled.

### D-05 · Useless elements and duplicate primaries · Med · fix §7

**Observed.** The bottom-right "`+ Invite`" duplicates the topbar Invite. Empty "Suggested" rows ship dismiss-buttons before the section has anything in it. "Welcome" appears as the channel-list column header. The Owner chip carries a `▾` caret that nothing visually parses. Member rail bottom shows *"nobody else here yet — invite someone."* directly above an inline Invite tile that says the same thing.

**Root cause.** Empty-state rendering paths bolt on hints without checking whether the same affordance already exists upstream.

### D-06 · Pure-black surfaces flatten hierarchy · Med · fix §5

**Observed.** Every region (`--rora-bg-base`, `--rora-bg-rail`, `--rora-bg-stage`, `--rora-bg-elevated`) defaults to `#000000`. Hairlines do the entire job of separating regions. The recipe reads as undifferentiated.

**Root cause.** The default skin in `verse-channel-hub.css` intentionally stamps pure black on every surface. The intent is correct (recipe is monochrome-by-default); the calibration is wrong (no luminance step at all means zero hierarchy when no `themeTokens` override applies).

---

## § 2 · Operating rules

These rules govern every change in this report. The agent reads them before opening any file.

| ✅ Do | ❌ Do not |
|---|---|
| Scope every selector under `.verse-surface[data-region-policy="four_region_chat"]` or its descendants. The recipe owns its viewport. | Touch global styles, `App.css`, `index.css`, or unscoped `.v-*` classes that other recipes share. |
| Use the existing token block in `verse-channel-hub.css`. If a value is missing, add a new `--rora-*` token at the top of that file alongside the existing ones. | Inline hex colors, fixed pixel values for surfaces, or one-off `style="…"` attributes inside React components. |
| Reference real class names — `.v-verse-strip`, `.v-ch-account`, `.v-sheet-btn.primary`, `.v-channel-list-row`, etc. They all already exist. | Invent new `className`s when an existing one applies. New classes require renaming the existing path, not a parallel one. |
| Keep `OPEN_CHANNEL_HUB_ACCOUNT` as the single intent that opens the overlay. Mount through the existing `ActionSheet` primitive with `sheet:"channelHubAccount"` and class `v-overlay-ch-account`. | Turn the subaccount overlay into a route on any breakpoint. Add a URL. Add a fullscreen mobile page. |
| Read `runtime.channelHubAccount` for required/optional/editable/public field sets. Render exactly what policy allows; degrade gracefully when the manifest omits the block. | Hardcode the field list. Add fields the policy doesn't expose. Edit fields the policy doesn't mark editable. Render badges not in `badges.allowed`. |
| Ship in this order: **Header → Subaccount → Tokens → Radius/Spacing → Per-surface punchlist**. Each one passes `npm run build` and the existing lint pass before the next begins. | Bundle all five PRs together. Skip the build check. Ship a "while I'm here" change that wasn't in this report. |
| Verify in all four breakpoints in §8 before claiming done — `≥1024`, `768–1023`, `641–767`, `≤640`. The subaccount overlay has its own breakpoint set; both are verified separately. | Verify on desktop only. Skip the mobile bottom-sheet drag-dismiss case. |
| When a decision isn't covered by this report, raise it before shipping. The acceptance criteria in §9 are exhaustive for the surfaces named. | Extrapolate. "Polish the rest while we're here" is out of scope. Wait for the next brief. |

---

## § 3 · The header — banner as background, controls on glass

The verse strip is one 56-pixel grid row. The banner image sits behind that row, full-width across all four grid columns. Every control on the strip — verse glyph, name, recipe pill, command-center button, Invite, Design, account chip, Owner menu — sits on top of that banner with a left/right contrast scrim. **The strip stays 56px tall. Banner presence does not change row height.**

### Structure

Edit `verseStripBlock.jsx` to inject one element as the first child of `.v-verse-strip`:

```jsx
// inside the return(), as the FIRST child of .v-verse-strip
<div
  className="v-verse-strip-banner"
  data-role="verse-banner"
  style={ verseBannerUrl ? { backgroundImage: `url(${verseBannerUrl})` } : undefined }
  aria-hidden="true"
/>
```

`verseBannerUrl` is read in this priority order, falling through on empty/null at each step:

1. `rawPayload.verse.banner_url`
2. `verseManifest.runtime.verseBanner`
3. The deterministic two-stop gradient seeded from `verseId` (§5 gives the function).

If the gradient fallback fires, omit the `style` attribute and let CSS paint the gradient via `::before` on `.v-verse-strip-banner`. The strip is *never* raw `#000` behind controls.

### CSS — append to `verse-channel-hub.css`

```css
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip {
  position: relative;
  isolation: isolate;          /* contains the scrim */
  overflow: hidden;
  padding: 0 16px;
}

.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-banner {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: var(--rora-verse-banner-fallback, linear-gradient(120deg, #1a1320 0%, #3a1f33 55%, #1f1729 100%));
  background-size: cover;
  background-position: 50% 35%;
}
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-banner::after {
  content: "";
  position: absolute; inset: 0;
  background: linear-gradient(
    90deg,
    rgba(0,0,0,0.78) 0%,
    rgba(0,0,0,0.42) 36%,
    rgba(0,0,0,0.18) 64%,
    rgba(0,0,0,0.62) 100%
  );
  pointer-events: none;
}

.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip > * {
  position: relative;
  z-index: 1;
}
```

### Control styling — every button on the strip

Every interactive control on `.v-verse-strip` uses the *glass treatment*: semi-transparent black fill, blurred backdrop, hairline border. This is what makes the banner read as a header, not as a hero image with floating UI.

```css
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-command,
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-design,
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-owner,
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-account,
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-access-pending {
  background: rgba(0,0,0,0.45);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border: 1px solid rgba(255,255,255,0.14);
  color: #fff;
  height: 32px;
  border-radius: 8px;
}

.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-invite {
  /* one solid-fill button on the strip — accent, primary */
  height: 32px;
  border-radius: 8px;
  background: var(--rora-accent);
  color: var(--rora-accent-ink, #0a0a0a);
  font-weight: 600;
}

.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-name {
  text-shadow: 0 1px 2px rgba(0,0,0,0.55);
}
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-pill {
  background: rgba(0,0,0,0.45);
  backdrop-filter: blur(8px);
}
.verse-surface[data-region-policy="four_region_chat"] .v-verse-strip-glyph {
  background: rgba(0,0,0,0.6);
  border-color: rgba(255,255,255,0.14);
}
```

### JSX corrections in `verseStripBlock.jsx`

- Remove the `▾` caret string inside `.v-verse-strip-owner`. The button is a button; the menu opens on click. No caret affordance.
- The Owner menu and the access-requests pill move *after* the account chip in the JSX so the visual reading order is: **identity → utilities → primary action → ownership**. The current order interleaves them.
- Add a `data-role="role"` inside the account chip that renders the role label (`OWNER`, `MOD`) at 10px / mono / uppercase, separated from the name by a 1px hairline border-left. The chip becomes name + role, like Discord's user pill.

### Empty / no-banner fallback

- When no banner URL resolves, the gradient fallback (token: `--rora-verse-banner-fallback`) paints the strip background. The header *never* renders as flat black.
- Owners see a small `Add banner` ghost chip pinned to the bottom-left of the strip when no banner is present and `setupComplete === false`. One click opens `OPEN_DESIGN_CUSTOMIZE_SHEET` with the banner field pre-focused.

### What to delete

- Any out-of-scope path currently painting a banner image at the top-right of the topbar. Audit for `background-image` declarations on `.region-topbar`, `.v-verse-strip-name`, or unscoped `verseBanner` readers. The banner has exactly one renderer: `.v-verse-strip-banner`.
- Any standalone Command Center tile rendered below the topbar inside the conversation column. The Command Center entry lives on the strip as `.v-verse-strip-command` — it already exists in `verseStripBlock.jsx`; ensure the duplicate is removed.

| ✅ Header — do | ❌ Header — do not |
|---|---|
| Span the banner across the full 56px topbar, all four grid columns. Use absolute positioning inside an isolated stacking context. | Crop the banner to the right side. Tile it. Add an outer `border-radius`. Increase the topbar height to accommodate it. |
| Apply the four-stop horizontal scrim so left and right control groups meet 4.5:1 contrast against the banner. | Use a single linear darken. Apply the scrim to `.v-verse-strip` directly — it has to live on the banner element so the controls aren't darkened. |
| Use the glass treatment on every button. Only the Invite button is solid-filled. | Stack two solid-filled accent buttons on the strip. There is exactly one primary on the header. |
| Give the verse name a `text-shadow`. Give the recipe pill a tinted backdrop. | Rely on banner luminance for legibility. The shadow and the backdrop are non-negotiable. |
| Add the deterministic gradient fallback. Read `verseId`, hash it to a hue, render two-stop. | Render `#000000` behind the strip when no banner is set. |

---

## § 4 · The subaccount — make it feel like an account

Today the sheet skips read mode and lands the viewer in form fields. That is the root cause. **Read mode is the account; edit mode is a panel inside it that the self-user opts into.** Below is the structural correction for the `creator_card` style, with notes for the other four styles.

### Mount — unchanged

- Intent: `OPEN_CHANNEL_HUB_ACCOUNT`. Six entry points stay as-is: member rail click, message author click, mention click, verse strip account chip, access-requests applicant row, moderation queue reported user.
- Sheet key: `"channelHubAccount"`. Class: `v-overlay-ch-account v-ch-account`.
- Desktop / tablet: centered modal, `width: min(440px, 94vw)`. Mobile: bottom sheet, `max-height: 88vh`, drag handle, `useChannelHubSheetDragDismiss`.

### Read mode is the default. Edit mode is opt-in.

This is the most important change in §4. `ChannelHubAccountSheet` must open in read mode regardless of viewer identity. Self-edit is reached by clicking the **Edit account** primary button in the footer. The current behavior of opening straight into `ChannelHubAccountEditor` when the policy permits any edit is wrong — it makes the sheet read as a form on every open.

### Anatomy — top to bottom

**1 — Sheet header.** 44px tall. Title `Member account` at 13/600. Close button (×) right. No subtitle, no breadcrumb.

**2 — Banner band.** 96px on desktop/tablet, 80px on mobile. `background-size: cover`, `background-position: 50% 40%`. Bottom 30px overlaid with `linear-gradient(to bottom, transparent, rgba(11,12,16,.6))` so the avatar reads against any image. When `banner` is absent or not in `publicFields`, the band paints a deterministic two-stop gradient seeded from `subaccount_id`. **Never flat black.**

**3 — Identifier chip.** Pinned to the top-right of the banner band. Glass treatment, mono, truncated mid-string to fit. Tap-to-copy on click; toast `Copied identifier`. When `identifierMode === "opaque"`, render the opaque token instead of the `ch-{verseId}-{userId}` shape.

**4 — Avatar.** 84px circle, 3px solid `--rora-bg-elevated` ring, overlaps the banner edge by ~42px so half sits in the body. Initial fallback when `pfp` is null — never an empty circle.

**5 — Name row.** 20/700 display name on line one, `@handle` (slug of display name) on line two in `--rora-text-dim`. Role chip(s) directly under the handle: `Owner` in amber-tinted outline, `Mod` in blue-tinted outline. Both are 10/mono/uppercase chips with 1px border and 8% alpha fill of the role color.

**6 — Bio.** 14/1.5, full text on desktop, 4-line clamp on mobile with a `Show more` when exceeded. Render only when present. Do **not** render a "No bio yet" placeholder when bio is empty — omit the paragraph entirely.

**7 — Links row.** Pill row, 26px tall pills with 1px hairline. Icon + label per pill, hostname-only when label is omitted (already implemented for `workspace_compact`; apply across all styles). Max 6 pills enforced by `caps.links.max`. Omit the row when no links — no "No links yet" placeholder.

**8 — Metadata table.** Two-column grid, hairline above. Three rows by default:

- `joined` — formatted date of `verse_memberships.joined_at`.
- `identifier` — full identifier (long form), mono.
- `role` — human-readable role plus optional sub-label ("Room creator", "Founding member").

Variants may add rows via `runtime.channelHubAccount.extraFields[]`. No other rows render unless declared in the manifest.

**9 — Moderation banner (conditional).** Rendered above the metadata table when the subaccount carries `moderation_state.flagged === true`. Red banner for owner/mod viewers; amber self-flag strip for the subject. Non-mod non-self viewers see "(under review)" placeholders in flagged fields and no banner.

**10 — Footer.** Top hairline. Right-aligned buttons. State matrix below.

### Footer state matrix

| Viewer · target · state | Buttons (right → left) |
|---|---|
| self · self · read | `Edit account` (primary) · `Close` |
| self · self · edit | `Save` (primary) · `Cancel` |
| member · other · read | `Close` |
| owner / mod · other · read | `Close` · `Member tools` (ghost) |
| any · deactivated | `Close` only. Banner replaced with `--rora-bg-elevated`; small label "Left this verse" |
| self · self · flagged | `Edit account` · `Close`. Amber self-flag strip above metadata. |
| owner / mod · other · flagged | `Close` · `Member tools`. Red moderation banner above bio. |

### Edit mode rules

- Every input uses `.v-sheet-input` / `.v-sheet-label` / `.v-sheet-error` from `verse-channel-hub.css`. Audit `ChannelHubAccountEditor.jsx` for raw `<select>`, raw `<textarea>`, or inline `style` attrs on controls; replace each with the sheet primitive class.
- Avatar appears **once**. The current design renders it twice (once in the identity strip, once below an `Avatar` label). The identity strip avatar is the only avatar; the picker controls (`Replace`, `Remove`) sit to its right, on the same baseline.
- Banner picker appears only when `banner` is in `editableFields`. 96px preview, full-width, `Replace` / `Remove` at bottom-right of the preview. Drag-and-drop accepted.
- Display name — required, max 80, inline counter when within 16 of cap.
- Bio — textarea, 4 rows visible, max 400, counter always visible.
- Links editor — repeating rows. `Add link` button disabled at 6 rows. `n / 6` indicator next to the section title.
- Read-only fields the editor displays but never sends: `identifier`, `role`, `joined`. Render at the bottom of the editor body as a non-interactive metadata strip with the same styling as read mode's metadata table.
- `Save` is disabled until at least one tracked field is dirty *and* all client caps pass.
- `Save` uses `.v-sheet-btn.primary` with the *recipe accent*, not mint green. Fix per §5 D-03.

### Style variants — one JSX, five visual treatments

All variants share `ChannelHubAccountSheet.jsx`. The visual treatment is selected via `data-account-style` on the `.v-ch-account` root, and `verse-channel-hub-account.css` rewrites layout per attribute selector. Today's variants exist; verify each renders correctly with the corrections below.

| Style | Default variant | What changes |
|---|---|---|
| `creator_card` | public_community, creator_fan_hub | Banner 96px, avatar 84px overlap, full bio, link pills horizontal. Reference design. |
| `discord_compact` | friend_group | No banner. Avatar 64px inline-left. Name + handle + role on right. Bio collapses to single-line clamp. Links inline as small text rather than pill chips. |
| `private_club_card` | private_club | No banner. Avatar 72px centered. Name + handle centered. Bio italic, centered, 3-line max. Links stack vertically, max 4 visible. Hairline border tinted with `--rora-accent-soft`. |
| `workspace_compact` | study_project_group | No banner. Avatar 56px. Bio single-line truncated. Links show hostname when label omitted (already implemented — verify). |
| `anonymous_compact` | future | Banner suppressed. Identifier rendered as opaque token via `identifierMode: "opaque"`. Links hidden. Bio hidden. Mention deep-links suppressed elsewhere (already gated; do not change). |

### Empty optional fields — render rules

| ✅ Empty field — do | ❌ Empty field — do not |
|---|---|
| Missing `banner`: paint the deterministic gradient seeded from `subaccount_id`. | Render a flat black band, a "Set a banner" prompt to viewers, or a hidden placeholder div with height 0. |
| Missing `bio`: omit the paragraph. | Render "No bio yet" or italic placeholder copy. |
| Missing `links`: omit the row. | Render "Add your links" or a dashed empty pill. |
| Missing `pfp`: render the display-name initial in the avatar circle, 28/600, accent-tinted. | Render a blank circle or a default silhouette. |
| Required fields always render. `identifier` and `role` appear on every card. | Hide identifier in non-opaque mode "for cleanliness". It's required. |

---

## § 5 · Tokens — fix the cascade, layer the surfaces

Three surface tones, not one. Capped accent usage. Sheet-button fallback removed. Role colors as tinted outlines, not solid pills. All tokens added to the existing block in `verse-channel-hub.css`; do not create a new file.

### Surface palette — replace the all-black defaults

| Token | Value | Used by |
|---|---|---|
| `--rora-bg-base` | `#0b0c10` | App viewport, conversation stage |
| `--rora-bg-rail` | `#11131a` | Server rail, channel list, member rail |
| `--rora-bg-stage` | `#0b0c10` | Conversation stage. Equals `--rora-bg-base`. |
| `--rora-bg-elevated` | `#171a23` | Sheets, popovers, account card, hover states |
| `--rora-hairline` | `rgba(255,255,255,.08)` | Default region dividers — lowered from 0.10 because surfaces now carry contrast |
| `--rora-hairline-strong` | `rgba(255,255,255,.14)` | Button borders, sheet borders, focus rings |

### Accent — exactly one chosen color, gated

The default `--rora-accent: #000000` stays as a runtime-overridable token. But when the owner has chosen an accent via `themeTokens`, it must reach the action-sheet primitive. The mint-green Save button is the symptom of that cascade failing.

**Root cause and fix.** In `verse-channel-hub.css`, the sheet primary button reads:

```css
.v-sheet-btn.primary {
  background: var(--rora-accent, #3DD1B3);  /* mint fallback */
  color: #000000;
}
```

The fallback fires when `--rora-accent` doesn't cascade into the portal'd overlay panel. **Two corrections required:**

1. Replace the fallback hex with the recipe's intended default. In a default-skin recipe that's `#000` (effectively invisible — acceptable, the button still has a border and label). In a themed recipe the runtime override kicks in. Use `var(--rora-accent, #ffffff)` only if the agent confirms the cascade is genuinely broken; otherwise just drop the fallback hex entirely.
2. Ensure the overlay portal mounts *inside* the recipe scope, or that the recipe scope's tokens are forwarded to the overlay root. The cleanest fix is to apply `data-region-policy="four_region_chat"` to the overlay portal root when the active recipe is channel_hub. Verify in DevTools that `.v-overlay-panel` can read `--rora-accent` by checking computed styles.

**Accent token shape.**

| Token | Default | Notes |
|---|---|---|
| `--rora-accent` | `#000000` → owner override | Owner sets via design profile / themeTokens; black-by-default is intentional |
| `--rora-accent-ink` | `#0a0a0a` | **New token.** Foreground color of solid-fill primary buttons. Pairs with `--rora-accent`. Replace hardcoded `color: #000000` in `.v-sheet-btn.primary`, `.v-verse-strip-invite`, `.v-channel-empty-action.primary`, `.v-member-rail-invite`. |
| `--rora-accent-soft` | `rgba(255,255,255,0.06)` | Active row fills, hover backgrounds |
| `--rora-accent-strong` | `#ffffff` | Hover state on accent buttons |

### Role / status colors — add tokens, remove inline hexes

| Token | Value | Note |
|---|---|---|
| `--rora-role-owner` | `#f1b842` | Owner chip border + label; 8% alpha fill |
| `--rora-role-mod` | `#5aa9ff` | Mod chip border + label; 8% alpha fill. Replace the inline rgba in `.v-ch-account-badge[data-badge="mod"]`. |
| `--rora-restriction-red` | `#C95B5B` (existing) | Keep. Already in token block. |
| `--rora-ok` | `#2f7a4a` | New. Replaces ad-hoc green dots, success states. |

Role chips are *tinted outlines*: 1px border at full alpha, background at 8–10% alpha, label color matches border. **Solid-fill role pills are forbidden** — they compete visually with the accent button.

### Text tiers — three only

| Token | Value | Use |
|---|---|---|
| `--rora-text-base` | `#e8eaf0` (existing) | Primary copy, names, channel labels |
| `--rora-text-dim` | `rgba(232,234,240,.62)` (existing) | Metadata, handles, secondary copy |
| `--rora-text-faint` | `rgba(232,234,240,.4)` (existing) | Section labels, placeholder, disabled |

Three tiers. Do not introduce a fourth. Audit components for inline `color: rgba(255,255,255,0.XX)`; every one of them maps to one of the three tokens above.

### Banner gradient fallback — new token + helper

```css
/* in verse-channel-hub.css, alongside the token block */
--rora-verse-banner-fallback: linear-gradient(120deg, #1a1320 0%, #3a1f33 55%, #1f1729 100%);
```

In `verseStripBlock.jsx` add a tiny helper that deterministically picks one of 6 gradient seeds from the `verseId` hash, so different verses get different fallback gradients. Same helper reused by the subaccount card when `banner` is missing — seed on `subaccount_id` there.

---

## § 6 · Radius, spacing, alignment

Pick a scale. Ship the scale. Audit every container against it.

### Radius scale

| Value | Token | Applies to |
|---|---|---|
| 4px | `--rora-radius-tag` | Badges, role chips, `kbd` hints, channel-list pills |
| 6px | `--rora-radius-sm` | Close buttons, edit pencil buttons, small ghost buttons <28px |
| 8px | `--rora-radius-row` | Channel rows, member rows, sheet inputs, 32–40px buttons (existing token) |
| 10px | `--rora-radius-glyph` | Verse glyph, rail items (existing token) |
| 12px | `--rora-radius-pop` | Command panel input, popovers |
| 14px | `--rora-radius-overlay` | Sheet outer container, subaccount card outer |
| 999px | `--rora-radius-pill` | Pills, chips, circle avatars, drag handles |

The `Customize Design` sheet's native `<select>` elements bypass the scale and render at the browser default. Replace each native `<select>` with a styled wrapper that applies `border-radius: var(--rora-radius-row)`, 36px height, and a chevron icon.

### Spacing scale

Six values. Everything maps to one.

| Step | Px | Token | Use |
|---|---|---|---|
| tight | 2 | `--rora-space-1` | Inline icon/label gap, badge padding |
| xs | 4 | `--rora-space-2` | Inter-row gap, pill row gap |
| sm | 6 | `--rora-space-3` | Stack gap, control row gap |
| md | 8 | `--rora-space-4` | Default gap, button row gap |
| lg | 12 | `--rora-space-5` | Section spacing, sheet body gap |
| xl | 16 | `--rora-space-6` | Sheet padding, region padding |

### Alignment rules

- **Topbar inner padding**: 16px left, 16px right (existing). Gap between right-group items: 8px. The current ordering of right-side controls is: *command center → access requests pill → invite → design → account chip → owner/presence*. Match that exactly in CSS.
- **Channel head and topbar baselines**: `.v-chat-name` (channel header) sits at the same vertical-center as `.v-verse-strip-name`. Both are 18/600. Both regions are 56px tall.
- **Composer alignment**: attach button, input field, and send button share one centerline. All three are 40px tall. The composer band is 56px tall, padded 8px top/bottom. The input field's horizontal padding aligns with the message-row avatar column (40px gutter from left edge of stage).
- **Active row marker**: 3px vertical accent bar, full-row-height, flush to the row's left edge. Paired with a `--rora-accent-soft` background fill on the row. No padding shift on activate (the marker overlays inside the row's existing 8px left padding).
- **Member rail header baseline**: `Members · n` baselines with the verse name and the channel name. Three labels, one baseline. The current "Here · 1" is rendered too high.

---

## § 7 · Per-surface punchlist

Sweep each secondary surface. Replace inline styles. Remove duplicates. Tighten copy. None of these surfaces gets its semantics changed — only its rendering.

### Verse Commands (Command Panel · `commandPanelBlock.jsx`)

- Container: `--rora-bg-elevated` surface, `--rora-radius-overlay` (14px), max-width 640px, max-height 78vh.
- Search input: 40px tall, full-width, `--rora-radius-row` (8px). ⌘ glyph left, `ESC` hint right inside the input. The current `ESC ×` button sitting outside the input gets removed.
- Rows: 36px tall, leading shortcut hint pill (`R`, `A`) inside a 22px square at the row's left. Right-aligned permission badge (`OWNER`, `MOD`) as a tinted-outline chip.
- Hover: `--rora-accent-soft` background, 3px accent bar on the left of the row.
- **Remove the floating tooltip duplicate** — the "Go to room: Media" label currently appears twice on the active row (in-line + floating chip overlay). Keep only the in-line label.

### Customize Design (`DesignCustomizeSheet` · `actionSheetBlock.jsx`)

- Every native `<select>` becomes a styled control: `--rora-radius-row` border, 36px tall, hairline border, chevron icon. Or wrap with the existing `.v-sheet-input` styling family.
- Group fields into three visible sections separated by hairlines:
  - *Theme*: preset, palette, surface, accent override.
  - *Layout*: density, rail style, channel row, member rail, navigation.
  - *Identity*: typography, banner control, account style.
- Sticky footer: `Reset` ghost left, `Cancel` + `Apply` right. `Apply` is the only accent button.
- Accent override: replace the free hex input with 3–4 curated swatches plus a "custom" option. Hex input visible only when "custom" is active. Curated color is the project's rule everywhere — apply it here.

### Member rail (`memberListBlock.jsx`)

- Header: render `Members · n` (not "Here · 1"). Use `.v-member-rail-title` + `.v-member-rail-count` exactly as defined in the CSS. Baseline-align with verse name and channel head.
- Sections: *OWNERS*, *MODS*, *MEMBERS*. Hairline above each group except the first.
- **Current user treatment**: pin to the top of its section. Apply `data-self="true"` on the row and style with a 2px accent left-bar plus `--rora-accent-soft` background. Today the current user is visually identical to other members and easy to miss.
- Empty roster copy: replace "*nobody else here yet — invite someone.*" with a single line — "*You're the only one here.*" — followed by an inline ghost-link `Invite someone` that opens the Invite sheet. The bottom-pinned `+ Invite` tile is removed (see below).
- **Remove the bottom-pinned Invite tile.** The topbar Invite is the canonical primary. One Invite primary visible per screen.
- Presence dot: continue to render only when real presence exists. Do not fake.

### Channel list (`channelListBlock.jsx`)

- Header: render the actual room name (not the literal word "Welcome"). For owners, show a small gear icon (24×24) at the right of the title that opens room-edit. The lone pencil/edit glyph currently rendered without affordance gets removed.
- Rows: 32px tall, 10px horizontal padding, `--rora-radius-row`. Channel glyph (`#`, `§`, `📣`) inherits `--rora-text-faint`; active inherits `--rora-accent`. No plate behind the glyph.
- Policy chips ("owner posts", "read only"): single chip at the row's right edge, tinted outline (no fill). Mono uppercase 10/letter-spacing .04em, `--rora-text-dim`.
- **Suggested channels on a fresh verse** (`suggestedChannelsBlock.jsx`): collapse the section by default. Render a single disclosure row: "*Need ideas? See 4 suggested channels.*" When expanded, the dashed-border rows + dismiss buttons appear. The current state of always-expanded rows with dismiss buttons is noisy on a brand-new verse.
- `+ new channel` button: pin to the bottom of the column with a top hairline (it already lives at the foot — verify there's no floating margin separating it from the list).

### Conversation stage (`channelStageBlock.jsx`, `chatBlock.jsx`, `channelEmptyStateBlock.jsx`)

- Channel head (`.v-chat-head`): 56px tall (existing). `#channel-name` 18/600, optional topic in `--rora-text-dim` with a 1px hairline left-separator.
- Empty state (`v-channel-empty`): one title (18/600), one subtitle (14/dim), one primary CTA. No three-stack layouts, no icon stacks. The current "Post the first announcement" copy is fine; verify the layout uses exactly these three elements.
- Composer placeholder: change "*Start Yapping*" to "*Message #channel-name*". The product is not branded around "yapping". Apply at the composer input level.
- Composer band: 56px tall, top hairline, `--rora-bg-stage` background. Attach (+), input, send share a centerline. All three 40px tall, `--rora-radius-row`.

### Server / room rail (`chatroomRailBlock.jsx`)

- Background: `--rora-bg-rail`. Right border `--rora-hairline`. The current dashed-border-around-tiles styling on hover gets removed; use background-only hover.
- Room buttons: 44px, `--rora-radius-glyph`, `--rora-bg-elevated` background. Active: 2px accent left-bar (already implemented) plus `--rora-accent-soft` fill. No scale animation.
- Lock badge on restricted rooms: small red dot at the bottom-right of the tile (10px), `--rora-restriction-red`. Remove the full-tile red tint — it competes with the active marker.
- `+` room button: dashed-outline 44px tile at the bottom of the list, separated by a hairline. Already implemented; verify the separation hairline is present.
- Service status dot in the rail foot (`v-chatroom-rail-svc`): render **only** on degraded or down state. Hide on `.is-ok`. A green dot in the foot of every healthy session is noise.

### Restricted composer (`restrictedComposerBlock.jsx`)

- Already styled correctly per `.v-restricted-composer`. Verify the iron-red variant (`.is-iron-red`) renders only when restriction reason is moderation / locked-by-mod, not on owner-posts-only channels (which is a permission, not a restriction).

---

## § 8 · Responsive gates

Four breakpoints. Different for the recipe shell (existing) and the subaccount overlay. Verify both before claiming done.

### Recipe shell — from `verse-channel-hub.css`

- **≥1024px** — All four regions visible. Topbar 56px, banner full-width across all four columns.
- **768–1023px** — Channel list collapses to drawer (`.region-left` hidden). Right column shrinks to 240px. Topbar 56px, banner full-width across the three visible columns. Drawer toggle becomes visible.
- **≤640px** — Only conversation visible. Server rail, channel list, member rail all hidden. Drawer accessible from topbar. Touch-friendly densities (44px row height).

### Subaccount overlay — from `verse-channel-hub-account.css`

- **≥1024px** — Centered modal, `width: min(440px, 94vw)`. Banner band 96px tall. Creator-card avatar 84px overlap.
- **768–1023px** — Centered modal, `width: min(420px, 92vw)`. All interactive controls force `min-height: 44px`.
- **≤767px** — Bottom sheet. `width: 100%`, `max-height: 88vh`, `border-radius: 16px 16px 0 0`. Drag handle at top, drag-to-dismiss via `useChannelHubSheetDragDismiss`. Banner shrinks to 96px (already configured). Sticky footer. Inputs force `font-size: 16px` to avoid iOS Safari focus zoom.

> **NOTE.** The overlay breakpoint set is intentionally different from the recipe shell. Keep them separate. The mobile cutoff for the shell is 640px; the mobile cutoff for the overlay is 767px. Both stay as they are.

---

## § 9 · Acceptance criteria

Each criterion below is independently verifiable. If any one fails, the report is not yet executed. The agent confirms each by file path, computed style, or screenshot before declaring done.

1. **Topbar banner renders on the strip.** `.v-verse-strip-banner` exists as the first child of `.v-verse-strip` in `verseStripBlock.jsx`. The element is absolutely positioned, full `inset: 0`, with the scrim `::after` applied. The previous out-of-scope path painting the image at the top-right is removed.
2. **Banner fallback is deterministic.** When `rawPayload.verse.banner_url` and `verseManifest.runtime.verseBanner` are both empty, the gradient fallback paints. The strip never renders raw `#000` behind controls.
3. **One primary on the header.** The `Invite` button is solid-fill accent; every other control on the strip (`Command Center`, `Design`, account chip, Owner menu, access-requests pill) uses the glass treatment (semi-transparent black + backdrop blur + hairline).
4. **Owner caret removed.** The `▾` string is deleted from the `.v-verse-strip-owner` button label in `verseStripBlock.jsx`.
5. **Floating Command Center tile removed.** Any component rendering a "`⌘ Command Center K`" tile below the topbar is deleted; the entry lives on the strip only.
6. **Subaccount overlay opens in read mode by default.** Opening `OPEN_CHANNEL_HUB_ACCOUNT` with any payload (self or other) lands the viewer on `ChannelHubAccountCard`, not `ChannelHubAccountEditor`. Self-edit is reached via the footer `Edit account` button.
7. **Read card shows the full anatomy.** Banner band + identifier chip + avatar overlap + name + handle + role chip + bio + links + metadata table render in that order for `creator_card`. Missing optional fields are omitted, not replaced by placeholder copy.
8. **Avatar rendered once.** The current double-render (identity strip + below "Avatar" label) is fixed. Both read and edit modes show exactly one avatar per card.
9. **Save button is the recipe accent.** `.v-sheet-btn.primary` resolves to the recipe's `--rora-accent`, not `#3DD1B3`. Verify in DevTools that `.v-overlay-panel .v-sheet-btn.primary` computed `background` equals the recipe accent. The mint-green appearance is gone everywhere.
10. **Account style variants render correctly.** Setting `data-account-style="discord_compact"` renders the no-banner inline layout; `"private_club_card"` centers; `"workspace_compact"` shows hostnames for unlabeled links. Existing `verse-channel-hub-account.css` rules verified.
11. **Surface tokens layered.** `--rora-bg-base`, `--rora-bg-rail`, and `--rora-bg-elevated` have distinct values; pure `#000` no longer appears as the literal value of any of these tokens (unless an owner explicitly sets it via `themeTokens`).
12. **Role chips are tinted outlines.** Owner and Mod chips render with 1px border at full color alpha and 8–10% alpha fill, label color matching the border. No solid-fill role pills remain.
13. **Radius scale audited.** Every container's `border-radius` resolves to one of the seven scale values in §6. Native `<select>`s in the Design sheet are wrapped or styled to use `--rora-radius-row`.
14. **Bottom-right floating Invite removed from the member rail.** The roster empty state shows a single line plus an inline ghost-link `Invite someone`. The duplicate `+ Invite` tile is deleted.
15. **Suggested channels collapsed by default on fresh verses.** The section renders as a one-line disclosure until the owner expands it. Dismiss buttons appear only inside the expanded state.
16. **Member rail header reads `Members · n`.** The "Here · 1" copy is replaced. Baseline aligns with the verse name and channel head.
17. **Composer placeholder reads `Message #channel-name`.** "Start Yapping" is removed.
18. **Channel-list column header reads the room name.** The literal string "Welcome" is removed; the room's actual name is rendered, with an owner-only gear/edit affordance.
19. **Responsive gates pass.** All four shell breakpoints and all three overlay breakpoints render correctly. Mobile bottom-sheet drag-dismiss works.
20. **Build passes.** `npm run build` in `rora-frontend` exits zero. `npm run check:syntax` in `backend-logic` exits zero. No new console errors on a fresh verse load.

---

## § 10 · Recipe variants — what each one ships, what changes after

The Channel Hub recipe ships five variants. They are **not** palette swaps. Each variant ships a different navigation skin, region layout, channel capacity, member-rail behavior, and default starter structure. A variant is the verse's *posture* — picked at creation time and structurally fixed thereafter. The Design sheet's *style* tweaks (palette / density / typography / etc.) are a separate axis that re-skin a variant without changing its shape.

### Two axes — keep them separate in your head, and in the code

| **Variant axis — STRUCTURAL** | **Style axis — VISUAL** |
|---|---|
| Navigation skin (rails · top-tabs · pill-channels · bottom-tabs · rails-dense). Region layout (which of the four regions are present). Channel capacity (max channels per room). Member-rail behavior (visible · compact · sheet-only). Starter structure. Account-style mapping. | Palette (sunset · dusk · mint · cozy · archival · none_black). Density (compact · comfortable · spacious). Typography (sans · mono · serif). Radius scale (within the locked seven values). Banner image. Accent override. |
| Changing the variant **requires a re-mint** of the verse. Mode/variant changes are explicit migrations, not casual settings toggles. Owners cannot switch a Friend Group into a Public Community by clicking a control. | Changing a style is **runtime-only**. The Design sheet patches `verseManifest.runtime.themeTokens` and the blocks re-render. No schema change, no migration. |
| Variant defaults live in the compiler's diversity catalog (`diversityCatalog.cjs`) and are emitted into the manifest as `recipe.variantKey`, `recipe.navigationSkin`, `recipe.regionLayout`, `recipe.allowedAccountStyles`. | Style tokens cascade from `verseManifest.runtime.themeTokens` through the scope root. Each variant declares its `allowedDesignControls` — owners cannot tweak controls the variant locks (e.g. Creator Fan Hub locks `accountStyle`). |

### Variant matrix — the spec the agent renders against

Every row below is normative. If you find code that conflicts with this matrix, the matrix is right and the code is wrong.

| Variant | Mode | Navigation | Regions | Account-style default |
|---|---|---|---|---|
| Public Community | Large Room Network | rails | topbar · rail · channel-list · stage · member-rail | `creator_card` |
| Private Club | Medium Managed Club | top-tabs | topbar · top-tab-strip · stage · member-rail | `private_club_card` |
| Creator / Fan Hub | Large or Medium | channel-pills | hero-banner · pill-channel-strip · stage · mods-rail | `creator_card` (locked) |
| Friend Group | Small One Room World | bottom-tabs | topbar · stage · bottom-tab-bar | `discord_compact` |
| Study / Project | Medium Managed Club | rails-dense | topbar · rail · channel-list (with pinned-docs) · stage (with pinned-strip) | `workspace_compact` |

### 10.1 · Public Community

*Many semi-independent rooms under one verse identity. The Discord-shape default.*

| Property | Value |
|---|---|
| Mode | Large Room Network — many rooms, many channels per room, many members. |
| Navigation skin | `rails`. The default 4-region grid. The full `verseStripBlock` + `chatroomRailBlock` + `channelListBlock` + `chatBlock` + `memberListBlock` stack. |
| Regions present | All four — topbar, server rail (64px), channel list (264px), conversation stage, member rail (280px). |
| Channel capacity | Unlimited per room. Owner can create rooms freely. Suggested channels surface in the channel list disclosure (§7). |
| Member rail | Always visible on desktop and tablet. Sections: *OWNERS / MODS / MEMBERS*. Current user pinned with the accent left-bar. |
| Banner | On by default. Topbar banner (§3) is the verse's hero strip. |
| Account-style default | `creator_card`. Owner can switch to `discord_compact` via the Design sheet (within `allowedAccountStyles`). |
| Starter structure | One room (*Welcome*) containing `#start-here` · `#announcements` · `#rules` (owner-posts) plus suggested `#general` · `#now-reading` in the disclosure. |
| Allowed style tweaks (Design sheet) | palette, accent override, surface, density, typography, railStyle, channelRowStyle, memberRailStyle, banner, accountStyle (within allowed set). |
| Locked at variant | Navigation skin (rails). Region layout. Member rail visibility. Channel capacity model. |

### 10.2 · Private Club

*Curated invite-only space. Conversation lives at one level — channels are horizontal tabs, not a left rail.*

| Property | Value |
|---|---|
| Mode | Medium Managed Club — limited purposeful rooms, curated. |
| Navigation skin | `top-tabs`. A horizontal channel tab strip mounts directly under the topbar. No `chatroomRailBlock` on this variant — single room, no room switcher. |
| Regions present | Topbar (52px) · top-tab strip (40px) · conversation stage · member rail (168px, wider than Public's 148px). |
| Channel capacity | ≤6 channels expected. The top-tab strip horizontally scrolls past that, but the layout is built for curated counts. No *suggested channels* surface. |
| Member rail | Always visible. Wider (168px) on Private Club because identity matters more — the member rail uses elevated surface (`--rora-bg-elevated`) instead of the rail surface. |
| Banner | Off by default. The topbar is flat `--rora-bg-elevated`. Owner can enable a banner via the Design sheet; when off, the gradient fallback applies. |
| Account-style default | `private_club_card`. Centered avatar, italic centered bio, vertical link stack. Allowed override: `discord_compact`. |
| Starter structure | Single room. Channels: `#foyer` (default-active) · `#long-thread` · `#rules` · `#private` (invite-scoped). |
| Allowed style tweaks | palette, surface, density, typography, channelRowStyle (for the top-tab look), memberRailStyle, banner, accountStyle. |
| Locked at variant | Navigation skin (top-tabs). No server rail. Curated channel posture. |

### 10.3 · Creator / Fan Hub

*Identity-forward space anchored to a single creator. Banner is the hero, not a strip.*

| Property | Value |
|---|---|
| Mode | Large or Medium. The shape is identical; capacity varies. |
| Navigation skin | `channel-pills`. Channels render as tag-radius pills under the hero banner. No server rail (one verse = one creator). |
| Regions present | Hero banner (108px, includes Invite + account chip on the glass) · pill-channel strip (44px) · conversation stage · mods rail (132px — just owner + mods, not the full member list). |
| Channel capacity | Open-ended; the pill strip horizontally scrolls. Suggested defaults bias toward identity channels (announcements / asks / fan-art / streams / community). |
| Member rail | **Mods only** rail on the right. The full member roster opens as an on-demand sheet (existing `chatroomMembersBlock` overlay). |
| Banner | Required. Hero banner is the variant's defining surface — 108px tall, contains the creator avatar and name, plus the recipe-standard Invite primary and account chip on the glass treatment. |
| Recipe contract | **No follow / unfollow system.** Channel Hub uses *membership + visibility*, not social-graph follows. Do not add Follow buttons, follower counts, or unfollow affordances. Members join via Invite or access-request; that is the entire join model. |
| Account-style default | `creator_card`. **Locked** — owners cannot switch this variant to `discord_compact`. The card is the recipe's defining identity surface. |
| Starter structure | *Hub* room with channels: `#announcements` (owner posts, default-active) · `#fan-art` · `#streams` · `#asks` · `#community`. |
| Allowed style tweaks | palette, accent override, banner (required, but the image is owner-supplied), typography, density. |
| Locked at variant | Navigation skin (pill-channels). Hero banner. `accountStyle = creator_card`. Mods-only rail. |

### 10.4 · Friend Group

*Small single-room space. Bottom tabs. No rails. Looks more like iMessage than Discord — that's the point.*

| Property | Value |
|---|---|
| Mode | Small One Room World — one main room with lightweight channel tabs. |
| Navigation skin | `bottom-tabs`. A 52px bottom tab bar replaces all rails. Tabs: *Chat · Photos · Members · Settings*. |
| Regions present | Topbar (48px, compact) · conversation stage · bottom-tab bar (52px). No server rail. No channel list. No member rail. **None.** |
| Channel capacity | Effectively 1. The bottom tabs aren't channels — they're tabs into the same room's different views (chat / photos / members / settings). |
| Member rail | None. Members live behind the Members bottom tab, which opens a full-stage members sheet on tap. |
| Banner | Off by default. The topbar is a flat 48px strip with the verse name + ⓘ info button. Owner can enable a banner; if enabled it expands the topbar to the standard 56px with the glass treatment. |
| Account-style default | `discord_compact`. No banner on the account card. The verse is small enough that rich identity is overkill. |
| Starter structure | One room. No multi-channel structure — the chat is the room. |
| Allowed style tweaks | palette (favors cozy / paper / none_black), accent override, density (favors spacious), typography. *Not* railStyle, channelRowStyle, or memberRailStyle — there are no rails on this variant. |
| Locked at variant | Navigation skin (bottom-tabs). Single-room model. All three rails absent. `accountStyle = discord_compact` unless owner explicitly opts into creator_card via Design sheet (only style override allowed). |

### 10.5 · Study / Project Group

*Coordination workspace. Three regions, pinned resources, mono display type.*

| Property | Value |
|---|---|
| Mode | Medium Managed Club — structured purposeful rooms, owner curates. |
| Navigation skin | `rails-dense`. Rails are present but compressed: server rail 40px (vs Public's 64px), channel list with mono labels. |
| Regions present | Topbar (48px) · server rail (40px) · channel list (168px, with Pinned Docs section) · conversation stage (with pinned-resources strip). **No member rail.** |
| Channel capacity | 3–8 expected. Each channel has a clear purpose (standup / problem-sets / papers / experiments). Suggested channel defaults: standup, decisions, retro. |
| Member rail | None — hidden by default. Members open as a sheet from a `members (n)` pill in the topbar. The daily focus is on resources and conversation, not member presence. |
| Banner | Off by default. Topbar is a flat `--rora-bg-rail` strip with the verse name + recipe pill + members button + Invite. The visual hook is the pinned-docs section in the channel list and the pinned-resources strip in the stage. |
| Pinned-resources strip | A new variant-only element rendered above the conversation. 30–34px tall, lists 3 pinned docs/resources with a 📌 icon. Mounts inside `channelStageBlock` as a conditional region driven by `recipe.variantKey === "study_project_group"` and the channel's pinned resources. |
| Account-style default | `workspace_compact`. 56px avatar, single-line bio, hostname-style links. |
| Starter structure | One room (*workspace*). Channels: `#standup` (default-active) · `#problem-sets` · `#papers` · `#experiments` · `#rules`. |
| Allowed style tweaks | palette (favors archival / mint / none_black), density (favors compact), typography (favors mono — display type included). Member rail stays off; this is a structural decision, not a Design-sheet knob. |
| Locked at variant | Navigation skin (rails-dense). Member rail absent. Pinned-docs section in channel list. Pinned-resources strip in stage. `accountStyle = workspace_compact` with `discord_compact` as the only override. |

### 10.6 · Implementation contract

The agent doing this work must:

- Read `verseManifest.recipe.variantKey` in the recipe shell and gate the navigation surface accordingly. The shell currently mounts the four-region grid for every variant — that is the bug. Each variant gets its own shell composition.
- Surface variant-specific composition in `layout.jsx` or wherever the recipe shell is composed. Pseudocode:

  ```jsx
  switch (variantKey) {
    case "public_community":     return <HubLargeRails ... />;
    case "private_club":         return <HubMediumTopTabs ... />;
    case "creator_fan_hub":      return <HubCreatorBanner ... />;
    case "friend_group":         return <HubSmallBottomTabs ... />;
    case "study_project_group":  return <HubStudyDense ... />;
  }
  ```

- Keep every variant's shell **scoped under** `.verse-surface[data-region-policy="four_region_chat"]`. The policy name is historical — it means "Channel Hub recipe", not literally "four regions". Do not split the data-region-policy attribute per variant.
- Compose new top-tab, pill-channel, and bottom-tab blocks as reusable primitives — do not duplicate `channelListBlock` per variant. Suggested new files: `channelTopTabsBlock.jsx`, `channelPillsBlock.jsx`, `bottomTabsBlock.jsx`.
- Verify `diversityCatalog.cjs` emits each variant's `navigationSkin`, `regionLayout`, and `allowedAccountStyles` correctly. Add the values if missing.

| ✅ Variants — do | ❌ Variants — do not |
|---|---|
| Compose each variant as a distinct shell layout driven by `variantKey`. The decision happens at recipe-shell mount, not inside each block. | Render the four-region grid for every variant and hide regions with CSS. Bottom-tabs is not "rails with the rails set to display:none" — it's a different shell. |
| Treat the Design sheet's *style* controls as orthogonal to the variant. Owner can re-skin within the variant's `allowedDesignControls`; they cannot change shape. | Allow Design-sheet controls to switch a Friend Group into rails, or a Public Community into bottom-tabs. Variant change is a re-mint, not a setting. |
| Lock `accountStyle` on Creator Fan Hub (cannot be downgraded). Lock the absence of member rail on Friend Group and Study/Project (cannot be re-enabled). | Expose every account style in the Design sheet's `accountStyle` dropdown for every variant. Honor each variant's `allowedAccountStyles`. |
| Build a follow-free Creator / Fan Hub. The hero banner carries identity; Invite + the account chip are the only CTAs. Membership is the join model. | Add Follow / Unfollow / follower count / subscribe / become a member affordances. Channel Hub has no social-graph follows. Stop. |
| Render the pinned-resources strip only when `variantKey === "study_project_group"` AND the channel has pinned resources. Other variants do not get this strip. | Add the pinned-resources strip globally and gate it per channel. Wrong axis — it's a variant-scoped region, not a per-channel toggle. |
| For Friend Group, route the Members and Settings bottom-tab actions through the existing action sheet primitive. Members opens `chatroomMembersBlock` as a sheet; Settings opens `OPEN_VERSE_SETTINGS`. | Build new bespoke screens for the Friend Group tabs. The bottom-tab bar is a navigation primitive, not a content owner. Reuse what exists. |

---

## § 11 · Out of scope

Do not touch. If you find yourself fixing one of these "while you're here", stop and raise it instead.

- Backend account schema. Patch path stays `PATCH /verses/settings` + media upload at `/verses/settings/profile-media`. No new endpoints.
- The `runtime.channelHubAccount` policy shape. Read it, render against it, do not extend it here.
- Anonymous-mode opaque identifiers. `anonymous_compact` is documented in §4 for completeness; not shipped in this pass.
- Favicon resolver for `workspace_compact` link pills. Hostname text only.
- DM affordances ("Send DM" buttons). Not until the messaging contract exists.
- Room/channel CRUD sheet semantics, access requests semantics, moderation queue semantics. §7 calls out their styling cleanup only.
- The hand-drawn HTML blueprints in this project's filesystem. They are reference artifacts. They are not the product.

---

**End of document — REC/CH-001**
