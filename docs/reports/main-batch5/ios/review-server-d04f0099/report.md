# MAIN-B5 round 3: catalog-preview server review — PASS

Reviewed exact **`d04f0099b67388c8c0537328a1846e66ff11bb7e`**, fetched from `origin/server/main-batch5`, bounded to **`e29dfcce233c89ed31181e0d9df4b41f62de1e0b..d04f0099`**. This answers #515 / C5-3.04.2. No blocking finding. The previous acceptance/migration review carries unchanged.

The boundary judgment is sound: a signed-in viewer refused the full preview receives the existing viewer-authorized share card's presentation plus their own join state. `verseCatalogPreview.js` calls `verseShareCards` with that viewer, then selects the catalog response fields explicitly. It exposes no member/room/activity counts, routes, manifest, content or owner tools. `showcase.stats` is empty. The existing full-preview and invitation paths remain unchanged.

Independent fixtures through the actual handler, card projection and join-state code prove:

- Anonymous and published author projections equal the same viewer's share card. Anonymous output has no owner ID/profile path/username. Private manifest and owner-image canaries do not appear.
- Catalog-only Verse 139 retains `descriptionState: "withheld"` and null description/tagline.
- Both real containment states return 404; injected draft exclusion, four inactive statuses, and a reverse block also return 404. The supplied cases cover signed-out restricted previews, owner-to-viewer blocks and unknown slugs.
- Decline during cooldown reads `requested`, without exposing the decision, request row, decider or another viewer's state.
- All three unfinished predefined Verses preserve full preview for a legacy member. The separate join-state endpoint returns `member`, `inDevelopment: true`, `firstGeneration: true`; non-members receive `in_development`. Thus Anime's development state wins over first-generation locking. Aesthetic remains on its existing public/full path.
- The added checks make no writes to the fixture store.

## Evidence and limits

**97/97 supplied tests in six suites**, plus **8/8 independent boundary tests**; the eight duplicate base cases in the supplemental harness were intentionally skipped. See [supplied output](supplied-tests.txt), [boundary output](boundary-tests.txt), [cases](boundary-cases.mjs) and [harness patch](harness.patch).

To reproduce the added cases in an archive of this source: apply `harness.patch` to the supplied preview test, save it as `tests/reviewPreviewCatalog.test.mjs`, append `boundary-cases.mjs`, then run `node node_modules/vitest/vitest.mjs run tests/reviewPreviewCatalog.test.mjs -t 'review:'`. The patch enables the real containment reader over isolated rows and makes the existing draft-guard mock accept explicit exclusions; no implementation is patched.

Backend delta whitespace check passes. D11 (`4d1aecd2…`) and D12 (`09213bbe…`) hashes are unchanged; no migration is added. No production read/write, phone access, build, install or deployment occurred. Client adaptation, physical preview observations and the final release remain separate gates.

The only Verse-lane implementation change in the reviewed source is the declared `backend-logic/verseArch/verseService.js` denied-preview branch: eight added lines call the Main helper. No other implementation in that file changes. This review authors only its own reports and iMac index; the existing untracked readiness document is preserved.

VERSE-LANE FILES TOUCHED: none by this reviewer. Reviewed candidate: `backend-logic/verseArch/verseService.js` (B5-3.04.2, minimal denied-preview adapter to the Main catalog helper).

VERSE-LANE CONTACT: none seen; no Verse-lane branch or worktree used.
