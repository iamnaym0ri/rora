# MAIN-B5 round 2: Android share checkpoint

Date: 2026-10-19. Task: `android-start`, execution `android-mvfm5u5s-v45b8`. Input: owner kickoff #398 (`9968a3ab-d011-4a49-833b-9750d862378a`), manifest revision 2. Branch: `android/main-batch5`.

Implementation: [`6f359a83ce2d477a87994cfd94f0a43a16fd9eb9`](https://github.com/iamnaym0ri/rora/commit/6f359a83ce2d477a87994cfd94f0a43a16fd9eb9). The relay publication binds the following documentation commit containing this implementation. This is **client-progress**, not the complete round-2 candidate.

## Baseline and preservation

Merged accepted release `cee77187d219166edc7f3749c1e32ef6496a9236` into the existing Android B5 branch at `f36342484`. Before implementation, `git diff 28f1646a HEAD` was empty for `rora-frontend/src`, `rora-frontend/ios`, `backend-logic`, and `rora-admin-portal`. All index sections survived the merge, which was pushed before implementation.

Round 1 is owner-accepted according to #398. Its historical ledger rows and receipts remain intact. The ledger now has all 58 round-2 IDs with separate implementation, independent review, Android observation, iPhone observation, acceptance, and remaining-work columns.

The existing untracked `output/` and `rora-frontend/.playwright-cli/` directories were preserved. No other worktree or Verse branch was used. No phone was accessed, built into an APK, installed, or changed in this turn. No production request or social action was made to test the changes. Fixtures mock their API and recovery storage.

## Implementation and requirement states

| IDs | Result | Evidence / remaining work |
|---|---|---|
| B5-2.01.1–01.4 | Implemented | The actual Joined feed and share preview now select their renderer through `JoinedFeedPost`. Aesthetic uses the extracted existing `JoinedVerseMediaTile`; recipe cards retain the same renderer components. Static previews show only the existing like/comment stats as spans and disable interaction. Feed metadata is passed into the preview. Reader and Aesthetic isolated renders checked; remaining family/device visual checks pending. |
| B5-2.02.1–02.2 | Implemented | All selected recipients start concurrently through the existing reliable-action engine. Rows progress spinner → check or red X. Failed-only retry retains the operation ID, original payload and status-first recovery. The batch toast reports all-success or partial results. Terminal access/expiry outcomes do not offer an unsafe retry. |
| B5-2.02.3 | Implemented | Small grey selection count occupies a reserved title-row slot and fades without shifting the search field. Browser measurement confirms unchanged relative position. |
| B5-2.02.4 | Implemented | Verse shares use the same search, scrolling recipients, default multi-selection and green Send island as post/profile shares. Legacy durable Verse-share recovery is retained. |
| B5-2.03.1 | Implemented | Official coloured Instagram, TikTok and Discord raster artwork; X unchanged. Exact source assets and hashes below. |
| B5-2.03.2 | Partial | Paper airplane on Share to and Aesthetic feed/share surfaces. The new Verse-card stat belongs to the next card unit and is still pending. Recipe icons unchanged. |
| B5-2.03.3 | Implemented | Up arrow on the DM/Look Into composer, Main/Profile comment/reply composer, native work discussion, saved-post comment composer, and the extracted media comment input. Internal-share Send remains text. |
| B5-2.03.4 | Partial | Android targeted intent → copy/toast/launch → native sheet fallback implemented and Java-compiled. Shared policy is tested. iOS native absent-app website fallback requires the iMac's round-2 contribution. No per-app physical capability claim. |
| B5-2.05.3 | Implemented | Verse share retains external-first order with the new artwork, followed by the full common internal-share design. |
| B5-2.06.1 | Implemented | Profile external row uses the new artwork; external-first order and banner retained. |
| B5-2.06.2 | UI implemented | Existing all-user search route retained. Bordered empty state/result container, white focused search border, exactly three 56px rows, internal overflow, bottom Send island and reveal geometry implemented. Chromium reduced-viewport proof only; physical keyboard/scrolling on both phones still required. |
| B5-2.P.1 | Partial | Parallel sends wait independently and do not serialize recipients. Selection does not move layout. Overall device performance, pull-to-refresh, star/settings animation, and server work remain pending. |

`JoinedFeedPost` is a shared entry point, not a copied approximation of recipe UI. Extraction accounts for most of the diff: the existing feed media tile and packet media helpers moved out of `FeedSection.jsx`. Feed callbacks, zoom wrappers and native media-control behavior remain connected. Static media previews eagerly load their content, while feed lazy loading remains in place. Share-specific CSS applies the existing phone feed rules to the preview without adopting the feed's full-height container layout.

The multi-send implementation uses the deployed R contract (`/rora/main/feed/share`, existing `contentType: verse`, `verse_post`, `profile`, and keyed receipts). No new round-2 privacy, engagement, DM or anonymous-author payload was invented. Successful recipient state and durable unsuccessful rows stay visible through searches. A missing status receipt does not cause a blind resend; a committed status reconciles without another POST. Account ownership is checked before acknowledgement and subsequent work.

## External app behavior and artwork provenance

Android first asks the installed target to accept `ACTION_SEND`. If only its launcher is available, the bridge returns `needsCopy`; the shared layer copies the canonical link, shows Copied, lets it paint, then launches the app. When the app is absent or the handoff fails, the native share sheet is used. X keeps its existing direct composer behavior.

iOS currently copies, shows Copied and opens the target through the accepted native plugin. That plugin still has its old absent-app website fallback. The shared policy recognizes a returned web destination and requests the native sheet, but the iMac must remove the intermediate website open in its owned native code. This limitation prevents marking B5-2.03.4 complete. Neither a mocked bridge nor compilation proves a particular installed app presents a chat picker.

| App | Official source | Copied asset | SHA-256 |
|---|---|---|---|
| Instagram | [Official homepage icon set](https://www.instagram.com/); [brand guidance](https://www.meta.com/brand/resources/instagram/instagram-brand/) | [Official 192px artwork](https://static.cdninstagram.com/rsrc.php/yr/r/rzWiSjZRxk5.webp), `shareAssets/instagram.webp` | `5ea73220ab5bda046e21d3f0cba26eafadeb3cc2bbd07a91978774048c84b6ee` |
| Discord | [Official homepage](https://discord.com/); [branding](https://discord.com/branding) | [Official app icon](https://cdn.prod.website-files.com/6257adef93867e50d84d30e2/62fddf0fde45a8baedcc7ee5_847541504914fd33810e70a0ea73177e%20(2)-1.png), `shareAssets/discord.png` | `11848b5f1c8a7f294c6211c2f0d0dc83a8a28bfe1ef0829a8dacfdf475c5e5a2` |
| TikTok | [Official developer design guidelines](https://developers.tiktok.com/docs/en/getting-started-design-guidelines) | [Official logo pack](https://sf16-va.tiktokcdn.com/obj/eden-va2/uvzhqeh7nuhd/tt4d/logo-pack.zip), `TikTok_Icon_Black_Square.png` copied as `shareAssets/tiktok.png` | `e8013e14350422f54f4b61735d91e232bf02972f6156d979cd82905559f5ee2e` |

Assets are unchanged originals. The existing circular controls frame the artwork. Physical results for Instagram, TikTok and Discord on Android and iPhone remain **unverified**; no live shares were attempted.

## Verification

- **19 Node tests pass**: `node --test src/main/feed/shareDelivery.test.mjs src/main/feed/feedBatch3.test.mjs src/platform/sharePolicy.test.mjs`, run from `rora-frontend`. Includes concurrent unresolved requests through the actual reliable engine, failed-only exact ID/body retry after status, unavailable-status refusal, committed recovery without another write, account reset, and copy/toast/open/native-sheet ordering. [Output](round2-share-evidence/node-tests.txt).
- **Targeted ESLint passes** with zero diagnostics on changed JS/JSX and the three extracted feed modules. [Empty successful output](round2-share-evidence/lint.txt).
- **Chromium isolated fixture checks pass** at 390×844 and a synthetic 400px visible viewport. [Reproduction script](round2-share-evidence/browser-check.js), [output](round2-share-evidence/browser-output.txt), [partial-send screenshot](round2-share-evidence/partial.png), [profile geometry screenshot](round2-share-evidence/profile-keyboard-geometry.png), [Aesthetic screenshot](round2-share-evidence/aesthetic.png). The profile list measures 168px, precisely 3×56px, and scrolls its 448px contents; its focused border is white. The Aesthetic image is 332px inside a 334px bordered card with zero radius. **These do not certify physical keyboard or touch behavior.**
- **Production frontend build passes**: 2,805 modules in 22.32s. Existing large-chunk warning remains. [Output](round2-share-evidence/client-build.txt). The private-data-plane bundle guard passes: 69 text assets, 7,996,649 bytes, zero forbidden findings.
- **Android Java compilation passes**: `:app:compileDebugJavaWithJavac --no-daemon`, 120 tasks (14 executed, 106 up-to-date), 2m9s, using the existing local SDK and JDK 21 through process-local variables. Initial SDK/JDK discovery failures were corrected without installing tools or changing global settings. Existing trial Google-services configuration, SDK XML, flatDir and Gradle deprecation warnings remain. This was compiler verification, not an APK or install receipt.
- `check_go(android-build)` allowed the frontend/native build steps. No install or deploy was requested. Final source normalization changed only line endings/trailing whitespace after the passing builds; the affected legal binding was recalculated against canonical LF bytes.
- **Legal guard**: only the FeedSection client binding changed; `activationAllowed=false`. `scripts/checkLegalRelease.mjs` reports the four inherited readiness issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`), with no source mismatch. These are recorded limits, not a clean legal-release pass.
- `git diff --check` passes for implementation. No backend, admin, iOS-native, migrations or deployment configuration authored in this delta.

Reproduce the browser check with the committed fixture at `/tests/fixtures/batch5-round2-share.html` on local Vite port 5196, then run the supplied script with `playwright-cli run-code --filename=../docs/reports/main-batch5/android/round2-share-evidence/browser-check.js` from the frontend. Its fake users and requests never contact production. Local browser/Vite diagnostics are closed after verification.

## Review, delivery and next work

Implemented states above are self-verified source work. **Independent review: pending. Installed and observed: no new Android or iPhone install. Round-2 owner acceptance: pending.** Round-1 receipts #394/#395 and final #397 remain historical; owner acceptance of round 1 comes from #398, not this report.

Next client unit: Verse cards/Verse share presentation and interlinked engagement, then DM and Saved centre rendering, Profile gestures/settings/refresh, Report consistency and deep-link integration. Consume exact round-2 server sources for B5-2.08/.09/.10/.11 and links before adapting those contracts. Continue independent UI work while those arrive. The new renderer entry point supports the later DM/Saved reuse without changing their behavior prematurely.

The iMac's round-2 app-handoff changes and physical profile search/keyboard results remain inputs. Final candidate review, combined-R assembly, deployment verification and both phone receipts are still required. No owner acceptance or completed batch is claimed.

VERSE-LANE FILES TOUCHED:
- `rora-frontend/src/main/sections/FeedSection.jsx` — B5-2.01 and B5-2.03.2: extract its existing renderer path and carry current metadata; preserve callbacks.
- `rora-frontend/src/main/components/renderers/RecipePacketCards.jsx` — B5-2.01.2/01.4: optional static like/comment actions and preview media loading.
- `rora-frontend/src/main/feed/MainCommentsSheet.jsx` — B5-2.03.3: upward send arrow.
- `rora-frontend/src/main/messages/components/MessageComposer.jsx` — B5-2.03.3: upward DM/Look Into send arrow.

VERSE-LANE CONTACT: none. These are declared Main entry points; no recipe internals under `blocks/features/**`, commands, design studio, Verse-owned checkouts or commits were changed or consumed.
