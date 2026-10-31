# Round 2: public guidelines and readable legal documents

Task `android-fix`, execution `android-mvtu1hu4-62lkq`, PLATFORM-SWEEP revision 2. Authorized by owner fix-plan #1146 / `c712203f-6675-49eb-982e-263a3f04224d` and Part 4. Base `2ed922978f730e2a21afb7b4d538741e5212e2e7`, branch `android/platform-sweep`.

PS-SAFE-WEB-030 is implemented in the client and tested with isolated web fixtures. It remains **open / partially complete** pending the server-owned legal binding refresh, a successful ordinary build, independent review and deployment. The owner treats this item as store-blocking. No live or physical-phone pass is claimed. PS-3.07 moves to in_progress. The canonical 030 row belongs to the server register; no duplicate Android finding was created. Android's 23 historical finding states are unchanged in this checkpoint.

## Implementation

- `/community-guidelines` is public. It states the decided no-nudity/no-sexual-content rule, covers private messages and Verses, identifies the existing reporting/contact routes and links to child-safety standards. Its conduct-rule paragraphs come from the currently selected Terms, not a copied future policy. It makes no claim that the unreleased text filter or TAKE IT DOWN workflow is already operating.
- The legal footer links to guidelines and child safety. Info navigation includes guidelines, child safety and account deletion, preserving the originating form/screen while moving between documents. The public route allowlist is shared with the auth gates. Birthday, consent and pending-deletion gates still prevent entry into protected settings; they do not obstruct public standards.
- The web build generates 21 complete HTML readers from the **same React page components and catalog selections**: eight primary routes, seven immutable history versions, two upcoming versions and four captured notices. Plain links and visible sections work without JavaScript. When JavaScript runs, the existing app mounts over the static reader; this is replacement, not hydration of static markup.
- The build renderer has no AuthProvider, listening port or environment-file loading. Effects do not run during static rendering. It never accepts a policy or calls the API. Native and isolated legal-preview build modes do not emit these web documents.
- Vercel rules select exact historical/upcoming records by their document query before the ordinary SPA fallback. Association-file and share-card rules are retained. The three automatic-deployment guards remain false. No hosting project or production setting changed.

MAIN UI TOUCHED: the authorized public community-guidelines page; safety links in the legal footer; document entry/return handling and the exact public-document exemption from account gates. Main Feed, Messages, Settings layout and all other controls remain unchanged. This is within Part 4's standing V14 grant for decided public-page work.

## Verification and limits

Evidence is in `evidence/round2-public-documents/verification.json`, the two CLI assertion scripts, the gate CLI receipt, rendered-document inventory and three screenshots.

| Proof | Result |
| --- | --- |
| Source / fixture: `node --test scripts/publicDocuments.test.mjs` | 3/3 pass. All 21 readers render; each current policy paragraph and final historical paragraph is present; all generated document routes resolve through the declared hosting rules; unsafe/protected paths stay outside the public allowlist. |
| Focused ESLint | All changed product JS/JSX pass. Vite config passes with its Node `process` global declared on the command line. The repository's browser-only lint globals otherwise produce five inherited `process` errors; no lint configuration was weakened. |
| Chromium, JavaScript disabled | Eight primary routes return 200 with full text. At 320px: no horizontal overflow, no hidden sections, no app reader. A selected upcoming Terms URL renders all 21 correct sections. Desktop guidelines expose all four sections. |
| Chromium, JavaScript enabled | Guidelines, child safety and deletion readers replace static content, with no duplicate reader or horizontal overflow at 390px. |
| In-memory form return | Sign-up → Privacy → footer Community guidelines → Back returns to `/register?next=/app` with the fixture email preserved. No form submission. |
| Isolated account-gate cases | Birthday-required, consent-required and pending-deletion fixtures can read guidelines. Protected Settings remains unmounted and shows the corresponding gate in all three cases. No real account, minor or deletion operation. |
| Network | Browser verification permits loopback only. Zero attempted external requests in the public-reader pass. All API requests are local mocks. Signed-out `/me` 401 console entries are expected fixture responses. |
| Ordinary web build | `check_go("android-build")` allowed. `vite build --outDir ../output/platform-sweep-public-build` **refused before transforming modules**: seven source bindings are stale. No guard bypass, deploy or install. |

The fixture renderer exercises actual page components and the same HTML-generation function, but is **not** a successfully built release artifact or a live Vercel routing test. A successful ordinary build and hosting verification remain necessary after the bindings are refreshed. Browser viewports do not certify A16/iPhone touch or safe areas. No physical phone was accessed; preservation evidence remains historical. No unchanged broad suite was rerun.

The first unit run had one test assertion expecting browser navigation history in Node; the existing `normalizeNextPath` correctly returns its fallback without `window`. The test was corrected to assert that SSR has no return history, and the actual browser return journey was then proved. Product auth validation was not loosened to satisfy the test.

## Required server inputs

1. **Mechanical legal binding refresh for this checkpoint.** `evidence/round2-public-documents/binding-request.json` gives the previous and required SHA-256 for exactly seven existing frontend source bindings. Revision 2 assigns `shared/legal` to the server, so Android did not edit it. Keep current document selections, all unrelated bindings and `activationAllowed=false`. This is the current artifact-build dependency; return the consumable binding change/source or coordinated integration instruction. The new public page and render sources are listed in this commit for the server's binding-coverage review.
2. **PS-SAFE-API-012 public TAKE IT DOWN contract and fixtures**, before the next client integration: anonymous request path/method, validation bounds and exact field names (content location, requester contact, authority, good-faith statement and signature), CSRF/abuse protection, accepted receipt/reference, stable errors, and the operation/status contract for an ambiguous submit. Do not require the client to invent an endpoint, treat a timeout as refusal or blindly send a second request. Include benign-only success/validation/rate-limit/ambiguous cases. No form has been published or dead submit control added in this checkpoint.
3. **PS-SAFE-API-011 refusal contract and canary fixtures:** stable refusal/held codes and how each writing surface returns them. Client copy will be the decided “This message can't be sent” with the guidelines link; existing generic media rejection stays unchanged per 028's owner decision.

Other decided Round 2 work remains queued: Apple shared-client sign-in 703; Play Age Signals 405 with server031, birthday902, quiet-hours903, state fallback901 and country905; update409/server057; Reader406; Showcase717 recovery/discard and coordinated residue cleanup; web security400, Android401/402, dependencies408; and Main F-round403/413/716/412/422/704. This checkpoint does not claim those fixes.

Round 1 timing follows revision 2: L1 releases first with owner-supplied variables, then both phones prove benign uploads against the unchanged base client. This Round 2 client checkpoint is not a Round 1 build/install source. Store registration is now Round 3. Do not carry the old revision-1 end-of-batch variable/store timing forward.

## Handoff and preservation

Publish progress/dependency evidence, not a review-ready client-source. No owner action is needed for the mechanical binding or contract dependency; the server/coordinator can resolve it. Independent review, successful artifact build, installed observation and owner acceptance remain separate and outstanding.

SWEEP-SOCIAL ledger delta: zero. No phone lock, tap, account change, storage deletion, upload, report or message. The original twelve untracked entries remain. No backend, iOS, shared legal, landing or waitlist source was changed. Skills used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`), CLI-first local browser checks. No subagents.

Implementation references: [Vite SSR API](https://vite.dev/guide/ssr.html), [React static rendering](https://react.dev/reference/react-dom/server/renderToStaticMarkup), [Vercel rewrite configuration](https://vercel.com/docs/project-configuration/vercel-json#rewrites). Checked for the implementation; no new legal-policy conclusion is inferred from these references.

P2: no new both-phone proof. I: no installed proof. C: source, unit and isolated browser fixture evidence above. D: no database or production work. O: owner fix-plan applied; no owner acceptance claimed.
