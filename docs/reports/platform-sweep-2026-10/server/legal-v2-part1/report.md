# Legal v2 notice web tree, Part 1 (owner grant, 31 Oct 2026)

**Built 2026-10-31 15:08–15:16Z by the server's direct session.** No deploy, email, Railway, API, environment-variable or database change. Nothing was pushed to `main` or `server/platform-sweep`. Branch `server/legal-v2-notice-web`, from `server/privacy-interim-web` `a57cfc6d`.

## P0 (read-only)

| Check | Result |
|---|---|
| `vercel inspect rorasocial.com` / `app.rorasocial.com` | both `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK`, production, Ready; Vercel API `gitSource.sha` `e3fe4906d4b9d71002ff465d684efe61c64a40d8` (ref `server/privacy-interim-web`) |
| `git fetch origin coord/platform-sweep` | head `9f1e7f9906770a35561f6b2ba5963aa49677dfa4` |

## The two new documents

| | Privacy | Terms |
|---|---|---|
| id | `privacy:2026-10-31.r9:d71bce016a918858` | `terms:2026-10-31.r9:5743ae4fcece141a` |
| sha256 (of `contentText`) | `d71bce016a9188587c8cffe170363c5e2163bcf0b8c0df9bcd2af67188d6f9ee` | `5743ae4fcece141a23c5f4d82fce4506a539b9d6b78ab462e48e71507a1572b9` |
| source (`coord/platform-sweep` `9f1e7f99`) | `docs/reports/platform-sweep-2026-10/coordinator/legal-v2/draft-privacy-v2.md`, sha256 `f0a6cdb84bac6d876ef528d987f2e091aad5b930ca9dd2554e5eb0a4650070c6` | `…/draft-terms-v2.md`, sha256 `267fb333a194fea5e3d3b48a0dec881f82ad1a70427d563ef9929c8634007c42` |
| sections / paragraphs | 20 / 179 (70 from bullets, 80 with bold removed) | 25 / 104 (12 from bullets, 13 with bold removed) |
| section ids (draft order, kept) | p1 p2 p3 p4 p15 p16 p17 p5 p6 p7 p8 p9 p10 p11 p12 p13 p18 p19 p20 p14 | t1 t2 t22 t23 t3 t4 t5 t6 t7 community-rules-and-prohibited-conduct t9 t24 t25 t10 t11 t12 t13 t14 t15 t16 t17 t18 t19 t20 t21 |
| `effectiveDate` | `2026-12-02` | `2026-12-02` |

Built by `build-legal-v2-catalog.mjs` (this folder) with the repository's conventions: `content = {title, sections:[{id, title, paragraphs}]}` (`build-legal-catalog.py`), `contentText = JSON.stringify(content)`, `sha256` of those UTF-8 bytes, `id = kind:version:sha256[0:16]`, catalog and release written as 2-space JSON (`prepareProtectedDataPolicy.mjs`). The tool first proves that this serialisation reproduces both files byte for byte, then asserts what the grant keeps unchanged. `crosscheck.py` re-derives both documents independently in Python: 21/21 pass (`logs/crosscheck.txt`).

### Changes to `shared/legal/*`

- `catalog.json`: the two documents added; `upcoming` = the two new ids (was r5 / r6). `current`, the 7 existing documents, `interimNotices` and `schemaVersion` are unchanged (asserted).
- `release.json`: `effectiveDate` `2026-12-02` (was `null`); `intendedSelection` and `documentHashes` moved to the two new documents (were r5 / r6). `activationAllowed: false`, `requirements`, `featureProfile` and all 349 `sourceBindings` are unchanged (asserted). Neither file is itself hash-bound, and no bound source changed.

## Decisions made (disclosed; each is reversible on this unpublished branch)

1. **Markdown → text.** The drafts are markdown; the catalog holds plain paragraphs and the reader prints each as `<p>` with no markdown or list support, and no existing catalog document contains markup. So: each draft line inside a section is one paragraph; a bullet `- x` becomes the paragraph `x`; the bold markers `**` are removed. No other character is added, removed or changed. Consequence: list items read as separate paragraphs without bullet marks, which is natural for full-sentence items ("In brief") and less so for the lowercase fragments in p16 ("it is refused, and never posted or delivered;"). If a visible list mark is wanted, `• ` can be prefixed instead (it changes the hashes).
2. **Quotes.** The drafts use straight quotes and apostrophes throughout (0 typographic); they are kept as is. The existing documents use typographic quotes.
3. **Title and version.** Titles "Privacy Policy" and "Terms of Service" (the draft H1s without "(DRAFT v2 …)"). Version `2026-10-31.r9` for both, continuing the repository's series (r5 both kinds, r6–r8 privacy); the reader shows it as "last updated 2026-10-31".
4. **Selection.** `effectiveDate` was set "as the catalog tooling expects": `inspectLegalRelease` requires the selected documents' `effectiveDate` to equal `release.effectiveDate`, and `checkLegalActivationDue` requires `catalog.upcoming` to equal `release.intendedSelection` with matching `documentHashes`. So the selection and hashes moved with `upcoming`, as `changes-summary.md` item 15 also asks.

## Results

| Check | Baseline `a57cfc6d` | After |
|---|---|---|
| `node scripts/checkLegalRelease.mjs` | 4 inherited issues | **the same 4 only**: `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete` |
| `assertLegalArtifactIntegrity({verifySources:true})` | ok, 349 bindings | **ok, 349 bindings**, `activationAllowed=false`, `effectiveDate 2026-12-02`, serving issues none |
| Web build (`npm ci`; `npm run build`: prebuild contracts 18/18 + freeze 9526/9526, `vite build` with the legal guard in buildStart, postbuild private-data-plane assertion) | pass | **pass**; bundle assertion 0 forbidden findings; both new ids in the bundle |
| `rora-frontend` `node --test src/pages/legal/CurrentPolicy.test.mjs` | 4/4 | **4/4** |
| `backend-logic` `node --test tests/legalArtifactGuard.test.mjs` | 2/2 | **2/2** |
| `backend-logic` vitest `legalActivationDue` (7), `riskPolicyRelease` (1) | 8/8 | **8/8** |
| `backend-logic` vitest `legalRelease.test.mjs` | 12/12 | **10/12: 2 fail** (below) |

**The two failures.** `legalRelease.test.mjs`'s `simulatedReady()` combines a frozen September fixture catalog (`docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json`, whose `current` is r5 / r6) with the real `release.json`. With the selection moved to v2, that fixture can no longer match, so "only a matching final pair … passes a simulated release" and "notice body drift … rejected" fail with `*_selection_mismatch`. The release guard itself behaves correctly. Neither the test nor the fixture is hash-bound. Not changed here (outside the grant's listed edits); the fix is to simulate from the real catalog with `current` set to `release.intendedSelection`.

**Local render** (`vite preview` of this build on 127.0.0.1; the legal-catalog API call answered locally, nothing sent to production; `logs/render.txt`, `render/*.png`):
- With the notice Part 2 is expected to record (v2 ids, `effectiveDate 2026-12-02`): `/privacy` reads "An updated Terms of Service and Privacy Policy take effect on 2026-12-02. Read the updated Privacy Policy (last updated 2026-10-31). Read the changes. This version stays in effect until then."; `/terms` the same with "Terms of Service". The current documents (and the interim section) are unchanged.
- With today's live record (r5 / r6 ids, no date): the "published for review … the date will be stated in the notice we send" sentence, linking to the v2 documents.
- `/legal/upcoming` lists both v2 documents; each reader renders every section (20 and 25) with matching titles and ids and every paragraph, headed "Version 2026-10-31.r9. Not in effect. …".

## Findings for Part 2

1. **The date shown is ISO, not "2 December 2026".** `upcomingLegal.js` prints `notice.effectiveDate` as recorded ("take effect on 2026-12-02"). Changing the format is a code change in a bound file.
2. **The date never comes from the build.** It is read at runtime from `/rora/main/legal/catalog`, which takes it from the database row `legal_upcoming_notice` (live today: r5 / r6 ids, `effective_date` null), and the API passes it on only if its own bundled catalog contains those ids. Showing the v2 date on the live site needs the row updated to the v2 ids and date, and an API whose catalog contains v2, in addition to this web build.
3. **The `/legal/upcoming` summary text is the September update's.** "What is changing" in `UpcomingPolicy.jsx` (bound) still describes the r5 / r6 changes (the US liability cap, CDN copies). It needs v2 text and a re-recorded binding.
4. **`requirements.reviewedFinalDocuments` is still `true`** while the selection now points at the v2 drafts; `changes-summary.md` says it "must be re-earned for v2". Left unchanged (not in the grant's edits); `activationAllowed=false` blocks activation regardless.
5. **t19 is not word for word r5.** Its fourth paragraph drops "including in the EEA, United Kingdom and Switzerland", although the summary calls t19 unchanged. The draft's text was used.
