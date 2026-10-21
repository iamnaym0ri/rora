# Unit E — Showcase phone foundation

Android / VERSE-B6 revision1 / 21 October2026. Task android-continue, execution android-mviir6q4-ruedl. Source begins at445447c031fa76975965d89659258683d954075d, the exact UnitD slice under independent review. Product source: 583d8b0263d02f268a0adbb54e3d326757a6df57. Final publication adds this report/evidence pins only. Server01fc78abe9b404ca01047accc798607268ebc446 already integrated; no new server commit merged.

This is a substantial UnitE progress checkpoint and contract request, **not the final Showcase slice**. The coordinator explicitly authorized pipelining E while the iMac reviews445447c0. Nothing here changes that review's immutable source. B6-1.04/.05/.06/.15/.16/.17/.19/.22/.23/.24 advance; all remain open across Stage1.

## Implemented in this increment [C/I]

- Every live Showcase phone host uses the existing viewport, keyboard reveal and Back owners, a native-font official title, explicit root exit, and Menu entry. Existing roots/runtime still own content, authority and URL state; no second navigation or data store.
- Q9 homes: Home Rail has a lead plus a compact collection; Promenade has an aspect-preserving exhibition and horizontal neighbouring works; Cabinet has one-column records and its existing index. A first authorized work can lead without becoming featured. Actual artist attribution is separate from the official Verse name. Empty/filtered/withheld collection postures and load-more remain explicit.
- The two actual Studio presets White Cube and Moss Atelier dress home, work and Menu. Shared task-page geometry consumes Showcase tokens; desktop/tablet and Main preview renderers do not opt into the phone composition.
- Gallery vertical and horizontal positions are mount/account/Verse/layout/route scoped. Detail opens at the start; return restores the live collection without focus scrolling it. A later user gesture retires deferred restoration. The existing backing scrollers are retained.
- Detail keeps authorized images and their aspect, a continuous Story, and compact Share/More. Owner management uses the existing handlers and confirmation; the More sheet isolates the entire phone frame, including the header. Dialog focus restoration respects later focus.
- Phone Menu/Studio use pages and Showcase's palette. The existing setup command now opens its nested Setup page rather than a hidden home bubble. Exit Verse remains the last Menu index entry.
- Authenticated shares consume the server's canonical absolute URL and reject untrusted/local URLs. A definitive runtime401/403/404 removes retained works/runtime/active work. Signed-out walls render the same gallery roots without member Menu, resources or discussion. **Signed-out sharing needs the server projection below; it currently fails locally instead of copying a localhost/direct-wall link.**

No new creator choice, mutable layout, permission change, work media system or API is introduced. Reader/Hub product files and Main renderers are unchanged. Main's ShowcaseWorkCard and shared ShowcaseDiscussionComment props remain intact; body text does not acquire a heading font.

## Verification [I/C]

**21 distinct browser cases pass across the corrected20-case result and the focused cold-first retry1/1.** Final captures (21PNGs) and logs are under evidence/unit-e-foundation. The cold-first retry took49.5s under a120s test budget; the config now uses that budget (aligned with the existing fixture readiness helper), not a production UI performance threshold. The pure canonical-share test passes1/1. Tests drive real components against isolated endpoints: three layouts/two palettes, fresh detail start and collection return, More isolation, role-limited public surfaces, Menu palette, no forced search focus, synthetic enlarged text and Back-stack dispatch, canonical sharing, definitive denial, and retained900/1440px journeys. The enlarged-text setup multiplies each element's original computed size once; it is not OS text scaling or native touch proof. Pure share tests reject foreign/local origins and invalid work ids. ESLint has0errors and3verseNav warnings, reproduced unchanged from445447c0 with stdin lint; whitespace checks pass.

The first browser run passed7/9: Cabinet's old mast still pushed art to y463.30. CSS scope/order repaired it; a screenshot also exposed Promenade's old lintel. The second14-case run passed; the enlarged-text harness was then corrected from inherited percentage scaling to a true per-element2x setup. Logs retain their output with trailing whitespace normalized; earlier screenshots are not final acceptance evidence. The first21-case run passed20 with a Setup locator mismatch (buttons, not options); its corrected run passed Setup and the remaining cases but the first cold bootstrap timed out before any gallery mounted. The fixture now projects its configured title in both bootstrap and runtime, so Menu identity is tested consistently. A wrong-working-directory correction launch was interrupted before acceptance and its log is excluded. The cold-first case is recorded separately. The final artifact manifest names accepted captures only.

Mandatory Command Panel isolation17/17 and operations18/18 pass. The freeze reports9552/9561: exactly nine intended navigation comparisons below. It was not regenerated or bypassed. No Android APK build/install was performed. check_go(android-build) returned go=true before the isolated Vite run; the failed frozen baseline prevents proceeding to the ordinary build/install chain.

Legal: only the changed verseNav binding refreshed; activationAllowed=false. Four inherited readiness issues remain (prerequisites, terms selection, privacy selection, release evidence). No backend, shared contract, iOS native, signing, dependency, production environment, migration or deployment changed.

## Server action requested — one cumulative response

### B6-E-FREEZE-01 [C/I; blocks APK build]

Reconcile exactly these intended comparisons against 583d8b0263d02f268a0adbb54e3d326757a6df57 after reviewing the behaviour:

1. showcase_wall/showcase:view-setup: intent SHOWCASE_RUNTIME_ACTION → OPEN_COMMAND_PANEL; payloadShape becomes {initialSection:string}; embeddedSection becomes setup; destinationShapes runtime-dispatch → embedded; destinationSheets adds commandPanel; handlerBodyHash bb5bb9d4c31f40d9 → edfb6d6c3198855c; destinationComponents adds CommandPanelSetupSection; terminalAuthority becomes the existing embedded client page. Owner/settings.manage gate remains unchanged; real task commands and persisted setup truth remain server-owned. The old host handler remains for compatibility.
2. EXIT_VERSE bodyHash f946edd0dfa0b99b → 030c6f51e47e07ae: adds ShowcaseFrame beside ReaderFrame/ChannelHubPhone in the direct root-exit exemption. It calls the existing stored-Main-origin/history cleanup. No authority change.

Full gate output: evidence/unit-e-foundation/command-gate.txt. Android changed no freeze data or server product file.

### E-PUBLIC-SHARE-01 [C; blocks Q4 completion, not other E work]

At integrated server01fc78ab, resolveShowcaseShare returns canonical {path,url,...} for authenticated viewers; the client now consumes url. getPublicShowcaseWall returns verseSlug/layout/presentation/identity/summary/capabilities/viewer/works, but neither a canonical Verse id nor the canonical wall URL. The anonymous client cannot truthfully turn a slug into /s/verse/<id>. OwnerQ4=B keeps public wall/detail and requires canonical share. Please project a bounded `share: {wallUrl}` from the existing canonical shareTargets/absoluteShareUrl, respecting the existing public authority. No member runtime/persona data is needed. The pure client helper uses that trusted URL for the wall and the existing native work id for /s/verse-post/<id>; there is no bulk per-work URL map. Public share fails closed until that projection exists. Add an isolated projection/anonymous-author test and document its exact shape. This is a contract need for the server, not an owner blocker or new capability request.

## Remaining Unit E work, not deferred to Stage2

- **E-OPS:** finish SC-3 statement editor and all visible Command Panel tasks by role; audit keyed create/edit/feature/delete recovery against C6-OP.1/SC-OP, held media, staged-resource cleanup and truthful partial outcomes. Current composer/draft recovery was not certified by this increment; it is not a final operations pass.
- **E-STUDIO:** actual unbound/V1/V2 Apply/reload and creator round-trips for all three layouts, including every coordinate's visible effect. Palette consumption alone is not that proof.
- **E-INPUT:** complete V18 sweep of existing secondary destinations, composer and discussion; NR-1 every input, dirty-state flows, simulated keyboard geometry then actual A16/iPhone evidence. Long Story, media variants, denied bytes, pagination, nested Index/Rooms returns and access-loss boundaries need their full matrix.
- **E-DELIVERY:** after server reconciliation, build/install in place under fresh gates and preservation; supply A16 proof. Then publish the complete UnitE slice for the iMac's final reserved review. This turn creates no new P2, no device receipt and no owner acceptance. The last recorded ordinary phone build remains bd9/c51f… from the prior report; this turn never opened or operated the phone.
- UnitD445447c0 review remains independent. Any concrete verdict findings take priority in their own commit. Final integration, candidate reviews, combinedR and both release installs remain. CH-L1/R2-overlap and other carried release/legal/platform items remain as previously recorded.

## Direction and provenance

Q9 implementation follows iMac b4accbf8997b8f9850310201c7a3b944db4733e0, docs/reports/verse-batch6/imac/showcase-direction.md and its boards. No new design-kit choice this turn; accepted Impeccable4.6.0-informed direction carries. Playwright skill (local SKILL.md, no version declared) guided isolated snapshots, refreshed targets and browser verification; repository fixture/test evidence is explicitly requested by the batch. No phone skill was used because no physical operation occurred.

VERSE DIRECTION: D1/D2 work-first configured arrival; D3 nested/root navigation and collection positions; D4 distinct homes; D5 two configured Verse palettes across home/work/Menu; D6 setup page and isolated management; D7 projection only, round-trips pending; D8 source/browser fixes; D9 accepted gallery principles; D10 Main frozen. Evidence C/I, not P2 or O.
MAIN UI TOUCHED: none this turn. Prior approved Q5/Q10/Q12 remain unchanged.
NEW SYSTEM: none. New components are presentation and scroll bookkeeping over existing owners.
V18: frame utilities are icon-only/44px with accessible names. Management navigation rows retain labels; consequential feature/delete choices, confirmations and required Exit Verse retain words. Existing secondary-surface sweep remains E-INPUT, not claimed complete.
CONTEXT FILE: docs/batch6/agent-context/android.md at the final publication commit. Fresh session also reads the Android index and ledger.

C:/rw/main-b4/docs/reports/verse-batch6/android/unit-e-foundation-2026-10-21.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-e-foundation/
C:/rw/main-b4/docs/batch6/agent-context/android.md
