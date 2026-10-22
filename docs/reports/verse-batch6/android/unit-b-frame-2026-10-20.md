# VERSE-B6 Unit B frame progress — Android

20 October 2026 Central / 21 October UTC. Task `android-incorporate-server`, execution `android-mvhd21ll-im79r`. This is **client-progress**, not a slice or release candidate. Ink Archive's home composition remains held for the iMac direction and owner checkpoint.

## Exact inputs and outcome

- Working parent: `9b598e980fd4febb3611a577da732a7d3cb42eec`, branch `android/verse-b6`, worktree `C:\rw\main-b4`.
- B6 baseline: `dec33f2181d378b97cae4d62e7281a672d27692d`, executable `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da`.
- Consumed server contract set 1: `6837a695be874524d345d96aeac3835deb352760`, `contracts.md` SHA256 `110f636a69d131c023ee294b22bb1bc6280697caeae7c1b89a1a10e6ff9331b0`. Read from the fetched immutable source; no backend product tree merged.
- Consumed iMac direction: `8fe881ad504f0adf9a221eb324db3111d3c0641f`. Its three home directions remain design inputs, not accepted phone evidence. The #576 iPhone UI Automation prerequisite remains a peer-reported limitation.
- Implementation source C: **f08d42f75c8e4ba4ed58f2f20406c5d7324df7b5**. The final publication may add documentation only; its receipt separately pins executable trees.

Implemented a bounded phone presentation inside the existing Ink Archive root, Reader runtime, work view and Command Panel providers. Preserved `.rd-scroll`, the layout registry, versioned presentation projections and existing operations. No new store, native dependency, endpoint or migration. No automatic retry added to Reader work creation (C6-OP.1 remains open).

Moved: B6-1.02/.03/.04/.05/.06/.07/.16/.17/.18/.19/.22/.24, all still in progress. B6-1.01's ledger is reconciled with the published baseline/import contributions. Evidence here is **C and I**. **P2, independent review, B6 installation and owner acceptance are not claimed.**

## Implementation and verification boundaries

| Area | Change and evidence | Remaining boundary |
|---|---|---|
| Frame, 1.04 | Ink phones consume existing safe-top/bottom and keyboard variables. Existing mast has 44px exit/menu slots; native-font title stays in the Verse. Floating launcher is hidden only for phone Ink. Existing `.rd-scroll` owns content. | Physical bars/IME not yet observed on this source. Reading Room/Broadsheet/other recipes retain their old frame. |
| Navigation, 1.05/.22 | Route-scoped live list/work offsets; new work starts at zero. Restoration observes replaced/late content and yields to input or unmount. Main Hub captures its own scroll element/account and restores it on return. Explicit frame exit uses the existing origin return and history cleanup after Reader's draft guard. | Browser journey proves work/Focus/list/exit; Main Hub origin-data and live-element restoration have separate isolated tests, not a full Main Hub physical return. |
| Keyboard and dialogs, 1.06 | Full-page menu and ReaderDialog fit the available inset space. Ancestor siblings become inert while a ReaderDialog is open. Focus and dialog keyboard containment/restoration retained. Android generic field reveal avoids adding a second cover to an already fitted Reader scrollport. | Simulated 36px top / 48px bottom / 358px IME only. Native hardware Back, iPhone outer pan, keyboard dismissal ordering and text entry still require both phones. |
| Work and Focus, 1.07 | `ReaderView phoneReading` is opt-in from Ink phones. Normal text is continuous, actions compact, owner tools and Ink/Paper in More. Focus reuses existing pagination within available height, with paragraph anchors and one-level dismissal. | Paragraph-level anchor is approximate within a long paragraph. Large-text/long-title Focus, discussion and composer journeys need expansion and P2. |
| Command pages, 1.16 | Existing host presents a full-viewport region with a labelled index, section page, nested Back and no autofocus search. Providers, authority and forms remain. A conservative edited-page guard uses the existing confirmation boundary. | Page navigation is currently local to the mounted host; full per-task hierarchy, dirty/save state and every provider destination still need completion. The guard can prompt after a successful save; some custom controls do not emit form input. Not a finished Command Panel. |
| Exposed wiring, 1.17 | C6-CMD L12: owner Invite is omitted when no registered `comms:invite` command exists. The previous no-op fallback is removed. Isolated Ink owner Members check passes. | This hides an unsupported affordance; it does not add Reader invitation authoring. L1/L2/L3/L4/L5/L9/L10/L11/L13 are not closed here. |
| Identity, 1.19 | Hub entry passes official name/native font into loading. Unseeded custom routes use “Verse”, never the slug or the `aesthetic_club` template's name. Frame/menu use official Verse identity, distinct from archive title and author. | C6-ID.F2 needs earliest cold-entry name/font from server; full loading/error styling and all entry callers remain open. |
| Configuration, 1.18 | Existing Reader projection tokens dress frame/menu/work. Two V2 presets remain visibly distinct; legacy/unbound and V1 desktop paging still mount. | These are render compatibility fixtures, **not** creator or Design Studio dry-run/apply/readback round-trips. No locked field changed. |

## C6-ID.F2 answer and exact server dependency

Before this change, `verseNav.jsx`'s `!rawPayload` branch computed the loading label from `canonicalVerseType || verseName`, then `toLoadingVerseName` capitalized an unknown route key. It therefore displayed the slug. The `/verses/resolve/:slug` response is consumed for `verseId`; the client does not yet have an official identity there. Hub rows already have identity, now passed as `state.verseEntry.{name,nativeFontFamily}`. Cold links without that seed stay generic until the full payload arrives.

Server follow-up: supply official display name and native font on the earliest authorized resolve/entry projection and document its field names. No private content is needed. Android will consume that exact contract; there is no speculative extra fetch or schema change here.

**B6-FRAME-01 — server-owned frozen exit contract, blocks full build/slice clearance.** The owner's explicit frame exit requires allowing the internal `ReaderFrame` origin through the existing `EXIT_VERSE` handler. This is a navigation seam; it does not grant API authority. The backend-owned freeze snapshot still expects panel-only exits:

- `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json`, `EXIT_VERSE.bodyHash`: expected `00e6b195c6899b75`, actual `916f17fd37f68b53`.
- `npm run build`: isolation clean, operations contract **18/18**, freeze **9525/9526**, stops on this one mismatch.
- Android has not edited the server's snapshot, loosened assertions or labelled this a complete build pass. Server should review the actual client handler and deliberately update only its expected contract in its own source. The existing grant to restructure the frame already decides the product behavior; no new owner approval is being requested.
- A separately authorized `npx vite build` proves compilation only. It is not release clearance or an APK.

## Isolated evidence

`tests/verse-b6.config.ts` uses an exclusive local Vite port 4196 and the existing real-runtime `reader-stabilization.fixture.ts`. Non-local requests are denied before fixture handlers. All identities/works are synthetic; no production writes. Runtime fixture hooks were not added to product code.

- Six Playwright cases passed: continuous read → paged Focus → More dialog → list restoration; late-content element restoration; isolated command index/nested Back/simulated IME; two V2 configurations; legacy/unbound and V1 desktop paging. After subsequent fixes, targeted exit, Invite omission and both configuration cases passed again. The exit test exposed and verified the old panel redirection's correction.
- Node restoration/inset suite: **6/6**. Late sizing, gesture cancellation, detached cleanup, precise Hub origin and account fields, fitted Reader reveal without duplicate padding, and unchanged Main reveal cleanup.
- Targeted ESLint: **0 errors**. Four pre-existing warnings in `actionSheetBlock.jsx` and `verseNav.jsx`; the new runtime dependency warning was repaired by putting the exit in the returned runtime actions.
- `npx vite build`: **passed**, 2,831 modules; existing large-chunk warning. Full `npm run build` status remains the single freeze mismatch above.
- Private-data-plane bundle check: **69 text assets, 8,064,181 bytes, zero forbidden findings** on the final compile.
- Fixture-marker scan: zero occurrences of `Night Margins`, `Daylight Letters` or `reader-stabilization` in 63 JS/CSS artifacts.
- `git diff --check`: passed. Only the two changed existing frontend bindings (`VersesSection.jsx`, `verseNav.jsx`) were refreshed. Legal check reports exactly the four inherited readiness issues; `activationAllowed=false`.

Six screenshots in [evidence/unit-b-frame](evidence/unit-b-frame/) show 384×832 CSS viewport browser fixtures with simulated safe areas. `configuration-0-*` = **Night Margins**, V2 `ivoryDossier`; `configuration-1-*` = **Daylight Letters**, V2 `fieldNotes`. They share the Ink layout but retain distinct palette/type projections. Home captures show the **existing home composition**, not its redesign. Menu/work screenshots were visually inspected. They are **I**, never P2 or owner acceptance.

## Main and Aesthetic boundary

**MAIN UI TOUCHED: none.** The sole Main changes are entry identity data and live Hub scroll restoration (`VersesSection.jsx`, `deepLinkReturn.js`); no Main layout/copy/style/control was changed. `ReaderDiscussionEntry`, imported by Main comments, is unchanged (compared with the parent after newline normalization). Default `phoneReading=false` preserves other callers. No Showcase renderer, native project, backend, admin, dependency lock, signing or deployment guard was changed. Existing owner-only members-only control remains in the panel. No phone install, real action, network change or device instrumentation occurred this turn.

Aesthetic reference studied in source: `AestheticPhoneShell.jsx`, `AestheticPhoneTopbar.jsx`, `verse-aesthetic-phone.css`. Relevant principles are independent Verse chrome, bounded content scroll, nested task layers and the shared exit intent/origin. Ink uses its own archive navigation and Reader projection. No Aesthetic labels, assets, sparkles or palette were copied. This was C, not a fresh physical Aesthetic experience review.

**VERSE DIRECTION:** D1/D2/D3 advanced by identity/inset/exit and full-page command presentation (C/I); D5 by two projected configurations on home/work/menu (I, both phones still required); D6 by nested navigation and removal of L12's dead affordance (I, full action map open); D8 by fitted reading and 44px frame controls (I, parity not accepted); D9 by Aesthetic source principles only (C); D10 by the scoped Main diff and unchanged shared renderer (C). D4 and D7 are not claimed complete; no nine-layout composition or Design Studio round-trip completion.

## Skill use

- **Impeccable 4.6.0**, pinned `08d5b470495d242ca0470f4aeae1956c3a074f83`; read `SKILL.md`, `reference/adapt.native.md`, `reference/android.md` in the existing kit. Task: adapt existing Ink/command chrome. Decisions: explicit exits, bounded insets/scroll, 44px controls, continuous phone reading, separated secondary controls. Outcome: C/I above; P2 pending. Owner V13–V17 and existing presentation contracts override generic native color guidance. No vendor hooks/installers run.
- **Local Playwright skill**, `C:\Users\Joshua\.codex\skills\playwright\SKILL.md` (no version declared). Task: drive existing real-runtime fixtures and capture reviewable evidence. User explicitly requested isolated fixture tests. Outcome: named tests/captures above; no browser result promoted to physical proof.

## Remaining work before client-slice

| Finding | Requirement / reason / consequence |
|---|---|
| B6-FRAME-01 | 1.03/.04/.05/.25: reviewed exit changes the server-owned freeze expectation. Full build cannot pass until server reconciles it. |
| B6-FRAME-02 | 1.02/.04–.07/.24: neither phone runs this source. Both-phone Insets/Back/IME/Focus/modal and large-text observations are required. Previous APK 398947a5… remains only the historical 7e5e51fa baseline receipt. |
| B6-FRAME-03 | 1.16/.17: the existing command providers still include incomplete setup/wiring and desktop-style task forms/copy (e.g. “Recipe Controls”). Local edited-page detection is conservative, not comprehensive. Complete the exact C6-CMD map before claiming every visible task works. |
| B6-FRAME-04 | 1.08: archive home hierarchy is deliberately held for iMac/owner direction. Current arrival still has the old home content. |
| B6-FRAME-05 | 1.19/.23: cold loading identity and Verse-specific loading/error presentation not complete. C6-ID.F2 needs earliest authoritative fields. |
| B6-FRAME-06 | 1.07/.11: discussion/composer/recovery and the split saves remain; no create replay guarantee. Never auto-retry a create. |
| B6-FRAME-07 | 1.18: rendering V1/V2/unbound is not proof of creator/Studio round-trip or locked combinations. |
| B6-FRAME-08 | 1.05/.22: full Hub return/re-entry and retained position must be observed on both phones; utility/browser tests alone do not close the sampled Android defect. |

Resume from the [Android index](../index.md#android) and [ledger](../ledger.md), using the same managed branch. Keep the unrelated `output/` and `.playwright-cli/` scratch. Do not expand to Reading Room/Broadsheet/Channel Hub/Showcase before the required first-slice review. Complete this Ink journey and pending contract reconciliation, then obtain physical evidence and publish `client-slice`.

C:\rw\main-b4\docs\reports\verse-batch6\android\unit-b-frame-2026-10-20.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\unit-b-frame
C:\rw\main-b4\docs\reports\verse-batch6\ledger.md
C:\rw\main-b4\docs\reports\verse-batch6\index.md
