# Reproduce the independent review

Exact product source: d55c902b4a9d8b5db5827dee58c0af9032573c28. No product files are patched. Review bootstrap derives from that source's governance fixture suite; all accounts, RPCs, storage and rows are synthetic.

In an isolated checkout of that exact source, put `review-boundaries.probe.mjs` at this same relative docs path, naming the copy `review-boundaries.test.mjs`. Resolve express/supertest/vitest from the backend dependency installation (the iMac used a local node_modules symlink in this evidence directory). From the checkout root run `node backend-logic/node_modules/vitest/vitest.mjs run docs/reports/verse-batch6/stage2/imac/server-review-d55c902b-evidence/review-boundaries.test.mjs`.

The iMac ran with a cleared environment, NODE_ENV=test, DOTENV_CONFIG_PATH pointing to a nonexistent file and inert Supabase fixture settings. The fixture itself replaces DB access. Do not load production .env. Expected exact-source result: 1 pass / 6 fails, classified in the review report; five product/contract failures and one empty-return robustness failure. Initial import failure and initial five-test output are retained.

Focused suites: verseB6S2Governance, verseB6S2ResourceIntegrity, verseB6S2ContractFixtures, verseB6S2ShowcaseWallImage, verseB6S2CommandPanelSettings and channelHubMemberModeration (all `.test.mjs` under backend-logic/tests). Results164/164. Pure node tests: commandPanelFreeze.contract.mjs9603/9603 and verseAuthorityContract.mjs51/51. No freeze files regenerated or changed.
