# Release 2.2.5: provider GIF staging and Overview review follow-up

Client-work checkpoint for android-fix-continue / android-mw1bid7d-j2fjz.a1. Base f1d7441dcb2795aacc5ca9ba8fb90b61d0d473bf (#1876); source is the commit containing this report. No phone install or production interaction.

## Results and proposed states

W-10 / PS-FUNC-API-073 remains partial and open overall. The shared-client Hub and Look Into channel consumers now preserve provider identity through the published staging contract. Their receipt and recovery behavior is fixture-verified. The new route stays disabled by HUB_PROVIDER_GIF_RELEASE.enabled=false until the reviewed server implementation is incorporated into the combined release. This is not a shippable claim that GIF delivery is fixed. PS-3.26 remains in_progress.

The coordinator's W-17 P3 is fixed on source: OverviewSection enterVerse now catches a rejected emitVerseEnter promise without awaiting it or delaying navigation. The #1870 Overview review PASS carries; this narrow correction is pending delta review. PS-3.17 remains in_progress.

W-02/W-11 from #1876 carry unchanged. Main picker and Hub picker remain the two mounted provider-GIF picker consumers. No new comment picker was introduced; the new server comment routes are not used by an existing provider-GIF UI in the current source.

## Failure trace and implementation

Source evidence before the change: useReliableComposer.selectGif awaited downloadGifAsFile then handed the downloaded file to ordinary attachment staging. Look Into channel send did the same in sendNativeLookIntoReply, with a newly allocated one-shot action key. This stripped the provider identity needed for the owner's provider-only admission rule. The server's #1872 separately identifies nullable dimensions rejected in JSON Look Into and ordinary suitability hold after provider import. Those are source/fixture findings; this turn does not identify the owner's exact historical failed or blocked GIF by a live log correlation.

hubProviderGif.js represents a selection explicitly as provider metadata, not a synthetic File or invented size/hash. It normalizes the published envelope, retains nullable dimensions, and drops unrecognized client fields. No client clearance assertion is sent. The server remains responsible for provider-ID/URL verification, canonical bytes, L1 and permission checks.

The existing reliable Hub transport branches only for this tagged provider selection. It sends JSON {version, actionKey, roomId, channelId, ordinal, gif} to /verses/:id/channel-hub/attachments/provider-gif and parses the same scoped attachment-stage receipt. Normal files, including uploaded image/gif files, still use multipart /attachments/stage and all existing file validation. The provider route is explicitly closed by default; failure never falls back to ordinary upload or marks a message delivered.

The native Hub controller keeps its single state machine, action key, slot ordering and durable receipt. Provider selection descriptors use exact normalized equality for local recovery; ordinary file descriptors still use their existing byte hashes. The source descriptor is not a server content verdict. Lost stage acknowledgement can retry only that exact key/ordinal/selection through the existing contract; a known stage receipt survives restart without fetching or staging again. Refused/unavailable staging keeps the caption and prevents send.

Look Into channel now stages selected provider GIFs at pick time through composingHubAttachments. Send uses the saved stage and frozen text/provider selection; on lost send it reads the durable receipt rather than allocating a replacement action. Unknown outcome retains the saved message and never restages or resends. A changed text or GIF cannot consume the earlier action's receipt. The legacy one-shot GIF helper refuses to bypass this path. Main direct messages and Look Into direct messages already send their existing provider envelope with text; those request contracts were preserved.

## Verification

- Start check: fetched exact f1d7441dc; seven supplied artifact hashes match. The prior #1876 handoff is delivered, so this is new work. Group updates read once through #1877. Original twelve untracked paths preserved.
- Server fixture input: fetched exact7a8e993bb37449eae77c9c0904740b6bae02d70e (#1872), no merge. walkthrough-2026-11-03.1 now explicitly allows nullable dimensions; contract SHA2568fbcf0f708557b9771064646e19d600cff86e1105f2bdef744824bb8e516f043. Fixtures SHA25699abdbf9f268ed18ab7d0ac13b07ac0d5f2d341b4840bc248971a899493864c0. Exact remote Git blobs and provenance are in evidence/release225-gif/. Status remains implementation pending, not deployed.
- I/C: providerGifStage.test.mjs 14/14. Published benign fixture envelope; caption/GIF-only sends; scoped stage identity; local durability before dispatch; restart reuse; 400/403/429/503 refusals; wrong receipt; lost send receipt recovery; changed caption/provider mismatch; repeated unknown outcome; account change; old-route gate; ordinary GIF file negative control. No external fetch, provider call or production mutation.
- I/C: existing Hub/recovery tests 136/136, zero failures. Existing Main/native attachment and failed-send persistence tests55/55, zero failures. Full outputs in hub-recovery-tests.txt and dm-recovery-tests.txt. No test retired or weakened.
- I: focused ESLint zero errors and zero warnings; diff check clean. Overview catch verified in source and lint; no duplicate test that merely mirrors the one-line correction.
- I: guarded ordinary npm run build PASS. CP isolation17, operations18/18, freeze9813/9813; Vite2997 modules, entry index-C1I-QDoF.js. Private-data-plane94 assets,0 forbidden findings; fixture item/test/keyboard markers absent from dist. No post-build product edit.
- I: all357 legal source bindings exact, activationAllowed=false; no bound product file changed. Lockfile unchanged SHA2562105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. Three Vercel deployment guards retained. No exact-head CI claim for this progress source.

## Open work and next step

The server still owes the reviewed L1-only provider clearance implementation and Hub route; no local/client assertion can replace it. Keep the source gate false until that source is incorporated, then enable it in a reviewed client delta with combined tests. Comment endpoints are a published server contract, but no existing comment UI selects provider GIFs; do not silently add a new comment picker as part of this checkpoint. Confirm final server/client coverage at incorporation. Normal image/GIF upload filtering stays unchanged.

Continue pressing W-21 binary send states and W-23 Showcase full mode. W-15 server projection, W-06 exact www native allowlist, the remaining walkthrough and carried proofs remain scheduled. W-18 call UI is last, after all fixes. Physical GIF send/search and IME proof waits for the combined implementation and approved phone pass. No live reproduction or new independent review is claimed.

BOUND FILES FINAL: no for the package. Cumulative legal-binding-request.json records the new contract hash and helper; no intermediate refresh requested.

## Preservation and reporting

No phone access this turn. Last-known A16 preservation remains #1870: installed R2.2.4/APKb86fd448, account30/six drafts. That is historical evidence, not a fresh observation. No SWEEP-SOCIAL actions, uploads, reports, sends, email, installs, account/network/accessibility changes or cleanup obligations. No backend/iOS/shared-legal edit, environment action, migration or deployment. Skills used: none; pure source and Node-fixture work.

MAIN UI TOUCHED: approved W-10 Look Into channel GIF selection/send now uses durable provider staging; W-17 non-blocking Overview analytics catch. Main direct-message wire format and UI remain unchanged.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-gif.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-gif/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
