# B4-S17 — catalog containment correction

Resolved iMac finding **B4-S15-R1** in source. Independent review of this new publication remains pending; this is **not server-complete, deployed, installed or owner-accepted**.

Input: server-source `f26af42ba7f9374af91e117c264f9ff5dc1402ed` (#194), fetched from origin; all seven supplied artifact hashes match. Reviewed iMac's exact [finding at 7f87d90a](https://github.com/iamnaym0ri/rora/blob/7f87d90a0eed61278b2ab0de9e65d8ce0ec20fb9/docs/reports/main-batch4/ios/reviews/server-09d408e4.md), also fetched from origin. Task `server-continue-after-source`, execution `server-mvbmz8aw-5ysio`.

Implementation [`4f6bd02edbdaf6bdbc63bc26b0a2ed768b417459`](https://github.com/iamnaym0ri/rora/commit/4f6bd02edbdaf6bdbc63bc26b0a2ed768b417459); backend `f0ebb9695542ee40a8a329932fd25dd1ccf8c469`, shared `ccd2e506df005ca53cd54e27a4162ff021adb0b7`. Publication is its documentation child with identical runtime trees. Frontend/native remains R12 `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; infra unchanged. [Verification record](evidence/catalog-containment-verification.json).

## Correction

The real `containedVerseIds` helper returns `Set<string>`. The catalog converted each Verse ID to a number before checking that set, so a successful containment read still allowed restricted and quarantined records into results and totals. `fetchDiscoverUserVerses` now compares `String(row.verse_id)` before recipe identity, section/search filtering, alphabetical sorting, totals and pagination. The API response retains numeric Verse IDs and its existing shape. Content endpoints and the containment helper itself are unchanged.

The existing catalog test mocked containment with numeric IDs, masking the bug. It now executes the production helper over the isolated database boundary. The new regression mixes numeric/string database IDs and both containment states across public/invite-only rows, then checks remaining rows, total, nextOffset, both pages, recipe/access sections, first-generation exclusion, name search and slug search.

[C-11.1](../contracts.md#c-111--complete-eligible-verse-catalog-sections-and-continuation-b4-s15) now explicitly distinguishes dependency failures. Verse, persisted-draft, recipe and requested public-metric read errors fail the catalog. The inherited containment-store query-error behavior logs and returns an empty exclusion set, so discovery continues without that exclusion. This correction does not change that platform policy or claim outage-safe containment. A focused test records the exception; the persisted-draft fail-closed check still passes.

## Verification

- [Before correction](evidence/catalog-containment-before.txt): 13 passed, **2 reproduced failures**. The existing scenario admitted contained ID6; the new scenario counted seven rows instead of two. Both used the actual helper, with no runtime change yet.
- [After correction](evidence/catalog-containment-tests.txt): **15/15 PASS**, `./node_modules/.bin/vitest run tests/mainBatch4CatalogMedia.test.mjs --maxWorkers=1` in `backend-logic`. Includes the carried full 5,102-row scan/search/pagination, ordering, positive legacy mapping, draft exclusions, media projections and chronology guard checks.
- [Additional containment coverage](evidence/catalog-containment-coverage.txt): **13/14 PASS**. The inherited source-order assertion flags Main's cache-header middleware preceding the containment gate. That middleware only sets private/no-store and Vary headers and calls `next()`; this result does not demonstrate a containment bypass. The controller, coverage test, containment helper and registry are [byte-identical to input](evidence/catalog-containment-unchanged-coverage-inputs.json). No unrelated routing/test rewrite is included.
- Both changed JS files parse; `git diff --check` passes. Repository legal integrity tooling verifies **332 bindings**, with only `verseModel.js`'s digest refreshed and `activationAllowed=false`. [Readiness](evidence/catalog-containment-legal-readiness.json) remains blocked by the same four inherited activation prerequisites; all other manifest fields are unchanged.

No live catalog claim was refreshed. The earlier 57-entry inventory and S16 receipt/capacity evidence remain attributed to their original reports. This unit used isolated reads/fixtures and Git transport only: no production write, migration, environment change, deploy, build/install, provider/worker action, phone operation or real social/report action.

## Reconciliation and remaining work

| Pinboard | This unit's outcome |
| --- | --- |
| B4-11.1/.2 | Containment exclusion corrected and locally verified; full every-Verse completion still awaits the unlisted policy decision and delivery. |
| B4-11.5/.6 | Real-helper regression verifies exclusion before full-catalog search, sections, totals and pagination. No client changes required. |
| B4-11.8 | Discrepancy inventory gains the reproduced/corrected ID mismatch and explicit inherited outage limit. |
| B4-R.1/.8 | Backend lineage and legal bindings preserved; no excluded side effects. |

Unresolved: independent iMac review of this exact source (including carried S16 work); unlisted IDs **139, 153, 219, 228, 231, 234** remain excluded pending the owner. The [single release-proposal draft](release-proposal-draft.md) is unchanged: native receipt store/commit/retention, favourite timestamp function, report unique index, Hub constraints/allocator and Cloudflare/worker/provider capacity receipts remain operator dependencies. No native/Hub implementation is parked. Deployment/device verification and owner acceptance remain outstanding. The additional coverage assertion above is recorded, not silently claimed green.

Android: retain C-11.1 consumption and update the ledger's containment evidence; no payload/route adaptation. iMac: review this exact new source, specifically the real-helper regression and corrected failure wording, together with the carried native/Hub release scope. Server-complete will wait for that pass.
