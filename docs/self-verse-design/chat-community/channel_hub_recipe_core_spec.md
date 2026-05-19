# `channel_hub` — Recipe Core Specification

**Branch:** `phase11ux/chat-community`
**Recipe:** `chat_community / channel_hub`
**Status:** v2 spec — reframed as a **core**, not a fixed design
**Author:** Claude Design
**Date:** 2026-05-10

---

## 0. What a Recipe Is

A recipe is **a core**, not a finished design.

Think of `channel_hub` as the kernel: it guarantees a small set of contracts every Verse built on it must honor, and it exposes a wide set of surfaces every Verse is free to repaint, re-lay-out, or re-skin. Two Verses on the same recipe should be recognizable as *the same kind of place* (rooms-with-channels chat), but should not look identical, and absolutely should not be limited to one navbar, one rail width, one font, or one accent.

If a recipe ever feels like "the only correct way to render this product," it has overreached.

---

## 1. The Two Layers

| Layer | What it owns | Who decides it |
|---|---|---|
| **Core** | Data shape, capabilities, behavioral contracts, product gates | The recipe. Locked. |
| **Surface** | Layout choice, region geometry, typography, accent, density, glyphs, motion, copy tone | The Verse. Open. |

When something is **CORE**, every Verse built on the recipe must honor it. When something is **SURFACE**, the recipe must *allow* it — i.e. expose it as a token, a slot, a variant, or a config knob.

The current implementation gets these two layers backward: it ships a single hardcoded shell (which is a surface choice masquerading as a core) and leaves real contracts (drawer wiring, composer-always-visible, member rail populating) unenforced.

---

## 2. Core Contracts (locked)

These are the things a Verse *cannot* override. They are what `channel_hub` *means*.

### 2.1 Data shape

- **Verse** has 1..N **Chatrooms**. A chatroom is a named container of channels.
- **Chatroom** has 1..N **Channels**. A channel is the smallest writable space.
- **Channel** has a `kind` ∈ {`text`, `announcements`, `media`, `rules`} and a `restriction` policy.
- **Channel** has its own message stream, scoped by `(verseId, chatroomId, channelId)`. Messages do **not** leak across channels or chatrooms.
- **Channel.restriction** at minimum supports: `read = {everyone | members | mod | owner}`, `write = {everyone | members | mod | owner}`, `posting_mode = {free | announcements | slow}`. Future modes are additive; none can break this floor.
- **Suggested channels** are first-class: the recipe emits a list of suggested channels per chatroom. The consumer chooses how to render them.
- **Membership / role** is per-Verse: `{owner, mod, member, guest}`. The recipe exposes the active user's role to every block.

### 2.2 Behavioral contracts

These must hold on every Verse, regardless of surface:

1. **Identity is always visible.** A Verse name + a way to invite + an owner-controls entry-point must be reachable on every viewport. The recipe does not mandate *where* (topbar / drawer / floating chip), but it must be reachable in ≤1 tap.
2. **Active channel is unambiguous.** The user must always know which channel they are reading and writing into. No interaction may leave that ambiguous.
3. **Composer is reachable whenever the channel is writable.** It does not have to be sticky — but a writable channel must never hide its composer behind a button-press-then-look-for-the-field.
4. **Restricted state is honest.** When a user cannot post, the recipe requires a *reason* (one sentence, plain language) and *at least one secondary action* (`request access` / `react ✶` / `jump to {readable channel}` / `read the rules`). A greyed-out field with no explanation is a contract violation.
5. **Empty channels offer a forward action.** Every empty channel renders both a one-line restatement of its purpose and a primary action. "Be the first to chat!" alone violates this.
6. **Owner posture is consistent.** Anywhere an owner can edit, members must not see ghosted-disabled controls. The recipe exposes role; consumers honor it.
7. **Members are first-class.** A way to see who is in the Verse and a way to invite more people must exist on every viewport. The recipe does not mandate a rail, a tab, a sheet, or a list — only that both surfaces are reachable.
8. **Mobile drawer is wired or absent.** If the surface chooses a drawer pattern, it must be subscribed to the live runtime (rooms + active channels). A drawer that renders "no items configured" is a contract violation, not a styling choice.
9. **No two competing top-level identity strips.** Whatever the Verse calls its identity row, there is exactly one. The product cannot ship with a global navbar *and* a recipe-level identity card stacked on top of each other.
10. **Independent scroll per region.** Whatever regions a surface defines, each owns its own scroll. The page does not scroll as a whole.
11. **Service-state visibility.** When `supportState.chat` is degraded, the consumer must show some indication. The recipe does not mandate which — a dot, a banner, a tinted composer border — only that the state is not silently swallowed.
12. **No data is shared across recipes by mistake.** Channel reads/writes scoped through `(verseId, chatroomId, channelId)` are the only allowed read/write path. The implementation's region-policy work here is correct and stays.

### 2.3 Product gates

The pass/fail gates from the gap report (one identity strip, composer reachable, drawer wired, owner-in-own-member-list, restricted = reason+action, empty = restatement+action, suggested channels surfaced, etc.) are **gates on the contracts**, not on a specific look. They survive into v2 unchanged.

If a Verse passes these gates, it can look very different from the predefined "Room Network" reference and still be a valid `channel_hub`.

---

## 3. Surface Freedoms (open)

These are the dimensions a Verse must be allowed to vary. The recipe's job is to *expose them as knobs*, not to pick a single answer.

### 3.1 Navigation model

The recipe must support **at least three** navigation models, switchable per Verse:

- **Rails** — vertical room rail + vertical channel rail + stage + member rail (the reference look).
- **Top tabs** — horizontal room tabs across the top; channels as a left sidebar; stage; members as a slide-over sheet.
- **Constellation** — a central canvas of rooms-as-nodes; tapping a room slides its channels in from the side.
- **Bottom tabs** — mobile-first: rooms as bottom tab bar, channels as a horizontal scroll above the stage.
- (Future) **Lobby** — a Verse-home page that lists rooms as cards, with channels expanding inline.

The recipe **does not pick one**. It exposes `navigationModel` as a Verse-level config, and ships at least two reference renderers. New navigation models are pluggable.

### 3.2 Region geometry

- Room rail width, channel rail width, member rail width, stage padding — all token-driven, not hardcoded.
- Whether a region is a rail, a tab, a drawer, a sheet, an overlay, or absent is a surface choice per viewport.
- A Verse may choose to **collapse** room and channel into a single combined navigator. A Verse may choose to **split** the channel rail into "real" and "suggested" as separate visual regions. A Verse may choose to **omit** the member rail entirely and surface members only via a sheet.

The recipe's job is to expose the *data* each region renders. The geometry is open.

### 3.3 Visual identity

- **Accent color.** The recipe consumes a single accent token from the Verse's theme. It does not specify what color that is. (The blockers from v1 about "not blurple" become a *predefined-Verse* concern, not a recipe concern. The recipe simply requires that the active-state, Invite, send-button, presence-active dot, and recipe pill all bind to the same token, so that a Verse that picks teal looks coherent in teal.)
- **Surface palette.** Layer 0 (page), Layer 1 (auxiliary regions), Layer 2 (primary regions) are token slots, not hex codes. Light surfaces are explicitly supported, not just dark.
- **Typography.** Display / body / mono are three token slots. A Verse may pick handwriting for display, slab for display, monospace-everywhere, whatever. The recipe requires that *the same role uses the same token* across surfaces, so that a Verse name set in handwriting in the topbar is also handwriting on the drawer header.
- **Density.** Compact / comfortable / cozy are three presets the recipe must ship. A Verse picks one.
- **Glyph style.** Letter-blocks, monograms, emoji, custom uploaded glyphs, or generated abstract marks are all valid choices for room glyphs. The recipe exposes a `roomGlyph` slot per chatroom; how that slot is rendered is a Verse decision.

### 3.4 Region behavior

- **Restricted composer surface** — the *contract* is reason+action. The *rendering* is open: a strip, a card, a inline banner inside the message list, a soft overlay. A Verse can paint this however it likes as long as the reason and action are present.
- **Empty channel state** — same: restatement+action is the contract; the visual treatment is open. A Verse can use illustration, a quote, a video loop, plain type.
- **Pinned / rules strip** — optional. A Verse can choose to surface pins inline in the message list, in a separate collapsible strip, in a sheet behind a pin icon, or in a per-channel "about" tab. The recipe just exposes `channel.pinnedMessages`.
- **Member rail behavior** — grouping by role, presence, alphabet, or none are all valid. The recipe exposes role + presence; the consumer groups.

### 3.5 Copy tone

The recipe ships *default* copy strings (`tell new members where to start…`, `say hi in #introductions`, `Owners post here. Reactions are open.`) but every string is overridable per Verse. A Verse with a wry voice will say `lurk if you like, or say hi`. A Verse with a formal voice will say `Please introduce yourself in #introductions.` Both are valid.

### 3.6 First-run owner flow

The recipe defines the *capability* (pre-furnished starter, owner-aware first-paint, persistable setup tasks). It does not define *which* tasks. The Topic Network starter ships with `pin a welcome / copy invite / post first message`; an Aesthetic-Club starter ships with `pick a vibe / pin a pinned look / invite the first three friends`. Both are first-run flows; only their content differs.

---

## 4. The Recipe API

What the recipe *exposes* (must), what it *recommends* (optional), and what it *forbids*.

### 4.1 Exposed (every consumer can read)

```
verseRuntimeContext = {
  verse:        { id, name, glyph, accentToken, themeTokens, supportState, setupComplete, navigationModel },
  chatrooms:    [ { id, name, slug, glyph, lockState, order, channelIds, suggestedChannelIds } ],
  channels:     [ { id, chatroomId, name, slug, kind, restriction, topic, pinnedMessages, lastReadAt, unreadCount } ],
  membership:   { currentUserId, currentUserRole, members: [ { id, name, role, presence } ], inviteUrl },
  starters:     { suggestedChannels: [ ... ], starterMessages: [ ... ], firstRunTasks: [ ... ] },
  intents:      { open(channelId), invite(), edit({...}), createChannel({...}), pinMessage({...}), requestAccess({...}), ... }
}
```

This is the contract surface. New consumer blocks (alternate navigation models, alternate restricted surfaces, alternate empty states) read from this and only this.

### 4.2 Recommended (the recipe ships defaults; Verses can replace)

- A **default navigation renderer** (rails for desktop, tabs for tablet, drawer for mobile).
- A **default chrome theme** (one of the predefined Verse skins).
- A **default first-run flow** (the three-task checklist).
- A **default starter** (the Topic Network).
- A **default empty-state set** for each channel kind.
- A **default restricted-state set** for each restriction policy.

Each of these is a block that subscribes to `verseRuntimeContext`. Each is replaceable per-Verse with a different block.

### 4.3 Forbidden

- A consumer must not bypass `verseRuntimeContext` to read messages, members, or rooms. (This is what the v1 region-policy work enforces.)
- A consumer must not violate any of the contracts in §2.2.
- A consumer must not assume one viewport. Mobile, tablet, desktop are all required.
- A consumer must not silently hide a region without a replacement. (The current v1 behavior of CSS-hiding the channel rail at 834px with no replacement is forbidden.)

---

## 5. What This Changes About v1

The v1 audit is still right that the current implementation is product-failed. But the *reason* changes.

It's not failing because it doesn't match a specific blueprint. It's failing because it violates the **core contracts**:

- Two topbars overlap → violates contract #9.
- Mobile drawer says "no items configured" → violates contract #8.
- Composer disappears at tablet width → violates contract #3.
- Member rail empty of owner → violates contract #7.
- Restricted composer is a grey footer → violates contract #4.
- Empty channel reads "Be the first to chat!" alone → violates contract #5.
- Suggested channels emitted but not rendered → violates the §4.1 API contract (data exposed must be consumable).
- Channel rail hidden at 834px with no replacement → violates the "no silent region removal" rule.

The fix is *not* "make it look like the blueprint." The fix is **honor the contracts**, then *pick a default surface* that's good enough to ship one predefined Verse on, while leaving every surface knob open for the next Verse.

That is what `channel_hub` should be: a core that holds, with skins on top.

---

## 6. Recommended Default Skin

The recipe must ship *some* default rendering so the first predefined Verse has a look. This is the **recommended default**, not the recipe.

- One identity row, 56px, with Verse name in display type + Invite as the primary affordance.
- Two-surface composition (rails one shade lower than stage), 1px hairlines between, no rounded outer card.
- A coherent accent that is *not* the same accent used by other predefined Verses (this is a predefined-Verse coordination problem, not a recipe problem).
- Rails on desktop, right-column tabs on tablet (channels / members), drawer + tabbed stage on mobile.
- The first-run checklist, suggested channels, empty-state variants, restricted-state strips described in the v1 gap report.

A Verse that wants to look nothing like this — top tabs, light surface, slab display type, member rail as a sheet — is fully supported by the recipe. It just doesn't get the default rendering for free.

---

## 7. Acceptance Criteria for v2 of the Recipe

The recipe is accepted as a core when:

1. `verseRuntimeContext` exposes everything in §4.1 and consumers cannot bypass it.
2. Two or more *visually distinct* reference Verses can be built on it without changing the recipe code — only the theme tokens, the chosen navigation renderer, and the chosen starter. (This is the "look different from each other" test the user asked for.)
3. All twelve contracts in §2.2 are enforceable in CI (selector + computed-style + behavioral assertions).
4. The default skin from §6 ships and passes the v1 gap report's Pass/Fail Gates.
5. A Verse can opt *out* of the default skin block-by-block (custom navigation, custom restricted surface, custom empty state, custom member rail) without forking the recipe.
6. Mobile, tablet, desktop all render — never with a region silently removed.
7. The recipe's documentation explicitly calls out what is **core**, what is **surface**, and what is **recommended default**. (This document is that documentation.)

---

## 8. Practical Implications for Codex / Claude Code

For the next implementation pass:

- The Priority-0 list in the v1 gap report still stands — but its items should be implemented as **honor-the-contract** fixes, not as "match-the-blueprint-pixel" fixes.
- Hardcoded colors, fonts, widths, and rail geometries should move to **theme tokens** + **renderer choices** consumed from `verseRuntimeContext.verse.themeTokens` / `.navigationModel`.
- The default skin (the rails-on-desktop look) is one block among many. It should live behind a `NavigationRenderer = "rails" | "tabs" | "constellation" | "bottom-tabs"` switch, even if only `"rails"` ships first — the switch creates the slot.
- The starter (Topic Network) is one starter among many. It should live behind a `starterId` field, and the consumer should not assume Topic Network's specific rooms.
- The first-run flow tasks should be a `firstRunTasks: [...]` array on the starter, not a hardcoded list in the UI.
- Every visual primitive that is currently a CSS literal (accent color, font family, rail width, row height, glyph treatment) should become a token bound to `themeTokens`.

Two Verses on the same recipe, different themes and a different navigation renderer, must look like different products that happen to share a chat model. That is the definition of a good core.

---

## 9. Relationship to the v1 Gap Report

The v1 gap report (`channel_hub_claude_design_gap_report.md`) remains correct about *what is broken*. Read it for the punch list.

This document (`channel_hub_recipe_core_spec.md`) supersedes it on *why* and on *what "done" means*. Where the v1 report reads as "ship this specific blueprint," read it instead as "honor these contracts, then ship one good default."

Both documents are intended for Codex + Claude Code consumption in the next implementation pass.
