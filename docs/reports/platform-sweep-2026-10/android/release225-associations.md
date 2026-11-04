# Release 2.2.5: W06 website associations and W07 cold entry

Task android-fix-continue / android-mw1iz1xy-zkf58. Base b9741a2d704800693dae4a3a16ec42ada5a57250, delivered as #1922. Source is the commit containing this report. This is client-work, not the final client-source.

## Implementation

The website's assetlinks.json now matches the exact association-2026-11-04.1 payload from server818c7200e37bf5380ae889b1b56b666b701578f7. It retains the legacy and dev fingerprints and adds the attested upload certificate for com.rorasocial.app. The legacy certificate is carried without a new provenance claim. Play App Signing remains UNKNOWN, to be supplied from the owner's console later; an upload certificate is not represented as that key.

The public AASA has no Git content change. Its reviewed bytes, app ID, bounded paths and ordered /s/*?rora_web=1 exclusion are preserved. Existing Vercel application/json and nosniff headers, SPA exclusions and deploymentEnabled=false remain unchanged. No redirects were added. The www307 is a hosting-setting issue assigned to the coordinator's owner release grant; source checks do not certify hosting.

While checking the requested bytes, the server-noted associationResources generator omission was reproduced: it dropped the existing browser-escape rule. The generator now emits that exclusion before the /s/* inclusion. Its generated Apple object is compared with the reviewed public AASA. The public file was not regenerated. This confirmed bug is PS-FUNC-WEB-430, proposed fixed-unverified.

W07 consumes cold-entry-2026-11-04.1 through the existing resolver response and presentation helper. The canonical identity.recipeKey selects Reader, Channel Hub or Showcase loading. Once a response for the current slug exists, its identity supersedes warm hints. Missing, null or unknown recipes render neutral; no font/title/template guessing or normalization into a guessed supported recipe. The server name and native font remain. Before resolution, the existing account-and-destination-scoped warm hint still works; predefined identity omission preserves its declared presentation. The request owner, admission/entry requests, refusal screen, retry, Leave and stale-result guards are unchanged. No additional request, artificial delay or client authority decision was added.

PS-UX-WEB-425 moves from partial/open to proposed fixed-unverified for the client source. PS-SEC-ANDROID-417/R-020 remains fixed-unverified with website evidence added. Server-owned PS-FUNC-WEB-078 remains open for hosting/physical completion; its register was not edited. PS-3.11 remains in_progress. None is independently reviewed, installed, physically observed or owner accepted in this checkpoint.

## Verification

- I/C: 46/46 focused Node tests. Commands cover verseEntryCold, verseEntryPresentation, presentation seams, actual entry lifecycle, sweep225Associations and mobile config. Boundaries include each canonical enum, null/missing/malformed/case-variant values, canonical-over-warm precedence, stale routes, predefined omission, account-scoped hints, unchanged entry/retry identity gates, exact payload bytes, generator parity, certificate validation, JSON headers and SPA/deploy guards.
- I/C: the 17 new regressions ran against unchanged tracked base sources before edits: 14 failed and three controls passed. Twelve concern missing canonical recipe handling, one the missing upload certificate and one the generator escape omission. All pass after edits. One older test's warm-recipe expectation changed to neutral because the newly published contract explicitly requires absent metadata to be neutral; no assertion was removed.
- I/C: 13 Chromium scenarios on the actual VerseNav through the existing dev-only fixture. Mocked resolver/entry replies prove all three cold recipes, native fonts, 360px/200% root text with reduced motion and 390px normal text, refusal/Leave, missing/null/unknown metadata, canonical replacement of warm state, route replacement, late resolver/entry replies and unmount abort. No page errors, external requests or live writes. Three screenshots inspected and retained. This is not signed-in full-app or physical phone proof.
- I: the exact server checker from818c7200 passed6/6 using an extracted temporary fixture root and --website=C:/rw/main-b4/rora-frontend. It checks exact payload hashes, attested Android/iOS identities, bounded paths, browser escape and integrated website bytes. The checker itself was not edited; the temporary root supplied its exact request/payload paths and current generator. server-inputs.json pins its hash.
- I: localhost Vite served both public files with200, no redirect and exact hashes. Production JSON content types and routing were checked in source; Vite delivery is not Vercel/hosting proof. AASA SHA256 ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2; assetlinks SHA256 d73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171.
- I: focused lint0 errors/0 warnings; diff check clean. check_go android-build allowed the isolated Vite fixture server5214. Own browser/server closed. No ordinary build repeated: none of the seven inherited bound-file mismatches changed.350/357 bindings remain exact, same seven as the base's guarded ordinary build receipt. The helper hash in cumulative legal-binding-request.json is current. BOUND FILES FINAL:no; no intermediate fold requested. No new artifact or release-fixture-absence claim.

## Inputs and next work

All eight #1922 artifact hashes match the exact remotely fetched base. Grouped1918/1919/1920/1921 read together once alongside1922 delivery; no board polling. Exact server818c7200 andd178e55ce62adb01b81969bf3cabeee100e3309f fetched. The W06 request and W07 response are byte-identical at the newer server head; payload hashes match the request. Their copies/pins are in this evidence directory. They are fixture contracts, not merged or deployed implementation.

Server1920's walkthrough.6 W09 update is PARTIAL_NOT_RELEASE_READY. It supplies independent rail availability; failed numeric0/available=false must retain last-known totals when that client chunk begins. Canonical row/selection parity, ceilings, delivery-aware Hub and Reader/Showcase markers remain server work. This turn does not claim W09 complete.

Next: finish W04 other Profile/Verse/legacy count consumers, then remaining walkthrough. Retain the provider-GIF and count gates OFF until the reviewed combined server/migration release. Complete all fixes and the final cumulative binding fold/ordinary build before client-source. W18 call UI stays last. Server retains the same seven cumulative bindings, with the updated helper hash; no refresh now.

For final W06 completion, the owner-granted hosting step must make both well-known paths on bare/app/www direct anonymous200JSON with exact reviewed hashes, followed by cold/warm links and browser-escape parity on both final phones. For W07, incorporate the reviewed server source and retain the ONE final physical parity, including cold recipe, refusal and Back. Preserve earlier unchanged evidence.

No phone read/install, production write/deploy/env change, social action or user email occurred. No server/iOS/legal-binding product file was edited or merged. activationAllowed=false, all three Vercel guardsfalse, both release gatesfalse and package lock unchanged.16 pre-existing untracked paths preserved. The current screenshot log was moved into output after browser closure; no shared process was stopped.

MAIN UI TOUCHED: approved W07 Main-to-Verse loading presentation seam; no Main component/style file edits. W06 changes website association configuration only.
SWEEP-SOCIAL ledger delta:0; no reversal owed.
Skills used: Playwright, C:/Users/Joshua/.codex/skills/playwright/SKILL.md.
CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing source commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-associations.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-associations/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
