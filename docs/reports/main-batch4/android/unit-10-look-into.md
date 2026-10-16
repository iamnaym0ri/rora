# MAIN-B4 Android U10 — Look Into toggle and work preview

2026-10-16. Task `android-continue`, execution `android-mvb668yc-7ol6z`, causation #146 / `09ed2422-6ed6-4bf8-b2a4-db09f618a077`.

Implementation: [`eea788300e10d961a7da794bbf8cf71d1378dcc7`](https://github.com/iamnaym0ri/rora/commit/eea788300e10d961a7da794bbf8cf71d1378dcc7). The following checkpoint adds documentation/evidence only. Started clean at exact fetched `17ac23a817a7279118bb66363dc8699edec0b694`; both supplied artifact hashes match. Five shared runtime files and one focused test changed. Backend, Android/iOS native, shared/legal and infrastructure unchanged. No build/install/deploy, phone access, production request or real social action.

## Implementation and cause

`LookIntoRail` formerly treated only the inner dropdown as inside its outside-dismiss boundary. A tap on the enclosing open row closed it on document pointerdown; the subsequent row click saw closed state and reopened it. Both Chromium and desktop WebKit reproduce this from the exact pre-change component. The interaction boundary now includes the row. A ref records intended open state before the two animation frames run, so rapid second activation also cancels opening. Existing motion and desktop direct-row behavior remain.

The enclosing row ignores child keydowns. Inner toggle, child target and Enter Verse controls therefore act once for keyboard activation. Escape restores focus to the row; outside dismissal remains. Closed menus and closing strips are inert/hidden to accessibility; controls reference their listbox and options expose selection. Native VoiceOver/accessibility acceptance is still required.

`LookIntoWorkPreview` replaces the generic work icon above native discussions. The existing Channel Hub header is unchanged. One bounded read of `/verses/:verseId/{reader|showcase}/works/:workId` obtains the canonical work; no Feed post id, duplicate display name, Verse hero, or arbitrary linked Resource supplies media. Only explicit supported recipe/positive coordinates proceed. A mismatched response work or explicit Verse id is rejected. This does not call the work `/view` endpoint or any mutation.

The preview reuses Reader/Showcase projection helpers, Showcase image descriptor resolution, attachment media normalization and the existing protected-media loader. Resource gate paths resolve through that loader; permitted legacy sources retain their exact URL. Reader text/non-image works retain a text treatment; unavailable descriptors, denied reads and actual image decode failures show a compact explicit fallback. No blind hostname change, cover backfill or fabricated image. A recoverable read offers a button for the same GET;400/401/403/404/429 do not offer repeated-read controls. Discussion rendering is independent of preview failure.

The 80×96px media box uses `object-fit:contain`; title/kicker/excerpt are bounded to two lines. Test header measurements were364×122–130px before capture; both inspected screenshots show a compact preview and usable discussion below. Account/coordinate keys, AbortController and session generation retire late work reads; session reset removes preview data and purges protected blobs. Metadata-only conversation refreshes do not trigger another work GET. No image list or repeated polling decode was introduced.

## Exact iPhone evidence carried, not correction proof

Refetched latest consumed iOS `d3a0d724f4cd57ed95fe189487e43922aed11acb` and read its unit4/unit6 reports; their source hashes are in [integrity](unit-10-integrity.json). These reports originate from #86 and #108 and are contained in the already consumed #141 publication. No newer iOS source or private phone evidence is claimed here.

- Unit4: native R12 account28 Verse303/`v:303`, Reader works3452/3449; second row tap remains open, inner toggle closes. Its event-order explanation was source-derived; U10 adds local actual-component reproduction. Native corrected touch/VoiceOver remains open.
- Unit6: **account28 / Verse195 / Showcase / work1943 / `work:1943` / `v:195`**, Caser/Makimaa. Existing header has no image; canonical GET200 projects a failing historical `legacy_public` source. Null coverResourceId means the Resource-cover `/image`404 is expected, not evidence that the original bytes are missing. This client does not synthesize that route for legacy media. **Server resolution of the original authorized object and corrected phone decoding remain required.** Renderer implementation alone does not close B4-09.3/.4 for this fixture.
- Unit4 also records Look Into list position512→0 across tabs. This is distinct from the conversation reading anchors checked in U9; the list-position correction remains pending in B4-07.7. Native private captures were not reinspected here.

## Verification

- Four changed JS/JSX runtime files: [ESLint](unit-10-lint.txt), zero errors/warnings.
- [Focused tests](unit-10-tests.txt):36/36, new coordinate/projection checks plus existing Look Into return authority and protected-media lifecycle checks.
- Exact baseline reopen reproduced: [Chromium](unit-10-baseline.chromium.txt), [WebKit first result](unit-10-first.webkit.json).
- Final actual-component journeys pass in [Chromium CLI](unit-10-final.chromium.txt) and [desktop WebKit](unit-10-settled.webkit.json): pointer/rapid/keyboard toggle, nested activation, Escape/focus, outside dismissal, selected row/desktop behavior, relative Resource gate and legacy bytes, no-media/protected descriptors, corrupt/403/404 bytes, denied/missing/mismatched work, same-GET503 retry, Reader image/text/video treatment, no refetch on metadata rerender, stale Verse/account/session responses, and blob cleanup. Each engine records20 safe work reads,9 byte requests,7 protected credentialed/no-store fetches and5 purged blobs; zero page errors or unexpected external requests. No mutation endpoint is used by these journeys.
- [Chromium capture](unit-10-preview.chromium.png), [WebKit capture](unit-10-preview.webkit.png): original synthetic fixture screenshots, both inspected; no owner content or image editing.
- [Affected full-app Messages journey](unit-10-navigation-repeat.webkit.json): seven U9 scenarios pass, including legacy Look Into Everyone selection, tab/page gestures, ordinary drafts, local attachment retention, conversation reading position and Settings return. Its only fixture writes are local heartbeat/read acknowledgements. The harness adapts only origin and the corrected option role; no server request reaches production. This run preceded only the final hidden-strip inert attribute; the final component journeys cover that attribute.
- All306 legal bindings match, activation=false;112 ledger IDs preserved; diff whitespace passes. [Verifier](verify-unit-10.mjs) rechecks input/source/evidence/tree bindings without running devices or a backend.

Retained diagnostics: [initial full-app DOMContentLoaded timeout](unit-10-navigation.webkit.json) at30s, followed by the unchanged passing repeat. No cause or production performance conclusion is established. [Final-attempt server-unavailable receipt](unit-10-final.webkit.json) occurred after the prior owned dev server/session was no longer present; confirmed the port vacant, started only this task's server, then both final probes passed. Earlier passing browser evidence is retained. No product workaround was added for either harness failure. Named browser/Vite diagnostics were stopped and archived inside ignored workspace output.

Reproduce with `node docs/reports/main-batch4/android/prepare-look-into.mjs`; serve the prepared empty-env Vite config at127.0.0.1:4196. Use Playwright CLI for the baseline/final probes. For the established Windows WebKit CLI limitation, run `run-comments-browser.mjs webkit <label> unit-10-look.cjs` (run from the frontend directory to keep captures in its ignored output). The preparation script also emits the carried full-app navigation probe. No build or live credentials required.

## Remaining work

B4-09.1/.2 are source-implemented and locally verified. B4-09.3/.4 have the client preview, with the exact Caser legacy-media dependency and both-phone acceptance open. No independent complete-client review, installed correction or owner acceptance is claimed.

Tracing the actual Look Into path also confirms it still uses a flattened work-discussion stream and its separate inline edit UI. U2's shared comment controller covers standalone native recipe discussions, not this Main adapter. Ledger section2 and B4-03.1–.5 now explicitly retain the Look Into composer/reply/read adaptation instead of implying every surface is complete. No comment mutation/store change was made in U10. Next coherent independent unit is that Look Into discussion adaptation, including C-3.2 continuation and existing durable-operation rules, subject to validated peer dispatches.

Latest consumed server remains `2739c3428e54a94cfb33c2b6cf9633c10a312d5f`; iOS remains `d3a0d724`. C-8.2 larger-upload contracts/releases, other unimplemented batch units, native comments/Create painting and complete delivery remain open. Server assembly must preserve its newer backend lineage rather than the client's inherited R12 backend. This publication is `client-progress`.
