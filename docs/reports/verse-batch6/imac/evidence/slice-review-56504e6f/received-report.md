# Unit C — all Reader layouts, Command Panel, Creator and Design Studio

**Status: Unit C client-slice ready for independent physical review.** Implemented and observed on Android; Unit C iPhone review and owner acceptance are pending. This is not a Stage 1 release.

## Source and scope [C]

Resumed from `c82b5c1974eec00ec40f240404f69d3baa590129` / product `ac59d5dc9749d25a0f6bdb27c0630ce565bb4f72`. Exact server `b1ad95e7a57bca142a4c66e135b9c7d757a92b15` merged in `6ed61d9d07d3634798d702315a26374f7a032b11`. B6-C-FREEZE-02 is closed: mandatory isolation17, operations18/18 and freeze9568/9568 pass without bypass. The server delta changes expectations and documentation, not backend product behavior.

Broad phone-sweep executable: `7fdf96a10b2ce7f9f47c60c7082cb417f0a49865`; source tree `cadd030afb04bfa6d2418dbffdb44c300a20503f`. Final delivery executable is `31d2dd6e5bf67067afd2cccc5ab553f78a8f3de6`. Its delta from the broad sweep is limited to legacy-editor palette/vertical containment and Studio scope copy; the final focused captures cover that delta. The receipt verifies this source carry explicitly. Final `src` tree is `e577a030c5184aa173655e6da372964e9ddd57d8`. No Android/iOS native, dependency lock, signing, environment, deployment guard or production change. Shared product equals server b1ad95e7; the three previously refreshed frontend legal bindings are retained, byte-identical to c82b5c19. iMac must combine the shared source with its reviewed native `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8` for iPhone review.

Unit B remains independently passed at exact `a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2` (#660), review docs `d04facd092557ac0294d73f64e8a9ce9c87196a9`. Unit C adds to that evidence; it does not inherit an independent review of its new surfaces.

## What changed [C/I]

Reader Studio and the legacy editor fill the existing visible phone viewport, use the Verse's palette and typography, and reveal a focused field inside their own scroll owner. Studio uses the canonical official Verse name rather than a compiled archive label or numeric ID. The short-viewport header retains its map and Close targets; repeated fixed help is removed from the phone chrome so enlarged text leaves a usable editing area. Draft previews keep their own draft colors. The cream preview no longer has an inherited dark vignette. Native legacy self-review found a 1.18:1 Custom control; the final scoped button/hover tokens repair it, with selected-swatch focus rings tied to the Verse palette. Utility buttons retain accessible names and 44 px targets. A second visual check caught the generic bottom-sheet CSS outranking the legacy full-height rule and an enlarged Close glyph crowding its fixed-height box. Reader-scoped specificity, full sheet height and a content-sized Close target repair both; the final four browser/native cases assert vertical as well as horizontal bounds. The Reader profile/avatar utilities now use icons on phones.

Studio pending load says Opening Design Studio, distinct from unavailable or denied settings. The unavailable notice's Retry and Close are accessible icons. Scope explanations use user-facing language. No authority, contract binding, target eligibility, Apply semantics or layout lock was changed.

The secondary-operation matrix exposed incorrect Resource removal copy. The panel now consumes the current backend's `storedBytes` and `placementLinks`: completed deletion, retained bytes still referenced elsewhere, or pending cleanup. Unknown cleanup is not called complete. Partial creation remains partial; a failed edit retains its local values and requires a deliberate retry. Server authorization and cleanup execution are unchanged.

The preceding Unit C changes carry: Reading Room's rooms/topics home and same-shelf return; Broadsheet's compact official title, lead, Begin reading, Also in this edition and catalogue; Add Reference's actual in-panel destination; V18 Resource utilities/quiet refresh; identity and media projection; Q10 typed refusal; and I6-C-CMD-01 plain Command Panel failure copy. See [turn1](unit-c-reader-2026-10-21.md) and [turn2](unit-c-device-2026-10-21.md). The three homes remain distinct compositions. Main's frozen presentation is untouched in this turn.

## Reader operation and role matrix [I/C]

| Journey | Owner | Member / custom role | Outcome evidence |
|---|---|---|---|
| Work reading, Saved and discussion | Read, save and participate | Same permitted participation; private works excluded by fixture authority | All3 layouts ×3 roles; canonical discussion response, one POST, Saved state changes only on success |
| Work composition and lifecycle | Publish, edit, feature, archive, restore, delete | Management controls absent; Reader server explicitly makes `canManageWorks` owner-only | All3 versioned edit/lifecycle cases; expectedUpdatedAt and operation UUIDs; conflict retains draft |
| Persona and curator | Curator editor and archive identity, distinct from official Verse title | Own persona editor, distinct from Main profile; custom role name grants no ownership | All3 role journeys plus carried partial identity/curator cases; unchanged profile/media authority |
| Resources / References | Existing create/manage capabilities; Add Reference opens create form | Read only permitted references; no management capability invented | All3 partial create → failed edit → explicit retry → removal; cleanup dispositions each covered; read access-loss and quiet refresh carried |
| Create recovery | Stable key and status-first reconciliation | No owner publishing control | Carried lost-response, unknown-review, permanent/transient upload and no-blind-replay cases; no new retry policy |
| Command task pages | Recipe-filtered tasks and existing authorized owner operations | Role-filtered navigation and Exit Verse; server decides operations | Eight dedicated Reader task destinations, mandatory18 operation checks,9568 freeze checks; Unit B index/11 child-page physical evidence carried |
| Reports and moderation | Supported authorized queue/actions | Supported reporting; no automatic resend | Existing typed/unknown outcomes and server contracts; no real report or moderation mutation performed |

The final operations suite passes 18/18: nine role journeys, three failed-save/conflict cases, three versioned lifecycle cases and three Resource partial/failure/removal cases.503 Resource edits intentionally use Rora's existing connection dialog; closing it returns to the retained draft. The test then retries explicitly once. It does not auto-resend a write.

## Creator and Design Studio combinations [I/C]

| Combination | Ink Archive | Reading Room | Broadsheet |
|---|---|---|---|
| Legacy/unbound editor → PATCH → reload → reopened editor | Pass | Pass | Pass |
| V1 actual Apply → automatic reload | Pass | Pass | Pass |
| V2 actual Apply → automatic reload | Pass | Pass | Pass |
| Persisted projection and locked layout after reload | Pass for unbound/V1/V2 | Pass for unbound/V1/V2 | Pass for unbound/V1/V2 |
| Current Creator → assembled result → Enter → reload | Pass | Pass | Pass |

The real Apply tests use the Studio transport, one Apply, one automatic reload, one runtime and exact work/topic URL preservation. No layout identifier is written. Legacy editing preserves stored typography, density, palette, surface, navigation and empty-state configuration while changing accent. Hidden controls do not delete their data.404/501 never claims a saved design. Reset is local until Apply.

Creator remains the current describe-first flow. Each registered layout can be returned and entered; no unapproved Main layout picker was added. The earlier picker-oriented suite is an explicitly documented stale test expectation, not a product control that was removed in B6.

The 25-case design suite passes; affected phone chrome4/4 and pending/denied states4/4 pass after corrections. The strengthened legacy retained-field checks pass3/3. The later vertical regression checks pass 4/4 at viewport heights474 and832, including Close glyph containment and sheet-to-keyboard boundary. Earlier failing logs are retained: wrong locator names, a mock comment missing its canonical response, the existing connection dialog blocking the next test click, strict equality that omitted compiler-supplied defaults, and an initial Creator cleanup script targeting the Joined tab behind its full-screen form rather than the visible Back control were harness mistakes. Actual native self-review findings (header clipping, stale label, vignette and oversized fixed help) were repaired before the final sweep.

## Android evidence and preservation [Android component of P2; I for scale/fixtures]

[Final phone receipt](evidence/unit-c-final-phone/verification.json) passes **641/641** checks and binds **90 acceptance captures**, geometry, native events, source and APK: broad V2 40 + V1 12; final legacy12 + Creator6 + focused Studio/curator20. Enabled Reader tool text reaches a 6.043:1 minimum in the broad design matrix; including curator text, the minimum is 4.510:1. No measured horizontal overflow, legacy vertical gap, Close-glyph clipping or outer-page pan remains in these acceptance captures. The furthest Creator field bottom is 465.883px within474px; final legacy200% is392.383px, Studio200%311.133px and curator200%434.894px. The native tool sweep uses Ink Archive fixtures for V2's eight editable sections and preview, V1's editor, the legacy editor, and their native keyboard inputs in cream/dark at100/200%; the same shared host/editor source serves all three layouts, whose nine editing combinations are proven separately in isolated browser tests. Creator name/description inputs are captured at100/200%, and the final focused set also covers curator input/avatar controls. This does not claim nine separate native Apply round-trips. Text enlargement uses isolated WebView CSS text-size-adjust,16→32px, visual viewport zoom1. It never changes Android system font settings. Disabled controls, intentional draft specimens and the aria-hidden decorative avatar initial are identified separately from tool-text contrast. The raw curator receipts retain the low-contrast decorative initial; it is excluded explicitly from the body-text assertion, with its aria-hidden source checked. Main Creator contrast findings are recorded below rather than folded into the Reader AA result.

The existing100 A16 Reading Room/Broadsheet captures and549 receipt checks at `68492bf30bf8ae9794ee279d001b6ce4027d776d` carry by unchanged home/runtime/scroll code: index/topic/shelf/work and exact return, Broadsheet composition, discussion/compose/Menu/Add Reference keyboards, Root/Menu/hardware exits and D5 configurations. Their exact artifact and source limits remain in the turn2 receipt. New Studio behavior requires iPhone verification; this is not a P2-complete claim by Android alone.

Ordinary restoration is complete. Exact final executable **31d2dd6e5bf67067afd2cccc5ab553f78a8f3de6**, ordinary/installed APK SHA-256 **`a4af74fa5a3a38bd5ae7b64ecfc773e916cd00ab707e7f36cd3f966cc75a3dc5`**; final isolated fixture **`a08f2733a869a60edd04d70a3ca9438306383c30dd81926119b10137a2f366a7`**. The pulled installed APK equals the ordinary artifact. All152 packaged assets match the synced native tree;150 match Vite output and two are generated Capacitor files. Fixture markers and hostname are absent. Signer remains `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`.

Before2026-10-21T12:11:25Z and after2026-10-21T13:20:21Z: account30,12 drafts,0 actions; every row and local/durable value is identical. Journal remains `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304`. Sign-in/push cookie hashes are unchanged; only XSRF-TOKEN renewed, confirmed as a secure live session token. Complete cookie-byte equality is not claimed. The restored ordinary app was read at `/profile/mr.jj`, originlocalhost, fixturefalse, scale1 and no text-adjust override. It was returned to the launcher; keyboard, lock and adb forwards are clear. No real message, comment, share, like, favourite, request, join, call, report, account switch or network setting was used. Fixture origin is isolated and denies external calls. Final ordinary assets must prove fixture absence.

## Verification and integrity [I/C]

Final ordinary and fixture builds both pass mandatory isolation17, operations18/18, freeze9568/9568, Vite and Gradle. The final Resource copy and legacy CSS delta introduce no new freeze expectation. Touched JSX lint has zero errors (six inherited export warnings in the earlier full touched-file pass; final changed copy files are clean). Legal verification reports exactly four inherited readiness issues: release prerequisites, terms selection, privacy selection and release evidence. No hash mismatch; `activationAllowed=false`. No migration was written or applied, no production side effect occurred, and no Main, native or backend product file was changed this turn beyond the validated server merge.

The four original unrelated untracked paths remain uncommitted. A separately appearing `docs/reports/self-verse-variant-layer/` is also untouched and excluded. Only this turn's source, tests, report/index/ledger and identified evidence are published.

## Remaining limits and review request

- **C6-NATIVE-01 / Unit C independent review:** iMac must observe new Studio/legacy/Creator inputs on its native1a00 composition, including200%, and review all Reader layouts. Android evidence and browser geometry do not certify iPhone touch.
- **C6-BACKEND-LIVE:** B6 backend/schema changes are source-only until the owner's release grant. Reader create retains its key and never blindly retries against the old live service. Unknown publication state remains unknown.
- **R2-overlap:** overlapping duplicate reports remain a server release limitation until the SR6-04 index is applied. No automatic report resend is added.
- **C6-RESOURCE-RESTORE:** the existing panel has no restore operation after library removal. Cleanup can remain pending; the client says so and does not invent success or undo.
- **I6-C-MAIN-01 / MAIN UI CHANGE PROPOSED:** the unchanged Main Creator has sub-AA placeholder and muted metadata (about2.40–3.25:1 in the captured black scheme). Files: `rora-frontend/src/verse-generate.css` (rendered by `src/pages/VerseGenerateFlow.jsx`). A future owner-approved change could raise only those foreground tokens, preserving layout, copy and controls. Alternative: keep the current styling under V14, as this source does; removing useful hints or changing the Creator composition is unnecessary. This is an out-of-scope Main finding, not a newly introduced Reader defect; no Main visual repair is shipped. Native input visibility is independently checked and is not presented as a Main contrast pass.
- Channel Hub grants/history and Showcase implementation remain Units D/E; no expansion in this turn. No final Stage1 installation, owner acceptance or release claim.

Request iMac's Unit C physical review on both phones. Carry Unit B and turn2 unchanged proofs by source equality; focus new physical work on Studio/legacy/Creator, the Reader secondary role matrix and truthful Resource states. All mutations/faults remain isolated. The server consumes the new exact client source and unchanged mandatory freeze.

**VERSE DIRECTION:** D1 official identity; D2/D5 palette/font continuity through Studio; D3 preserved pages/returns; D4 all3 distinct Reader homes carried; D6 working role-filtered tasks and truthful outcomes; D7 all9 design combinations and Creator returns; D8 contrast, containment,44 px controls and NR-1; D10 Main frozen. **MAIN UI TOUCHED:** none this turn; “owner Q5 21 Oct” and “owner Q10 21 Oct” carried unchanged from earlier Unit C source. **NEW SYSTEM:** none. V18 exceptions: Apply/Review/Confirm and create/upload/removal confirmations express consequential actions; Custom selects text entry; value selectors, modes, tabs and destination rows retain meaningful labels; Exit Verse is the standing exception. No new design-kit skill used; Android-phone and Playwright skills govern evidence collection.

C:\rw\main-b4\docs\reports\verse-batch6\android\unit-c-finish-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\unit-c-final-phone
C:\rw\main-b4\docs\reports\verse-batch6\ledger.md
C:\rw\main-b4\docs\reports\verse-batch6\index.md
