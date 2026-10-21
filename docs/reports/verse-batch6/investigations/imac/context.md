# Reader mobile experience — investigation context

Verse lane · Claude design lead · investigation and isolated prototyping only.
Written 2026-10-17 (Central) / 2026-10-18 UTC.

## Kit

| Item | Value |
| --- | --- |
| Kit ZIP | `/Users/josh/Downloads/rora-verse-claude-design-kit-2026-10-18.zip`, sha256 `8fd6406ba30f543254dbe308e0a111b04ed31dd9aefcb3eb301358ee5887e9fb`, 124 entries |
| Extraction | `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/` (new folder; no earlier extraction existed; `unzip -n`, nothing overwritten) |
| Integrity | `shasum -a 256 -c SHA256SUMS.txt`: 123/123 OK |
| Read | `README.md`, `01-CLAUDE-READER-INVESTIGATION.md`, `02-SKILLS-AND-SOURCES.md`, `03-MAIN-B5-BOUNDARIES.md`, `04-EVIDENCE-TEMPLATES.md` |

## Source

| Item | Value |
| --- | --- |
| Verse-lane clone | `/Users/josh/Projects/rora-verse-reader` (fresh blobless clone of `git@github.com:iamnaym0ri/rora.git`, made for this lane; not any B4/B5 worktree) |
| Branch | `verse/reader-investigation` (local only, **not pushed**) |
| Base | `ce477fc694f2805db541b2a8eec67dae869cd584` — the packet's B5 branch base ("docs(batch4): final reconciliation report for R3 410590b8", 2026-10-17). It differs from R3 only in `docs/reports/main-batch4/final-report.md`, so the Reader code inspected **is R3** |
| R3 | `410590b876cda4a004462c2a02d66b242d098b1c` ("Assemble reviewed MAIN-B4 fix-round 2 combined R3") |
| Production R2 (per packet) | `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35` (git). Railway `19ff295a` is a deployment id, not a git object; not resolvable here and not verified |
| Reader layout roots in R2, R3, B5 | identical three-root set in all three (`ReaderInkArchiveRoot`, `ReaderReadingRoomRoot`, `ReaderBroadsheetRoot`) |

### Live B5 heads observed at investigation time (cloned 2026-10-18 02:20Z; read-only)

| Branch | Head | Commits since base | Verse-lane / Reader-adjacent paths changed |
| --- | --- | --- | --- |
| `origin/android/main-batch5` | `9bede78cb3121aa77d67715f95008fdb9e0b1bc2` | 16 | `blocks/features/reader/ReaderView.jsx` (`ReaderDiscussionEntry` gains `timestamp`, `editedSuffix`), `blocks/features/showcase/ShowcaseDiscussion.jsx`, 13 files in `components/discussion/**` (shared comment controller, delivery, scroll anchor, CSS), 11 files in `platform/**` (share policy, confirmation, reliable actions, native bridge) |
| `origin/ios/main-batch5` | `ec19d603937fae926b34d98ffd03e721540610bd` | 10 | none in Verse-lane paths |
| `origin/server/main-batch5` | `c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0` | 18 | `backend-logic/verseArch/shared/firstGenerationAdmission.js`, `shared/legacyVerseCatalog.js`, `verseModel.js`, `verseService.js` |

No `server/main-batch5-r` and no `verse/*` branch exists on the remote.

**Re-fetched 2026-10-18 05:16Z:** `android/main-batch5` → `abd102d7ef4872be21c7b508c3365a75c82580f2`, `ios/main-batch5` → `5ae80bc5b6c3234a7b23c830ec72770220185823`, `server/main-batch5` unchanged. Overlap with Reader/Verse-lane paths unchanged: only `blocks/features/reader/ReaderView.jsx` and `blocks/features/showcase/ShowcaseDiscussion.jsx` (Android). `verseNav.jsx`, `Verse.jsx`, the launcher, the Reader stylesheets and `commands/**` are untouched by B5 since the base.

## Layout identities (actual, from source)

The brief speaks of "two current layouts". The code registers **three**, all selectable at creation, all present since R2:

| Layout id (`recipeState.layoutKey`) | Label | Role | Root | Stylesheet | Root class / `data-reader-layout` |
| --- | --- | --- | --- | --- | --- |
| `reader.layout.ink_archive.v1` | Ink Archive | **canonical**; also what every pre-selection Reader Verse resolves to (absent key) | `rora-frontend/src/blocks/features/reader/roots/ReaderInkArchiveRoot.jsx` | `verse-reader-ink-archive.css` (viewport media queries) | `.rd-ink` / `ink_archive` |
| `reader.layout.reading_room.v1` | Reading Room | alternative | `roots/ReaderReadingRoomRoot.jsx` | `verse-reader-reading-room.css` (element-width bands b1–b6) | `.rd-reading-room` / `reading_room` |
| `reader.layout.broadsheet.v1` | Broadsheet | alternative | `roots/ReaderBroadsheetRoot.jsx` | `verse-reader-broadsheet.css` (element-width bands b1–b6) | `.rd-broadsheet` / `broadsheet` |

The source itself calls Reading Room and Broadsheet "both alternative roots" (`presentation/readerLayoutBands.js:3`). The most likely reading of "both actual layouts" is these two alternatives, with Ink Archive as the canonical/legacy arrangement. That is an inference; this investigation covers all three, because every pre-existing Reader Verse is on Ink Archive.

Authority chain: server `backend-logic/verseArch/reader/layoutSelection.js` (allowlist, durable home `verse_recipe_instances.runtime_flags.reader.layoutId`, unknown → `reader.layout.unrecognized`) → projected as `recipeState.layoutKey` → client `presentation/readerLayoutCatalog.js` (`readerLayoutIdFromProjection`) → `presentation/readerLayoutRegistry.js` (`resolveReaderLayout`, fail-closed) → host `blocks/features/readerArchiveBlock.jsx` mounts exactly one root. Parity enforced by `backend-logic/tests/readerLayoutSelectionContract.mjs`. Layout is creation-time structural configuration (no post-creation switch was found in source).

## Territory

- `verse-lane-notice.md`: **not found** on this machine (Spotlight + `find` over `/Users/josh`, all 63 remote refs' history, Downloads, relay config). Territory below is taken from the B5 side, `~/rora-relay-b5-context/docs/batch5/coexistence.md` @ `e0ba7afa`, and the kit's `03-MAIN-B5-BOUNDARIES.md`. **No source edit to product files and no phone use until the owner confirms the notice or its location.**
- Verse lane owns: `rora-frontend/src/blocks/features/**`, `src/commands/**`, `src/designStudio/**`, `backend-logic/verseArch/**`, `src/pages/ShowcasePublicPage.jsx`.
- Shared entry points (touch only by agreement): `src/verses/**`, `src/main/feed/useVersePresentation.js`, `MainCommentsSheet.jsx`, `src/main/messages/**`, `VerseCreatorFlow.jsx`, the Verse-open route/handler, and others listed in `coexistence.md`.
- MAIN-B5 owns: `src/main/**`, `src/components/**` (incl. `components/discussion/**`, which Reader's discussion uses), `src/platform/**` by implication (B5 actively editing), native projects.
- Not touched: `/Users/josh/Projects/rora-main-b4` (B5 iMac worktree), every B5 branch, every phone.

## Environment and evidence type

- Mac: macOS 15 (Darwin 24.6.0), iMac. Node v22.23.3 (`~/.cache/rora-audit-toolchain`). Playwright 1.58.2, Chromium 1208 / WebKit 2248 (cached).
- Frontend dependencies installed in the Verse clone only (`npm ci --ignore-scripts`).
- Rendering harness: the repository's own fixture-only Reader harness `rora-frontend/tests/visual/reader-stabilization.fixture.ts` (+ `reader-closeout.fixture.ts`), which mounts the real `readerArchiveBlock` runtime against mocked endpoints with synthetic content. Investigation spec: `rora-frontend/tests/visual/verse-reader-investigation.spec.ts` (new, lane-owned, evidence-only).
- Evidence is **browser** (Chromium mobile emulation: `isMobile`, `hasTouch`, DPR 2; plus desktop WebKit) and **source**. No physical phone, WKWebView, Android WebView, keyboard, safe-area inset, Dynamic Type or screen reader was exercised. `env(safe-area-inset-*)` resolves to 0 in this harness.
- No production data, account, draft or action was read or created. No deploy, env change, SQL, install, or push.

## Skills used (text-guidance mode)

Pinned snapshots from the kit, read as text only; no launcher, installer, hook, detector or `npx` was run.

- Impeccable 4.6.0 @ `08d5b470` — `SKILL.md`, `reference/critique.md`, `mode-read.md`, `operate.md`, `adapt.md`, `shape.md`, `ios.md`, `android.md`, later `clarify.md`/`distill.md`. Its `impeccable context`/`detect` launcher was **not** run (kit instruction); critique Assessment B therefore uses this lane's own Playwright measurements instead of the bundled detector.
- Vercel Web Interface Guidelines @ `434b7f91` — `command.md` as the secondary implementation checklist.
- Anthropic frontend-design and UI UX Pro Max: not needed for this stage.

## Roles of other lanes (dependencies, not answers)

- Android: shared-client implementation and Android behaviour. Its B5 branch is changing `ReaderView.jsx`, `components/discussion/**` and `platform/**`.
- Server: contracts/configuration (Reader runtime, layout projection, Command Panel write paths).
- Owner: coordinates physical-phone access and the cross-lane route.
