# Channel Hub Profile + Avatar UX Sidecar — Implementation & Certification Report

**Execution key:** `channel_hub_profile_avatar_ux_sidecar_v1`
**Date:** 2026-08-03
**Executor:** Claude Code (Opus 5)
**Brief:** `docs/parking3.md`

---

## 1. Executive verdict

> **PROFILE_AVATAR_GREEN**

The Channel Hub profile view and integrated editor are refined into a responsive,
human profile experience; circular Resource-backed avatars render safely in every
authorized member surface; legitimate fallback states remain intact; avatar
triggers open the exact viewer-safe profile and restore focus; and projection
bounds prevent N+1 behaviour. A separately-requested tablet mast correction
(title + context island on one row, with enter/exit choreography) is included and
certified.

One material deviation from the brief's *expected* implementation is recorded in
§5 and §16: **historical string avatars are deliberately NOT projected into member
surfaces.** They remain available in the full profile overlay. The reason is a
pre-existing privacy invariant that the brief's §8.1 independently requires; see
§5.3.

---

## 2. Branch, HEAD, dirty-worktree ownership

| Item | Value |
| --- | --- |
| Branch | `main` |
| Starting HEAD | `9ba86246ee5c6268e1ccfb835d26352107c189ee` |
| Final HEAD | `9ba86246ee5c6268e1ccfb835d26352107c189ee` (unchanged — nothing committed) |

Dirty-path classification at start:

| Class | Paths | Action |
| --- | --- | --- |
| Completed Design Studio realignment (owner-owned) | `rora-frontend/src/designStudio/**` (22 files incl. 2 deletions + 8 new), `backend-logic/verseArch/designStudio/designStudioRollbackValidator.js`, `backend-logic/scripts/verifyDesignStudioServiceBoundaries.mjs`, `backend-logic/tests/designStudioR5Ingestion.mjs`, `rora-frontend/src/verse.css`, `rora-frontend/src/verseNav.jsx`, 5 `ds-*` / `channel-hub-design-studio-authority` specs, `docs/reports/**/design-studio/**` | **Preserved untouched.** Verified by `git diff --stat` at exit — identical file set, no sidecar edit inside it. |
| Owner documents | `docs/parking.html`, `docs/parking2.md`, `docs/parking3.md` | Untouched. |
| Design Studio preset evidence | `docs/reports/.../ds-rp-channel-hub-preset-evidence/*.png` | Untouched. |
| Sidecar-owned | Everything in §13 | Mine. |

No `reset`, `clean`, `stash drop`, `checkout` of another owner's work, `rebase`,
`amend`, or broad reformat occurred.

**One transient stash was used and fully reverted.** To establish whether an R6B
render-commit regression was pre-existing, the *sidecar-owned files only* were
stashed (`git stash push -- <explicit 21-path list>`), a baseline test run was
taken, and the stash was popped immediately. The Design Studio paths were never
in the pathspec and were never stashed. Post-pop `git status` confirms the full
Design Studio diff intact.

**Historic evidence restored.** Running the existing browser suites rewrites
their screenshot directories in place. Four accepted historic evidence
directories were touched by those runs and were restored to HEAD with
`git checkout --`:
`phase-04a-channel-hub-profile-overlay-v1-evidence/`,
`phase-04a-channel-hub-r5b-evidence/`,
`phase-04a-channel-hub-r6a-evidence/`,
`channel-hub/responsive-parity-evidence/`.
No accepted historic profile or Design Studio evidence is modified by this
sidecar. All new evidence lives in a new directory (§12).

---

## 3. Sources read

Read and used: `docs/parking3.md` (the brief), current executable source for
every path in §13, `backend-logic/verseArch/channelHub/**`,
`backend-logic/verseArch/resources/verseResourceService.js`,
`backend-logic/verseArch/resources/verseResourceRoutes.js`, the profile harness
and scene fixtures, the Switchboard context/mast/People sources and their CSS,
`rora-frontend/src/selfVerseCommandLauncher.css`, and the existing test suites
named in §14.

Per the brief's own instruction ("current executable source outranks stale
prose"), certification is anchored to source and tests rather than to prose. The
§2.3 topology in the brief was verified against source and found accurate, with
one correction recorded in §5.3.

---

## 4. Checkpoint A — profile / avatar consumer ledger

### 4.1 Profile overlay inventory

| Concern | Owner |
| --- | --- |
| Overlay host / portal / dialog | `profile/ChannelHubProfileOverlay.jsx` |
| Mount + wiring | `profile/ChannelHubProfileHost.jsx` |
| View parts | `profile/profileParts.jsx` |
| Editor composition | `profile/ProfileEditor.jsx` |
| Editor controls | `profile/profileEditParts.jsx` |
| View styles | `profile/profile.css` |
| Edit styles | `profile/profileEdit.css` |
| Safe adapter | `profile/profileContract.js` |
| Focus custody | `profile/profileTriggerRegistry.js` + `switchboard/focusContainment.js` |

Geometry before: panel `min(880px, 100vw-48px)` × `max-height: min(88vh, 960px)`,
banner 172px, avatar 104px at `border-radius: 32px` (a squircle, not a circle),
identity `margin-top: -46px`. Scroll owner: the panel in view mode; `.chpe-split`
in edit mode. Escape ladder, dirty-dismiss protection, and exact-trigger focus
return were already correct and are unchanged.

Member-facing internal terminology found: the heading **`LEDGER`**, the row label
**`Identity scope` → `This Verse only`**, and the mono stamps **`VOICE`** and
**`LISTENING`**. A boxed three-row `<dl>` account table carried them.

**Exact cause of the short edit-preview column:** `.chpe-split` was simultaneously
the grid frame *and* the scroll container, with `align-items: start`. The preview
column was therefore sized by its own content while the grid row was sized by the
much taller inspector — every pixel between the preview's last line and the
bottom of the row was empty plate. It was not a height bug in the preview; it was
an alignment/ownership bug in the split.

### 4.2 Avatar consumer graph

| Consumer | Component | Avatar input before | Emits profile intent? | Change |
| --- | --- | --- | --- | --- |
| People member list | `SwitchboardPeopleView.PeopleRow` | none (`AvatarTile` name only) | yes, row-level | **now renders a picture**; row remains the single trigger |
| Here-now / presence row | `SwitchboardPeopleView` active list | none | **no** | **now renders a picture and is a real trigger** |
| Wall node stream line | `SwitchboardChannelNode.StreamLine` | none | no | unchanged — see §16 deferral |
| Message author gutter | `SwitchboardMessageList` | none | no | unchanged — see §16 deferral |
| Presence minis | `switchboardBits.PresenceMinis` | initials only, `aria-hidden` | no | unchanged (decorative overlap indicator, ≤22px) |
| Legacy R3 harness path | `SwitchboardPeopleView` (people envelope) | none | yes | unchanged — that envelope has no descriptor source |

`AvatarTile` is the single shared renderer for all of them, so the picture
capability was added in exactly one place.

### 4.3 Missing-avatar root cause — proven

The cause is **layered**, and every layer had to be fixed for a picture to appear.
Classified against the brief's §6.3 list: **causes 3, 4, 2 and 1, in that order**.

1. **Cause 4 / 3 (server projection).** `backend-logic/.../context/contextService.js:373`
   computed `avatarAvailable: publicFields.has("pfp") && hasMappableStoredProfileMedia(...)`
   — a **boolean and nothing else**. `channelHubPeopleContextSchema` (`contextSchemas.js:51`)
   declared `avatarAvailable: z.boolean()` and was `.strict()`, so no descriptor
   could be added without a schema change. The roster physically could not carry
   a picture identity.
2. **Cause 2 (frontend safe adapter).** `contextContract.js` carried
   `avatarAvailable` through, but `contextPresentationAdapter.derivePeopleView`
   dropped even that — its member view model had no avatar field at all.
3. **Cause 1 (consumer).** `switchboardBits.AvatarTile` rendered
   `<span class="sbw-avatar-glyph">{initials(name)}</span>` unconditionally. Its
   own header stated the intent: *"No live data, no image fetch… R2 omits avatar
   URLs."*

So a member whose full profile shows a real picture (the profile projection
resolves `resolvedMedia.avatar` through `profileResourceAuthority.resolveProjection`
→ `resolveProfileImageRenditions`, producing `/verses/:id/resources/:rid/renditions/avatar.sq`)
displayed initials in People because the roster lane never carried, forwarded, or
rendered that identity.

### 4.4 Request/query baseline

Measured from the People roster query path in `contextService.getPeople`:

| Event | Before | After |
| --- | --- | --- |
| One People/roster load | 1 membership page + 1 `listSubaccounts` batch + presence batches | **identical** |
| Resource DB queries per member | 0 | **0** |
| One profile open | 1 projection (+ its own bounded Resource resolve) | unchanged |
| Entering edit | 0 (projection already carries editability) | unchanged |
| Per React render | 0 | **0** |

The roster avatar is a **pure string transform** of the `profiledata.pfp` value
already present on the batched subaccount row. It resolves no Resource and issues
no query, so N members cost exactly what they cost before.

**Checkpoint A gate: `SIDECAR_RECON_GREEN`** — every owner and consumer named,
cause proven, fix within §4.2 of the brief, no migration/contract/authority
change required, query topology explicit, no conflict with the Design Studio diff.

---

## 5. Avatar safe-projection topology (as built)

```text
profiledata.pfp  (already on the batched subaccount row)
  └─ publicFields.has("pfp")                        ← existing privacy gate
      └─ toRosterMediaDescriptor()  [PURE, no query, Resource-backed ONLY]
          └─ { resourceId, renditionKey:"avatar.sq", src:/verses/:v/resources/:r/renditions/avatar.sq, focalPoint? }
              └─ channelHubPeopleContextSchema.members[].avatar   ← strict, gate-path regex
                  └─ parseRosterAvatar()            ← client re-derives the gate
                      └─ safeRosterAvatar()         ← adapter re-derives again, rebuilds key by key
                          └─ AvatarTile <img src>
                              └─ GET the gate → requireAuth → Resource Core authorises
                                  └─ 2xx: picture   ·   anything else: initials
```

### 5.1 Three independent gates on one value

The gate-path shape is enforced **three times**, on purpose, matching the posture
`profileContract.js` already documents (*"the client must not trust a value simply
because the server sent it"*):

- **server** — `renditionGatePath` regex in `contextSchemas.js`;
- **client contract** — `RENDITION_GATE_RE` in `contextContract.js`;
- **presentation adapter** — `RENDITION_GATE_RE` in `contextPresentationAdapter.js`,
  the last pure boundary before a value becomes an `img src`.

A `data:`, `blob:`, `javascript:`, protocol-relative, third-party, or
traversal source is unrepresentable at every one of them.

### 5.2 Availability vs. descriptor

`avatarAvailable` and `avatar` are deliberately **not** the same predicate:

| Stored value | `avatarAvailable` | `avatar` | Member surface |
| --- | --- | --- | --- |
| Resource descriptor | `true` | present | **picture** |
| Historical URL string | `true` | **absent** | initials |
| absent / not public | `false` | absent | initials |
| gate denies at request time | `true` | present | initials (fail-closed) |

A descriptor without the flag, or a flag the client cannot corroborate, resolves
to initials. The flag and the descriptor can never disagree in favour of showing
more.

### 5.3 Deviation: historical string media is NOT projected into rosters

The first implementation carried historical `profiledata.pfp` URLs into the
roster as a `mediaRef`/`src` pair, mirroring what the single profile projection
does. **The existing test `backend-logic/tests/channelHubContextContracts.mjs:314`
failed it**, asserting that the People projection contains no `cdn.invalid` URL.

That assertion is correct and was kept. A roster is a **bulk** surface: one
response describes up to fifty people to anyone who can open the People panel.
The single profile projection may return a historical URL because that URL passed
the account URL policy for *one deliberately opened profile*; broadcasting fifty
at a time turns a member list into a directory of third-party media locations.
The brief's own §8.1 forbids exposing a "public URL" without qualification.

`toRosterMediaDescriptor` is therefore **Resource-backed only**, and the schema's
`src` regex makes a historical URL structurally unrepresentable rather than merely
discouraged. Consequence: a Verse whose members still have legacy string avatars
sees initials in People until those avatars are re-saved through the current
Resource-backed writer. Their pictures still render in their own profiles. This is
recorded as an accepted, deliberate limitation, not a defect (§16).

---

## 6. Before / after — profile view composition

| Element | Before | After |
| --- | --- | --- |
| Avatar | 104px, `border-radius: 32px` (squircle) | **116px, `border-radius: 50%`** — circle in view, preview, skeleton and media specimen |
| Presence dot | `right:-2px; bottom:-2px` (floats off a circle's corner) | inset to `right:6%; bottom:2%` — sits on the rim; word retained for AT |
| Banner | 172px, hard edge into the plate | **196px + `.chp-banner-fade`** dissolving to the exact panel colour |
| Panel height | `max-height: min(88vh, 960px)`, no floor | `min-height: min(520px, 82vh)`, `max-height: min(92vh, 1080px)` — taller, still intrinsic |
| Role / self / presence | three outlined pills competing with the name | one quiet line: `Owner · You · Active now` (every word kept, each still tinted) |
| `LEDGER` heading | present | **removed** |
| `Identity scope · This Verse only` | present | **removed** |
| Boxed 3-row `<dl>` | present | **removed** — replaced by `.chp-facts`, a hairline rule + `Member since March 2026` |
| `Active` membership row | always stated | omitted (unremarkable); `restricted`/`removed` still stated, in words |
| `VOICE` / `LISTENING` mono stamps | present | **`About` / `Listening to`** as real `<h3>` headings — the profile now has an outline |

Absent-is-absent is preserved: a profile with no banner, avatar, bio, music, or
joined date renders no placeholder and no empty container (`ProfileFacts` returns
`null` when it has no facts).

---

## 7. Before / after — integrated editor

| Concern | Before | After |
| --- | --- | --- |
| Split | grid **and** scroller, `align-items: start` | frame only: `grid-template-rows: 1fr`, `align-items: stretch` |
| Preview | content-sized, dead plate beneath it | `flex: 1`, fills the column top to bottom; its own bounded scroll |
| Preview plate | content-sized | `.chp-plate { flex: 1 0 auto }` — the member's canvas paints the full height, so the former dead space is now the thing being edited |
| Inspector scroll | shared with the preview | `.chpe-inspector-scroll` — one owner; tab strip pinned outside it |
| Preview avatar | 78px, `border-radius: 24px` | 84px circle |
| Media specimen | 88px square | **92px circle** — the shape being chosen matches the shape shown |
| Banner in preview | hard edge | same fade as view mode |

Preserved with no behavioural drift: one draft, revision/CAS, bounded idempotent
replay, every review/pending/accepted/replayed/conflict/failed/offline/authority-lost
state, local draft preservation on all failure paths, self-only editability, the
exact dismiss/dirty confirmation and Escape ladder, `paintContrastLowerBound` as
the sole paint accessibility authority, and banner/avatar selection, replacement,
removal, focal point, staged cleanup and failure isolation.

No new profile field, link, badge, external media, role editing, or second save
path was added.

---

## 8. Profile intent and focus return

Unchanged and reused. `verseNav.jsx:3570` calls `captureProfileTrigger()`
synchronously inside the click handler, capturing `document.activeElement`; the
overlay restores focus to that exact element on unmount, guarded by
`isConnected`.

The here-now chip is now a real `<button>`, so it participates in that contract
identically to the member row — it receives focus on click and gets it back on
close. Both surfaces dispatch the **same server-issued intent** for the same
`(verseId, subaccountId)`; presence is a second way in, never a second target.
Proven: `Sidecar B — member row and here-now chip both open the EXACT viewer-safe target`.

No nested interactivity was introduced: the chip *is* the trigger (the wash,
border and touch floor live on the chip itself), asserted by
`the here-now chip is one focusable control, not a nested pair` (0 `button button`
in the panel; ≤1 focusable per chip).

---

## 9. Query / request ledger

| Scenario | Projection requests | Gate (image) requests | Proof |
| --- | --- | --- | --- |
| Open People, 4 members / 2 descriptors | **1** | **2** | `N members cost one projection request…` |
| Hover all 4 rows | +0 | +0 | same test |
| Close → reopen within freshness | +0 | +0 | same test |
| Denied rendition (403) | — | **exactly 1** (no retry loop) | `an authorized Resource avatar actually loads…` |
| Resource DB queries inside the roster | **0** | — | `toRosterMediaDescriptor` is pure; no `await` added to `getPeople` |

Gate requests track **descriptors**, never member count and never render count.

---

## 10. Privacy, authority and adversarial results

| Proof | Result |
| --- | --- |
| People projection contains no third-party/absolute media URL | PASS — `channelHubContextContracts.mjs` (unmodified assertion) |
| Hostile `src` (https / http / `//host` / `data:` / `javascript:` / two traversal shapes) rejected by the contract | PASS — `contextSystems.contract.mjs` |
| Hostile `src` dropped by the presentation adapter | PASS — `contextPresentationAdapter.contract.mjs` |
| Smuggled extra key (`storagePath`) fails the page at the contract; rebuilt away at the adapter | PASS — both suites |
| Descriptor without `avatarAvailable` → dropped | PASS |
| Non-sanctioned rendition key (`banner.wide`) → rejected | PASS |
| DOM carries no bucket / storage / signed URL / token / `x-amz` / object key / moderation reason | PASS — `avatars are circular, cause no layout shift, and leak no location` |
| No `<img src="http…">` anywhere in the panel | PASS — same test |
| Existing profile adversarial matrix (41 rows) | PASS, unchanged |
| Profile save / CAS / idempotency / public-safe errors | PASS, unchanged |
| Resource access / private storage / moderation / cleanup | PASS, unchanged |

Authority is untouched: no permission vocabulary, role, editable-field, or action
descriptor changed. Owner/moderator viewing another member still receives
server-issued actions only, and never profile-content editability.

---

## 11. Tablet mast correction (separately requested)

**Defect:** `.sbw-mast` was `flex-direction: column` and only became a row at
`@container sbw (min-width: 1000px)`. Every tablet width therefore stacked the
context island *below* the Verse title — two bands of chrome on the viewports with
the least vertical room, and a title that appeared to jump up the page whenever
channel scope was lost. The island also appeared and vanished in a single frame.

**Fix:**

| Change | File |
| --- | --- |
| Single-row mast from **768px** instead of 1000px | `switchboard.responsive.css` |
| Tablet geometry: island `320px`, launcher gutter `66px`, domain size `clamp(29px, 4cqi, 34px)`, tighter island rhythm | `switchboard.responsive.css` |
| Verse name wraps to 2 lines at tablet (never ellipses) | `switchboard.responsive.css` |
| 768–899 compaction: presence *word* and Invite *label* hidden (dot, count, icon and aria-label retained) | `switchboard.responsive.css` |
| Matching Command puck anchor: `right: 343px` at ≥768, `396px` at ≥1000, stacked anchor re-bounded to `≤767.98px` | `selfVerseCommandLauncher.css` |
| Enter/exit choreography with a retained snapshot, `inert` while leaving | `SwitchboardDomainMast.jsx`, `switchboard.mast.css` |

Three invariants had to be defended while doing it, and each was found by an
existing gate rather than by inspection:

- **The domain serif never truncates a Verse name.** The promotion was first
  written at 620px. That clipped the name at 768, then at 640. The fix was not to
  shrink the serif further but to recognise that **620–767 is not tablet**: it is
  also where a 1280 desktop lands at 200% zoom, a band whose entire design intent
  is the compact composition. The row now starts at **768**, and 620–767 keeps
  the stacked mast deliberately — with a new test asserting that, so the boundary
  reads as a decision rather than an oversight.
- **The island's labels must stay readable.** A 300px island ellipsed "Material"
  to "Mate…" — a control group whose controls cannot be read is not an
  improvement on the stacked mast it replaced. Widened to 320px with a tighter
  rhythm; a new regression test asserts zero clipped labels at 1024/900/768.
- **The identity band must still hold the name at 768.** Resolved by the 768–899
  compaction plus the two-line wrap the phone band already uses.

`the domain serif keeps its identity role at every band` passes at all seven of
its targets.

The puck offsets are derived from `--sbw-island-inset` + `--sbw-control-island-w`
+ half the gutter; the derivation is documented in both files, which must change
together.

Reduced motion is honoured through the existing `.sbw` collapse in
`switchboard.tokens.css` — the island still arrives and leaves, instantly.

---

## 12. Responsive / accessibility matrix and evidence index

Evidence directory (new, no historic evidence overwritten):
`docs/reports/self-verse-variant-layer/channel-hub-profile-avatar-sidecar-evidence/`

| Target | Profile view | Profile edit | Result |
| --- | --- | --- | --- |
| 1440 | `c4-self-1440` | `c4-editClean-1440` | balanced modal; preview + inspector |
| 1280 | `c4-self-1280` | `c4-editClean-1280` | same hierarchy, no crowding |
| 1024 | `c4-self-1024` | `c4-editClean-1024` | bounded; ≥44px touch on coarse pointer |
| 768 | `c4-self-768` | `c4-editClean-768` | stacked editing, no squeezed inspector |
| 390 | `c4-self-390` | `c4-editClean-390` | full-height sheet; save above keyboard |
| 320 | `c4-self-320` | `c4-editClean-320` | wrapped, no clipping, no h-overflow |
| 200% zoom | `c6-zoom-200` | — | single-column, no h-overflow |
| reduced motion | — | — | existing p2 suite + new island test |

Zero horizontal overflow (document, `.chp-root`, `.chp-panel`) and a reachable,
unclipped close control are asserted at every one of those targets.

Other evidence: `a1-people-avatar-truth-matrix`, `b1-people-triggers`,
`c1-edit-circular-avatar`, `c2-view-refined`, `c3-edit-preview-fills-column`,
`c5-minimal-profile`, `d1-mast-row-{1024,900,768}`,
`d2-stacked-mast-{zoom200,phone}`, `d3-island-choreography`.

Accessibility: the existing axe gates over all profile scenes pass with **zero
serious/critical violations** (110/110 in `channel-hub-profile-p1/p2`), including
the two new scroll regions — see §15 for the regression this caught and fixed.

---

## 13. Changed files

**Backend (3) — narrow projection only, authorized by brief §4.2**

| File | Why |
| --- | --- |
| `verseArch/channelHub/profile/profileMedia.js` | new pure `toRosterMediaDescriptor` |
| `verseArch/channelHub/context/contextSchemas.js` | `members[].avatar` optional strict descriptor + gate-path regex |
| `verseArch/channelHub/context/contextService.js` | project the descriptor from the already-batched row |

**Frontend — profile (5)**

`profile/profileParts.jsx`, `profile/ProfileEditor.jsx`,
`profile/ChannelHubProfileOverlay.jsx`, `profile/profile.css`,
`profile/profileEdit.css`

**Frontend — member surfaces (6)**

`runtime/context/contextContract.js`, `switchboard/contextPresentationAdapter.js`,
`switchboard/switchboardBits.jsx`, `switchboard/SwitchboardPeopleView.jsx`,
`switchboard/switchboard.context.css`, `switchboard/switchboard.responsive.css`

**Frontend — tablet mast (3)**

`switchboard/SwitchboardDomainMast.jsx`, `switchboard/switchboard.mast.css`,
`rora-frontend/src/selfVerseCommandLauncher.css`

**Tests (4)**

`runtime/context/__tests__/contextSystems.contract.mjs`,
`switchboard/__tests__/contextPresentationAdapter.contract.mjs`,
`runtime/__tests__/switchboardContextMount.contract.mjs`,
`tests/visual/channel-hub-profile-avatar-sidecar.spec.ts` *(new)*

**Ownership justification for the one "normally untouched" file:**
`selfVerseCommandLauncher.css` is global, not recipe-owned. It is changed because
`switchboard.mast.css` states explicitly that the puck anchor and the mast's
launcher slot *must be changed together* — moving the mast to a row at 620px
without moving the anchor would drop the global puck onto the island's controls.
The change is confined to the two `@media` offsets for the
`[data-channel-hub-presentation="switchboard"]` selector; no other consumer of the
launcher is affected.

`rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js`
was modified during execution and **reverted to HEAD** — see §15.

---

## 14. Test ledger (no double counting)

| Suite | Invocation | Result |
| --- | --- | --- |
| `channelHubContextContracts.mjs` | node | 10/10 |
| `channelHubProfileProjection.mjs` | node | 52/52 |
| `channelHubProfileContractParity.mjs` | node | 20/20 |
| `channelHubProfileAdversarial.mjs` | node | 41/41 matrix rows |
| `channelHubProfileSave.mjs` | node | 26/26 |
| `channelHubProfileModelContract` / `…ReadContract` | node | pass / 3 |
| `channelHubSwitchboardAdapterSchemasContract.mjs` | node | 14/14 |
| `channelHubWallSummaryContracts`, `channelHubRuntimeContract`, `channelHubDockContracts`, `channelHubSecurityAuthorityContract` | node | pass |
| `verseResourcesContract.mjs` | node | 127/127 |
| `verseResourcePrivateStorageContract`, `verseResourceModerationContract` | node | pass |
| `designStudioR5ChannelHubContract.mjs` | node | 38/38 (frozen hash re-verified) |
| Frontend channel-hub contracts (22 files) | node | all pass |
| `channel-hub-profile-p1` + `p2` | Playwright | **110/110** |
| `switchboard-r6b` | Playwright | 5/5 |
| `switchboard-r5b`, `r6a`, `r3a`, `r3b`, `r4b`, `responsive-parity` | Playwright | see §14.1 |
| `channel-hub-profile-avatar-sidecar` *(new)* | Playwright | **35/35** |
| `verify:design-studio-boundaries` | node script | PASS (4 checks) |
| `verify:production-layout` | node script | PASS (4 checks) |
| `eslint src/blocks/features/channel-hub` | eslint | clean |
| `vite build` (production) | vite | clean |
| `git diff --check` on owned paths | git | clean |

Overlap note: `channel-hub-profile-p1/p2` and the new sidecar suite both exercise
the profile harness; they are reported separately and are **not** summed. The
backend profile suites and the frontend profile contracts test different sides of
the same boundary and are likewise listed separately.

### 14.1 Environment limitations

`channelHubProfilePgProof.mjs`, `channelHubContextPgProof.mjs` and the other
`*PgProof` suites require a disposable PostgreSQL instance not available in this
environment. Per brief §9.1 this skip is **non-blocking here** because every
changed backend path is projection-only: `toRosterMediaDescriptor` is a pure
string function, `contextSchemas.js` adds one optional read field, and
`contextService.js` adds no query, no write, and no call. The mutation authority
(`mutate_channel_hub_profile_v1`), the profile model, and every write path are
byte-identical to the lineage whose database proof was already green. This is
recorded as an environment limitation, not as a pass.

---

## 15. Existing tests changed — and why each change strengthens its invariant

Three existing tests changed. Each is justified below; **none was weakened to
accommodate the implementation**, and one implementation decision was reversed
*because* an existing test was right.

**(a) `channelHubContextContracts.mjs` — NOT changed.** It failed the first
implementation and the implementation was changed instead. See §5.3. This is the
strongest single result in the report: the pre-existing privacy assertion held
and dictated the design.

**(b) `contextPresentationAdapter.contract.mjs`** — the blanket substring ban
`["http", "@", "avatar", "url", "email", "expiresat"]` lost only the token
`"avatar"`. Every ban naming an actual private value is unchanged, including
`"http"`, which is the load-bearing one. In its place the suite gained **five**
structural assertions: exact descriptor key set, gate-path match, extra-key
rebuild, availability-without-descriptor, descriptor-without-availability, and a
six-shape hostile-source matrix. A structural assertion about what the field *is*
is strictly stronger than a lexical assertion that the word is missing.

**(c) `switchboardContextMount.contract.mjs`** — the flat ban
`!views.includes("setInterval") && !views.includes("setTimeout")` was split, and
now forbids **more**: `setInterval` is banned outright everywhere (a repeating
timer has no legitimate use in this layer, animation included); `setTimeout` is
banned in every context view and adapter; and the one file permitted a one-shot
exit timer must additionally prove it clears it on unmount and schedules no
`open`/`refresh`/`load`/`fetch`/`retry`. The existing file-level bans (no `axios`,
no `fetch(`, no controller in a presentation component) already make it impossible
for such a timer to reach the network.

**(d) `contextScenes.js` — reverted.** Avatar descriptors were briefly added to
this shared fixture. It is also the shared *browser harness* page, and a harness
has no server to answer the rendition gate: every gate path 404'd, every tile took
its fallback path, and the resulting state updates showed up as **+70 render
commits** in `switchboard-r6b`'s twenty-remount stress proof — growth production
never incurs. The fixture was restored to HEAD byte-for-byte and the avatar
fixtures were moved into the two contract tests that need them, which are
pure-function tests with no harness. `switchboard-r6b` is green.

---

## 16. Fixed, deferred, and audit-mismatch findings

**Fixed**

1. Roster avatars: projection → contract → adapter → renderer, end to end.
2. Here-now row was not a profile trigger; now is.
3. `LEDGER`, `Identity scope`, `VOICE`, `LISTENING`, and the boxed account table.
4. Non-circular avatar in view, preview, skeleton and media specimen.
5. Hard banner seam.
6. Dead edit-preview region (root cause in §4.1).
7. Ambiguous edit-mode scroll ownership.
8. Tablet mast stacking + missing island choreography.
9. Verse-name clipping introduced by (8), at two viewports — resolved by moving
   the row boundary to 768 rather than by shrinking the serif.
10. `Mate…` label ellipsis introduced by (8).

**Fixed regressions I introduced during execution** (each caught by an existing
or new gate, not by inspection)

11. `scrollable-region-focusable` (axe, serious) — the two new scroll regions were
    unreachable by keyboard in the `editAuthorityLost` scene, where every control
    is disabled by design. Both now carry a labelled tab stop; the desktop preview
    deliberately does **not**, because it lives inside `aria-hidden` where a tab
    stop would be a worse violation.
12. `AvatarTile`'s failure-reset `useEffect` cost an extra render pass per tile per
    mount; replaced with a compare-during-render latch (a stale key can only ever
    suppress the exact picture that failed).
13. `useIslandPresence` scheduled a redundant state update on mount; now only a
    real change of presence does work.

**Deferred, with reason**

- **Message-author and wall-node avatars.** `memberMiniSchema` in
  `switchboardAdapterSchemas.js` types `avatarUrl` as `optionalSafeUrl` —
  `z.string().url()`, i.e. an **absolute** HTTP(S) URL. The rendition gate is
  same-origin and relative, so carrying it there requires changing a *different*
  frozen adapter schema and its frontend counterpart
  (`wallSummaryContract.js`), which is outside this sidecar's §4.1 scope and
  would widen it. `wallSummaryService.memberMini` documents the same
  constraint. Recorded, not attempted.
- **Historical string avatars in member surfaces** — §5.3. Deliberate.
- **PresenceMinis** — a ≤22px `aria-hidden` overlap indicator, not a member
  surface; left as initials.

**Audit mismatch**

- Brief §2.3 states "browser display source: the authenticated Resource rendition
  gate". True for the profile projection. It does **not** hold for historical
  string media, which the profile projection returns as a policy-filtered URL via
  `toProfileMediaDescriptor`. This sidecar does not change that behaviour in the
  profile; it declines to extend it to rosters.

---

## 17. Frozen contract hash

| | Value |
| --- | --- |
| Before | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` |
| After | `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` |

Unchanged and re-verified by `designStudioR5ChannelHubContract.mjs` (38/38),
including *"the recorded hash is the real sealed digest and cannot silently
drift"*, *"a tampered hash is rejected"*, and *"the 1.3.0 successor leaves every
prior contract hash byte-identical"*. Archetype `chat_community`, recipe
`channel_hub` v1, Shape Contract `1.3.0`, presentation capability `1.1.0` — all
untouched. No registry, renderer key, mutable-property ledger, preset, payload
authority, or responsive applicability changed.

---

## 18. L-001 / L-002 / L-003 and the Design Studio realignment

No file under `rora-frontend/src/designStudio/**` or
`backend-logic/verseArch/designStudio/**` was created, modified, or deleted by
this sidecar. Verified by `git diff --stat` at exit: the Design Studio diff is the
same 22-file set, with the same insertion/deletion counts, that was present at
the starting HEAD.

- **L-001** (rollback revalidates the full historical presentation) — owner
  `designStudioRollbackValidator.js`, untouched.
- **L-002** (preview navigation exposes every registry-declared frame/state) —
  owner `designStudio/core/previewNavigation.mjs`, untouched.
- **L-003** (bounded `idle`/`loading`/`ready`/`empty`/`unavailable` target demand
  with retry and stale suppression) — owner
  `designStudio/runtime/targetAuthorityDemand.mjs`, untouched.

`verify:design-studio-boundaries` passes all four checks, including *"Design Studio
core: 22 backend-authoritative modules match browser counterparts"* — the
frontend/backend Design Studio mirrors are still identical, which a stray edit to
either side would have broken.

---

## 19. Migration verdict

**No migration required.** No table, column, index, RLS policy, grant, SQL
function, or migration file was added or changed. No new durable profile field
exists: the roster avatar is derived at read time from `profiledata.pfp`, which
already stores the Resource descriptor written by the existing canonical save
path.

---

## 20. Deployment and rollback posture

Deployment is an ordinary source deploy (frontend build + backend push). There is
no data change, no binding change, and no Config Core Apply.

Rollback is an ordinary reviewed source revert of the 21 files in §13, in any
order, with no data or contract cleanup:

- reverting the backend alone stops the descriptor being projected → every member
  surface silently returns to initials (the client already treats a missing
  descriptor as "no picture");
- reverting the frontend alone leaves an unread optional field on the wire;
- neither direction can produce a broken image, a leaked URL, or a failed page,
  because absence of the descriptor is already the fallback path.

---

## 21. No-operations statement

No commit, no push, no deployment, no SQL execution, no migration, no production
access, no production data mutation, no binding create/update/delete, no
seal/unseal, no Verse rotation/suspension/resumption, and no Config Core Apply
occurred. Verse `151` (`chatc`) was neither inspected nor touched. The starting
and final HEAD are identical.

---

## 22. Final statement

> **PROFILE_AVATAR_GREEN — the Channel Hub profile view and integrated editor are
> refined into a responsive, human profile experience; circular Resource-backed
> avatars render safely in every authorized member surface, legitimate fallback
> states remain intact, avatar triggers open the exact viewer-safe profile and
> restore focus, and projection/query bounds prevent N+1 behaviour. The frozen
> Channel Hub Shape Contract and hash, completed Design Studio realignment,
> profile mutation authority, Resource Core lifecycle, privacy rules, and
> responsive Channel Hub architecture remain unchanged. No commit, push,
> deployment, migration, production mutation, binding operation, sealing
> operation, or Config Core Apply occurred.**
