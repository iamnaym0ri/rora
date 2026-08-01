# Channel Hub Recipe — Profile Overlay V1 · Implementation Report

**Execution key:** `channel_hub_recipe_profile_overlay_v1_three_pass_implementation`
**Executor:** Claude Code Opus 5
**Binding design spec:** `docs/parkingLot.md` (Channel Hub Profile Overlay Blueprint)
**Execution brief:** `docs/parking3.md`
**Report status:** IN PROGRESS — updated continuously through all three passes
**Production activation:** NOT AUTHORIZED · **Commit / push / deploy:** NOT PERFORMED

---

## 0 · Baseline

| Item | Value |
|---|---|
| Branch | `main` |
| HEAD at start | `ec6dadd9ef8b8ced2d880b692550cc1124613305` ("canonical ID") |
| Recent commits | `f1d18fc3` channel hub new and improved · `e250d109` channel-hub reconstruction complete · `29a940c6` docs(channel-hub) R2 wall read-model gate |
| Dirty paths at start | 193 total — 117 non-PNG, 76 PNG evidence frames |
| Stashes | 1 (untouched) |

### 0.1 Dirty-worktree classification (all OWNER-OWNED — preserved, never reset)

| Group | Paths | Disposition |
|---|---|---|
| Channel Hub Switchboard reconstruction | `rora-frontend/src/blocks/features/channel-hub/**`, `rora-frontend/src/verse-channel-hub.css`, `switchboard-*.html`, `tests/visual/switchboard-*.spec.ts` | OWNER-OWNED — read-only for this execution except the documented Pass-1 entry-point rewiring |
| Design Studio DS-R1..DS-RP | `backend-logic/verseArch/designStudio/**`, `backend-logic/verseArch/shapeContracts/**`, `backend-logic/verseArch/configCore/**`, `shared/**`, `rora-frontend/src/designStudio/**`, `rora-frontend/designStudioHarness.html`, `backend-logic/tests/designStudio*.mjs` | OWNER-OWNED — consumed as a **library** (paint schema + contrast authority). Not modified. |
| Wall summary R2 | `backend-logic/verseArch/channelHub/wall/**`, `backend-logic/tests/channelHubWallSummaryContracts.mjs` | OWNER-OWNED — untouched |
| Owner docs | `docs/parking*.md`, `docs/parkingLot.md`, `docs/variant-layer/DECISIONS.md`, `docs/self-verse-design/**`, `docs/reports/**` | OWNER-OWNED — untouched (this report is a new file) |
| Evidence PNGs | `docs/reports/self-verse-variant-layer/phase-04a-*-evidence/*.png` | OWNER-OWNED — untouched |

No `git reset`, `clean`, `stash`, `checkout`, `rebase`, `amend`, or broad `add` was run at any point.

---

## 1 · Mandatory sources read

| Source | Status |
|---|---|
| `AGENTS.md` | READ |
| `docs/parkingLot.md` (binding blueprint) | READ (complete) |
| `docs/parking3.md` (execution brief) | READ (complete) |
| `docs/parking.html` | READ — **see §1.1 AUDIT_MISMATCH** |
| `docs/blueprint.md`, `docs/variant-layer-docs/variantContext.md`, `docs/variant-layer/DECISIONS.md` | READ |
| DS-R0…DS-R4, DS-RP reports (`docs/reports/self-verse-variant-layer/design-studio/`) | READ (targeted: paint foundation, Config Core boundary, registry isolation) |
| `Rora Vault/03 Verse System/…/Channel Hub/**` (Product Contract, Permission and Visibility Model, Action Sheets, V3A update) | READ (targeted) |
| Current Channel Hub / subaccount / Resource / paint source + tests | READ — see §2 |

### 1.1 AUDIT_MISMATCH — the named standalone artifact is absent

The blueprint and the brief both name **`Channel Hub Profile Overlay - Standalone.html`** as the visual/interaction reference artifact.

**That file does not exist in this repository.** `docs/parking.html` — the file supplied in its place — decodes (it is a self-extracting gzip/base64 bundle) to a React document titled **"Channel Hub — Canonical Redesign Spec v2"**, whose sections are `S01Promise … S17Handoff`: the *Switchboard* redesign spec that was already executed in commits `e250d109` / `f1d18fc3`. It contains 8 incidental occurrences of the word "profile" and **no profile-overlay composition, no state gallery, and no `SA.contrast` prototype**.

Disposition per brief §3.1 ("If an expected historical document is absent, record the absence and continue from current source. Do not recreate it from memory"):

- The **binding design specification remains `docs/parkingLot.md`**, which brief §2 already ranks above the standalone HTML and which explicitly states the standalone "is not a source of production architecture."
- The **visual authority** falls to the next-ranked source: the polished Channel Hub Switchboard and its current source (`switchboard.tokens.css` et al.), which brief §6.2 independently mandates ("Use current recipe tokens and primitives… Do not hardcode a parallel unrelated design system").
- Brief §2.1's prohibition on porting `SA.contrast` is satisfied vacuously — there is no prototype to port. The production implementation binds to the real `paintContrastLowerBound`.
- **No blocking impact.** Nothing in the three passes depended on the standalone for architecture, storage, permissions, transport, validation, focus, paint semantics, or certification.

`docs/parking.html` was still useful recon: it names `userDisplayOverlayBlock` as today's shared profile overlay host and confirms the member-card → subaccount-projection ownership.

---

## 2 · Pre-edit integration map (SOURCE_VERIFIED)

| Concern | Actual owner in this repository |
|---|---|
| Profile document | `verse_sub_accounts.profiledata` — a JSONB document on the Verse-scoped subaccount row |
| Canonical read projection | `serializeChannelHubAccount()` — `backend-logic/verseArch/verseService.js:6082` |
| Canonical writer | `patchMyChannelHubAccount()` `verseService.js:6228` → `verseModel.updateProfileDataForSubAccId()` `verseModel.js:536` |
| Patch validation | `channelHubAccountPatchSchema` — `backend-logic/verseArch/schemas/channelHubAccountPatchSchema.js` (strict; `forbidden_field` / `unknown_field` / `invalid_field` structured reasons) |
| Content normalization | `normalizeChannelHubAccountProfile()` `verseService.js:5887` |
| Read endpoint | `GET /verses/:verseId/accounts/:subaccountId` → `getChannelHubAccountHandler` `verseService.js:6400` |
| Write endpoint | `PATCH /verses/:verseId/accounts/me` → `patchMyChannelHubAccountHandler` `verseService.js:6437` |
| Recipe account policy | compiler-emitted `manifest.runtime.channelHubAccount` (`templateCompiler/compiler.cjs` `buildChannelHubAccountPolicy`), resolved client-side by `channelHubAccount/policy.js` |
| Membership / role | `verseModel.fetchActiveMembership*`, `_userCanReadVerse` (`access.isOwner`, `access.role`) |
| Member moderation authority | `moderateChannelHubMember()` `verseService.js:6507` — actions `mute·unmute·kick·ban·unban·set_role`; owner-only set = `ban·unban·set_role`; owner untouchable; no self-moderation |
| Moderation hooks | `moderateVerseProfile()` fired post-write inside `updateProfileDataForSubAccId` (text: displayName+bio+link labels/urls; media: pfp+banner+avatarUrl) |
| Audit | `recordVerseAuditEvent` — `channel_hub_account.updated / .media_updated / .links_updated`, `channel_hub_member.moderated` |
| Presence | `verse_chat_presence.last_seen_at` + `CHANNEL_HUB_CONTEXT_LIMITS.PRESENCE_WINDOW_SECONDS`, projected by `channelHub/context/contextService.js:373` |
| Structured paint authority | `shared/designStudio/logic/valueSchema.mjs` — `parsePaintValue`, `parseValueForSchema`, `paintContrastLowerBound`, `PAINT_MODES`, `PAINT_STOP_LIMITS`, `PAINT_ANGLE_LIMITS` |
| Profile media intake | `POST /verses/settings/profile-media` → `uploadVerseProfileMedia` `verseService.js:14084` → public-bucket URL string |
| Resource Core | `backend-logic/verseArch/resources/**` — `getResourceAccess` issues short-lived links. **Does not own profile media today.** |
| Legacy presentation | `rora-frontend/src/blocks/features/channelHubAccount/**` (Sheet + Card + Editor + LinksEditor + MediaPicker + 5 style variants), mounted as the `channelHubAccount` variant of the shared action sheet |
| Profile-open intent | `OPEN_CHANNEL_HUB_ACCOUNT` — handled at `verseNav.jsx:3519`; emitted by verseStrip, chatBlock, memberList, commandPanelMembersSection, actionSheetBlock, and the Switchboard context adapter (`open_profile` → `contextControlAdapter.js:101`) |
| Focus/inert primitive | `channel-hub/switchboard/focusContainment.js` — `collectFocusableElements`, `resolveWrapTarget`, `isolateModalBackground` |
| DS-R5 profile-surface schema | `shared/designStudio/logic/profileSurfaceSchema.mjs` — already authored, **unregistered** |

---

## 3 · Recon dispositions (all fourteen · §24)

| # | Question | Disposition | Evidence |
|---|---|---|---|
| 1 | Profile document owner and shape | **SCHEMA_VERIFIED.** `verse_sub_accounts.profiledata`, JSONB, Verse-scoped subaccount row. Keys in use: `displayName`, `name` (mirror), `pfp`, `banner`, `bio`, `links[]`, `metadata{identifier, accountKind, recipe, …}`. | `verseModel.js:536-587`, `verseService.js:5887-6022` |
| 2 | Patch semantics + grants | **SCHEMA_VERIFIED.** Two-stage: `normalizeChannelHubAccountProfile` builds a whole next document, then `updateProfileDataForSubAccId` **deep-merges** it into the stored document and writes with `.eq(id).eq(verse_id).eq(user_id)` — the authority scope is in the WHERE clause, so a cross-Verse or cross-user write returns `null` rather than writing. Unknown top-level keys are **rejected** by `channelHubAccountPatchSchema` with `{reason:"unknown_field"}`. No RLS dependency on the key set (service-role client + explicit scoping). **Defect found:** `deepMerge` returns `base` when the patch value is `null` (`verseModel.js:35`), so `pfp: null` / `banner: null` removal is silently a **no-op today**. Recorded in §9 findings; the new patch path uses an explicit empty-string clear instead. | `verseModel.js:34-50, 536-560`; `channelHubAccountPatchSchema.js:46-94` |
| 3 | Concurrency + idempotency | **SOURCE_VERIFIED — ABSENT.** No revision column, no monotonic coordinate, no CAS, no replay key anywhere on the profile write path. This is the **one narrow extension** the brief pre-authorizes (§14.1, §27). Implemented in Pass 2 as two recipe-owned keys **inside the existing `profiledata` document** (`chProfile.revision`, `chProfile.lastWriteKey`) — no DDL, no new table, no new grant. | `verseModel.js:536`; `verseService.js:6228-6329` |
| 4 | Rendition delivery | **SOURCE_VERIFIED.** Profile media is a plain public-bucket URL string produced by `uploadVerseProfileMedia`; Resource Core is a **separate** system that does not own it. Projection carries the display reference itself ⇒ **0 extra requests per open**. See §7 deviation D-P1 for the descriptor treatment. | `verseService.js:14084-14133`; `resources/verseResourceService.js:345` |
| 5 | Identifier editability | **CONTRACT_VERIFIED — never.** `metadata.identifier` is in `FORBIDDEN_METADATA_KEYS`; the normalizer also skips it defensively. UI renders it locked and never sends it. | `channelHubAccountPatchSchema.js:40-44`; `verseService.js:5987` |
| 6 | Withheld self content | **CONTRACT_VERIFIED — self always sees own content.** `redact = (field) => !isSelf && !viewerIsModerator && moderation[field]`. Self and moderators see raw content; ordinary viewers get the neutral withheld state. | `verseService.js:6096-6098` |
| 7 | Historical media shapes | **SOURCE_VERIFIED.** Exactly one shape: a string in `profiledata.pfp` / `.banner`, filtered through `normalizeChannelHubAccountUrl(v, {allowRelative:true})`. Anything the URL policy rejects returns `null`. Mapping is therefore total: safe string → descriptor; `null`/empty/rejected → `absent`. | `verseService.js:6087-6089, 6159-6168`; `schemas/channelHubAccountUrlPolicy.js` |
| 8 | Paint entrypoint | **CONTRACT_VERIFIED — reusable as a library.** `shared/designStudio/logic/valueSchema.mjs` is dependency-free ESM (imports only sibling pure modules) and is already consumed by both `backend-logic` and `rora-frontend`. Consumed directly; **no second implementation, no Config Core involvement.** | `shared/designStudio/logic/valueSchema.mjs`; `presentationResolver.mjs` |
| 9 | Sanctioned colour formats | **CONTRACT_VERIFIED — `hex6` and `hex8` ONLY.** `parseColorLiteral` accepts `/^#[0-9a-fA-F]{6}$/` and `/^#[0-9a-fA-F]{8}$/` and nothing else. **`oklch()` is NOT sanctioned and is out**, exactly as the blueprint's RECON-8 anticipated. | `valueSchema.mjs:285-292` |
| 10 | Paint value semantics | **CONTRACT_VERIFIED.** Discriminator key is **`mode`** (not the blueprint's `type`). Angle: integer, 0–360, `360→0`, out-of-range **rejected** by `assertFiniteNumber` (no clamp, no modulo). focalPoint x/y: finite, 0–1, **rejected** out of range. Stops: 2–5, strictly increasing, positions 0–1; the repo does **not** require first==0 (blueprint §10 does) — repo wins. | `valueSchema.mjs:298-365`; `schemaUtilities.mjs:84-93` |
| 11 | Presence owner + vocabulary | **SOURCE_VERIFIED.** Owner = `verse_chat_presence`; the Channel Hub People projection emits `{state:"active", expiresAt}` or `{state:"offline"}`. Vocabulary is **`active | offline`**. Mapping applied: `active` → presence affordance; `offline`, absent, or **any unrecognised value** → no presence affordance (rendered as the blueprint's `unknown`). No new state introduced. | `channelHub/context/contextService.js:362-375` |
| 12 | Overlay / focus owner | **SOURCE_VERIFIED.** `focusContainment.js` is the Channel Hub's certified focus primitive (R6A) and is reused verbatim for the containment ladder. The *shared* overlay host (`Verse.jsx:401-424`) already stamps `role="dialog" aria-modal` on its own wrapper, which would conflict with "nothing else claims that role" — so the profile overlay mounts as its **own portal** and the shared action-sheet primitive is left completely untouched (blueprint §20 "Keep untouched"). | `focusContainment.js`; `Verse.jsx:369-426` |
| 13 | Unknown-key rollback | **SCHEMA_VERIFIED — safe.** `profiledata` is schemaless JSONB; every reader (`serializeChannelHubAccount`, context/wall/dock services, moderation hooks, share/feed services) reads *named* keys only and ignores everything else. A reverted build reading a document containing `music` / `canvas` / `chProfile` simply does not project them. Deep-merge preserves unknown keys rather than dropping them. | `verseService.js:6082-6195`; `contextService.js`, `wallSummaryService.js`, `dockService.js`, `moderationHooks.js` |
| 14 | Downstream schema dependency | **SCHEMA_VERIFIED — none on the key set.** No migration under `supabase/` or `backend-logic/scripts/sql/` references `profiledata`; no index, generated column, view, or trigger targets it. All 20 code consumers are named-key readers. | `grep -rln profiledata supabase backend-logic/scripts/sql` → no hits |

**Migration verdict (blueprint §19.1): `NO_MIGRATION_REQUIRED` for content**, with all five evidence points satisfied (owner+shape ✓, patch semantics ✓, grants/RLS ✓, unknown-key rollback ✓, no downstream key-set dependency ✓). Concurrency (RECON-3) is resolved **inside the same JSONB document** — still no DDL.

---

*(Sections 4–13 — Pass 1 checkpoint, Pass 2 checkpoint, Pass 3 certification, file inventory, findings, deviations, rollback posture, DS-R5 handoff — are appended as each pass completes.)*

---

## 4 · Pass 1 checkpoint — **GREEN**

Canonical renderer, viewer-safe projection, and legacy presentation replacement.

### 4.1 What was built

**Backend — `backend-logic/verseArch/channelHub/profile/` (new module, 8 files)**

| File | Role |
|---|---|
| `profileContract.js` | the single semantic vocabulary: kind/version, relationships, availabilities, membership states, presence, appearance sources, action ids + severities, the fixed editable-field whitelist, all bounds, the contrast foregrounds, the scrim, and the recipe-owned document keys |
| `profileMedia.js` | the ONE legacy-string → descriptor mapping; opaque `mediaRef`; strict focal-point handling |
| `profileContent.js` | bounded display-name / bio / music normalization — strict rejection, never silent repair |
| `profilePaint.js` | a bounded **call site** for the shared paint authority + the scrim-composited analytic contrast gate |
| `profilePolicy.js` | five legacy card styles → three richnesses; server-derived `editableFields[]` |
| `profileActions.js` | server-derived `availableActions[]`, mirroring `moderateChannelHubMember`'s matrix exactly |
| `profileProjection.js` | the allowlist-shaped viewer-safe envelope + its own bounds assertion |
| `profileModel.js` / `profileService.js` / `profileHandlers.js` / `profileRoutes.js` | column-listed, Verse-scoped data access; authority resolution; public-safe HTTP boundary |

Route added: `GET /verses/:verseId/channel-hub/profile/:subaccountId` (auth + 120/60s rate limit, declared in the route capability registry). The legacy `/accounts/*` pair is **untouched** and still serves its other consumers.

**Frontend — `rora-frontend/src/blocks/features/channel-hub/profile/` (new module)**

`profileContract.js` (safe adapter) · `profileTransport.js` · `profileController.js` (state machine) · `ChannelHubProfileOverlay.jsx` (dialog shell, focus containment, escape ladder) · `profileParts.jsx` (banner, canvas, identity, voice, ledger, music, action rail, skeleton, tombstone, strips, confirmation) · `ChannelHubProfileHost.jsx` · `profileTriggerRegistry.js` · `profile.css` · `index.js` · FIXTURE_ONLY harness.

**Wiring.** `verseNav.jsx` `OPEN_CHANNEL_HUB_ACCOUNT` now sets a `channelHubProfile` target instead of an `overlayOverride`; the host is mounted once inside `VerseContext.Provider`. **The intent is unchanged**, so all seven historical entry points keep working.

**Legacy retirement.** The `channelHubAccount` sheet variant is removed from the action-sheet registry and the eight presentation files plus `verse-channel-hub-account.css` are deleted. The action-sheet primitive itself, the serializer, the patch path, moderation hooks, audit events, self-heal, and roster refresh are all untouched.

### 4.2 Evidence

| Gate | Result |
|---|---|
| `node tests/channelHubProfileProjection.mjs` | **50 passed, 0 failed** — TEST_VERIFIED |
| `node tests/channelHubProfileContractParity.mjs` | **16 passed, 0 failed** — CONTRACT_VERIFIED |
| `profileContract.contract.mjs` | **25 passed, 0 failed** |
| `profileController.contract.mjs` | **18 passed, 0 failed** |
| `npx playwright test channel-hub-profile-p1` | **61 passed, 0 failed** — BROWSER_VERIFIED |
| `npm run check:syntax` (backend) | exit 0 — BUILD_VERIFIED |
| `npm run build` (frontend) | ✓ built — BUILD_VERIFIED |
| `npx eslint` on every new/touched file | 0 errors |

**Evidence index:** `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-profile-overlay-v1-evidence/` — 30 frames covering 7 viewports × 6 viewer scopes × content/system/canvas states, plus focus containment, the destructive confirmation, touch targets and reduced motion. Each frame was inspected visually, not merely asserted (§4.4 records what that inspection caught).

**Request ledger (TEST_VERIFIED, `profileController.contract.mjs`):** explicit open = 1 · fresh same-target re-open = **0** · entering edit = **0** · section/tab change = 0 · polling = **0** · storage writes = **0**.

### 4.3 Regression floor

| Suite | Result |
|---|---|
| `channelHubAccountSerialization` | 24 passed |
| `channelHubAccountPatchSchema` | 11 passed |
| `channelHubAccountManifest` | 10 passed |
| `channelHubAccountRoutes.test` (vitest) | 37 passed |
| `channelHubVariantValidation` | 56/56 passed |
| `channelHubContextContracts` | passed |
| All 46 frontend `*.contract.mjs` | passed, incl. Switchboard runtime + bundle isolation |
| Switchboard browser floor (r3a/r3b/r5b/r6a/r6b) | 117 passed, **4 failed — PRE-EXISTING, see below** |

**AUDIT_MISMATCH (not caused by this execution):** four Switchboard tests fail — r3a "room collapse", r3a "removed message tombstone", r6a "channel change while context is open", r6b "20 unmount/remount cycles". Isolation is proven two ways rather than asserted:

1. **Import-graph proof.** Walking the Switchboard harness entry (`switchboard/__harness__/harnessEntry.jsx`) reaches 44 modules; **none** is `channel-hub/profile/*`, `verseNav.jsx`, or `actionSheetBlock.jsx`. The harness cannot observe any file this execution changed.
2. **Source proof.** `git diff` shows the OWNER has 111 uncommitted insertions / 65 deletions in `SwitchboardChannelNode.jsx` that restructure exactly the tombstone and node-stream markup those specs assert on (`.sbw-node-preview`, `.sbw-node-tomb`). The specs still encode the pre-reconstruction contract.

These belong to the owner's in-flight R8 node-stream work. Per brief §23.4 they were **not** weakened, updated, or otherwise touched.

### 4.4 Defects found and fixed inside Pass 1

| # | Severity | Defect | Fix |
|---|---|---|---|
| P1-01 | **High (accessibility)** | `profile.css` used `var(--sbw-text-dim)` etc. without loading `switchboard.tokens.css`. With the tokens unresolved every quiet label fell back to **black on near-black** — axe reported 25 serious `color-contrast` violations at ratios of 1.09–1.13:1. | The token block is now imported explicitly by `profile.css`, so the overlay never depends on another component having pulled the vocabulary in first. Axe now reports **zero** serious/critical violations across all 18 scenes + the phone sheet. |
| P1-02 | **Medium (evidence integrity)** | The harness fixtures used `data:` image URIs, which the safe adapter correctly refuses — so every "banner and avatar" frame silently rendered the *absent* state while looking plausible. The evidence proved nothing about picture rendering. | Fixtures are now same-origin dev-served SVGs, and a new test asserts both images exist, survived the adapter, and actually loaded (`complete && naturalWidth > 0`). This class of fixture blindness cannot recur silently. |
| P1-03 | **Medium (visible design violation)** | In the full-height phone sheet the plate did not stretch, leaving ~95px of dead space and a visible seam where the canvas scrim stopped short of the panel edge. | The panel is a flex column, the plate grows, and the action rail anchors with `margin-top: auto` (which is inert wherever the plate is content-sized, so desktop spacing is unchanged). |

### 4.5 Checkpoint 1 exit criteria

| Criterion | Status |
|---|---|
| All fourteen recon decisions have source-backed dispositions | ✅ §3 |
| Canonical view renderer works at every target | ✅ 7 viewports captured and inspected |
| Privacy projection is fail-closed | ✅ allowlist-shaped server side, whitelist adapter client side, both proven negatively |
| Legacy Channel Hub profile body is no longer the canonical presentation | ✅ registry entry and 9 files removed; intents preserved |
| Other recipes remain unchanged | ✅ the action-sheet primitive and every other sheet variant untouched |
| No migration or persistence claim was guessed | ✅ `NO_MIGRATION_REQUIRED` carries all five evidence points |
| Tests and evidence pass | ✅ 170 assertions across 5 suites + 61 browser tests |

**Carried into Pass 2 (owner, boundary and solution are unambiguous — brief §21.4):** the `profile.edit` action currently renders but does not yet open edit mode. Its owner is `ChannelHubProfileHost.runAction`, its boundary is the already-issued `viewer.editableFields[]`, and its solution is the Pass-2 draft controller. No other control is inert.

**Verdict: GREEN — continuing automatically to Pass 2.**

---

## 5 · Pass 2 checkpoint — **GREEN**

Integrated editing, authority, picture lifecycle, paint, and the authoritative save.

### 5.1 What was built

**Backend (3 new files, 1 route added)**

| File | Role |
|---|---|
| `profilePatchSchema.js` | the strict patch contract, keyed by the SAME dotted field paths the projection issues — "what you were told you may edit" and "what will be accepted" are one vocabulary by construction. Structured `{reason, field}` rejections; public-safe copy. |
| `profileSaveService.js` | the one canonical writer: derive actor → self subaccount → **re-derive** current editability → strict validation → picture policy → paint + analytic contrast → idempotency replay → compare-and-set → ONE atomic write → refreshed projection |
| (extended) `profileModel.js` | `writeProfileDocument` expresses the CAS as a WHERE predicate on the JSON revision path, so two concurrent saves cannot both match |

`PATCH /verses/:verseId/channel-hub/profile/me` (auth, 10/60s). **`me` is literal and load-bearing:** the target is derived from the authenticated actor's own membership, so no request shape can address another member.

**RECON-3 resolved (the one authorized narrow extension).** The existing writer had no concurrency coordinate and no replay key. Both were added as two recipe-owned keys **inside the existing `profiledata` JSONB document** — `chProfile.revision` and `chProfile.lastWriteKey`. **No DDL, no new table, no new grant, no migration, and no second patch route** — the legacy `/accounts/me` contract is untouched and still passes its own 37 route tests.

**Frontend**

`profileDraft.js` (pure draft: canonical-form dirty tracking, group mapping, client validation, patch shaping, live-preview projection) · `profilePaintClient.js` (a bounded call site for the shared paint authority) · `profileEditParts.jsx` (media control, list editors, canvas studio, save bar, discard confirm) · `ProfileEditor.jsx` (desktop preview+inspector; stacked accordions ≤1023) · `profileEdit.css` · controller extended with the full edit/save lifecycle.

### 5.2 Evidence

| Gate | Result |
|---|---|
| `node tests/channelHubProfileSave.mjs` | **25 passed, 0 failed** — TEST_VERIFIED |
| `node tests/channelHubProfileProjection.mjs` | 50 passed |
| `node tests/channelHubProfileContractParity.mjs` | **20 passed** (now includes the one-gate paint proof) |
| `profileEditing.contract.mjs` | **34 passed, 0 failed** |
| `profileContract` / `profileController` contracts | 25 + 18 passed |
| `npx playwright test channel-hub-profile-p2` | **49 passed, 0 failed** — BROWSER_VERIFIED |
| `npx playwright test channel-hub-profile-p1` | 61 passed (no regression) |
| Backend syntax · frontend lint · production build | clean |
| Bundle isolation | `grep` for harness/fixture markers in `dist/assets/*.js` → **zero hits** |

**Evidence index:** 51 frames total (22 added for editing: 7 viewports, the canvas studio readable/rejected, every failure state, discard confirmation, live preview, validation block, keyboard journey, stacked accordions, save bar).

### 5.3 The security and safety proofs that matter

| Claim | How it is proven |
|---|---|
| An owner/moderator can never edit another member's profile | `channelHubProfileSave.mjs` — the Verse owner acting through the save path writes nothing (403, `writeLog.length === 0`, target's bio unchanged); the projection tests independently show `editableFields: []` for owner/moderator |
| The target is derived, not supplied | every hostile targeting key (`subaccountId`, `userId`, `targetSubaccountId`) is rejected as `unknown_field` with zero writes |
| Editability is re-checked at save time | a policy that stops granting `bio` between open and submit yields `forbidden_field` and no write |
| No partial write | every rejected patch asserts `writeLog.length === 0`, including patches whose *other* fields were valid |
| Stale revision never overwrites | CAS conflict returns 409 + `currentRevision`; the stored value is unchanged |
| Exactly one winner under concurrency | two parallel saves → 1 ok, 1 `REVISION_CONFLICT`, **1 write** |
| A retry writes once | replay returns `replayed: true` with the same revision and **no second write** — and replay is checked *before* CAS, so a lost response can't masquerade as someone else's edit |
| Contrast cannot be bypassed | the parity test runs 13 candidate paints through the **client gate and the server gate** and asserts they never disagree; the browser test asserts a failing paint never reaches the preview and that no "apply anyway/override/force" affordance exists |
| Picture removal actually removes | asserted explicitly, because the legacy `deepMerge` treats `null` as "no change" — removal is expressed as an empty value, not null |
| No draft loss | 5 failure paths × explicit draft assertions, plus offline, authority-loss, reconnect-refresh and validation-block cases |

### 5.4 Defects found and fixed inside Pass 2

All six were caught by this pass's own tests or by visual inspection of the evidence — none by assertion alone.

| # | Severity | Defect | Fix |
|---|---|---|---|
| P2-01 | **High** | `save()` read `canSave` from the draft summary only, which knows nothing about controller state — so a save could be attempted **after authority was lost or while offline**. | `save()` now gates on the snapshot's `canSave`, the same value that enables the button, so the guard and the UI can never disagree. |
| P2-02 | **Medium (draft loss)** | `load()` captured "was editing" *after* setting state to `loading`, so it always read `loading` — every reconnect refresh silently ejected the member from an open editor. | The flag is captured at function entry, before the state moves. |
| P2-03 | **Medium** | `enterEdit()` only accepted `ready_view`, so "Keep editing" after an accepted save did nothing. | `save_accepted` and `save_replayed` are now enterable, against the freshly saved truth. |
| P2-04 | **Medium (unusable control)** | The save bar was `position: sticky` over a scrolling plate, so the **last control in every group** (`Reset to inherited`, `Remove this section`) sat underneath it and could not be clicked at any scroll position. | In edit mode the plate stops scrolling and the editor body scrolls inside it; the save bar is an ordinary flex child. A new test now asserts no control is covered by the close button or the save bar, at all 7 viewports. |
| P2-05 | **Medium (200% zoom)** | `.chpe-accordion` was a shrinkable flex item, so at constrained heights accordions compressed below their content and the next header overlapped the open section's controls. | `flex: 0 0 auto`. Caught only because the overlap test runs at every viewport including zoom200. |
| P2-06 | Low | On phone, the pinned close button overlapped the Preview\|Edit segment. | The segment's width is reduced (not padded — padding would have forced a horizontal scrollbar, which the overflow test then caught). |

### 5.5 Checkpoint 2 exit criteria

| Criterion | Status |
|---|---|
| Self editing is complete | ✅ name, bio, music (note/artists/genres/removal), avatar, banner, focal points, canvas |
| Another member can never be profile-edited | ✅ proven server-side with zero writes, not by hiding UI |
| Resource lifecycle is authoritative | ✅ existing sanctioned intake; descriptors only; staged replacement leaves the accepted picture standing; per-field failure isolated |
| Paint reuses the certified authority | ✅ one schema, one canonicalizer, one contrast function — and a test that the two call sites can never disagree |
| Save is revision- and replay-safe | ✅ CAS + idempotency, both proven including the concurrent-writer race |
| No draft-loss path remains | ✅ 8 distinct non-success paths asserted |
| All server-negative proofs pass | ✅ §5.3 |
| Responsive and keyboard editing work | ✅ 7 viewports, focus containment across 30 tabs, full keyboard journey, ≥44px touch floor |
| No production contract registered | ✅ nothing written to Config Core; DS-R5 remains unregistered |

**Verdict: GREEN — continuing automatically to Pass 3.**

---

## 6 · Pass 3 — certification

### 6.1 Security / adversarial certification — **SECURITY_VERIFIED**

`node tests/channelHubProfileAdversarial.mjs` → **37 matrix rows certified, 0 failed.**

Every row is asserted against the real server code — the projection builder, the read service, the save service, the patch schema, the paint gate. Where the claim is "the client also fails closed", the real frontend safe adapter is imported and driven with a hostile payload. **No row is proven by DOM hiding.**

| Group | Rows certified |
|---|---|
| Viewer & authority | unauthenticated denied · non-member denied · self gets `editableFields` · member gets none · owner gets granted actions only · moderator's owner-only actions absent from the payload · client role/relationship/editability spoof ignored · cross-Verse target denied by the `(verseId, subaccountId)` binding · inactive → restricted · removed → tombstone · no membership → unavailable |
| Field-level privacy | identifier omitted in opaque mode · absent pictures still compose · unmappable/hostile URL → `absent`, never re-exported · moderated → `unavailable` with no reason · **self always receives own withheld content** · no private field in any of 7 relationship projections |
| Client fails closed | injected private field dropped · unknown action id dropped · unknown presence → no affordance · unknown editable path dropped |
| Write path | owner patching another member → rejected, zero writes, target unchanged · cross-Verse write refused · oversized values → field error, **nothing partially written** · markup stripped · URL rejected naming the field · malformed paint rejected with the stored paint untouched · angle 361/−1/720/non-integer rejected **never wrapped** · angle 360 → 0 · focal point out of range **rejected not clamped** · unsanctioned colour rejected · contrast failure blocked · **stop-passing/field-failing gradient blocked** · stale revision conflicts · retry writes once · failed validation writes nothing even alongside valid fields · no error body exposes an internal |

### 6.2 Performance certification — **TEST_VERIFIED**

`profileRequestLedger.contract.mjs` → **17 bounds measured, 0 failed.** Every number below is a measurement against a counting transport, not an intention.

| Operation | Bound | Measured |
|---|---|---|
| explicit open | 1 | **1** |
| re-open with a fresh same-target projection | 0 | **0** |
| entering edit mode | 0 | **0** |
| switching inspector tabs / accordions | 0 | **0** |
| field edits (7 keystrokes) | 0 | **0** |
| leaving and re-entering edit | 0 | **0** |
| resource resolution across 20 renders | 0 | **0** |
| confirmed save | 1 | **1** |
| **4 rapid submits while pending** | 1 | **1** |
| accepted save → profile refetch | 0 | **0** |
| no-op save (clean draft) | 0 | **0** |
| save blocked by validation | 0 | **0** |
| reconnect refresh | 1 | **1** |
| target change | 1 | **1** |
| close | 0 | **0** |
| **idle 250ms (polling probe)** | 0 | **0** |
| **storage writes across a full edit+save cycle** | 0 | **0** |

**Query ledger (server, per open): 5 bounded single-row queries** — `getVerse`, `getActiveMembershipForUser`, `getSubaccount`, `getMembershipBySubaccount`, `getPresenceState`. No query is issued more than once ⇒ **no N+1**. Presence failure is caught and degrades to no affordance rather than failing the profile.

### 6.3 Regression floor

| Suite | Result |
|---|---|
| **All 122 backend `tests/*.mjs`** | **120 pass** · 2 fail — **both pre-existing, see below** |
| **All 48 frontend `*.contract.mjs`** | **48 pass** (incl. 4 new snapshot-stability tests, §9 P3-01) |
| Profile browser certification (p1 + p2) | **110 pass, 0 fail** |
| Adjacent browser floor (Switchboard r3a/r3b/r5b/r6a/r6b, launcher, DS-R3/R4/RP) | **234 pass, 6 fail — all reproduced at pristine HEAD, see §6.3.1** |
| `channelHubAccountRoutes.test` (vitest) | 37 pass |
| Backend syntax · frontend lint · production build | clean |
| Bundle isolation | no harness/fixture/scene marker in `dist/assets/*.js` |

**AUDIT_MISMATCH — 2 pre-existing backend failures, not caused by this execution:**

1. `confidence.mjs` (7/9) — both failures are `ENOENT: no such file or directory … backend-logic/migrations`. That directory does not exist in this checkout; the assertions are about an RLS migration inventory unrelated to profiles.
2. `discoveryLoopBackendWiringContract.mjs` (20/21) — "create path resolves caller role for manager fields", a Discovery Loop concern.

Neither file was modified by this execution (`git status` clean for both) and neither references the profile module (`grep` → no hits).

### 6.3.1 The launcher failures — a real regression I introduced, found and fixed

The adjacent browser floor surfaced 3 failures in `self-verse-command-launcher.spec.ts`. Rather than attribute them, I isolated them in a detached `git worktree` at pristine `HEAD` (no owner changes, no mine):

| Run | Test 177 | Test 308 | Test 331 |
|---|---|---|---|
| pristine HEAD | FAIL | **PASS** | FAIL |
| HEAD + only this execution's frontend changes | FAIL | **FAIL** | FAIL |
| HEAD + this execution + the P3-01 fix | FAIL | **PASS** | FAIL |

Test 308 flipped because of my code. The cause, captured from the live page: `The result of getSnapshot should be cached to avoid an infinite loop` → `Maximum update depth exceeded` → **`#root` rendered empty**. `createProfileController.snapshot()` built a fresh object on every call, and `useSyncExternalStore` compares by reference — so React re-read, saw a new object, re-rendered, forever. Because the host is mounted for **every** Verse, this crashed the whole Verse runtime, not just the profile overlay.

This is precisely the bug class a props-driven browser harness cannot catch: the harness passes a snapshot in as a prop and never calls `getSnapshot` at all. Fixed by caching the snapshot and invalidating it in `emit()`, plus **4 new contract tests** that assert reference stability between changes, a new reference after each real change, stability after every public mutator, and that subscribers receive the same object `getSnapshot` reports.

Tests 177 and 331 fail identically at pristine HEAD and are therefore pre-existing, belonging to the owner's in-flight launcher work (`selfVerseCommandLauncher.jsx` / `.css` are uncommitted). Likewise the 3 Switchboard failures (r3a tombstone, r6a, r6b) reproduce at HEAD.

**Authorized test update (brief §23.4).** Two Design Studio isolation suites failed because their allowlists predate this surface: `profilePaint.js`, `profileContract.js` and `profilePaintClient.js` legitimately name `shared/designStudio/logic/valueSchema.mjs`, which **RECON-9 explicitly sanctions consuming as a library**. The suites already use exact-path allowlists for precisely this case (the DS-R3 Config Core shims), so the same precedent was followed — and the protection was **strengthened, not weakened**:

- a new test, `sanctioned paint consumers reach ONLY the pure logic module`, holds each allowlisted file to a stricter rule than the original blanket regex: it may name **only** `shared/designStudio/logic*`, any concrete module reference must be exactly `valueSchema.mjs`, every `designStudio` **import specifier** must resolve to that module, and it may name **no** registry, runtime, draft store, overlay, harness, or Config Core;
- `designStudioProductionIsolation` additionally asserts each paint consumer carries no Studio machinery and **never exposes** the Studio.

Both suites now pass with **one more test than before** (`designStudioRegistryIsolation` 11/11, was 10 tests with 3 failing; `designStudioProductionIsolation` 12/12).

### 6.4 Accessibility certification — **BROWSER_VERIFIED**

- **26 axe scans**, zero serious or critical violations: 18 view scenes + 7 edit scenes + the phone sheet at 390.
- Exactly one `role="dialog"`, labelled by the display-name `<h2>` via a per-instance id.
- Background inert (`inert` + `aria-hidden`), reversibly, preserving prior attributes.
- Focus containment proven over 30 forward tabs and 12 reverse tabs, in both view and edit.
- The four-rung Escape ladder proven; a pending action or save is never duplicated or abandoned by Escape.
- Every state carries a WORD: EDITED · NO CHANGES · WITHHELD · OFFLINE · CONFLICT · NOT SAVED · NOT PERMITTED · SAVED · READABLE · TOO LIGHT · LOCKED.
- Errors programmatically associated (`aria-describedby` + `aria-invalid`) with a non-colour `!` marker; blocked submit moves focus to the first invalid field.
- Two live regions (polite + assertive) — a single region cannot reliably switch politeness at runtime.
- ≥44px touch targets on phone, asserted across every visible control.
- No control is covered by the close button or the save bar, asserted at all seven viewports.
- Reduced motion removes the widen transition entirely.

### 6.5 Final file inventory

**New — backend** (`backend-logic/verseArch/channelHub/profile/`, 2,095 lines): `profileContract.js` · `profileContent.js` · `profileMedia.js` · `profilePaint.js` · `profilePolicy.js` · `profileActions.js` · `profileProjection.js` · `profileModel.js` · `profileService.js` · `profileSaveService.js` · `profilePatchSchema.js` · `profileHandlers.js` · `profileRoutes.js`

**New — frontend** (`rora-frontend/src/blocks/features/channel-hub/profile/`, ~6,900 lines incl. tests + harness): `profileContract.js` · `profileTransport.js` · `profileController.js` · `profileDraft.js` · `profilePaintClient.js` · `profileTriggerRegistry.js` · `ChannelHubProfileOverlay.jsx` · `ChannelHubProfileHost.jsx` · `ProfileEditor.jsx` · `profileParts.jsx` · `profileEditParts.jsx` · `profile.css` · `profileEdit.css` · `index.js` · 4 contract suites · FIXTURE_ONLY harness

**New — tests/evidence:** 4 backend suites · 2 Playwright specs · `profile-harness.html` · 51 evidence frames · this report

**Modified (bounded hunks only):** `verseController.js` (+2 lines: import + mount) · `verseNav.jsx` (intent → `channelHubProfile` target, host mount, `stripEphemeral`, roster callback) · `actionSheetBlock.jsx` (−1 registry entry, −1 import) · 2 Design Studio isolation suites (§6.3)

**Deleted (legacy presentation only):** `channelHubAccount/{ChannelHubAccountCard,ChannelHubAccountEditor,ChannelHubAccountSheet,LinksEditor,MediaPicker,helpers,policy,styleVariants}` · `verse-channel-hub-account.css`

**Untouched, as required:** the shared action-sheet primitive · `serializeChannelHubAccount` · `patchMyChannelHubAccount` · `channelHubAccountPatchSchema` · `moderateChannelHubMember` · moderation hooks · audit service · self-heal · roster refresh · every Switchboard, Design Studio, Config Core and Resource Core source file.

### 6.6 Owner's links decision — honoured

The legacy card exposed a links list. This profile does not render one. **Existing `links` values are preserved in storage and neither rendered nor destroyed:** `applyPatch` builds the next document from a spread of the stored document, so `links` survives every save untouched, and no code path deletes it. Retiring or migrating links remains a separate, explicit decision.

---

## 7 · DS-R5 handoff — `PROPOSED_NOT_ACTIVATED`

Authored from post-implementation truth. **Nothing here is registered, frozen, or activated.** No Shape Contract was stamped, no recipe instance bound, no Design Studio surface enabled, and Config Core stores nothing about member profiles.

```
surface key                 channel_hub.profile
recipe renderer key         channel_hub.profile.overlay.v1
payload contract key        channel_hub.member_profile
payload contract version    1                      (semver for DS-R5: 1.0.0)

viewer scopes               self · owner · moderator · member · restricted · unavailable
   NOTE: `shared/designStudio/logic/profileSurfaceSchema.mjs` currently declares
   PROFILE_VIEWER_SCOPES = [self, member, public]. The implemented vocabulary is
   SIX values. DS-R5 must widen that enum before this surface can be encoded —
   recorded in §8 as the first prerequisite.

required fields             identity.displayName · identity.avatarAvailability
                            identity.bannerAvailability · membership.membershipState
                            viewer.relationship
optional fields             identity.publicIdentifier · identity.avatarDescriptor
                            identity.bannerDescriptor · content.bio · content.music
                            membership.displayRole · membership.joinedAt
                            membership.presence · appearance.profileBackgroundPaint

absence behaviour           absent sections do not render at all (mode: omit);
                            unavailable sections state it once, in one word,
                            without a reason (mode: safe_literal)

placement key               overlay above the Channel Hub surface, opened by the
                            existing OPEN_CHANNEL_HUB_ACCOUNT intent — never a route
size class                  standard (view) → expanded (edit)
desktop / tablet / phone    880 → 1040 in edit · min(880, 100vw−48) · full-height sheet
responsive behaviour key    single column ≤900 · stacked editing ≤1023 · sheet ≤767

supported states            closed · loading · ready_view · ready_edit_clean
                            ready_edit_dirty · validating · resource_selecting
                            save_review · save_pending · save_accepted · save_replayed
                            save_conflict · save_failed · offline_with_draft
                            authority_lost · permanent_unavailable

member canvas property      appearance.profileBackgroundPaint
   value schema             { kind: "paint",
                              modes: [linear_gradient, radial_gradient, solid],
                              formats: ["hex6"] }
   discriminator            `mode`   (NOT the blueprint's `type` — repo truth)
   stops                    2–5, strictly ascending, positions 0–1
   angle                    integer 0–360; 360 ≡ 0; NO modulo — out of range rejects
   focalPoint               x,y finite in 0–1; out of range REJECTED, never clamped
   colour                   hex6 ONLY — oklch is NOT sanctioned (RECON-8 resolved)
   accessibility authority  paintContrastLowerBound over the whole interpolated
                            field, composited with a fixed scrim
                            (#0C0C0D @ 0.72), against three foregrounds:
                            body #EAEDF3 ≥4.5 · dim #A3ABBA ≥4.5 · focus #F07A4B ≥3
                            indeterminate = failure; no override path exists

mutable property keys       ["appearance.profileBackgroundPaint"]
   (`isForbiddenProfilePresentationProperty` rejects anything naming visibility,
    privacy, editability, role, badge, status, membership or moderation — this
    key clears that filter.)

recipe default source       recipe profile default → resolved Verse treatment
                            → member override → local unsaved preview
preview key needed later    channel_hub.profile.preview          (NOT yet created)
compatibility version       profile_surface v1 — replaces the legacy account-card
                            presentation in Channel Hub only

authority separation        content editing: self only, server-issued field paths
                            member actions: server-authorized descriptors
                            role labels grant nothing
surface switching           none — the recipe renderer is canonical for Channel
                            Hub; no flag, no environment switch, no runtime toggle
```

**Property classification (unchanged from the blueprint, confirmed by implementation):** banner, avatar, display name, identifier, biography and music are **profile content** — they are NOT Design Studio properties and must never become them. The member canvas is **recipe-sanctioned subaccount appearance**. Verse-wide profile treatment remains a future Shape Contract / Design Studio concern.

### 7.1 Exact remaining work before contract freeze

1. **Widen `PROFILE_VIEWER_SCOPES`** in `shared/designStudio/logic/profileSurfaceSchema.mjs` from 3 to the 6 implemented scopes, or map the 6 onto the 3 with a documented projection. **Blocking.**
2. Author the `channel_hub.profile.preview` preview definition and register its loader key — none exists.
3. Register `channel_hub.profile.overlay.v1` with the renderer-key authority (`rendererKeyAuthority.has`).
4. Teach the profile payload authority (`profilePayloadAuthority.supports`) about `channel_hub.member_profile@1.0.0` and its field projection.
5. Decide whether `appearance.profileBackgroundPaint` is themeable at the Verse level; if so, the Verse-resolved tier of the precedence chain needs a real source (it is currently a no-op).
6. Confirm the DS-R5 contract hash input covers the paint value schema so a future colour-format widening is a contract change, not a silent one.

---

## 8 · Deviations from the blueprint (all recorded, none silent)

| # | Blueprint says | Implemented as | Why |
|---|---|---|---|
| D-P1 | `avatarDescriptor { resourceId, rendition, focalPoint }` backed by Resource Core | `{ mediaRef, rendition, src, focalPoint? }` backed by the existing profile-media path | RECON-4: profile media is **not** Resource-Core-owned in this repository — `uploadVerseProfileMedia` writes a public URL into the JSON document, and the member rail, author chips and People pane all already render that value. Re-homing it onto Resource Core is a broad migration outside the authorized boundary (brief §29). `mediaRef` is a non-reversible fingerprint; the descriptor **shape** matches the blueprint so that migration is later a change to `profileMedia.js` alone. |
| D-P2 | paint discriminator `type` | `mode` | The existing structured-paint authority uses `mode`. Repo truth wins over blueprint prose (blueprint §0). |
| D-P3 | presence `active | unknown` | `active` or nothing | RECON-11: the repository's authoritative vocabulary is `active | offline`. `offline`, absent, and **any** unrecognised value all collapse to "no presence affordance" — the blueprint's `unknown` semantics, expressed in the repo's terms. No new presence state was introduced. |
| D-P4 | stops: "first at 0" | 2–5, strictly ascending, in 0–1 | The shared authority does not require the first stop at 0. The authority wins; adding a stricter rule here would be a second paint contract. |
| D-P5 | `member.set_role` in the action set | id reserved, never emitted | The profile is explicitly **not** a role or permission editor (blueprint §1). Role changes stay in the Command Panel's Members section, which already owns that surface. Keeping the id in the closed vocabulary means surfacing it later is one line and no contract change. |
| D-P6 | "the legacy card exposed a links list" | preserved, never rendered | Owner's decision, honoured exactly — §6.6. |
| D-P7 | standalone HTML as visual reference | Switchboard tokens + polished Switchboard source | §1.1 AUDIT_MISMATCH — the named artifact is absent from the repository. |

---

## 9 · Findings by severity

**Critical / High — 3, all found and fixed**

| # | Finding |
|---|---|
| **P3-01** | **`getSnapshot` returned a new object per call, so `useSyncExternalStore` looped infinitely and crashed the ENTIRE Verse runtime** (`#root` empty) for every Verse, not just Channel Hub. Invisible to the props-driven harness. Found by isolating a launcher-spec regression in a pristine-HEAD worktree; fixed by caching the snapshot, with 4 new stability tests. §6.3.1 |
| P1-01 | `profile.css` consumed `--sbw-*` tokens without importing the token block; every quiet label rendered black-on-near-black (25 axe violations at 1.09–1.13:1). Fixed by importing the token block explicitly. |
| P2-01 | `save()` gated on the draft summary, which knows nothing about controller state — a save could be attempted after authority loss or while offline. Now gated on the same `canSave` the button uses. |

**Medium — 6, all fixed**


P1-02 fixture blindness (`data:` URIs silently proved the absent state) · P1-03 phone sheet dead space and canvas seam · P2-02 reconnect refresh ejected the member from an open editor · P2-03 "Keep editing" after save did nothing · P2-04 the sticky save bar made the last control in every group unclickable · P2-05 accordions shrank below content at 200% zoom, overlapping controls.

**Low — 1, fixed**

P2-06 close button overlapped the Preview|Edit segment on phone.

**Residual risks (documented, not defects)**

1. **D-P1 is the main one.** Profile pictures remain public-bucket URLs. The descriptor boundary is in place, but until profile media moves to Resource Core there is no per-read access check, no moderation gate on the *rendition*, and no expiry. The blueprint's §11 access-check table is therefore **partially** satisfied: the URL policy and the moderation snapshot are enforced, resource scope and rendition sanctioning are not applicable.
2. Two pre-existing backend suite failures remain (§6.3) — environmental, unrelated, untouched.
3. Five pre-existing browser failures remain, all reproduced at pristine HEAD (§6.3.1): 3 Switchboard (owned by the in-flight `SwitchboardChannelNode.jsx` reconstruction) and 2 launcher (owned by the in-flight `selfVerseCommandLauncher` changes).
5. **Test-shape lesson worth carrying forward.** The profile harness renders the overlay with an injected snapshot, which is excellent for state coverage but bypasses the host↔controller seam entirely. P3-01 lived exactly there. Any future surface built this way should pair the fixture harness with at least one test that mounts the real host.
4. The Verse-resolved tier of the canvas precedence chain is a no-op until DS-R5 supplies a source.

---

## 10 · Verdict

**GREEN** — implemented, evidenced, and regression-safe.

| Exit criterion (brief §23.6) | Status |
|---|---|
| All three passes complete | ✅ |
| All mandatory states implemented | ✅ 16 states |
| No authority duplication | ✅ one writer, one paint authority, one contrast function, one action authority |
| No privacy leak | ✅ 37 adversarial rows |
| No draft loss | ✅ 8 non-success paths |
| No unsafe Resource storage | ✅ no path, bucket or key ever leaves the server — with D-P1 recorded |
| No duplicated paint/contrast logic | ✅ proven by a gate-agreement test across 13 candidates |
| Accessibility certification | ✅ 26 axe scans, zero serious/critical |
| Responsive certification | ✅ 7 viewports × view + edit |
| Request-count proof | ✅ 17 bounds measured |
| Regression floor green | ✅ with 2 pre-existing failures isolated and evidenced |
| Canonical Channel Hub replacement complete | ✅ unconditional, no flag |
| Other recipes unchanged | ✅ |
| DS-R5 handoff exact but inactive | ✅ §7 |
| No deployment, contract registration, commit, or push | ✅ §11 |

## 11 · Production statement

**No production activation.** No Shape Contract was registered or frozen. No Design Studio surface was activated. No recipe instance was stamped. No migration was written or run — the migration verdict is `NO_MIGRATION_REQUIRED` for content, and the concurrency coordinate lives as two recipe-owned keys inside the existing JSONB document.

**No commit. No push. No pull request. No deployment.** The working tree contains the changes; every pre-existing owner-owned modification was preserved, and no `git reset`, `clean`, `stash`, `checkout`, `rebase`, `amend`, or broad staging command was run at any point in this execution.
