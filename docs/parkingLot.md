# Channel Hub Recipe — Profile Overlay Blueprint

**Design key:** `channel_hub_recipe_profile_overlay_v1`
**Design artifacts:** `Channel Hub Profile Overlay.html` (project canvas) · `Channel Hub Profile Overlay (standalone).html` (single-file interactive review build)
**Status:** design + logical blueprint complete · production implementation **not** performed
**Later executor:** Claude Code Opus 5 · **three passes maximum** (§26)
**Visual authority:** the final polished Channel Hub Switchboard screenshots
**Quality reference only:** the supplied Discord profile (hierarchy and editing integration — nothing copied)
**Companions:** `CHANNEL_HUB_SUBACCOUNT_BLUEPRINT.md` (existing subaccount contract) · `CHANNEL_HUB_CORRECTIVE_REPORT.md` (token/geometry corrections) · `CHANNEL_HUB_V3A_RECIPE_BLUEPRINT_UPDATE.md`

---

## 0 · Naming honesty and evidence discipline

This document names **semantics**, not shipped identifiers, unless the identifier is quoted from an existing project document or from an existing certified contract. Where an existing document proposed a name (for example the endpoints and service helpers in `CHANNEL_HUB_SUBACCOUNT_BLUEPRINT.md` §12) that proposal is marked as a proposal.

Anything that must be confirmed against the repository before code is written is listed once, explicitly, in **§27 · RECON items**. Implementation must not invent architecture to fill a gap; it must resolve the recon item. Where this blueprint touches an **already-certified** contract — paint angle semantics, the analytic contrast authority, the sanctioned colour formats, the presence vocabulary — the certified contract wins over any convenience this design might prefer.

Conflict resolution order used throughout: existing certified contracts → owner direction in the brief → the final polished Switchboard screenshots → existing Rora architecture and authority constraints → Discord as inspiration → the legacy modal as evidence of existing data only.

---

## 1 · Product intent

The Channel Hub profile is **the recipe-owned representation of one member inside one Verse**. It is a person, presented: banner, picture, name, identifier, voice, a little humanity about what they listen to, the membership facts that give them context here, and — for the person themselves — the ability to change all of that without leaving the profile.

It is **not**: a global Rora social profile · a universal profile adapter · a second account system · another Command Panel · another Design Studio · a permission or role editor · a settings modal · a Discord clone.

Acceptance is behavioural, not decorative. The profile is right when identity is immediate, editing feels like the profile revealing its own construction, personalisation is powerful but bounded, an ordinary viewer gets a complete profile with no empty controls, and every authority boundary is obvious without being explained.

### 1.1 What replaces what

The existing member-account modal (the account card rendered inside the shared action-sheet primitive, with its five per-style card layouts, per-field pencils and links editor) is replaced **as presentation only**. Its storage, serializer, patch path, moderation hooks, audit events, self-heal and roster refresh all stay exactly where they are (§20).

The Channel Hub profile renderer is **canonical**: Channel Hub renders member profiles through it, with no environment switch, no runtime feature flag, and no per-instance toggle back to the retired presentation. Reverting is an ordinary reviewed source/version rollback, not a product surface (§19.2).

---

## 2 · Ownership topology

```
Channel Hub Shape Contract (DS-R5, later)
  → profile surface key · renderer key · viewer scopes
  → sanctioned safe fields · placement · responsive sizing
  → recipe default presentation · permitted personal appearance capability

Account / Profile Authority (existing)
  → profile content · self-vs-other policy · field editability
  → validation · serialization · the one canonical profile patch

Resource Core (existing)
  → avatar & banner resource identity · access + safe renditions
  → moderation state · replacement / removal lifecycle

Structured Paint Authority (existing)
  → the closed paint schema · the sanctioned colour formats
  → paintContrastLowerBound (analytic accessibility decision)

Command & Member Authority (existing)
  → owner / moderator actions against another member
  → NO authority to edit that member's profile content

Channel Hub Recipe Renderer (this design)
  → composition · integrated view/edit experience
  → no database, no permission model, no cache of its own
```

**Forbidden duplication.** A second profile service · a new authentication identity · a global profile-rendering adapter · a client-owned permission model · direct database writes from components · storage paths or signed URLs in the payload · a new role system · a second moderation owner · a second contrast or paint validator · client-owned design state · profile content inside Config Core.

---

## 3 · Visual system

Calibrated from the polished Switchboard: warm near-black surfaces in three tones, one amber accent used sparingly, one presence green, warm off-white text in three tiers, a serif display voice for names and room titles, and mono for every stamp, coordinate and count. Hairline-bordered cards on a darker wall. Role chips are tinted outlines; solid role pills are forbidden (they compete with the accent).

| Role | Value | Maps to |
|---|---|---|
| overlay backdrop | `#0a0a0c` | `--rora-bg-base` |
| overlay shell | `#0e0e11` | profile card surface |
| inspector / popover | `#14141a` | `--rora-bg-elevated` |
| save bar | `#1a1a21` | second elevation |
| text | `#f1ece3` | `--rora-text` |
| dim / faint | 62% / 36% of text | `--rora-text-dim` / `--rora-text-faint` |
| hairline / strong | 8% / 16% of text | `--rora-hairline` / `-strong` |
| accent | `#e08b3e` on ink `#170e05` | `--rora-accent` / `--rora-accent-ink` |
| presence / ok | `#7fc79a` | `--rora-ok` |
| caution | `#d8b06a` | elevated severity |
| destructive / invalid | `#d0606b` | `--rora-restriction` |

**Type.** Newsreader 400 at 34/1.12 for the display name; Newsreader 300 italic at 16.5 for the listening note; Inter 400 at 14.5/1.62 for biography and values; Inter 500/600 at 12–13 for labels; JetBrains Mono at 9.5/.16em for section stamps and at 11.5/.06em for the identifier. The standalone review build ships no webfont bytes and falls back to a Georgia-class serif, the system UI sans and the system mono; the composition is designed to survive that substitution.

**Geometry.** Radius family inherited from the recipe: card 16, panel 12, row 10, glyph 8 (phone sheet 20 on the top corners). Avatar 104px at radius 32, overlapping the banner by 46px. Banner 172 / 150 / 132 (desktop / tablet / phone). Overlay 880 in view, 1040 in edit, transitioning in 200ms — instant under reduced motion. Focus ring is 2px base plus 2px accent on every interactive element, including swatches, stops, the angle dial and sliders.

**Accent discipline.** Amber appears on exactly five things: the primary action, the active inspector tab, dirty markers, edit-mode construction tags, and the focus ring. The member's canvas may be any sanctioned paint; the chrome never follows it.

### 3.1 Composition (directional, proven in the artifacts)

Desktop view: banner band → identity band (avatar overlapping, name, identifier, role/you/presence chips) → an asymmetric split of a wide **voice** column (biography, then the membership ledger bottom-aligned) and a narrow **listening** panel → a subordinate action rail with the identifier repeated as a quiet coordinate. Edit widens the same plate: the left column becomes a live preview with construction tags, the right becomes a four-group inspector, and a single save bar spans the bottom.

**Forbidden here:** generic dashboard cards · a tall stack of unrelated inputs · pill soup · gradients in the chrome · neon or gamer clichés · glassmorphism (only the banner-overlay controls get a translucent plate, for legibility) · dead space · tiny metadata · widget boards · a miniature Command Panel · the legacy modal's visual language.

---

## 4 · Information hierarchy

1. **Banner + avatar** establish identity.
2. **Display name** is the primary textual identity (and the dialog's accessible label).
3. **Identifier** is secondary and always wraps rather than truncates — it is the disambiguator.
4. **Role and membership** give Channel Hub context (chips + ledger).
5. **Biography** is the member's voice.
6. **Music** adds a compact human layer.
7. **Actions** are last and quietest.

Absent is absent: a member with no banner, no avatar, no bio and no music still produces a complete, composed profile — no placeholders, no "no bio yet", no dashed CTA aimed at other people. Withheld is different from absent and says so once, without a reason (§7).

---

## 5 · Component hierarchy

```
ChannelHubProfileOverlay          shell: dialog semantics, focus containment,
                                  escape ladder, view↔edit width transition
  ProfileBannerBand               rendition, empty band, close, banner tools (edit)
  ProfileCanvasLayer              structured paint + legibility scrim
  ProfileIdentityBlock            avatar + presence, name (h2), identifier, chips
  ProfileVoice                    biography, clamp at 5 lines with in-place expand
  ProfileLedger                   member since · identity scope · membership state
  ProfileMusicPanel               note, ranked artists, genre shelves (or nothing)
  ProfileActionRail               one button per action descriptor, severity-styled
  ProfileEditInspector            desktop: Identity · About · Music · Canvas
  ProfileEditStack                ≤768: preview/edit segment + ordered sections
    ProfileMediaControl           select · reframe · remove · pending · failure
    ProfilePaintStudio            kinds, curated swatches, stops, angle, focal, contrast
  ProfileSaveBar                  dirty count · reset · cancel · save (one save, ever)
  ProfileSkeleton / Tombstone / Strips

useChannelHubProfile              the state machine (§12), one draft, abort,
                                  stale suppression, save, conflict, focus return
profileTransport                  one projection request per explicit open
toProfileView                     safe adapter: whitelist in, unknown keys dropped
memberActionDispatcher            confirmation · pending · result · focus after
```

Presentation is pure: it renders descriptors and emits intents. No component asks what a permission is; none of them can, because capability never reaches them as anything but a list of allowed field paths and a list of allowed actions.

---

## 6 · Viewer & authority matrix

Authority is server-issued: `viewer.relationship`, `viewer.editableFields[]`, `viewer.availableActions[]`. A visible role chip grants nothing.

| Viewer | Projection | Content editing | Canvas editing | Member actions |
|---|---|---|---|---|
| Self | viewer-safe self projection (own withheld content returned) | permitted fields only | permitted | self actions only |
| Verse owner → other member | safe non-self projection | **forbidden** | **forbidden** | server-authorized owner actions |
| Delegated moderator → other member | safe non-self projection | **forbidden** | **forbidden** | server-authorized delegated subset |
| Ordinary member | safe member projection | forbidden | forbidden | sanctioned social actions only |
| Public / limited viewer | policy-filtered projection | forbidden | forbidden | none unless explicitly sanctioned |
| Removed / restricted target | tombstone; content not loaded | forbidden | forbidden | server-declared actions only |

**Self may control:** edit profile · replace/remove banner · replace/reframe/remove avatar · display name · biography · music note, artists, shelves · canvas paint · reset an eligible field · save · cancel. Each control appears only when its field path is present in `editableFields[]`. The identifier is editable only if account policy says so; the default is never (RECON-5).

**Owner / moderator get** a bounded action region (a popover anchored to the action rail) with server-authorized actions: message, manage member, timeout, remove from Verse, ban, inspect an available moderation state. Profile fields stay read-only — no pencils, no dashed outlines, no inspector, no "edit as owner" path anywhere in the surface.

**Rules.**
- Nobody edits another member's profile content. The patch binds actor → own subaccount; any other target is denied and audited.
- Missing descriptors produce absent or inert controls, never optimistic buttons.
- Editing authority and moderation authority travel separate paths and never merge in the UI or the API.
- Authority can change mid-session: the next projection or save carries the new truth, controls go inert immediately, and the draft stays visible and copyable.
- Hiding is not protecting: anything the client receives is already permitted.

---

## 7 · Viewer-safe payload contract

Semantic envelope (`kind: channel_hub.member_profile`, `version: 1`). Field names in the repository may differ; the serializer and the safe adapter own the mapping and it is recorded in pass 1.

```
verseId · subaccountId            identity is always (verseId, subaccountId)

identity
  displayName                     required · 1–80
  publicIdentifier?               server-owned · omitted in opaque mode
  avatarAvailability              available | absent | unavailable
  avatarDescriptor?               { resourceId, rendition, focalPoint? }
  bannerAvailability              available | absent | unavailable
  bannerDescriptor?               { resourceId, rendition, focalPoint? }

content
  bio?                            ≤400 plain text
  music?                          { note?, favoriteArtists[≤5], favoriteGenres[≤5] }

membership
  displayRole?                    owner | moderator | member   (label only)
  joinedAt?                       only when viewer policy permits
  membershipState?                active | restricted | removed
  presence?                       active | unknown   (authoritative vocabulary;
                                  any richer state requires RECON-7)

appearance
  profileBackgroundPaint?         structured paint (§10) — never a CSS string
  appearanceSource                recipe_default | verse_resolved | member_override

viewer
  relationship                    self | owner | moderator | member | restricted | unavailable
  editableFields[]                dotted field paths the ACTOR may write
  availableActions[]              { id, label, severity, confirm? }

freshness
  generatedAt                     ISO instant
  profileRevision                 monotonic concurrency coordinate (or equivalent)
```

**Presence vocabulary.** The profile renders only the presence states the platform authoritatively owns today: `active`, and `unknown` (which renders no presence affordance at all). This design introduces **no** idle, away, busy, offline or custom status state. If a richer vocabulary is wanted later it needs a named owner and a canonical source first (RECON-7); until then a profile with unknown presence is simply a profile without a presence dot, and the composition is designed to be complete that way.

**Never in the payload:** email · auth or user identifiers · session/provider data · internal ids that are not public identifiers · storage buckets, object paths, keys, signed or long-lived URLs · moderation reasons or policy internals · any field the viewer may not see · authority internals · anything from Config Core.

**Bounded:** the entire projection is capped (bio 400, note 160, five artists ≤48 each, five genres ≤24 each, ≤5 paint stops, ≤8 action descriptors). Oversized or malformed values are rejected or dropped server-side per §13 and never forwarded.

**Unknown keys** are dropped by the safe adapter before presentation, so a server that starts sending something new cannot leak it into the DOM.

### 7.1 Field ledger

| Field | Canonical owner | Visible to | Editable by | Validation | Durable home | Absence |
|---|---|---|---|---|---|---|
| `identity.displayName` | Account/Profile Authority | permitted viewers | self | 1–80, trimmed, plain text, moderated | subaccount profile record (existing) | required |
| `identity.publicIdentifier` | server identifier issuer | per identifier mode | nobody by default (RECON-5) | server-generated only | subaccount metadata (existing) | hidden in opaque mode |
| `identity.avatarDescriptor` | Resource Core | permitted viewers | self | resource exists · actor may use · not moderated · focal point strictly valid | descriptor on the profile record | initial-letter fallback |
| `identity.bannerDescriptor` | Resource Core | permitted viewers | self | as avatar | descriptor on the profile record | plain textured band |
| `content.bio` | Account/Profile Authority | permitted viewers | self | ≤400, plain text, links stripped, moderated | profile JSON (existing key — RECON-1) | section omitted |
| `content.music.note` | Account/Profile Authority | permitted viewers | self | ≤160, no URLs, moderated | profile JSON · recipe-owned key (RECON-1) | line omitted |
| `content.music.favoriteArtists[]` | Account/Profile Authority | permitted viewers | self | ≤5 · ≤48 each · trimmed · deduped · blanks dropped | profile JSON · recipe-owned key (RECON-1) | list omitted |
| `content.music.favoriteGenres[]` | Account/Profile Authority | permitted viewers | self | ≤5 · ≤24 each · trimmed · deduped | profile JSON · recipe-owned key (RECON-1) | list omitted |
| `membership.displayRole` | Membership authority | permitted viewers | nobody | enum | membership record (existing) | chip omitted |
| `membership.joinedAt` | Membership authority | policy-gated | nobody | ISO date | membership record (existing) | ledger entry omitted |
| `membership.membershipState` | Membership authority | permitted viewers | nobody | enum | membership record (existing) | treated as active |
| `membership.presence` | presence authority | permitted viewers | nobody | `active` \| `unknown` only (RECON-7) | live, not stored on the profile | no presence affordance |
| `appearance.profileBackgroundPaint` | Account/Profile Authority (recipe-sanctioned preference) | permitted viewers | self | structured schema + analytic contrast gate (§10) | profile JSON · recipe-owned key (RECON-1) | inherits resolved treatment |
| `appearance.appearanceSource` | resolver | permitted viewers | n/a | enum | derived | `recipe_default` |
| `viewer.editableFields[]` | server policy | self only | n/a | subset of a fixed whitelist | derived per request | empty ⇒ no edit affordance |
| `viewer.availableActions[]` | Command/member authority | acting viewer | n/a | known ids only | derived per request | empty ⇒ neutral note, no ghosts |
| `freshness.profileRevision` | canonical writer | acting viewer | n/a | monotonic | profile record | absent ⇒ RECON-2 |

---

## 8 · Integrated editing model

Editing happens inside the profile. There is no hand-off to the legacy editor and no separate settings route. The transition is the profile **widening and revealing its construction**: the plate grows 880 → 1040, the left column becomes a live preview with small mono construction tags on each editable region (avatar, display name, banner, biography, music, canvas), and the right becomes an inspector with four groups. One draft, one save bar, one save button in the entire surface.

**Desktop (≥1024).** Preview left (banner, identity, voice, music, ledger — all live), inspector right (410 / 344 at 1024) with tabs **Identity · About · Music · Canvas**; dirty groups carry an amber dot. Save bar spans the full width: dirty count, Reset all, Cancel, Save.

**Tablet portrait (≤768) and phone (≤767).** A purpose-built stacked model: a compact identity head (small banner strip, 54px avatar, name, identifier, close), a **Preview | Edit** segment, then ordered sections as accordions (Identity & pictures → About → What I listen to → Profile canvas), one open at a time, with the save bar pinned above the keyboard. Preview shows the draft exactly as another member would see it. No desktop inspector is ever squeezed into a narrow viewport.

**Entering edit.** From the self profile's primary action, or directly when an entry point carries an explicit edit intent and the actor is self and editing is permitted. Entering costs **zero requests** — the projection already carries editability.

**Leaving edit.** Cancel with a clean draft closes immediately. Cancel with a dirty draft always confirms, and the confirmation names what would be lost. The same protection applies to Escape, the close button, backdrop dismissal, drag-dismiss, and target change.

### 8.1 Required edit states

clean · dirty · valid changes · invalid field · character limit · locked/read-only field · resource selecting · resource loading · resource failure · valid paint · inaccessible paint · save review · save pending · save accepted · save replayed · save failed with the draft preserved · revision conflict · offline with draft · cancel with unsaved changes · successful reset/removal · authority lost while editing.

**No save failure, conflict, offline transition or authority loss may erase the local draft.** Every one of these states is reviewable in both artifacts.

---

## 9 · Music / "get to know me"

A listening note, not a widget. Bounded shape:

```
music
  note?              ≤160 chars, one sentence, no URLs
  favoriteArtists[]  ≤5 entries, ≤48 chars each
  favoriteGenres[]   ≤5 entries, ≤24 chars each
```

**Presentation.** A restrained panel: the note set in serif italic as a quotation, artists as a ranked list with mono ordinals, genres as small mono chips ("shelves"). It sits in the narrow right column on desktop and below the voice on narrow viewports.

**Normalisation on save.** Trim each entry; collapse internal whitespace; drop empty entries; drop case-insensitive duplicates preserving first position; enforce caps after trimming; **reject** (never silently truncate) an over-cap note or entry, with a field error naming the field. Order is meaningful and preserved as given.

**Prohibited.** Markup of any kind (stripped and stored as text) · URLs (rejected with a field error) · streaming or listening-status integration · external links · album art · automatic collection · recommendations.

**Visibility.** Same projection rules as the rest of content: absent ⇒ no container for anyone; withheld by moderation ⇒ one neutral line for others, own content plus a fix path for self.

**Serialization & patch.** Music is one object inside the profile patch, validated by the same schema as the rest of the patch, and either fully accepted or fully rejected. Sending `music: null` (or an empty object) is the documented removal, and "Remove this section" in the editor is exactly that.

**Absence in the editor.** Self sees one calm optional prompt inside the Music group — never an empty box on the profile itself, and never a nag for other viewers.

**Durability posture.** Music is intended to live as a recipe-owned key inside the profile JSON document that already exists; that ownership is **RECON-1**, not an assumption. Old subaccounts simply have no key: they render without the section, need no backfill, and are never written to until the member edits.

---

## 10 · Personal profile canvas (structured paint)

The only member-editable visual treatment. It paints the profile canvas — the region behind identity and content inside the overlay — and nothing else. Chrome, typography, spacing, radius, focus and actions continue to inherit the recipe.

This section **binds to the existing structured-paint authority**. The schema, the sanctioned colour formats, the angle semantics and the accessibility decision are that authority's, not this design's.

**Schema (structured, never a CSS string):**

```
solid            { type, color }
linear_gradient  { type, angle, stops[2..5] }
radial_gradient  { type, shape, focalPoint, stops[2..5] }
stop             { color, position }
```

| Constraint | Rule |
|---|---|
| stops | 2–5 inclusive; strictly ascending positions; first at 0; last ≤1 |
| position | 0–1; re-sorted on commit (never mid-drag); out-of-range values fail strict validation |
| **angle** | **integer, 0 through 360 inclusive. `360` canonicalises to `0`; that is the only canonicalisation. `361`, `-1`, `720` and any non-integer are rejected by strict validation. Modulo wraparound is forbidden — a value outside 0–360 is an error, not a value to be normalised.** |
| shape | `ellipse` \| `circle` — closed vocabulary |
| **focalPoint** | `{x, y}`. **The editor UI constrains dragging and stepping to 0–1, so a person cannot author an out-of-range point. A persisted or server-submitted value outside 0–1, non-numeric, or structurally malformed FAILS strict validation and is rejected. It is never silently clamped, and a rejected focal point never becomes a stored value.** |
| **colour** | **Only the formats the existing structured-paint authority already sanctions. This design introduces no new colour syntax; in particular it does NOT introduce `oklch()`. If recon proves the existing parser and property contract sanction a wider set, the wider set may be used — see RECON-8. Until that evidence exists, the editor emits only the already-supported closed format(s) and the validator rejects everything else.** |
| canonical form | keys ordered, numbers rounded to the authority's precision, stops sorted; two equal canonical forms are one value and do not mark the draft dirty |

**Resolution precedence:** recipe profile default → resolved Verse-wide profile treatment → member override → local unsaved preview.

### 10.1 Accessibility decision — analytic, whole-field

**The deciding authority is the existing analytic `paintContrastLowerBound`, evaluated across the entire interpolated field of the paint** — not at the stops, and not from a screenshot. A paint is permitted only when that analytic lower bound clears the required ratio for body text, dim text and the focus ring over the whole field, composited with the profile scrim.

- Stop-by-stop inspection and rendered sampling may be used as **supplementary evidence** in tests and in the editor's explanation. **Neither may ever authorize a paint.** A paint that fails the analytic lower bound but happens to pass sampling is rejected.
- An **indeterminate** analytic result is a failure: the paint is not applied to the preview and cannot be saved.
- The gate runs before preview application and again authoritatively on save. There is no override, no "apply anyway", and no per-member exemption.
- No second contrast implementation is written. If the analytic authority needs an entry point this surface can call, that is a narrow reuse adapter, never a reimplementation.

**Editor behaviour** (reviewable in both artifacts): segmented kind selector; curated swatches first (five recipe tones) with an exact-value field in a sanctioned format, never a free colour wheel; add/remove stop with removal disabled at two; slider plus numeric field for every position; dial plus numeric field for the angle, bounded 0–360 with 360 shown as the canonical 0; pad plus two numeric fields for the focal point, constrained to 0–1 in the UI; "Reset to inherited" which clears the override and participates in the same save flow.

**Forbidden inside paint:** CSS strings · URLs or image references · selectors · code or custom functions · animation · remote fonts · filters · unlimited stops · out-of-range angles · unsanctioned colour syntax.

**Ownership.** The value is intended to live with profile content under a recipe-owned key on the existing profile JSON (RECON-1), to participate in the profile revision, and to be written by the same canonical writer. **Config Core stores nothing about it.**

---

## 11 · Banner & avatar (Resource lifecycle)

Pictures are profile content backed by Resource Core. The profile holds a **stable descriptor** — resource id, rendition, optional focal point. It never holds, transports or persists a storage path or a long-lived signed URL, and preview access grants no persistent access.

| Stage | Behaviour | Failure | Cleanup |
|---|---|---|---|
| current | descriptor + availability + focal point | `unavailable`, layout unchanged | — |
| empty | `absent` — a valid state, not an error | — | — |
| select/upload | pending selection held by the controller; never a URL in the draft | inline error on that control only; other dirty fields survive | abandoned selection released on cancel/close per existing ownership |
| preview | short-lived rendition reference for display only | placeholder band + retry on that control | reference expires |
| replace | new descriptor staged; old descriptor stands until acceptance | draft restores the previous descriptor | previous resource released by existing replacement lifecycle after acceptance |
| remove | `absent` staged in the draft | rejection restores the previous descriptor | release follows existing removal lifecycle |
| crop / focal | focal point on the descriptor; the UI cannot author an out-of-range point | a malformed or out-of-range focal point is **rejected by strict validation**, never clamped | — |
| moderated | `unavailable`, no reason exposed | neutral strip once; self sees own content + fix path | — |
| save | descriptors only; a rejected save never half-applies one picture | — | staged-but-unsaved uploads follow abandonment cleanup |

**Access checks per read:** actor is a member of this Verse · resource is in this Verse's library scope · resource is not moderated · the requested rendition is sanctioned. Any failure resolves to `unavailable` — never a broken image, never a raw URL in the DOM.

**Legacy string values.** Existing subaccounts may hold a plain path or URL in their picture fields. The serializer maps those to a descriptor at projection time and **never re-exports the original string**; unmappable values project as `absent` (RECON-6).

---

## 12 · Edit state machine

One machine per open profile. Transitions are explicit.

| State | Visible | Enabled | Disabled/absent | Focus | Escape | Draft | Announce |
|---|---|---|---|---|---|---|---|
| `closed` | nothing | trigger | — | page | n/a | none | — |
| `loading` | shell + skeleton | close | content actions | dialog container | close + restore | none | polite "Loading profile" |
| `ready_view` | full projection | actions from descriptors | — | close first; then name → actions | close + restore | none | — |
| `ready_edit_clean` | preview + inspector | permitted fields, cancel | save | first editable field | close (no confirm) | empty | polite "Editing your profile" |
| `ready_edit_dirty` | + dirty marks | fields, reset, cancel, save | — | stays | discard confirmation | held | — |
| `validating` | inline errors | fields | save while any error stands | first invalid field on submit | discard confirmation | held | assertive when submit blocked |
| `resource_selecting` | picker + pending slot | other fields | save until settled | returns to the media control | cancels the picker only | held | polite "Uploading picture" |
| `save_review` | change summary | confirm, back | — | confirm | back to editing | held | — |
| `save_pending` | locked inputs + spinner | nothing; duplicate submits ignored | all fields | save button | ignored | held | polite "Saving" |
| `save_accepted` | refreshed projection + saved strip | close, keep editing | — | status | close | cleared after refresh | polite "Profile saved" |
| `save_replayed` | "already saved" | close | — | status | close | cleared | polite "Already saved" |
| `save_conflict` | warning + reload/keep dialog | reload, keep editing | save | reload | closes dialog → dirty | **preserved verbatim** | assertive "Changed elsewhere" |
| `save_failed` | error strip + retry | retry, keep editing, cancel | — | retry | discard confirmation | **preserved** | assertive "Not saved" |
| `offline_with_draft` | offline strip | editing continues | save | stays | discard confirmation | **preserved** | polite "Offline, draft kept" |
| `authority_lost` | inert draft + explanation | copy, close | every write control | explanation strip | close | shown, not submittable | assertive "No longer permitted" |
| `permanent_unavailable` | tombstone only | close + declared actions | everything else | dialog container | close | discarded | polite "Profile unavailable" |

**Escape ladder:** ① top paint/resource popover ② discard or confirm dialog ③ protect unsaved edits ④ close the profile and restore focus to the exact trigger element.

**Cross-target discipline.** Changing target aborts in-flight work, clears the projection and (after confirmation if dirty) the draft, and suppresses late responses by comparing `(verseId, subaccountId, requestId)`. A previous member's content may never appear under a new name.

---

## 13 · Validation & save topology

```
server projection → self-edit descriptor → local bounded draft
  → client shape validation → resource selection validation
  → authoritative server revalidation → canonical profile writer
  → revision / conflict result → refreshed viewer-safe projection
```

- **One canonical writer.** No component writes to the database; there is no second patch path.
- **No client-provided actor authority.** The server derives actor, Verse and subaccount and binds them exactly.
- **No blind trust in a previously loaded edit descriptor** — editability is revalidated at save time.
- **Strict validation, not silent repair.** Out-of-range, non-numeric or structurally malformed values (angle outside 0–360, focal point outside 0–1, unsanctioned colour syntax, unknown paint kind, stop count outside 2–5) are **rejected with a structured reason**. The only permitted canonicalisations are the ones named in §10: `360 → 0` for angle, stop re-sorting on commit, and precision rounding.
- **Bounded request size**, retry-safe behaviour, duplicate-submit protection, and an idempotency key per save attempt (reused by retries so a replay returns the same revision instead of writing twice).
- **Compare-and-set** on the revision coordinate: a stale revision returns a conflict and never overwrites newer data.
- **Public-safe errors** only: a field name and what to do, never internals.
- **No partial write** after any rejected validation.

### 13.1 Field validation

| Field | Client check | Server check | Error copy pattern |
|---|---|---|---|
| display name | 1–80 after trim; not blank | same + text moderation | "Names are 1–80 characters." / "Add a name." |
| identifier | never sent | rejects any value outright with a structured reason | (locked in UI) |
| biography | ≤400 after trim; strip markup | same + moderation | "Too long by n characters. Trim to 400 or fewer." |
| music note | ≤160; no URL pattern | same + moderation | "Links aren't allowed in your note." |
| artists / genres | ≤5 · ≤48 / ≤24 each; dedupe; drop blanks | same | "Five is the limit." / "That artist name is too long." |
| paint · kind | closed vocabulary | same | "That background kind isn't available." |
| paint · angle | integer 0–360; UI cannot produce anything else; `360` displayed as `0` | integer 0–360 strictly; **361 / −1 / non-integer rejected**, never wrapped | "Angles run from 0 to 360." |
| paint · stops | 2–5; ascending; first 0; last ≤1 | same | "Backgrounds need 2 to 5 colour stops." |
| paint · focal point | UI constrains to 0–1 | **strict: out-of-range or malformed is rejected, not clamped** | "That focal point isn't valid." |
| paint · colour | only sanctioned format(s) (§10) | same, authoritative | "That colour format isn't supported here." |
| paint · accessibility | analytic `paintContrastLowerBound` over the whole field, before preview | same, authoritative; indeterminate = fail | "Too light to save. Body text needs 4.5:1 across the whole background." |
| avatar / banner | a resolved resource selection exists; focal point valid | resource access + moderation + rendition + strict focal validation | "That picture couldn't be uploaded." |
| everything else | not sent | rejected with a structured reason | — |

Errors are associated with their input programmatically, rendered in text with a non-colour marker, and announced when a submit is blocked. Save is disabled while any error stands — never a save that silently drops or repairs a field.

---

## 14 · Freshness & invalidation

| Event | Behaviour |
|---|---|
| explicit open | fetch unless a same-target projection is fresh within the recipe reuse window |
| accepted save | refetch the projection once; refresh the member roster once |
| moderation change | carried by the next projection; there is no client cache to purge |
| resource updated | re-resolve that rendition only |
| reconnect | refetch the current target once; clear the stale marker |
| target or Verse change | clear everything; never reuse across Verses |
| transient failure | known same-target content may stay visible, explicitly marked stale |
| permanent denial | protected content is cleared from state, not merely hidden |
| idle | nothing — no polling, no heartbeat, no background refetch |

---

## 15 · Contextual member actions

Descriptor-driven, rendered in the action rail and (for the elevated set) a popover anchored to it.

| Aspect | Contract |
|---|---|
| identity | stable action id from the server |
| label | server-supplied; the client never invents a label |
| severity | `primary` \| `neutral` \| `elevated` \| `destructive` → styling only |
| confirmation | required for every elevated and destructive action; the dialog names the member and the effect |
| pending | per-action pending state; the rest of the profile stays usable |
| result | success and failure both reported in text; failure never closes the profile |
| destructive success | the profile re-projects to its new truth (often a tombstone) rather than closing silently |
| focus after confirmation | the triggering action button, or the tombstone heading if the target changed |
| routing | existing Command / member authority; the profile surface performs no moderation itself |

Example labels may appear in the design. **No action exists unless server authority supplies it** (RECON-3). Profile editing and member moderation stay separate paths.

---

## 16 · Responsive specification

| Target | Composition | Editing | Proof |
|---|---|---|---|
| 1440 | centred 880 plate; voice 1fr / listening 300 | widens to 1040: preview + inspector 410 | no overflow at any content length |
| 1280 | identical; margins absorb the change | same | no reflow difference |
| 1024 | `min(880, 100%−48)`; listening 264 | inspector 344 | touch targets ≥44; no inner horizontal scroll |
| 768 | single column; listening drops below the voice; banner 150 | stacked sections + preview toggle | no squeezed inspector |
| 390 | full-height sheet; identity above the fold; banner 132 | segmented preview/edit; ordered sections; pinned save bar | save bar clears the keyboard |
| 320 | name 24px wraps; identifier wraps; actions stack full width | as 390 | nothing truncated, nothing clipped |
| 200% zoom | single column; 16px base; ≥40px controls | stacked model | no horizontal scroll; no clipped focus ring |

**Long content rules.** Display name wraps to three lines, then ellipses. Identifier wraps on any character and is never truncated. Biography clamps at five lines with an in-place expand. Music lists are bounded, so they never clamp. Action rails wrap to a second row rather than colliding.

---

## 17 · Accessibility specification

| Concern | Specification |
|---|---|
| role | modal dialog (desktop/tablet); modal dialog with sheet presentation (phone) |
| label | the display-name heading (`h2`) labels the dialog, via a per-instance unique id; nothing else claims that role |
| initial focus | view: the dialog container, close button first in tab order · edit: the first editable field |
| containment | focus cycles inside the dialog; background is inert |
| order | close → identity → voice → music → actions · edit: preview is not a tab stop; inspector groups then save bar |
| escape | the four-step ladder (§12); never skips unsaved-change protection |
| return | focus returns to the exact trigger element, not a container |
| focus ring | 2px base + 2px accent, visible on every control including swatches, stops, dial, sliders |
| touch targets | ≥44px on phone/tablet, ≥34px on desktop chrome; no nested interactive controls |
| status without colour | every state carries a word: EDITED · NOT SAVED · WITHHELD · OFFLINE · CONFLICT |
| errors | programmatically associated with the input; announced when submit is blocked |
| announcements | polite for saving/saved/offline/loading; assertive for conflict, failure, lost authority |
| colour & gradient controls | labelled buttons and numeric fields, never a drag-only surface; the contrast verdict is text |
| reduced motion | no width tween, no shimmer, no slide; instant state swaps |
| unsaved changes | always confirmed before discard — Escape, close, backdrop, drag-dismiss, target change |

---

## 18 · Required state catalog

**Content:** complete · no banner · no avatar · no bio · no music · minimal profile · long display name · long identifier · long biography · dense music.
**Viewer:** self · owner viewing member · moderator viewing member · ordinary member · restricted viewer · removed target.
**Editing:** clean · dirty · locked identifier · invalid display name · biography limit · banner loading · avatar failure · valid solid/linear/radial paint · paint rejected by the analytic contrast gate · reset to inherited · save pending/accepted/replayed/failed · conflict · discard confirmation · authority loss.
**System:** loading · offline with known profile · stale · unavailable · transient error · permanent denial · moderation withheld · reduced motion.

Both artifacts expose every one of these; the standalone build additionally lets a reviewer drive them interactively.

---

## 19 · Persistence, migration verdict & rollback

### 19.1 Content verdict — `RECON_REQUIRED`

**The content migration verdict is `RECON_REQUIRED`.** It may become `NO_MIGRATION_REQUIRED` only after pass-1 repository evidence establishes all of the following:

1. the canonical owner and exact shape of the existing profile document (is the profile column genuinely a JSON document, and who writes it);
2. the patch semantics (does the existing path deep-merge, replace, or reject unknown keys, and how does it report structured rejections);
3. the grants and row-level policies that currently gate reads and writes of that document, and whether recipe-owned keys inside it are covered by them unchanged;
4. the rollback behaviour of that document — what an older reader does with keys it does not know, and whether a reverted build can read a document a newer build wrote;
5. that no index, generated column, view, trigger or downstream consumer depends on the document's key set.

The **intended** outcome, to be confirmed rather than assumed, is that display name, pictures and biography already live on the existing verse-scoped subaccount profile record, and that music and canvas paint become two additional recipe-owned keys inside that same document — no DDL, no new table, no new index, no new grant. If any of the five points fails, the narrow extension needed is scoped and named at that point, and this verdict is updated with the evidence.

**Concurrency remains separately `RECON_REQUIRED` (RECON-2):** the blueprint requires a monotonic coordinate for compare-and-set plus idempotent retries; whether the existing patch path exposes one, and whether it already ignores replayed writes, must be proven. If it does not, the entire authorised extension is one concurrency coordinate on the profile record plus an idempotency key on the patch.

| Question | Answer |
|---|---|
| indexes / grants / RLS | none intended for JSON keys; existing row-level policies expected to keep gating by membership — **verify (RECON-1)** |
| serializers / patch contracts | both gain the two keys with strict bounds; they are already the single choke points |
| old subaccounts without the fields | music and canvas project as absent — no section, inherited canvas; no backfill, no self-heal write |
| malformed historical values | rejected or projected as absent per §13; never silently repaired into a stored value |
| Config Core | stores nothing about member profiles, including canvas paint |

### 19.2 Rollback posture — no product flag

There is **no profile-surface rollback flag**. Channel Hub renders member profiles through its canonical recipe-owned renderer, with **no environment variable, no runtime feature switch, and no per-instance toggle** back to the retired presentation. Shipping two live profile presentations behind a switch would fork authority, double the state surface, and make the certification evidence in §24 meaningless.

Reverting is an **ordinary reviewed source/version rollback** of the release that introduced the renderer — the same mechanism used for any other change. Because the new content keys are additive and unknown keys are the concern of RECON-1 point 4, that evidence is what proves a reverted build behaves safely; until it is collected, the rollback story is "revert the release", not "flip a switch".

**Other recipes are unaffected.** The replacement registers against the Channel Hub profile surface only. Any other recipe that renders the legacy account presentation continues to do so, independently and unchanged, and no work in these three passes edits it.

---

## 20 · Legacy replacement map

| Trigger | Today | After | Focus return |
|---|---|---|---|
| member rail / People row | open-profile intent with a subaccount target | same intent → recipe renderer | the row |
| message author avatar or name | same | same | the chip |
| mention in a message | same | same | the mention |
| access-request applicant | same | same | the applicant row |
| moderation target | same | same + member actions region | the target row |
| own chip in the Verse strip | same, self target | opens in view; edit is one keystroke away | the chip |
| deep intent with an edit hint | target + hint | honoured when actor is self and editing is permitted | the invoking element |

**Archive (presentation only):** the account card body inside the shared action sheet · the five per-style card layouts · the per-field pencil editor · the links row editor · the sheet-local media picker · the sheet's own dirty tracking and Save button.

**Keep untouched:** the action-sheet primitive itself (other sheets use it) · the profile patch path and schema · the serializer and its privacy projection · membership and role reads · moderation hooks · audit events · self-heal on Verse entry · roster refresh · every existing backend test.

**Scope.** Channel Hub only, and unconditionally within it (§19.2). Existing profile intents and URLs keep working because the intent, not the component, is the contract.

**Links decision.** The legacy card exposed a links list; this profile does not (links invite spam and moderation load, and the brief's identity set has no place for them). Existing values are **preserved in storage and neither rendered nor destroyed**. Retiring or migrating them is a separate, explicit decision — pass 1 must not delete them.

**Account-style collapse.** The five legacy card styles become one renderer plus a **richness** resolution: creator- and club-class styles → `full` (banner, bio, music, canvas); compact and workspace styles → `compact` (no banner band, bio clamped to two lines, music hidden); anonymous styles → `anonymous` (opaque or hidden identifier, no pictures, no music). The recipe policy resolves richness; the renderer never branches on a style name.

---

## 21 · Privacy & adversarial matrix

Every row is backed by a server denial. DOM hiding is never the proof.

| Scenario | Expected outcome |
|---|---|
| unauthenticated viewer | denied; no fields loaded |
| member views self | self projection with `editableFields` |
| member views another member | safe member projection, no editability |
| owner views a member | safe projection + granted owner actions only |
| moderator lacking a delegated action | that action is absent from payload and UI |
| client spoofs role or relationship | ignored; server recomputes from membership |
| request targets another Verse's subaccount | denied by `(verseId, subaccountId)` binding |
| inactive membership | restricted projection, no content |
| removed member | tombstone; identifier retained for audit only |
| identifier hidden by policy | omitted from the payload; nothing rendered in its place |
| banner/avatar absent | `absent`; layout complete without them |
| resource access denied | `unavailable`; no URL reaches the client |
| resource under moderation | `unavailable`, no reason exposed |
| server injects an unexpected private field | dropped by the safe adapter |
| unknown action id in the payload | dropped; no button rendered |
| unknown presence value in the payload | treated as `unknown`; no presence affordance rendered |
| oversized bio / note / lists | rejected with a field error; nothing partially written |
| markup or script in any text field | stripped, stored as plain text, rendered as text |
| URL where links are prohibited | rejected with a field error naming the field |
| malformed paint | rejected; previous value untouched |
| paint angle `361` (or `−1`, or non-integer) | **rejected** — never wrapped to `1` or `359` |
| paint angle `360` | accepted and canonicalised to `0` |
| focal point outside 0–1 in a submitted payload | **rejected** — never clamped into range |
| unsanctioned colour syntax | rejected by the paint authority |
| paint failing or unmeasurable under `paintContrastLowerBound` | blocked before save **and** before preview application, even if rendered sampling would pass |
| stale revision on save | conflict; newer data never overwritten |
| double or retried save | one write; the replay returns the same revision |
| late response for a previously viewed member | discarded |
| owner patches another member's profile | rejected and audited |

---

## 22 · Performance & request bounds

| Operation | Count | Never |
|---|---|---|
| viewer-safe projection | 1 per explicit open (0 with a fresh same-target projection) | per field, per section, per render, per tab switch |
| resource renditions | 0 if carried by the projection; otherwise ≤2 bounded resolutions per open (RECON-4) | per image element, per scroll, per re-render |
| entering edit mode | 0 | a second "editable profile" fetch |
| save | 1 authoritative write per confirmed attempt | per field, per keystroke, per blur |
| post-save | 1 projection refetch + 1 roster refresh | a cascade of member/message refetches |
| member action | 1 per confirmed action via existing authority | optimistic mutation before the server answers |
| contrast evaluation | analytic, in-process, per paint change (debounced) | a network call per keystroke; a canvas readback per frame |
| polling | 0 | ever |

Regressions to watch: N+1 membership reads while building the projection · a projection request per rail hover · re-resolving renditions on every render · a second projection when the inspector opens · duplicate saves from double-submit · a late response painting over the current member.

---

## 23 · Source & implementation classification

| Element | Class | Note |
|---|---|---|
| subaccount profile record + patch path | `REUSE_UNCHANGED` (pending RECON-1) | one canonical writer |
| self-heal on Verse entry | `REUSE_UNCHANGED` | required fields only; never touches music or canvas |
| membership / role / presence reads | `REUSE_UNCHANGED` | labels only; no authority derived; presence vocabulary unchanged (RECON-7) |
| moderation hooks (text, media) | `REUSE_UNCHANGED` | extend coverage to note, artists, genres |
| roster refresh after save | `REUSE_UNCHANGED` | called once |
| structured-paint schema + parser | `REUSE_UNCHANGED` | closed formats and angle semantics are the authority's (§10) |
| `paintContrastLowerBound` | `REUSE_UNCHANGED` | the sole accessibility decision for paint |
| viewer-safe serializer | `REUSE_WITH_ADAPTER` | adds availability, descriptors, `editableFields`, `availableActions`; drops legacy URL strings |
| recipe profile policy block | `REUSE_WITH_ADAPTER` | gains music, canvas capability, richness mapping |
| media intake path | `REUSE_WITH_ADAPTER` | wrapped so the profile stores descriptors, not paths |
| paint authority entry point for this surface | `REUSE_WITH_ADAPTER` | a call site, never a second implementation |
| music + canvas keys in the profile document | `NARROW_EXTENSION_REQUIRED` (pending RECON-1) | bounded, recipe-owned, additive |
| patch schema bounds for the new keys | `NARROW_EXTENSION_REQUIRED` | reject unknown keys and out-of-range values with structured reasons |
| profile document ownership / patch / grants / rollback evidence | `RECON_REQUIRED` | RECON-1 |
| concurrency coordinate + idempotency key | `RECON_REQUIRED` | RECON-2 |
| action descriptor list for member tools | `RECON_REQUIRED` | RECON-3 |
| profile overlay renderer, controller, inspector, paint studio | `NEW_RECIPE_PRESENTATION` | this design |
| five legacy account-style layouts | `DEFERRED` | collapse into richness mapping (§20) |
| second profile service / permission model / cache / route / contrast checker / rollback flag | `FORBIDDEN_DUPLICATION` | never |

---

## 24 · Verification blueprint

**Unit & contract.** Strict payload shape · viewer filtering per relationship · self receives own withheld content · music bounds (count, length, trim, dedupe, blank drop, over-cap rejection) · paint schema (kinds, stop count, ordering) · **angle: 0 accepted, 360 accepted and canonicalised to 0, 361 rejected, −1 rejected, non-integer rejected, no modulo behaviour anywhere** · **focal point: valid accepted, out-of-range submitted value rejected rather than clamped** · **colour: only sanctioned formats accepted; unsanctioned syntax rejected** · **contrast: `paintContrastLowerBound` decides; a paint that fails analytically is rejected even when stop inspection or rendered sampling passes; indeterminate is a failure** · editability whitelist · action descriptor whitelist · presence vocabulary whitelist · serializer privacy (no email, ids, paths, URLs, reasons) · patch rejects forbidden keys with structured reasons · descriptor mapping for legacy picture strings · revision/conflict semantics · idempotent replay.

**Controller.** Open loads once · repeat open with fresh data does not refetch · abort on target change · cross-member race discards the late response · view↔edit needs no fetch · dirty draft survives failure, offline, conflict, authority loss · retry reuses the idempotency key · accepted save refreshes projection and roster exactly once · permission loss makes controls inert · close restores focus to the exact trigger · no storage writes, no polling.

**Browser.** Seven viewports × six viewer scopes × {view, edit} · banner and avatar replace/reframe/remove · music add/remove at the caps · solid, linear, radial paint · analytic contrast failure blocks save · long and absent content · loading, offline, partial failure, denial, tombstone, moderation · keyboard journeys for every action · focus containment and exact restoration · the four Escape layers · reduced motion · 200% zoom · no horizontal overflow anywhere · automated accessibility scan with zero criticals.

**Security.** Negative proofs for every row of §21, asserted against the server: no private leakage · no cross-Verse access · no owner or moderator editing another profile · no authority spoof · no direct resource URL in payload or DOM · no arbitrary paint, colour syntax or CSS accepted · no out-of-range value silently repaired · no partial write after rejected validation.

**Regression.** Existing profile/account tests · the Switchboard browser floor · People-pane profile opening · Command member moderation · Resource Core · structured paint and contrast authority tests · recipe surface registration · production build and bundle isolation.

**Certification floor.** No pass is complete on assertion. Each requires captured evidence: the viewport matrix, the role×state matrix, the negative-security run (including the angle, focal-point, colour-format and contrast rejections), the request-count ledger, the accessibility scan, and the keyboard journey recordings.

---

## 25 · DS-R5 Shape Contract handoff

Authored here as **intent**; frozen only from post-implementation truth in pass 3.

```
profile surface key        channel_hub.profile
recipe renderer key        channel_hub.profile.overlay.v1
payload contract           channel_hub.member_profile · version 1
viewer scopes              self · owner · moderator · member · restricted · unavailable
required fields            identity.displayName · identity.avatarAvailability
                           identity.bannerAvailability · membership.membershipState
                           viewer.relationship
optional fields            publicIdentifier · avatarDescriptor · bannerDescriptor
                           bio · music · displayRole · joinedAt · presence
                           profileBackgroundPaint
presence vocabulary        active | unknown   (no richer state without RECON-7)
absence behaviour          absent sections do not render; unavailable sections
                           state it once, without a reason
placement key              overlay above the Channel Hub surface, opened by the
                           existing profile intent — never a route
desktop/tablet/phone       880 (edit 1040) · min(880,100%-48) · full-height sheet
responsive behaviour       single column ≤768 · stacked editing ≤768 · sheet ≤767
background capability      member_profile_canvas: true
background paint property  appearance.profileBackgroundPaint
                           kinds solid | linear_gradient | radial_gradient
                           stops 2–5 · angle integer 0–360 (360 ≡ 0, no modulo)
                           focalPoint strictly 0–1, rejected not clamped
                           colour: existing sanctioned formats only
                           accessibility: paintContrastLowerBound over the
                           whole interpolated field, analytic and deciding
recipe default source      recipe profile default → resolved Verse treatment
                           → member override
preview key                channel_hub.profile.preview
supported states           loading · view · edit(clean|dirty) · validating
                           resource_selecting · save(review|pending|accepted|
                           replayed|conflict|failed) · offline_with_draft
                           authority_lost · permanent_unavailable
authority boundaries       content editing: self only · member actions:
                           server-authorized · role labels grant nothing
surface switching          none — the recipe renderer is canonical for
                           Channel Hub; no flag, no runtime toggle
compatibility version      profile_surface v1 — replaces the legacy account card
                           presentation in Channel Hub only
```

**Property classification.** Banner, avatar, display name, identifier, bio, music = **profile content**. Personal profile canvas = **recipe-sanctioned subaccount appearance**. Verse palette, type, density, banner = **global Design Studio / Config Core**. Roles, permissions, membership, moderation = **not profile-design properties at all**.

---

## 26 · Implementation — three passes

**Pass 1 · Canonical renderer.** Source recon and ownership verification (every §27 item, RECON-1 first because §19.1 depends on it) · viewer-safe serializer + safe adapter with the descriptor mapping · the renderer (banner, identity, voice, ledger, music, action rail) · all six viewer scopes · loading, denial, tombstone, withheld, stale · responsive composition at all seven targets · route every existing entry point to it and retire the legacy card body in Channel Hub, unconditionally.
*Exit:* viewport and role matrices captured; no private field in any projection; request ledger proven; §19.1 verdict resolved with evidence.

**Pass 2 · Integrated editing & authority.** Self edit mode (inspector + stacked model) · one draft in the controller · patch integration with strict bounds for the new keys · picture lifecycle through Resource Core · paint studio bound to the existing paint schema, sanctioned colour formats and `paintContrastLowerBound` · server editability and action descriptors · the full save lifecycle (review, pending, accepted, replayed, conflict, failed, offline, authority lost) · the concurrency coordinate and idempotency key — proven or added narrowly.
*Exit:* no draft loss in any failure path; no silent overwrite; no owner editing another profile; every strict-validation rejection in §13.1 proven.

**Pass 3 · Certification & contract handoff.** Accessibility certification · responsive browser evidence · privacy and authority negative proofs · performance/request proof · every failure state exercised · full regression floor · then author the profile-surface contract terms from post-implementation truth and hand off to DS-R5.
*Exit:* the evidence set in §24, and a contract that describes what was built rather than what was hoped.

**Out of scope for all three passes.** Registering the real Shape Contract · activating Design Studio · running migrations · deploying · a global profile surface · a rollback flag · links · badges · a role editor · streaming integrations · presence vocabulary changes.

---

## 27 · RECON items (resolve before writing code)

- **RECON-1 · Profile document ownership, patch semantics, grants, rollback.** Establish the canonical owner and shape of the existing profile document; whether the patch path deep-merges or replaces and how it reports structured rejections; which grants and row-level policies gate it and whether recipe-owned keys inside it are covered unchanged; what an older reader does with unknown keys; and whether any index, generated column, view, trigger or downstream consumer depends on the key set. **§19.1's verdict is blocked on this.**
- **RECON-2 · Concurrency.** Does the existing profile patch path expose a monotonic revision or usable timestamp for compare-and-set, and does it already ignore replayed writes? If not, add exactly one coordinate plus an idempotency key.
- **RECON-3 · Action descriptors.** Can server authority express *granted* member actions as descriptors (id, label, severity, confirm) for the acting viewer? If not, pass 2 adds that narrowly — the client must never compute them.
- **RECON-4 · Rendition delivery.** Can the projection response carry safe avatar and banner rendition references, or does each require its own sanctioned Resource call? Declare the resulting request count and cache it for the open.
- **RECON-5 · Identifier editability.** Does account policy ever permit self-editing of the public identifier? Default assumption: never. The UI shows it locked until policy says otherwise.
- **RECON-6 · Legacy picture values.** Determine the exact historical shapes stored in the picture fields so the descriptor mapping is total, and confirm that unmappable values may safely project as absent.
- **RECON-7 · Presence vocabulary.** Confirm the authoritative presence states and their canonical source. This design ships `active | unknown` only. Any additional state (idle, away, busy, offline, custom) requires a named owner and source before it may be rendered.
- **RECON-8 · Sanctioned colour formats.** Enumerate exactly which colour syntaxes the existing structured-paint parser and property contract accept. The editor and validator bind to that closed set. `oklch()` is used **only** if this recon proves it is already sanctioned; otherwise it is out.
- **RECON-9 · Paint authority entry point.** Confirm the schema validator, the angle/focal canonicalisation rules and `paintContrastLowerBound` can be consumed by this surface as libraries, without making Config Core or Design Studio the durable owner of member-profile state, and without a second implementation of either check.

Documents in this project name candidate endpoints, service helpers and schema files for the subaccount system; those are **proposals recorded in `CHANNEL_HUB_SUBACCOUNT_BLUEPRINT.md` §12**, not verified shipped identifiers. Implementation binds this blueprint to whatever the repository actually contains and records the mapping.

---

## 28 · Final completeness answers

- **What displays the profile?** One recipe-owned renderer, `channel_hub.profile.overlay.v1`, mounted as an overlay/sheet above the Channel Hub surface — never a route, never a second component, never behind a switch.
- **What owns every field?** §7.1 — Account/Profile Authority for content, Resource Core for pictures, membership authority for context, the structured-paint authority for paint legality, server policy for editability and actions.
- **Who may see every field?** §6 and §7.1, enforced by projection, not by the client.
- **Who may edit every field?** Self only, and only the paths in `editableFields[]`. Owners and moderators never edit another member's content.
- **Where is every field stored?** The existing subaccount profile record and its document; music and canvas are intended as two recipe-owned keys inside it, pending RECON-1. Nothing in Config Core.
- **How is every field validated?** §13.1, client-then-server, with the server authoritative, strict rejection instead of silent repair, and no partial writes.
- **How do avatar and banner resolve safely?** Descriptor → Resource Core access + moderation check → sanctioned rendition. Never a stored path or long-lived URL (§11).
- **How does the canvas inherit, validate, persist and reset?** §10 — recipe default → Verse resolved → member override → local preview; the existing closed schema and sanctioned colour formats; angle 0–360 with 360 ≡ 0 and no modulo; focal points strictly validated; accessibility decided analytically by `paintContrastLowerBound` across the whole field; stored with profile content and part of the revision; reset clears the override through the same save flow.
- **What happens on save conflict?** `save_conflict`: the draft is preserved verbatim, newer data is never overwritten, and the member chooses reload or keep editing.
- **What happens offline?** `offline_with_draft`: editing continues, save is unavailable, the draft is preserved, and known content is marked stale rather than silently trusted.
- **What happens when authority changes?** `authority_lost`: write controls go inert immediately, the draft stays visible and copyable, and the explanation is plain.
- **How is the legacy modal retired?** §20 — presentation archived, intents preserved, authority and storage untouched, Channel Hub only and unconditional, with reversion by ordinary reviewed source rollback rather than a product flag.
- **Is a migration required?** `RECON_REQUIRED` until §19.1's five evidence points are collected; the intended outcome is none for content, plus possibly one concurrency coordinate (RECON-2).
- **What exact profile descriptor will DS-R5 encode?** §25, authored from post-implementation truth in pass 3.
- **What tests prove the system is safe and complete?** §24, with captured evidence — assertions alone do not certify.

---

*End of blueprint. Design artifacts: `Channel Hub Profile Overlay.html` (project canvas) and `Channel Hub Profile Overlay (standalone).html` (single-file interactive review build). No production code was modified, no contract registered, no migration run.*
