# Joined-feed → Aesthetic post deep-link repair

Implemented and verified locally on September 6, 2026. The reproduced joined-feed entry failure is fixed, including the mobile history loop discovered after resolving the entry failure. This change has not been deployed.

## Findings and behavior

### Fixed: template keys used as numeric Verse IDs

The predefined branch of `getJoinedVerseFeed` in `backend-logic/roraArch/services/contentDeliveryService.js` emits `/verse/aesthetics?focusPostId=<postId>` and retains the legacy post storage value in `nav.params.verseId`. That value can be the string `"aesthetics"`. It is not the numeric Verse instance ID accepted by the entry endpoint.

`FeedSection.enterVerseFromPacket` previously copied that compatibility field into router state. `VerseNav` trusted any truthy `state.verseId` and skipped slug resolution. A joined-feed click consequently attempted `POST /verses/enter/aesthetics` and failed before requesting the post.

The new browser regression reproduced this on the unmodified source: the strict mocked entry endpoint returned 404 for `/verses/enter/aesthetics`, no post-detail request occurred, and the UI showed “This Verse could not be found.” The fixture follows the production packet shape; it does not rely on the older test helper's permissive entry handler, which accepts any entry path.

The corrected request sequence for the synthetic fixture is:

1. `GET /verses/resolve/aesthetics` resolves the route slug to numeric instance ID `501`.
2. `POST /verses/enter/501` opens the Verse.
3. `GET /verses/feed/item?verseType=aesthetics&verseId=501&postId=7201&relatedLimit=…` fetches the exact selected post.
4. The post's caption and media render in the desktop or phone post surface.

`FeedSection` now reuses `getPacketVerseIdentity` to select the instance ID. `VerseNav` also validates restored state before taking the fast path: only positive safe integer IDs, including their numeric string representation, can skip resolution. Older browser-history/shared entry state containing `"aesthetics"` therefore resolves correctly. Valid numeric state still enters directly without a resolver request.

### Fixed: phone Back replayed the deep link

Once entry succeeded, browser tests exposed a second defect. Mobile `OPEN_POST_FOCUS` pushed a new `/feed/item` entry after the temporary `/feed?focusPostId=…` landing. Browser Back returned to that temporary landing, reopening the same post. The saved in-app return location could also contain the consumed focus query or the direct post URL itself.

The phone handler now replaces the temporary URL handoff or same-post URL restoration. Normal feed-to-post and related-post navigation retain their existing push behavior. Saved return locations remove the consumed focus parameter; a direct post URL returns to the Verse feed. The desktop query-cleanup effect skips the phone surface because phone navigation already consumes the query, preventing competing replacements.

Verified outcomes include browser Back to Main and Forward to the same post, the phone post's Back button returning to the Verse feed without reopening, direct-link reload, and existing related-post/scroll-restoration behavior.

### Fixed: direct-link errors hidden by a placeholder

`AestheticPhonePostFocus` initialized a fabricated post when only an ID was available. Its truthy value suppressed the existing loading and unavailable-error branches. Initial state now remains empty until a real initial post or the fetched detail exists. A genuine 404 on a direct link displays the existing “Post not found” error. Existing broken-media posts remain openable; their regression test passes.

## Changed files

| File | Purpose |
| --- | --- |
| `rora-frontend/src/main/sections/FeedSection.jsx` | Normalize the packet's instance identity before creating destination state. |
| `rora-frontend/src/verseNav.jsx` | Validate restored IDs and consume mobile deep-link handoffs without history loops. |
| `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx` | Preserve loading/error rendering when direct entry has no initial post. |
| `rora-frontend/tests/visual/joined-aesthetic-deep-link.spec.ts` | Seven regression cases using strict endpoint validation and synthetic data. |
| `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json` | Deliberately update the affected handler snapshot. |

No backend service, database, authorization, moderation, visibility predicate, request signature, or response shape was changed. Existing unrelated working-tree changes were preserved.

The build's frozen command-panel check initially detected the intentional `OPEN_POST_FOCUS|OPEN_POST` body change. After reviewing the snapshot generator and verifying that every other handler-contract field was identical, only that arm's line, body hash, and character count were regenerated from `buildIntentSurface()`. Other arms and inventories were preserved. The body hash changed from `f29c6e02be9deeae` to `02185f8b2b5de6f1`. The repaired behavior is independently exercised by browser tests; updating the snapshot alone is not the fix.

## Verification

All browser API responses were intercepted and supplied by test fixtures. These tests did not use production accounts, private posts, or database writes.

| Check | Result |
| --- | --- |
| New joined-Aesthetic deep-link browser tests | 7 passed: desktop/phone joined entry, numeric state, legacy history state, both phone return paths, and direct reload/unavailable errors. |
| Existing Aesthetic phone post-focus suite | 19 passed, including related posts, comments, likes, saves, broken media, layered Back behavior, scroll restoration, and desktop/tablet isolation. |
| Existing joined-Verse recipe feed suite | 3 passed, including native self-Verse rendering and pagination. |
| Joined-Verse recipe contract | 20 assertions passed. |
| Shared-content navigation contract | 5 assertions passed. |
| `npm run build` | Passed, including command-panel isolation/operations checks, all 9,526 frozen checks, Vite build, and private-data-plane bundle assertion with zero forbidden findings. |
| Targeted ESLint, compared with pre-change HEAD source | No new diagnostics; existing 4 errors and 3 warnings remain. |
| Scoped `git diff --check` | Passed. |

Reproduction commands, from the repository root unless noted:

```bash
# Run in rora-frontend:
npx playwright test tests/visual/joined-aesthetic-deep-link.spec.ts tests/visual/aesthetic-phone-post-focus-phase3.spec.ts tests/visual/joined-verse-recipe-feed.spec.ts --workers=1 --reporter=list
npm run build
npx eslint src/main/sections/FeedSection.jsx src/verseNav.jsx src/verses/aestheticPhone/AestheticPhonePostFocus.jsx

# Run in the repository root:
node --test backend-logic/tests/joinedVerseFeedRecipeContract.mjs rora-frontend/src/main/messages/lib/__tests__/sharedContentNavigation.contract.mjs
```

The combined browser run completed with **29 passed**. The ESLint command is not green: four pre-existing unused sharing variables/functions in `FeedSection` and three pre-existing hook warnings in `VerseNav` were compared against the original source using ESLint's `lintText`. Rule, severity, and full diagnostic messages match before and after. The phone post component is lint-clean. Vite's existing large-chunk advisory remains non-fatal.

## Status and limits

- **Fixed locally:** the reproduced predefined-ID entry failure, mobile deep-link history loop, and missing direct-link unavailable error.
- **Partially fixed:** none of the reproduced failures remain in the tested flows.
- **Deferred:** production deployment and a live smoke test of the user's particular post; unrelated existing lint debt.
- **Audit mismatch:** the user's reported wording was “post does not exist”; the reproduced identity failure stops at Verse entry and displays a Verse-unavailable message. This establishes a concrete client-side defect, not proof that every production post-level 404 has the same cause. Genuine deleted/private/moderated-post access behavior was not bypassed. The existing backend detail path already normalizes predefined IDs and applies visibility checks.

The legal task remains at its previously reported review checkpoint: full Privacy and Terms drafts are complete, but the canonical public bodies have not been replaced. The execution brief's unresolved operator/contact/market/release requirements remain tracked in [the legal update packet](legal-update-2026-09-06/README.md).
