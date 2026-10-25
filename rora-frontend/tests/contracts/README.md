# Command Panel cp-v1 preparation tests

Run from the repository root:

```powershell
node --test --test-reporter=tap rora-frontend/tests/contracts/verseCommandPanel.cp-v1.test.mjs
```

At client `01b9bddb438bc9c93deabe2e228ffde253009617`, **14 pass, 21 fail (35 total)**. Exit code 1 is the honest baseline. No `todo`, `skip`, expected-failure wrapper, package-script bypass or product fix is present. This suite is opt-in preparation for CP-03 and dependent CP-05/06 consumers; it is not a passed release gate. Preserve failing output while implementing after parity, then update the baseline report with the actual fixed source.

The bundle in `../fixtures/verse-cp-v1/` is copied from server `c00ed65547704e1667e40c4a3dece763d81294a5`, including cumulative #780/#784 contracts. `provenance.json` records all original paths, byte hashes, and seven validated handoff artifact hashes. The scoped `.gitattributes` preserves the upstream mixed LF/CRLF bytes. These files are test inputs, not an alternate contract or evidence of deployment. The actual shared contracts stay server-owned.

`cpSourceHarness.mjs` locates named callbacks/functions with the existing TypeScript parser, transpiles only that function in memory, and invokes its unchanged body with explicit closure dependencies. There is no copied implementation, network, app bootstrap, phone or saved build artifact. API transport is injected; state setters record effects. Health/Channel Activity return real React elements rendered through `react-dom/server`. All new files are outside product source; no dependency was added.

Limits matter: these are isolated executable callback/serializer tests, not mounted React lifecycle, hook-order, navigation, touch, visual layout, server authorization or persistence tests. Future refactors may require updating callback discovery/injection while preserving the behavioral assertions. Unresolved callbacks throw; no missing dependency is silently stubbed to success. Do not point these tests at live accounts or an API origin.

Fixture distinctions:

- Resource creation/refusal bodies are original wire captures. Tests retain pending state even when `outcome.state=completed`, and partial takes precedence.
- `resources.list.pending-mine` is a projection of the pending array; used to check its retention, not to imply the whole normal-list response is present.
- `resources.list.search-page` contains `ids/hasNext/meta` and an invalid-cursor refusal summary, **not** a real `nextCursor`. The continuation test explicitly wraps its IDs in a synthetic wire envelope with an opaque test cursor.
- Health fixtures contain `body.summary`, not the full telemetry response. The test places it in `health` beside an explicit legacy claim status to check which evidence wins.
- The attach `changedScopes` case, metric applicability envelopes, timeout, and command-intent outcomes are labelled synthetic inputs grounded in the published contract. No fixture is described as a live capture.
- Governance fixtures are preserved for CP-04 and `ROLE_IN_USE` is exercised here. Role-removal success does **not** certify SR-D55-01/02 concurrency/census safety; those need the server successor and independent review.

See `docs/reports/verse-batch6/stage2/android/cp-contract-preparation.md` for each failure group, canonical IDs, retained harness errors and proof gaps. The map remains `docs/reports/verse-batch6/stage2/command-panel-experience.md`.

## Increment 1 after parity

Latest contract binding eeab1752; original snapshots stay pinned to c00ed655. Run both `verseCommandPanel.cp-v1.test.mjs` and `verseCommandPanel.foundation.test.mjs` with `node --test`: **56/56**, including the original35 unchanged behavioral assertions now35/35. Dependency injection adds actual result helpers and operation refs; no assertion was weakened. This is not a release gate. Source/browser evidence and exact freeze request: `docs/reports/verse-batch6/stage2/android/cp-increment1.md`.

`windowsSourceLoader.mjs` is an optional Node loader for existing backend contract tests that import absolute Windows drive paths; it converts only that path spelling to a file URL, with no source/test transformations. Example: `node --loader ./rora-frontend/tests/contracts/windowsSourceLoader.mjs backend-logic/tests/confirmationBoundary.contract.mjs`.

The opt-in prototype uses `npx vite --config tests/fixtures/verse-cp02-prototype.vite.mjs --host 127.0.0.1 --port 4197` from rora-frontend, followed by `node rora-frontend/tests/visual/verse-cp02-prototype.mjs` from the repository root. This runs in-memory fixture operations, no real account. A production build remains subject to the server-owned freeze; this dev-only review entry does not bypass that gate for artifacts.
