# U13 / S8 — Report controls, Overview media and reply wording

Source implemented and locally verified; **not independently reviewed, installed or owner accepted**.
Task `android-incorporate-server`, execution `android-mvbkk578-wgf4i`, starting clean at `5cc22356fd352a99cd91b54051b127c79aca9388`.
Implementation: [`183e10c1abbe5321518e223495f81ffe9e5bf47b`](https://github.com/iamnaym0ri/rora/commit/183e10c1abbe5321518e223495f81ffe9e5bf47b).

## Server input

Fetched exact `0e53515ee64ddd0c0135335cfc2b47a028af419f`, message #178 / `e95a2c34-638a-40cd-9fd0-f4bba92d3717`. All seven supplied artifact hashes match; prior consumed `6e4473cf` is its ancestor. [Consumption receipt](server-8-consumption.json).

C-8.2b establishes native Look Into **file** stage/status and fixes complete, fail-closed legacy block checks. It does not establish native message commit/status/recovery. No client change is needed for this partial contract: current routes and caps stay active, Main's staged release gate stays closed, and native stage descriptors are never submitted to legacy/Main sends. Upload IDs are not message receipts. iMac's scoped PASS #182 applies to that server commit only. B4-08.5/.6 remain partial; .7/.8/.10 carry file-only server evidence. No schema, production, phone, build or install action occurred.

## Report trace and repairs (15)

Read the existing moderation schema, controller, service and normalizer before editing. The controller authenticates, limits submissions, calls the report service and returns **201 `{reportId,status,autoActioned}`**. The existing duplicate response is exactly **409 `You have already reported this content`**. `post` resolves `rora_posts`; `comment` resolves `rora_comments`; `verse_chat_message` resolves a different table. Reader/Showcase runtime code uses `rora_posts` and `rora_comments`.

Concrete client defects and corrections:

- `RecipeActions` had no Report control. Reader/Showcase and other numeric post cards now open the shared dialog, with event propagation stopped. `content.contentId`, never `packetId` or Verse ID, supplies the target. The current author's own post remains excluded.
- Look Into work comments previously used `verse_chat_message`. They now use `comment` with their canonical comment ID. Shared and standalone Reader/Showcase rows gain the same report action for other users' nonpending comments. Main generic post/comment entry remains supported.
- The old generic Feed report passed the **author's** `subaccountId` as the reporter's persona. Main entry now leaves reporter subaccount null. No author identity is substituted for the reporter. Profile publication comments use a separate store; no guessed `rora_comments` report is added there.
- The dialog previously treated every resolved response and every HTTP 409 as success. It now validates the existing receipt, recognizes only the exact duplicate contract, preserves details on failure, and distinguishes “Already reported.” No automatic resend is introduced. Same-render duplicate submission is locked, pending dismissal keeps the outcome surface available, and replaced subjects/session resets cannot receive late success from an earlier report. Each opened report gets clean form state.

**Server work remains required:** verify actual authorized target resolution, persistence/duplicate behavior and moderation/admin arrival with isolated end-to-end fixtures. Current service inspection shows that ordinary targets do not receive the seed-asset resolver's existence check; this client unit does not certify server authorization or persistence. No real reports, notifications or social operations were generated. Future C-15 changes must be adopted before the complete client candidate.

## Overview trace and repairs (13)

The current configuration/read path is `effectiveBuilderSurface(...).showcase` / compiled feed UI → `verseMembershipPayloadService` identity (`browseAnimationUrl`, `heroImageUrl`) → Overview poll's map keyed by `verseId` → renderer. This is a source trace, not a production byte inventory. Backend projection currently also has legacy search-image aliases; server must reconcile those and media delivery with the intended banner policy.

The phone carousel used a direct CSS background; desktop orbit cards used hero styling. Both now share a decorative protected-media renderer. It uses the exact Verse's configured original animation, then hero, then black; it does not borrow another Verse's/template's/Main-profile media or select a thumbnail. An explicit null in the current identity clears older row configuration. A mismatched or unbound membership payload is ignored. Missing membership projection no longer retains the old map, and account/session changes remount the Overview caches; older session poll responses cannot repopulate them.

Image fetch/decode failure advances to the next authorized source. Diagnostics distinguish absent banner configuration from unavailable configured media. Native bytes use the existing credentialed loader, shared request cache, release and account revocation behavior. Reduced motion skips the animated banner and draws one bounded 360×180 hero frame (even an animated hero cannot keep moving); absent/unavailable hero stays black. Original GIF animation remains enabled otherwise. Only the selected source is loaded, avoiding eager banner-plus-hero decoding. Actual Android performance and protected phone decoding are unverified.

## Comments reconciliation (3, 14)

The two remaining legacy Profile/Overview reply labels now use “View N reply/replies”; “Hide replies” remains. Existing shared `ReplyGroup`, native surfaces, Profile and Overview initialize disclosure closed; explicit target navigation/newly acknowledged replies may reveal the relevant group. This audit does not expand acceptance to native caret/isolation proof.

B4-14.6 has source implementation in U3/U8 and remains pending physical verification, not missing shared code. **B4-03.3 and B4-14.5 remain partial:** `profileVerseCommentResource` still exposes the truthful capped-view notice and unreceipted create contract. Completing publication pagination and authoritative create recovery needs the server contract; no guessed cursor or retry is introduced. Main generic comment continuation also needs its completeness contract. This unit does not claim these dependencies resolved.

## Verification

- [26 focused checks](unit-13-tests.txt): report IDs/payloads/validation, receipt/refusal/duplicate responses, media precedence/removal/mismatched identity, existing store controls and comment read/reply/recovery consumers.
- [11 existing protected-media checks](unit-13-media-tests.txt): denied/mislabelled reads, cancellation, shared requests and account revocation. These exercise the reused loader, not a physical phone.
- [Chromium CLI](unit-13-chromium.txt) and [desktop WebKit](unit-13-final.webkit.json): seven isolated journeys each, real report/recipe/native-comment/background components. Cover actual click/validation/refusal/duplicate/success, pending Escape, replaced subjects/session reset, canonical payloads, decoded/painted GIF animation, denied-banner hero fallback, explicit removal to black and reduced-motion still frames. Six fixture-only report calls per run. Browser external requests blocked; Vite proxies disabled. No backend report handler was called.
- [18-file lint](unit-13-lint.json) compared with [starting source](unit-13-lint-baseline.json): **zero new findings**. Four pre-existing unused Feed declarations and one pre-existing Profile warning remain; lint is not claimed clean.
- Repository legal integrity tooling: **307 bindings valid**, activation false. Two affected existing client bindings refreshed; extracted reporting helper added. Backend/native/infrastructure unchanged. The server's newer backend/shared trees remain reserved for assembly.

Retained test failures: the first GIF canvas probe sampled its default frame; painted screenshots establish animation instead. One screenshot sample used intervals that could repeat the same animation phase; bounded uneven intervals replace it ([failure](unit-13-animation-probe-failure.txt)). WebKit's SVG `naturalWidth` reflects rendered width (320) rather than the fixture's 40px declaration; [initial](unit-13.webkit.json) and [diagnostic](unit-13-debug.webkit.json) failures are retained. Final decode checks use the matching source, completion and positive dimensions. No application fallback failure was established by that assertion.

Reproduce with frontend Vite `--host 127.0.0.1 --port 4201 --strictPort --config tests/fixtures/batch4-report-overview.vite.mjs`, then the existing `run-comments-browser.mjs <chromium|webkit> <label> unit-13-browser.cjs`. The committed JSX/HTML fixture and [probe](unit-13-browser.cjs) use local synthetic media and injected report responses. This is component/browser evidence, not a full production session or native keyboard test.

## Remaining delivery

Latest consumed server is #178 `0e53515e`; latest consumed iOS is `d98701fe`. Sections 10/11 await server contracts; section 8 still needs native/Hub commit/recovery and release dependencies. Section 13 projection/media and section 15 persistence/admin verification remain server work. The prior U12 unrelated-group Look Into persona-label issue also remains tracked. No complete-client review, combined build/install, owner acceptance, or physical iPhone correction is claimed. Next: consume the remaining contracts, close comment/publication completeness, then publish one `client-candidate`; physical proof follows at installation.
