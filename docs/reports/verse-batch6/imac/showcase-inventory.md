# Showcase — source inventory ahead of unit E

21 October 2026 UTC. B6-1.14 **in progress, C only**. This source inventory was published before the physical round. See the subsequent [Showcase direction and physical findings](showcase-direction.md); owner acceptance remains pending. Base `dec33f2181d378b97cae4d62e7281a672d27692d`; Showcase recipe/Studio directories equal Android `6e5a0d72c0545706600f7ccc3fa2bee2c1d61bf4`. Server source/contract dependency `a8c3ee5a71935a628f619ef08967517e3d52c70c`, C6-REG/C6-CMD.SC/DS. [Exact source hashes and appearance inventory](evidence/channel-hub/).

MAIN UI TOUCHED: none. NEW SYSTEM: none. Showcase remains a gallery of works and media. The detailed design/physical checkpoint follows Channel Hub; Reader defects are not copied into a Showcase physical ledger.

| Registered locked layout | Actual root under `rora-frontend/src/blocks/features/showcase/` | Existing composition worth preserving | Next phone design question |
|---|---|---|---|
| `showcase.layout.homeRail.v1` | `roots/ShowcaseHomeRailRoot.jsx` | Standing index, featured stage, horizontal works shelves; phone five bottom destinations | Featured work and useful collection on arrival; native identity/exit and bottom destinations must coexist without covering art. |
| `showcase.layout.promenade.v1` | `roots/ShowcasePromenadeRoot.jsx` | Exhibition-like featured room; aspect-honest promenade; labelled Rooms navigation sheet | Preserve a walk through works, not a generic grid. Fit wall text/navigation without shrinking the art into a small card. |
| `showcase.layout.cabinet.v1` | `roots/ShowcaseCabinetRoot.jsx` | Provenance mast, index/filter and structured catalogue records; phone one-column records | Keep medium/year/series/material/artist information useful and visually distinct from Promenade. |

`presentation/showcaseLayoutCatalog.js` is data-only and used by creation. `showcaseLayoutRegistry.js` mounts exactly one fixed root; unknown values render `ShowcaseLayoutUnavailable`. Only absence defaults to Home Rail via `showcaseLayoutIdFromProjection`. Stored lock is `runtime_flags.showcase.layoutId` under recipe `gallery_showcase / showcase_wall / 1`; no mutable selector. Promenade/Cabinet place their own setup surface; `ShowcaseHost` owns setup truth for all roots. Preserve that distinction so a fixed Home Rail setup bubble cannot cover another root's identity.

## Runtime, content and media

- `ShowcaseHost.jsx` / `useShowcaseRuntime.js` own runtime, works, section, selected series/work, search, composer, discussion and resources above the chosen root. Secondary components include `ShowcaseWorkView`, `ShowcaseDiscussion`, `ShowcaseComposer`, `ShowcaseMaterialsShelf`, `ShowcaseAbout`, `presentation/ShowcaseDialog` and shared layout parts.
- `showcaseWork.js` maps canonical work fields: title, statement/story, medium/year, series, credits, featured placement, visibility, materials and actual author. Artist/Verse owner/member persona/Main profile are not interchangeable.
- `ShowcaseWorkPlate.jsx` is the shared collection renderer and one activation target. `showcaseImage.js` accepts server-projected `resource`, `legacy_public`, or `unavailable` image descriptors. Resource gates re-prove work visibility; preserve delegated/protected images and actual dimensions/orientation. An unavailable image gets its honest state, never a public URL guess or Main avatar fallback.
- Source supports **image-led work authoring**: `ShowcaseComposer` requires an image for a new work, stages through Resource Core, uses `accept="image/*"`, and preserves draft/staged media on unresolved failure. `ShowcaseWorkView` renders a protected image, with linked material kinds image/PDF/file/link/text. **This audit did not establish video-work playback/authoring**. Do not infer a video work model from the broad brief's media examples or add one under a visual refactor.
- Main's Joined Feed, Saved, Profile, Look Into and shared discussions may reuse recipe renderers/props. Preserve B5 authorized image target resolution, timestamp/edited-suffix and native work/discussion identities. A Verse-side component that changes Main presentation violates V14.

## Existing command and configuration contract

| Task | Source/authority | Required disposition |
|---|---|---|
| Open works/series/materials and selected work/discussion | C6-CMD.SC; host section and canonical native runtime | Gallery → work → discussion → same gallery/series position, keyboard safe. No duplicate Main-only discussion. |
| Publish/edit/feature work | Owner/capability, existing Showcase work endpoints and Resource staging | Truthful pending/held/conflict/error; fresh authorized read after success; no blind create retry or field loss. |
| Add material | Owner `resources.manage`, Resource Core create + attach | Show “created, not attached” partial state; preserve resource data and retry authority. |
| Setup tasks | Host consumes server-derived progress | Preserve SC-1/SC-2 wiring contracts. Repairs in source are not evidence of deployed API state. |
| Wall statement (**SC-3**) | Ready server contract, client editor missing at base | Save `PATCH /verses/:id/admin/config` with `builder_config:{tagline}` and idempotency key. Never send partial `showcase` object: shallow merge would replace hero/background/search settings. Empty statement retains description fallback. |
| Studio | Exact descriptor + owner, dry-run/apply revision/key | Both V1/V2 and unbound remain valid; no binding conversion. |
| Moderation, people, invitations, lifecycle | C6-CMD.SH plus applicable SC capabilities | Actual pages and authorized outcomes; report privacy projection and unresolved SR6 recovery findings remain explicit dependencies. |

**Appearance:** evaluating production raw contracts shows **15 declared surfaces /13 editable coordinates in both V1 and V2**. [Exact coordinate JSON](evidence/channel-hub/appearance-coordinate-inventory.json). Editable groups: shell interface font; home-rail background/title font; rail-section background/title font/color; wall background; Verse identity font/color; works-heading font/color; featuring-heading font/color. Work plate, story, series, artist, materials, composer, discussion and composition are declared fixed/protected consumers with no independent editable coordinates. V2 widens typography/corrects large identity-title contrast; it does not authorize arbitrary property expansion or changing normal text floors.

**Original follow-up plan (partly completed by the linked supplement):** inspect each layout's primary journey with authorized portrait/landscape/unavailable media; verify that current configuration carries to detail/discussion/Studio/menu/error; measure keyboard and focused-field visibility under NR-1 on the integrated source. Add a same-layout/two-Verse board with actual presets. Apply Aesthetic's whole-journey ownership, navigation and clear exit through Showcase's own media/provenance purpose, never its assets or social controls.

Public Showcase wall policy (owner Q4) remains pending; no authority/projection change is proposed here. CH-L1 grants and Main-seam mute decisions are separate. The subsequent direction report supplies partial iPhone observations and all three layout boards. B6-1.14 remains in progress for missing fixtures, Android and checkpoint acceptance; no implementation claim.

VERSE DIRECTION: D4/D5/D7/D9/D10 source constraints advanced; all physical and design acceptance checks remain open for Showcase.

Native attribution precision from the subsequent trace: `showcaseRuntimeModel.normalizeRuntimeWork` carries server `artist`, while `showcaseWork` is the older Feed adapter with `author`. The native server currently projects the canonical Verse artist persona under owner-only publication. Keep that identity distinct from official Verse name/Main profile; do not infer multi-author publishing from this inventory.
