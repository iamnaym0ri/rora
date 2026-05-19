# Channel Hub — Claude Design Gap Report

**Branch:** `phase11ux/chat-community`
**Recipe:** `chat_community / channel_hub`
**Author:** Claude Design
**Date:** 2026-05-10
**Status of implementation under review:** STRUCTURAL PASS / PRODUCT FAIL
**Companion document:** `channel_hub_recipe_core_spec.md` — read it first; it defines what is *core* vs *surface*.

---

## 0. Frame

A recipe is a **core**, not a fixed design. Two Verses built on `channel_hub` must be allowed to look very different from each other — different navbars, different rail/tab/drawer choices, different chatroom layouts, different region sizes, different chrome — while still being recognizable as the same kind of place.

This report is not asking the implementation to match one blueprint. It is asking the implementation to **honor the recipe's core contracts** (defined in the companion core spec, §2) and to ship **one good default skin** on top — knowing that the next Verse on the same recipe will choose differently.

Where this report previously read as "build this layout," read it now as: *this default skin satisfies the contracts; you may render a different default if it satisfies them equally well; you must not ship a default that violates them.*

---

## 1. Executive Verdict

**STRUCTURAL PASS / PRODUCT FAIL.**

The implementation has standing structure — region policy, channel table, channel-scoped message read/write, scoped CSS, a four-column desktop skeleton — but it is **not honoring the recipe's core contracts**, **not product-grade**, **not visually acceptable**, and **not ready** to move to the next recipe.

In one sentence: **the current build violates eight of the twelve core contracts in the recipe spec, and the default skin sitting on top reads like an empty Discord shell with a debug header taped on**. The screenshots make that conclusion unavoidable. The audit report is correct. The user's manual review is correct. Automation is wrong — it passed selectors but never measured the contracts.

The recipe must go back through one more **recursive implementation pass**, scoped to the Priority-0 list in §12, before it can be called complete.

This is not a polish gap. The header, the empty states, the member rail, the mobile drawer, and the tablet adaptation are *contract violations*, not unrefined surface choices.

---

## 2. Default Skin Recap (one of many possible skins)

The v1 blueprint defined *one* default rendering of `channel_hub` — a Rora-native social space where conversation is the world. This section recaps that default. It is **not** "the way the recipe must look." It is the look the predefined reference Verse ships with, while the recipe itself remains open to alternative skins (top-tabs, constellation, bottom-tabs, lobby, etc. — see core spec §3.1).

**Intended product feeling.** Walk-in. Lights on. Someone already pinned a welcome. The owner feels: *I built a real community space in minutes.* The member feels, within ten seconds: *I know where I am, where to read, where to type, and where to say hi.*

**Intended layout (desktop, 1440×900).** Four columns inside a single sticky shell:

| Region | Width | Role |
|---|---|---|
| Verse identity strip | full × 54px | Verse glyph + name + global search + Invite + Owner ▾ + presence dot |
| Room rail | 64px | One glyph per chatroom · active glow · iron-red lock · dashed "+" at foot |
| Channel rail | 240–280px | Active room name + edit · real channels · **Suggested** cluster · "+ new channel" pinned at foot |
| Active stage | flex | Sticky channel header · pinned/rules strip · independent-scroll messages · sticky composer |
| Member rail | 260–300px | Grouped by role · presence dots · invite affordance at foot |

No page scroll. Each region owns its own scroll. The composer is *never* hidden behind a button.

**Intended tablet (834×1112).** Room rail stays at 64px. Center stays primary. Channel column and member rail merge into a **220px right column with two tabs** (`channels` / `members`). Header sticky. Composer sticky. Touch targets ≥44px.

**Intended mobile (390×844).** Active channel is the first screen. Top row: `≡ drawer · channel name · ⋯ · members count badge`. Tab strip under it: `chat · pinned · members · about`. **Side drawer at ~75% width** with horizontal room glyph strip *over* a vertical channel list. Composer docked above the keyboard, send always visible.

**Intended default state.** Pre-furnished. Topic Network starter at minimum: 3 chatrooms (Welcome / Community / Media) with 7 channels including a pinned welcome, an announcements channel, a rules channel, and a "Suggested" cluster of dashed-outline ghost channels under each room.

**Intended Rora-native identity.** Premium dark surface. One current-color accent (electric yellow in the spec, but the actual accent is a Rora-token decision — *not Discord blurple*). Iron-red for locks. Verse glyph in the strip with a tiny recipe-colored edge ring. `SVC ●` support badge in the room-rail foot. Recipe identity pill visible until owner setup is finished. Two stacked surfaces with hairlines between them — *not* card-on-card with rounded outer borders.

---

## 3. Current Implementation Reality

What the screenshots actually show, against the blueprint above.

**Working.**

- A four-region grid renders on desktop with a room rail, channel list, stage, member rail, and sticky composer.
- Channels are real rows (`start-here`, `announcements`, `rules`) with selection and active state.
- Channel switching changes the active stage header. The active channel is highlighted in the list.
- Composer is visible at the bottom of free-channels.
- Recipe-scoped CSS (`[data-region-policy="four_region_chat"]`) appears to be reducing predefined-Verse leakage.

**Broken or visibly wrong.**

- **Two stacked headers.** The desktop screenshot shows the global Rora topbar (with `Menu · Phase 11 Channel Hub QA · Search · Rooms · avatar`) sitting *on top of* a second, partially-blank "Phase 11 Channel Hub QA" panel rendered in purple monospace inside a dark glass card. They overlap. The "Search members" field and the "Rooms" pill are clipped by the avatar. The whole identity strip reads as a debug artifact.
- **No real header for the channel hub itself.** There is no Verse strip as designed. The owner controls, Invite primary, recipe pill, and support badge from the blueprint are absent.
- **Stage is empty.** "Be the first to chat!" centered in dead space. No pinned-strip, no welcome message, no member onboarding sparks, no role-aware variant.
- **Member rail is a placeholder.** "Members / #Welcome / No one active right now." No groups. No owner crown. No invite tile. The owner is logged in and not even rendered as Here.
- **Announcement channel is unstyled as a restriction.** A grey footer reads "Announcements only." There is no reason copy, no react-instead affordance, no jump-to-#general fallback, no role-aware variant. It is a plain disabled composer.
- **Room rail is letter-blocks.** W / C / D glyphs as filled black tiles. No active glow that reads from across the screen, no lock state, no tooltip evidence, no "+ new chatroom" dashed slot, no `SVC ●` foot, no recipe identity color ring.
- **Channel rail is anemic.** No active-room name with an edit affordance, no "Suggested" cluster (these are emitted by the compiler — they just aren't rendered), no "+ new channel" pinned foot, no restriction badges beyond a small dot.
- **Tablet stacks instead of tabs.** At 834px both the global topbar and the channel-hub identity block render *as separate cards floating above the chat shell*. The required `channels / members` tabbed right column does not exist; channels are still in a left column and members are still in a separate right column, both squeezed.
- **Mobile drawer is empty.** The drawer literally renders the string "No drawer items configured." This is the most damaging single artifact in the audit — it tells the user the entire mobile navigation system is wired to a placeholder.
- **Visual language is purple-blurple on near-black with a script "Caveat-like" header font** that fights the monospace identity caption. It reads as a Discord clone painted with two unrelated typefaces.

**Honestly absent.**

- Owner first-run flow (the four-step blueprint in §07).
- Suggested-channel consumer block.
- Invite affordance anywhere in the product surface.
- Unread/read markers as anything beyond dots.
- Support-state visibility.
- A populated default state. The Topic Network starter is mostly empty even right after mint.

---

## 4. Why It Feels Wrong

Reading the screenshots and the audit together, six specific reasons the user is reacting negatively:

**1. Two competing headers.** The Rora global navbar and a Channel-Hub-only identity panel are both painted full-width at the top of the page, overlapping. The eye does not know which row is "the Verse." Identity is the first thing a product shows; it is broken here.

**2. The header copy is wrong.** "Phase 11 Channel Hub QA" is *the Verse name slot* but it reads like a debug build label because (a) it is set in a purple monospace, (b) it is the only piece of color in an otherwise grey shell, and (c) it is repeated in the second header. A real Verse name would be set in display type, not 14px purple monospace.

**3. The accent color is wrong.** The blueprint asked for an electric Rora accent; the implementation chose Discord's blurple-purple. That single decision pushes the whole product into the "knockoff" perceptual bucket, no matter how clean the layout becomes.

**4. The stage is dead.** Every region around it is empty — member rail, suggested cluster, pinned strip, recipe pill. The center reads "Be the first to chat!" in a sea of black. That is the opposite of *pre-furnished*. The recipe ships a Topic Network starter; none of it is being rendered as visible product content.

**5. Mobile and tablet were not designed, they were hidden.** CSS hides the channel rail and member rail at tablet/mobile widths. There is no replacement. The drawer is wired to no data source. This is not "responsive design"; it is "desktop with regions removed."

**6. Automation passed because it never measured product.** The visual tests asserted that selectors exist and that a single `channel_id` fetch was issued. They did not assert: composer visible on mobile, no two-headers overlap, member rail populated, drawer has at least one room and one channel, populated starter messages exist, accent token equals Rora accent. So Codex believed itself.

---

## 5. Contract & Default-Skin Fidelity Matrix

Each row is tagged **[CORE]** (a core contract from the recipe spec — Verse cannot override; must be fixed regardless of skin choice) or **[SKIN]** (a property of the recommended default skin — must be fixed for the predefined Verse, but a different Verse may resolve it differently).

| Area | Intended design | Current result | Gap | Severity |
|---|---|---|---|---|
| **[CORE]** Active channel unambiguous (contract #2) | Active channel name in stage header + highlighted in nav | Header is name only; nav highlight exists | Mostly present, but mobile/tablet fail | HIGH |
| **[CORE]** Identity reachable in ≤1 tap (contract #1) | One identity surface with Verse name + Invite + Owner controls | Two stacked headers, overlapping; no Invite; no Owner controls | Contract broken | **BLOCKER** |
| **[CORE]** No two competing identity strips (contract #9) | Exactly one top-level identity row | Global navbar + recipe identity card stacked and overlapping | Contract broken | **BLOCKER** |
| **[CORE]** Composer reachable when writable (contract #3) | Composer present at all viewports for writable channels | Composer disappears at tablet; mobile drawer never opens it | Contract broken | **BLOCKER** |
| **[CORE]** Restricted state is honest (contract #4) | Reason + ≥1 secondary action | Grey "Announcements only" footer with no reason and no action | Contract broken | **BLOCKER** |
| **[CORE]** Empty channels offer a forward action (contract #5) | Topic-restated + primary action | "Be the first to chat!" alone, reused everywhere | Contract broken | **BLOCKER** |
| **[CORE]** Members are first-class (contract #7) | Member list + Invite reachable at every viewport | Member rail says "No one active right now" with owner logged in; no Invite tile anywhere | Contract broken | **BLOCKER** |
| **[CORE]** Mobile drawer wired or absent (contract #8) | Drawer subscribes to live runtime | "No drawer items configured." | Contract broken | **BLOCKER** |
| **[CORE]** No silent region removal | If a region is hidden, its data is reachable elsewhere | Channel rail CSS-hidden at 834px with no replacement | Contract broken | **BLOCKER** |
| **[CORE]** Suggested channels surfaced (API contract §4.1) | Suggestions consumed and rendered somewhere | Emitted by compiler, never rendered | Contract broken | HIGH |
| **[CORE]** Owner posture consistent (contract #6) | Owner-only controls render for owners, hidden for members | Owner controls largely absent on both sides | Contract broken | HIGH |
| **[CORE]** Service-state visibility (contract #11) | Some indication when `supportState.chat` is degraded | Field carried, never rendered | Contract broken | HIGH |
| **[CORE]** Pre-furnished starter | Starter data exposed via `verseRuntimeContext.starters` | Compiler emits, consumer largely ignores | Contract broken | HIGH |
| **[SKIN]** Default desktop layout (rails) | 4-region rails composition per §6.1 | Layout exists; chrome wrong | Default skin fails — must fix for the predefined Verse | HIGH |
| **[SKIN]** Default tablet adaptation (right-column tabs) | Channels / members tabs in one right column | Tablet not designed; rails just hidden | Default skin fails | **BLOCKER** |
| **[SKIN]** Default mobile (drawer + tabbed stage) | Side drawer + chat/pinned/members/about tabs | Drawer empty; no tab strip | Default skin fails | **BLOCKER** |
| **[SKIN]** Default accent (not blurple, not predefined-Aesthetic accent) | A Rora-token accent distinct from other predefined Verses | Discord blurple | Default skin fails | **BLOCKER** |
| **[SKIN]** Default typography (display / body / mono token roles) | Display token for names; handwriting reserved for wireframes | Handwriting-as-display for headers + purple monospace as Verse name | Default skin fails | HIGH |
| **[SKIN]** Default surface composition (two surfaces + hairlines, no outer card) | Page owns the viewport | Rounded outer card around the whole hub | Default skin fails | HIGH |
| **[SKIN]** Default empty-state copy & action set (per §8.6) | Topic-restated + primary action, per kind | One generic string | Default skin fails | HIGH |
| **[SKIN]** Default restricted-state strip | Reason + secondary action in the recommended visual treatment | Grey footer | Default skin fails | HIGH |
| **[SKIN]** Default owner-setup checklist | 3-task strip in stage on first paint | None | Default skin fails | HIGH |
| **[SKIN]** Default Suggested-channels rendering (dashed rows) | Below real channels, owner-tap crystallizes | None | Default skin fails | HIGH |
| **[SKIN]** Default member-rail grouping & invite tile | OWNERS / MODS / ONLINE / OFFLINE + Invite tile at foot | Placeholder | Default skin fails | HIGH |
| **[SKIN]** Default Verse-identity treatment (glyph + recipe pill + SVC dot) | Per §6.1 | None | Default skin fails | HIGH |

Thirteen core-contract violations, twelve default-skin failures. The recipe is not close to acceptance — but most of the work is in the **[SKIN]** rows, which means a Verse choosing a different skin is allowed to render these differently as long as the **[CORE]** rows are all green.

---

## 6. Default-Skin Patch Blueprint

This section is written for Codex / UI / CSS to consume directly. Every item is an action, not a feeling.

**Scope note.** Everything in this section is the **recommended default skin** — what the *first* predefined Verse on `channel_hub` should render. It is not what every Verse on the recipe must render. The recipe's job is to make each of the choices below *swappable* — different navigation model, different chrome theme, different glyph treatment, different empty-state set — without forking the recipe. See core spec §3 for the surface freedoms a Verse must be able to exercise.

### 6.1 Desktop patch

**Topbar / Verse identity strip.**

- Collapse the two stacked headers into **one** 56px sticky strip pinned at the top of the Verse shell.
- Remove the second "Phase 11 Channel Hub QA" panel entirely.
- Layout, left → right: `[Verse glyph 28px][Verse name display-type][recipe pill · "Room Network"][stretch][⌕ search 320px max-width][Invite button — accent fill][Owner ▾][presence dot]`
- The Verse glyph is a 28px rounded square with a 2px inset edge-ring in the recipe accent.
- The Verse name uses the **display** type token (not the script "Caveat-like" font being used now, not 14px purple monospace). Size: 18px, weight 600.
- The recipe pill is 11px uppercase mono inside a 1px hairline rounded-pill, dim grey. It appears only until the owner finishes setup (`setupComplete === false`), then hides.
- Invite is a primary button using the recipe accent. It is *always* the first colored thing on the strip.
- Owner ▾ is owner-only. For members, replace with their own avatar dropdown.
- The strip has a 1px hairline bottom, no shadow, no rounded outer corners.

**Room rail (col 1, 64px).**

- Vertical stack of room glyph tiles, each 44px square with a 2px gap between.
- Glyph is the first letter of the room name, in display type, 18px.
- Active state: filled with the recipe accent at 12% alpha + 2px solid accent border + 1px outset shadow. *Not* a filled black square as today.
- Locked rooms: 1.5px iron-red border, iron-red glyph color, tiny ▣ in the bottom-right corner.
- Hover: tooltip card 8px right of the glyph showing `{Room name} · {channel count} · {last activity}`.
- Foot of rail (before SVC dot): dashed-outline 44px square `+`, owner-only.
- Very foot of rail: 8px `SVC ●` dot. Green/amber/red driven by `supportState`. Members see only the dot; owners see a tooltip on hover.

**Channel rail (col 2, 264px).**

- Top: 12px padding, then **active-room title in display type 22px** + a small pencil "edit" affordance on the right (owner-only).
- Then a 10px monospace label `CHANNELS`.
- Channel rows: 32px tall, 8px horizontal padding, prefix glyph (`#` for text, `⌁` for announcements, `▣` for locked, `◇` for media-only), name, then a right-aligned restriction pill *with words* (`owner-only`, `read-only`, `images & links only`) — **not** a tiny coloured dot.
- Active row: inverted (ink background, accent-colored prefix). 4px accent strip on left edge.
- Then a 10px monospace label `SUGGESTED` (only if `suggestedChannels.length > 0`).
- Suggested rows: same 32px height, dashed 1px border, ghost-text prefix `+`, plain text name. Owner-tap → crystallize.
- Foot of rail: 36px `+ new channel` row, dashed outline, owner-only.

**Active stage (col 3, flex).**

- Sticky header: 56px. `[kind-glyph][name 22px display][1px hairline][topic — single line, truncates][stretch][restriction pill, plain-language][⋯ menu]`
- Pinned strip (collapsible, below header): up to 3 rows of pinned messages or rules. Default collapsed if empty.
- Message list: independent vertical scroll, 24px horizontal padding, 16px vertical between messages, same-author 5-min collapse rule.
- Empty stage variants: see §8.4. Never "Be the first to chat!" alone.
- Sticky composer: 64px, full width minus rails. `[+ attach 40px][field flex, 12px radius, 14px font][send 40px square in accent]`. Composer field grows to 4 lines max, then spills into expanded surface.

**Member rail (col 4, 280px).**

- Top: `here · N` in display type 22px + ⌕ icon.
- Sections, top to bottom: `OWNERS · {count}`, `MODS · {count}`, `ONLINE · {count}`, `OFFLINE · {count}`. Empty sections collapse.
- Member rows: 32px, dot (8px, accent if online ≤60s ago, grey otherwise) + 22px avatar + name + role chip if owner/mod.
- Foot of rail: 64px Invite tile (link · QR · share-to-DM). Always present, even when populated.

**Visual hierarchy.**

- Two stacked surfaces. **Rail surface** is one shade lower (e.g. `--rora-rail-bg`); **stage surface** is one shade higher (e.g. `--rora-stage-bg`). 1px hairlines between, no card-on-card rounded outer borders.
- The current "card with rounded outer borders" treatment around the channel hub block must be removed; the recipe owns the whole viewport.
- No box-shadows on the inner regions. Use shadow only on the topbar bottom-edge if/when content scrolls under.

**Spacing / density.**

- Vertical rhythm: 8 / 12 / 16 / 24. Channel row 32px. Header 56px. Composer 64px.
- Horizontal rhythm: rails 12px padding, stage 24px.
- Touch targets: 32px desktop, 44px tablet/mobile.

**Color / token correction.**

- Replace `--accent: blurple` with the Rora recipe accent token (`--rora-accent-electric` proposed). Concrete suggestion: a saturated current-color that is *not* Discord purple — e.g. an electric amber/yellow (`#F4CF3A`), a Rora teal (`#3DD1B3`), or a Rora red-orange (`#FF6A4D`). **The actual hex is for the Rora token system to decide** — what matters is the rule: not blurple, and not the same color used by predefined Aesthetic.
- Iron-red restriction token: `#A83838` (warn-soft `#C95B5B` for hover).
- Surface tokens: graphite-dark base, paper-dark rails, ink-dark text on stage.
- The script display font currently being used for headers is wrong; replace with Rora's existing display token (whatever the predefined Verses use). Mono is reserved for system labels only (`WELCOME`, `CHANNELS`, `SUGGESTED`, recipe pill).

### 6.2 Tablet patch

- Keep the room rail at 64px.
- **Merge channel column + member rail into a 240px right column** containing two tabs at the top: `channels` / `members`. Tabs are sticky inside the right column.
- The stage takes the entire remaining width.
- Topbar collapses search to a ⌕ icon at 1024–1280px, but Invite + Owner ▾ stay.
- Sticky header and sticky composer remain.
- Required regression: **no horizontal overflow** at any width 760–1023px.
- Touch targets ≥44px from 1024px down.
- **Must not collapse:** Verse name, active channel name, composer + send, members count, the room rail.

### 6.3 Mobile patch

- **First screen** = active channel. Default landing is `#announcements` if populated, else `#start-here`.
- **Top row 48px:** `[≡ drawer][channel name 18px][⋯][members count badge]`. Verse name is on the drawer header, not the top row.
- **Tab strip 36px** under the top row: `chat · pinned · members · about`. Underline indicator in accent. Sticky inside the stage scroll.
- **Side drawer 75% width**:
  - Drawer header: Verse glyph + Verse name + `×` close.
  - Horizontal room glyph strip (scroll-x) under the header, ~56px tall.
  - Vertical channel list of the active room.
  - Foot: `+ new channel` for owners.
  - **This is the artifact that currently renders "No drawer items configured" — it must be wired to `chatroomList` + `channelsForActiveChatroom` from `verseRuntimeContext`.**
- **Composer** docked above the keyboard at 56px. `[+ 36px][field flex][send 36px accent]`. Send is *always* visible — never off-screen when keyboard opens.
- **Room/channel switching:** drawer is the only path. No bottom tabs for rooms (that's the constellation model from blueprint Option D, which we did not ship).
- **Member/context access:** the `members` tab inside the stage scroll. No floating member overlay.
- **First-run owner state:** a sheet that slides up over the stage on first open of a brand-new Verse. Contents = the 4-step setup flow from blueprint §07.
- **Restricted state on mobile:** composer is replaced by a 56px strip with `[icon][reason text][secondary action]`. Send is hidden.

---

## 7. Rora-Native Style Direction (default skin)

**Scope note.** This is the visual direction for the *predefined* Verse that ships first. A different Verse on the same recipe may pick a completely different palette, type system, density, and motion language. The recipe must expose every token below as theme-token so swapping is a per-Verse decision, not a code change.

Concrete tokens, not vibes.

**Color philosophy.**
- Premium dark, two surfaces (rail / stage). One bright current-color accent. One iron-red restriction. Everything else is neutral graphite.
- The accent is used: Invite button, active channel-row left strip, active room-rail tile border, recipe pill ring, send button, presence-active dot. Nothing else.
- Restriction red is used: locked room ring, restricted channel pill, restricted-composer strip border, locked tooltip text. Nothing else.

**Accent usage discipline.**
- Maximum 4 accent surfaces visible on screen at once. If five would be needed, drop the least important.
- Accent is **never** used for body text, plain channel rows, normal hover states, or borders other than active-state.

**Border treatment.**
- 1px hairlines between regions; no double-borders.
- No rounded outer container around the whole Channel Hub — it owns the viewport.
- Card-on-card is banned. The current "rounded glass card holding everything" must go.
- Rows: 8px radius. Buttons: 8px radius. Glyph tiles: 10px radius. Pills: full-round.

**Surface hierarchy.**
- Layer 0 — page background `--rora-bg-base` (deepest).
- Layer 1 — rails (`--rora-rail-bg`).
- Layer 2 — stage (`--rora-stage-bg`), one step lighter than rails.
- Layer 3 — sticky chrome (topbar, composer), same as Layer 2 with a 1px hairline bottom/top.
- No layer 4. No glass blur. No mesh gradients. No drop shadows on inner regions.

**Typography direction.**
- Display token for names (Verse name, room title in channel rail, channel name in header, "Here · N"). 18–22px, weight 600.
- Body token for messages and composer (14–15px, weight 400/500).
- Mono token for system labels (`CHANNELS`, `SUGGESTED`, recipe pill, `SVC ●`). 10–11px, uppercase, letter-spacing +0.12em.
- The current "Caveat-like" handwritten font for `#start-here`, `#announcements`, `Members`, etc. **must be replaced** with the display token. Handwriting was the blueprint's *wireframe* aesthetic — it was never the product type direction. This is the single biggest typography misread.

**Density.**
- Dense rails (32px rows), comfortable stage (16px vertical between messages), compact topbar (56px).
- Mobile: bump rails to 44px, keep stage cozy.

**Hover / active states.**
- Hover: row background lifts to Layer 2 with 8% accent tint.
- Active: full inverted (ink fill, accent prefix or accent left-strip).
- Focus: 2px accent ring inset, 2px offset.
- Press: 60ms tactile dip (translateY 1px). Respects `prefers-reduced-motion`.

**Disabled / restricted states.**
- Disabled: 50% alpha + `cursor: not-allowed`. Never grey-on-grey ghosts that look broken.
- Restricted composer: replace with 56px strip in iron-red border + iron-red icon + plain-language reason + secondary action button. Never a grey "Announcements only" footer.

**Announcement styling.**
- Channel-row prefix `⌁` in mono.
- Header restriction pill: `owner-posts · members react`.
- Composer (member view): "Announcements channel — only owners post here." + `react ✶` button + `jump to #general` link.
- Composer (owner view): same as a normal composer, but the send button glows accent (this is the *one* exception to the "no extra accents" rule).
- Owner messages in announcement channels get a faint accent left-strip.

**Owner-only styling.**
- Owner controls (Invite, Owner ▾, "+ new chatroom", "+ new channel", channel ⋯, room edit) appear inline only when `currentUserRole === "owner"`. They never appear as ghosted-disabled buttons for members.
- Owner crown: 10px mono `OWN` chip with a hairline outline, no fill, in member rail. No medieval crown emoji.

**How to avoid looking like Discord.**
1. The accent must not be blurple. Pick anything else from the Rora token palette.
2. Channel rows have plain-language restriction pills, not just a `#` prefix. Discord uses only `#`; we describe the channel.
3. Suggested-channel ghost rows. Discord has no equivalent. This is a Rora-only affordance.
4. Recipe identity pill in the topbar until setup is finished. Discord has no recipe concept.
5. The Verse strip carries Invite as a *primary* button. Discord buries it.
6. The empty channel state offers a one-line topic restated + a "start the channel" composer focus button — not "Be the first to chat!"
7. Restricted composer carries a plain-language reason and a secondary action. Discord uses an unstyled greyed-out field.
8. Owner setup flow is a real four-step product. Discord does not have one.
9. Member rail groups by role and *always* has an Invite tile at the foot. Discord member sidebar has no invite.
10. Two-surface hairline composition, not card-on-card-on-shadow.

---

## 8. Product / UX Patch Blueprint (default skin)

For Codex + Claude Code to consume together.

**Scope note.** The *capabilities* below are core (every Verse on the recipe gets first-run flow, sparks, suggested channels, restriction surfaces, empty-state forward actions, owner controls). The *specific copy, glyphs, and visual treatments* are the default skin — a Verse may replace them by binding a different block to the same runtime context.

### 8.1 First owner visit

- Land on `#start-here` of the Topic Network starter (or whichever starter was chosen).
- An `OwnerSetupBlock` appears as a 96px-tall checklist strip pinned **above** the message list (inside the stage, not a modal). Three checkboxes: `pin a welcome · copy invite · post first message`.
- Composer is pre-focused with a draft placeholder: `tell new members where to start…`
- Topbar Invite button has a 1px accent dot indicator (drawing the eye) until the checklist is done.
- When 3/3 done, the checklist auto-dismisses with a 200ms fade and a one-time toast: `welcome to your Verse. you can edit anything from Owner ▾.`
- The recipe pill (`Room Network`) in the topbar hides at the same moment.

### 8.2 First member visit

- Land on `#announcements` if it has any messages, else `#start-here`, else `#general`.
- If `currentUserId` has never posted in the Verse, surface a one-time call to action in the message-list empty/end-of-feed area: `say hi in #introductions` with a button.
- In `#introductions`, the composer is prefilled with a soft prompt: `tell us your name and one thing you're into…`
- Above the composer, three "spark" chips: `where you're from · why you joined · a song`. Tap a chip and it inserts the prompt into the field.
- Once the member has posted once, sparks disappear permanently.

### 8.3 Suggested channels

- Render below the real channels in the channel rail, under a `SUGGESTED` mono label.
- Each row: dashed 1px border, ghost prefix `+`, plain channel name.
- Owner-tap → `POST /verses/:id/chatrooms/:roomId/channels` with the suggested template, then the row crystallizes (dashed → solid, border-fade 200ms).
- A small `×` on hover, owner-only, dismisses the suggestion for this Verse only (persisted server-side).
- Members see suggested channels only if they are open-membership; tap → join.

### 8.4 Channel restrictions, explained

For every restricted channel, three surfaces are touched:

1. **Channel-rail row** — restriction pill in plain language: `owner-only`, `read-only`, `members only`, `images & links only`, `slow 15s`, `18+`.
2. **Channel-header pill** — same plain-language text, right-aligned, with the matching glyph.
3. **Composer behaviour** — replaced by a 56px strip that carries: the matching glyph (iron-red for lock-type, neutral for shape-type), one-sentence reason, and exactly one secondary action (`request access` / `read the rules` / `jump to #general` / `react ✶`).

Never use a grey "X only" footer. That is the current failure mode.

### 8.5 Owner controls — where they surface

- **Topbar.** `Invite` primary + `Owner ▾` (dropdown: edit Verse name, manage rooms, manage roles (deferred), invite settings, archive).
- **Per-room.** Pencil edit affordance in the channel-rail's room-title row. Opens a sheet: name · glyph · accent ring color · default restriction · starter channels.
- **Per-channel.** ⋯ in channel header. Opens a sheet: rename · topic & rules · restrictions · pin message · delete.
- **Per-member.** ⋯ on each member row in the member rail (owners + mods only). Sheet: mute · kick · ban · make mod.
- **Per-message.** ⋯ on hover. Sheet: pin · delete · report.

Members never see owner ⋯ menus, not even ghosted.

### 8.6 Empty channels — guide action

Variants, by channel kind:

| Kind | Empty copy | Primary | Secondary |
|---|---|---|---|
| `text` | "Be the first." | `start the channel` (focuses composer) | — |
| `announcements` (owner) | "Post the first announcement." | `start writing` (focuses composer) | — |
| `announcements` (member) | "Owners post here. Reactions are open." | `react ✶` | `jump to #general` |
| `rules` | "Set the tone. Pin a rules post." | `write rules` (owner) | — |
| `media` | "Drop the first image or link." | `attach` | — |
| `restricted-no-access` | "Members only." | `request access` | `read the rules` |
| `support-degraded` | "Service is catching up." | `retry` | `see status` |

All empty states are inside the stage. Never collapse the stage to a centered string.

### 8.7 Member rail — feel useful

- Even with zero active members, the rail renders:
  - The owner's own row in `OWNERS · 1`.
  - The Invite tile at the foot.
  - A muted `nobody else here yet — invite someone.` line under the Invite tile.
- When the member count > 25, surface a 24px search field above the role groups.
- Click any row → open profile overlay (existing `OPEN_USER_OVERLAY` intent).

### 8.8 Invite / setup appearance

- Invite is **always** the first colored button on the topbar.
- The Invite sheet: `[copy link · QR · share to Rora DM]` + `expires in {7d / 30d / never}` (owner toggle) + `max uses {1 / 10 / unlimited}` (owner toggle).
- On first paint of a brand-new Verse, the Invite button has a 1px accent dot indicator until used.
- Owner setup flow is a sheet, not a modal — it can be dismissed and re-opened from Owner ▾.

---

## 9. Logic / System Gaps

What Codex/CSS **cannot** fix. Claude Code must return.

1. **Mobile drawer state.** The drawer renders "No drawer items configured" because the drawer system has no Channel Hub consumer wired. This is not a CSS bug. The `useDrawer` (or equivalent) registration for `four_region_chat` needs to subscribe to `chatroomList` + `channelsForActiveChatroom` from `verseRuntimeContext` and emit a configured drawer.
2. **Tablet tabs state.** Same as above for the tablet right-column tab system. The tab state (`channels` vs `members`) needs to be a real piece of regional state, route-restorable, with sticky-inside-column behavior. CSS alone cannot deliver the contract.
3. **Owner setup checklist state.** The 3-task checklist needs persistence — either client-side `verse_owner_state.setup_complete` or a real `POST /verses/:id/setupTasks/:task/done` endpoint. Without persistence, the checklist resurrects on every reload.
4. **Real owner channel CRUD.** `POST/PATCH/DELETE /verses/:id/chatrooms/:roomId/channels` plus a per-channel restriction sheet. The model helpers exist; the API+UI surface does not. Without this, "+ new channel" cannot ship.
5. **Suggested channels consumer.** The compiler emits suggestions; nothing reads them. A `useSuggestedChannels(roomId)` selector + an accept-action that mutates real channels is required.
6. **Per-channel unread state.** `channel_reads` table + `POST /verses/chat/read` + an `unreadCount` derivation on the channel list. Without it, the unread dots/badges on channel rows have no meaning.
7. **Richer restriction policies.** Current schema supports `members/mod/owner` for read/write and `free/announcements` for posting. Blueprint requires `invited-members-only`, `slow-mode`, `cooldown`, `content-shape (text/images/links/media)`, `length-cap`, `upload-cap`, `age-gated`. Phase these per §21 of the blueprint, but at minimum **add `posting_mode = slow` with `slow_mode_seconds` integer** in the next pass; everything else can be UI floor until v1.1.
8. **Invite endpoint.** `POST /verses/:id/invite → { link, qrUri, expiresAt, maxUses }` is required for the Invite affordance to exist. Currently there is no product flow.
9. **Support / degraded state plumbing.** `supportState.chat` and `supportState.presence` must reach the room-rail foot and the composer banner. Right now `verseRuntimeContext` carries the field but the consumer block doesn't render it.
10. **Member presence model.** The current member rail says "No one active right now" because the presence subscription isn't filtering by Verse / wasn't ever seeded with the owner. Owner should *always* appear in their own member rail as Here, regardless of presence subscription state.
11. **Recipe-pill lifecycle.** The `Room Network` pill in the topbar needs a `setupComplete` flag from server. Tie to the same source as the owner-setup checklist.
12. **Predefined regression beyond selector smoke.** A real screenshot diff against an Aesthetic baseline is required — the current 6KB near-blank screenshot proves nothing.
13. **Route shape.** Blueprint asked for `/v/{verseSlug}/r/{roomSlug}/c/{channelSlug}`. The implementation routes through internal state only. Either ship the route or document the deviation in the blueprint as an accepted v1 concession.
14. **Tests must measure product, not selectors.** New Playwright assertions: composer visible at all three viewports, two-headers-overlap detection (no two `[data-role="topbar"]` overlap), drawer has ≥1 room glyph + ≥1 channel row, accent color matches the recipe accent token (CSS computed value check), member rail has ≥1 row when current user is owner, populated starter renders ≥1 pinned message in `#start-here`.

---

## 10. Ownership Split

| Fix | Owner | Why |
|---|---|---|
| Collapse duplicated topbar into one Verse strip | Codex/UI/CSS | Layout + components in `navBarBlock` + new `VerseStripBlock` |
| Replace handwritten display font with Rora display token | Codex/UI/CSS | Pure token swap |
| Replace blurple accent with Rora accent token | Codex/UI/CSS | Token swap, but token must exist; if not, Mixed |
| Remove rounded outer card around channel hub shell | Codex/UI/CSS | CSS |
| Two-surface hairline composition | Codex/UI/CSS | CSS |
| Channel-row plain-language restriction pills | Codex/UI/CSS | Component change in `ChannelListBlock` |
| Active-room title + edit affordance in channel rail | Mixed | Edit sheet needs API |
| Suggested-channel rendering | Mixed | Block rendering = Codex; consumer + accept-action = Claude Code |
| `+ new channel` foot of channel rail | Mixed | UI = Codex; CRUD endpoint = Claude Code |
| `+ new chatroom` dashed slot in room rail | Mixed | Same |
| Iron-red lock glyph on locked room tiles | Codex/UI/CSS | CSS + role-aware data already exists |
| Restriction pill in channel header | Codex/UI/CSS | Component |
| Pinned/rules strip in stage | Mixed | Component = Codex; pin endpoint + persistence = Claude Code |
| Role-aware empty stage variants (9) | Codex/UI/CSS | Variants drive off existing role + channel-kind data |
| Owner setup checklist (UI) | Codex/UI/CSS | Block |
| Owner setup checklist (state persistence) | Claude Code/System | New endpoint or local-storage choice |
| Member rail role groups + Invite tile | Mixed | Block rendering = Codex; presence/owner-self-row fix = Claude Code |
| Composer restricted strip with reason + action | Codex/UI/CSS | Component |
| Slow-mode countdown in send button | Mixed | UI = Codex; `slow_mode_seconds` field = Claude Code |
| Tablet right-column tabs (`channels` / `members`) | Claude Code/System | Tab state must be regional state; CSS alone cannot |
| Mobile top row + tab strip | Codex/UI/CSS | Component |
| Mobile side drawer wiring | Claude Code/System | `useDrawer` consumer for `four_region_chat` must subscribe to runtime context |
| Mobile drawer presentation (room strip + channel list) | Codex/UI/CSS | Once wired, CSS |
| Mobile restricted-state strip | Codex/UI/CSS | Component |
| Invite affordance (UI) | Codex/UI/CSS | Component |
| Invite affordance (endpoint) | Claude Code/System | `POST /verses/:id/invite` |
| Per-channel unread markers | Claude Code/System | New table + endpoint + selector |
| Per-channel read receipts | Claude Code/System | Same |
| `SVC ●` support badge wiring | Mixed | Field exists; consumer doesn't render |
| Recipe pill lifecycle | Claude Code/System | `setupComplete` source |
| Owner-self always rendered in member rail | Claude Code/System | Presence/membership join bug |
| Real screenshot regression for Aesthetic | Claude Code/System | New baseline + diff in CI |
| Product-grade Playwright assertions | Codex/UI/CSS | Test code |
| Route shape `/v/.../r/.../c/...` | Claude Code/System | Router |
| Topic Network starter populated with seed messages | Design Clarification Needed | Decision: does the starter ship with synthetic seed messages, or owner-authored placeholders, or stays empty? Recommend: pinned welcome only, no synthetic chat |

---

## 11. Revised Pass / Fail Gates

The next implementation pass **cannot** be accepted unless every one of these is true:

1. **One topbar.** Exactly one Verse identity strip is visible at any viewport. Automated check: count of `[data-role="topbar"]` === 1.
2. **Accent is not blurple.** The computed CSS value of `--recipe-accent` (or equivalent) is not in the `#5865F2` ± 10% range. Automated check.
3. **Verse name is in display type, not monospace, not handwriting.** Automated check on computed font-family.
4. **Active channel is unambiguous.** At all three viewports the active channel name appears in the stage header and is highlighted in the channel rail (desktop/tablet) or the drawer (mobile).
5. **Composer is always visible** in writable channels at all three viewports. Automated check.
6. **Restricted-channel composer is replaced** by a strip with a plain-language reason and at least one secondary-action button. Automated check on member view of `#announcements`.
7. **Member rail renders the owner** when the owner is viewing their own Verse. Automated check.
8. **Member rail always has an Invite tile** at the foot. Automated check.
9. **Mobile drawer renders ≥1 room glyph and ≥1 channel row** for the Topic Network starter. Automated check. The string "No drawer items configured" is now a hard test failure.
10. **Tablet (834×1112) shows the `channels` / `members` tab system** in a single 240px right column. Automated check.
11. **Color system is coherent.** No more than two surface shades + one accent + one restriction-red are used in the rendered Channel Hub. Visual diff against a target screenshot.
12. **Empty channel state** has both a topic-restated line and a primary forward-action button. No "Be the first to chat!" alone. Automated check on `[data-role="channelStage"][data-state="empty"]`.
13. **Owner setup checklist** appears for an owner on first paint of a brand-new Verse (no setup-complete flag set). Persists dismissal. Automated check.
14. **Suggested channels** render below real channels when `suggestedChannels.length > 0`, in dashed-outline rows. Automated check.
15. **Predefined Aesthetic** renders a meaningful page in the regression screenshot — not a 6KB near-blank PNG. Visual diff baseline ≥ 60KB.
16. **Recipe-picker screenshot** is no longer "Failed to load Verse Hub." Automated check that creator flow renders the recipe picker UI.
17. **Two heading rows do not overlap.** Bounding-rect intersection check between any two `[data-role*="header"]` elements === empty.
18. **Manual user review passes.** The user can log in, create a Channel Hub Verse, open it, switch channels, see the member rail populated with themselves, see Invite, and say in plain language: "this does not feel like a knockoff Discord."

If any of 1–17 fail automatically, the pass is rejected before review. 18 is the human gate.

---

## 12. Final Patch Instructions

### Priority 0a — Core contract fixes (recipe-level)

These must be true for *every* Verse on this recipe. They are not negotiable per skin.

1. **Expose `verseRuntimeContext`** per core spec §4.1. Every consumer reads from this and only this.
2. **One identity surface only.** Whatever the Verse calls it, exactly one top-level identity row renders at any viewport. Kill the duplicated topbar.
3. **Composer reachable when writable** at all three viewports. No CSS-hide without replacement.
4. **Restricted = reason + ≥1 action.** A reusable `RestrictedComposer` block that takes `(reason, primaryAction)` and renders something — strip, banner, sheet — that the Verse's skin can repaint but not strip out.
5. **Empty channel = restatement + action.** A reusable `EmptyChannelStage` block, same contract.
6. **Mobile drawer wired or absent.** If the chosen navigation renderer uses a drawer, the drawer subscribes to live runtime. "No items configured" becomes a test-fail.
7. **Owner in own member list.** Presence/membership fix.
8. **Suggested channels consumed.** A `SuggestedChannels` block reads `verseRuntimeContext.starters.suggestedChannels` and renders them somewhere. Where is the skin's call.
9. **No silent region removal at any viewport.** If channels-rail is hidden at 834px, a tab/sheet/drawer renders the same data.
10. **Service-state visible.** `supportState.chat` reaches *some* consumer surface.
11. **`navigationModel` config slot** on the Verse, even if only `"rails"` ships first. Creates the future-skin slot.
12. **`themeTokens` slot** on the Verse. Accent, surfaces, type, density bind to it. No CSS literals in consumer blocks.

### Priority 0b — Default-skin fixes (predefined Verse only)

These are what the first predefined Verse must render. A different Verse on the same recipe may render differently and still pass.

13. **Collapse the two stacked topbars into one Verse strip** per §6.1. Remove the second "Phase 11 Channel Hub QA" card entirely.
14. **Replace the accent token** (default skin's accent only — the recipe accepts any token). Stop using blurple. Use a Rora-native accent that does not collide with predefined Aesthetic.
15. **Replace the handwriting display font** for the default skin. Use Rora's existing display token.
16. **Remove the rounded outer card** around the Channel Hub shell.
17. **Tablet `channels` / `members` tab right column** as the default-skin tablet adaptation.
18. **Default channel-restriction surfaces** (header pill + composer strip) per §8.4.
19. **Default role-aware empty stage variants** for the 7 cases in §8.6.
20. **Default owner-setup checklist** in the stage on first paint. Three tasks. Auto-dismiss at 3/3.
21. **Default suggested-channels rendering** as dashed rows under a `SUGGESTED` label.
22. **Default Invite primary** in the identity strip with `Invite` endpoint behind it.

### Priority 1 — Should fix in the next implementation pass

13. **Real owner channel CRUD** (`+ new channel`, channel ⋯ → edit / topic / restrictions / delete).
14. **`+ new chatroom`** dashed-tile slot in the room rail.
15. **Per-channel unread markers** (`channel_reads` + read endpoint + dot/badge rendering).
16. **`SVC ●` support badge** in the room-rail foot, driven by `supportState`.
17. **Recipe pill** in topbar until `setupComplete === true`.
18. **Slow-mode** posting policy: backend `slow_mode_seconds` + composer countdown in send button.
19. **Member onboarding sparks** in `#introductions`.
20. **Member rail role groups** (`OWNERS / MODS / ONLINE / OFFLINE`) with collapse when empty.
21. **Locked-room glyph state** on room-rail tiles (iron-red border + ▣ corner).
22. **Pinned strip** under the channel header (3 messages max, collapsible).
23. **Product-grade Playwright assertions** per §11.

### Priority 2 — Can follow after recipe reaches product-grade default

24. Invited-members-only restriction (UI + schema; enforcement v1.1).
25. Cooldown posting policy.
26. Content-shape policies (`text-only`, `images-only`, `links-only`, `media-allowed`).
27. Length-cap / upload-cap.
28. Age-gated channels with confirm-overlay.
29. Real route shape `/v/{verseSlug}/r/{roomSlug}/c/{channelSlug}`.
30. Real reactions picker (not just `react ✶` button).
31. Mod role behavior end-to-end.
32. Audit log per Verse.
33. Threads inside channels (deferred — UI floor in place, no work needed in this pass).

---

## Closing

The implementation team did real structural work. The compiler, the channel table, the channel-scoped read/write enforcement, and the four-region grid are all real and worth keeping. They are necessary scaffolding.

But scaffolding is not a product, and a single hardcoded layout is not a recipe. What the user opened was a debug build with a Discord silhouette painted on it — and even if the Discord silhouette were replaced with something prettier, it would still be one fixed look pretending to be a core. That is the deeper problem this report and the companion core spec address together.

The fixes split clean: twelve **core** items (Priority 0a) that every Verse on `channel_hub` needs to pass, and ten **default-skin** items (Priority 0b) that the *first* predefined Verse needs to ship a good look. The default skin is replaceable. The core is not.

One more disciplined pass — with the core contracts in core spec §2.2 enforceable in CI and the gates in §11 of this report passing for the default skin — produces a product-grade `channel_hub` that two different Verses can paint very differently and both still feel right.

Do not accept this recipe until: (a) core spec §7 acceptance criteria are met, and (b) the default skin passes §11 of this report.
