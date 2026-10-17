# B4-S20 — corrections for iMac review #209 (B4-S18-R1, B4-S18-R2)

**Fixed in source.** Both P2 findings from the iMac review of `48705c36ed3d028cd1c97bf1c1ac75b37771cca3` ([review](https://github.com/iamnaym0ri/rora/blob/8409e290a0bc068958a89a5a7964abbad8f2cd9e/docs/reports/main-batch4/ios/reviews/server-48705c36.md)) are corrected on top of `e9253e69a79dffa976864a39e98e9cd965248380` (#214, B4-S16-R1 correction, still awaiting its own exact-source review). Contract shapes are unchanged. No production write, deploy, environment change or migration happened.

Implementation [`20f9be55341dd845d0c7a50f39e98b506829e890`](https://github.com/iamnaym0ri/rora/commit/20f9be55341dd845d0c7a50f39e98b506829e890); backend tree `5f091d88700b779d3de1f59ff5b3c1933723692c`, shared `65422c31702fd9418bc77b24b110c9d001d1fedd`. Frontend `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` (R12) and infra `05c948f48cb9ef0021620d19a472168e042663d6` are unchanged. The publication commit adds documentation only.

## B4-S18-R1 — purged seat admitted through Main's real projection: fixed

- [`mainPostAccess.js`](../../../../backend-logic/roraArch/services/mainPostAccess.js): `PERSONA_COLUMNS` now selects `purged_at`. The viewer's own-persona filter adds `purged_at.is.null`, and `facts.viewerPersonas` keeps only rows whose `purged_at` is explicitly `null`.
- [`versePostReadRule.js`](../../../../backend-logic/roraArch/contracts/versePostReadRule.js): `viewerSeatPersona` drops purged personas **before** sorting and selection, so a purged newer persona can't shadow an older active one. The legacy first-generation grant now requires `seat.purged_at === null`, so a projection that leaves the column out never admits.
- Production compatibility: the deployed backend `79b56524` already selects `verse_sub_accounts.purged_at` in `verseCommentProjection.js` and `readerRuntimeService.js`. No schema dependency is added.
- Regression: a new projection-aware test in `versePostReadRule.test.mjs` runs `accessiblePostReference`/`versePostParticipation` through a fake database that returns only the selected columns. It covers three cases on invite-only predefined Verse 1:
  - A purged, non-deactivated persona is refused.
  - With a purged newer persona and an active older one, the active seat (28) is selected.
  - An outsider is refused.

  The pure rule also refuses a seat that has no `purged_at` key at all.

## B4-S18-R2 — 139 widened by the invite-only data change: fixed

- [`legacyVerseCatalog.js`](../../../../backend-logic/verseArch/shared/legacyVerseCatalog.js): the new `catalogOnlyListing(row)` is true for any visibility other than public/invite_only, **or** for audited identity **139**, the only formerly unlisted Verse that the operator data proposal moves to `invite_only`.
- [`verseModel.js`](../../../../backend-logic/verseArch/verseModel.js) `fetchDiscoverUserVerses` uses it for the tagline search term, `founding_at`, `tagline`, `description` and the showcase whitelist (`heroImageUrl`, `browseAnimationUrl`, `heroImagePosition`). Verse 139 keeps its invite-only shelf, first-generation section and `join_mode:invite_only`, and existing member access is unchanged.
- Other invite-only Verses keep their existing catalog presentation, including first-generation 1–4 and 13, which move from public to invite_only. The new test covers this with Verse 13.
- Regression: in `mainBatch4CatalogMedia.test.mjs`, a synthetic 139 with a restricted tagline, description, founding date and a non-catalog showcase field is checked in the **before** state (unlisted/unlisted) and the **after** state (invite_only/invite_only). Both states return null tagline/description/founding_at and only the two configured hero/banner fields, with no tagline-search match. A name search still finds 139, and the Invite-only shelf has {13, 139}.
- Release draft: the post-data verification now checks 139's narrow catalog entry. The rollback step explains why 139 must be restored to unlisted before B serves: B's older catalog lists invite-only rows with tagline and description. [C-11.1](../contracts.md#c-111--complete-eligible-verse-catalog-sections-and-continuation-b4-s15) records the identity pin.

## Verification

- [Both new regressions fail on the unfixed runtime files](evidence/s18-corrections-prefix-failure.txt), reproducing iMac's results exactly:
  - The purged persona was admitted as subaccount 29.
  - 139 after the data change returned restricted fields.
- [Affected suites on the corrected source](evidence/s18-corrections-tests.txt): **327/327 tests in 18 files PASS** with one worker. They cover the Main post rule and composition, first-generation admission, catalog/media, Feed comment/share/save/moderation consumers, the participation gate, preview access and avatars, and outreach exclusion. `outreachDraftPreviewPayload.test.mjs` needs Supabase env at import; with inert fixture env and no network it passes **6/6**.
- An existing assertion in `outreachDraftExclusion.test.mjs` was stale. It expected the catalog to list a persisted draft when the creation flag is off, and it has failed since `058486aa`, which deliberately made C-11.1 exclude persisted drafts regardless of the flag; the existing test "persisted drafts excluded even with creation flag off" covers that rule. Only the catalog expectation changed. Its profile-library assertions are unchanged.
- All 8 changed JS files parse. **339 legal source bindings PASS** after refreshing three of them (`verseModel.js`, `legacyVerseCatalog.js`, `versePostReadRule.js`), with `activationAllowed=false`. The four inherited readiness issues remain as before (prerequisites, terms/privacy selection, release evidence).

## Not changed / carried

- B4-S16-R1 (#214): the B/prelude/rollback material is unchanged and still needs iMac's exact-source review. This publication carries it.
- Data/media proposal SQL is unchanged. The fixed IDs, the expected six writes and the four media predicates are the same as in iMac's passing checks.
- Carried limits: containment read-error fail-open, middleware-order coverage, and operator-owned release, capacity and schema receipts. Combined R and physical phone evidence are separate gates.

## Handoff

- iMac: review the exact publication commit for B4-S18-R1/R2 together with the carried B4-S16-R1 correction from #214.
- Android: no route, payload or field change. Client candidate `d529d1e9` needs no adaptation.
- Server-complete is declared only after an exact-source PASS.
