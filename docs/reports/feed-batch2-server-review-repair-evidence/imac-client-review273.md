# Run 15 — Feed Batch 2 exact client and S2 dispositions

**Exact C: CHANGES REQUIRED — IR-FB2-C01 (P1), Cancel leaves the comment slot permanently blocked after resolution. Exact S2: CHANGES REQUIRED — carried IR-FB2-S01 (P1), persona projection failure can bypass write-time moderation.** Neither source is assembly/installation clearance. Android retains shared client ownership; server retains backend ownership. No product code was changed by this independent review.

## Exact identities and installed state

| Item | Verified identity / disposition |
| --- | --- |
| Complete proposed C | `1ac209133238dac02adb3dce6e8ed616e35263f9`, android/feed-repair-batch2 |
| C frontend | `d1c122d9a3daa15de0ab56cbae872ce08574f0f0` |
| C root | `8f3156ceb268024fa17d2eb8fc6e8e6de32d6d30` |
| Android later handoff | `f0759d4410766d49b5218549e5e37e923674b6e6`; five requested documents read |
| C backend | `c465ff15d117db7ffdea2b479044f6c2019c3a27`, R9 lineage; C alone does not contain S2 |
| Required proposed S2 | `802668777139f01d7ff459203352587c58a93d35`, backend `326959d9a5332708882c7911f99c32c0c2baed4c` |
| S2 contract publication | `a82a1daf63ebfaa01d62c0c33d35085d391836bc` |
| Existing independent S2 review | `ffb722581d16a81790149777f1288cf597d3ba82`, Run14 |
| Installed phones | Exact R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`, iPhone/account28 and Android/account30, unchanged by this run |
| Deployed API S | `ad5159af8b7157ff8a38319a364ca6b833403191`, unchanged |
| Separately deployed W | `deddcfb937bbd2327cf7d319259a76a187b6f057`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`, unchanged |

Original commit/tree verification covered13,478 tracked files. C differs from R9 in62 files, including24 non-report paths (production source, focused tests and the single FeedSection legal hash binding). No tracked source drift after verification. Device receipts carry; historical drafts/pending counts are not a fresh replacement-boundary inspection.

## IR-FB2-C01 — unresolved stop has no path to release after resolution

Android owns this correction. Source: `rora-frontend/src/main/feed/commentDelivery.js:8`, `MainCommentsSheet.jsx:165`, `:193`, `:254`, `:287`, and `platform/reliableActions.js:247`.

`stop()` correctly preserves the exact ID, snapshot and no-resend marker. However, stopped rows return recover=false and retry=false. The automatic check effect refuses them, the UI removes all remaining actions, and every pending journal row disables Send. Loading canonical comments does not resolve this operation. The journal engine can perform a stopped read-only check, but the sheet provides no call path; its passing unit invokes that engine directly and therefore misses the UI dead end.

Independent WebKit `cancel-resolution.cjs` retains two desired-outcome failures:

| Scenario after Cancel and reload | Observed result |
| --- | --- |
| Lost POST, two not-found status checks; committed status and canonical row become available | One POST total; zero status checks after Cancel; canonical persona visible; original text appears twice (canonical plus grey pending); Send disabled; no retry/check control; original ID/payload retained as unknown |
| Definite first POST403, then capability/access restored | One refused POST; zero later checks; journal already classified failed; Send disabled; no remaining action; original ID/payload retained |

The first case proves the defect even when the list itself visibly contains the committed comment. The second is already known noncommitted under the existing first-POST refusal contract, so keeping the comment slot locked forever is unnecessary. Do not fix this by discarding uncertainty, matching by text alone, issuing a new-ID resend, or borrowing the DM-only cancel endpoint. Preserve durable no-resend intent while exposing or performing bounded read-only reconciliation; release the slot only after a matched canonical result or a definite noncommit, preserving later drafts/reply identity. Extend the supplied Cancel probe through resolution and a subsequent legitimate submission. Access loss/expiry/uncertainty alone remain insufficient to release an uncertain operation.

## Owner requirement dispositions

These are source/browser dispositions, not device acceptance. Prior IR-FB2-01–07 describe R9 baseline findings; they are carried without restarting historical suites.

| Requirement | Independent result on exact C | Remaining limit |
| --- | --- | --- |
| Blue tap rectangle | Four Chromium marker/CSS scenarios PASS; transparency limited to installed Android; activation, selection, keyboard focus and own press feedback retained | Platform predicate simulated; no Android device observation |
|1 Search grip / prior IR04 | Supplied WebKit lifecycle and Inbox checks PASS. Shared104×36 hit area/42×3 bar, dedicated grip; result scrolling isolated; cancellation clears owned styles | Physical finger sensitivity/interactive edge Back unverified |
|2 Friends / prior IR01–02 |1/2/5 rows have zero range;6/10 show five full rows. Three settled profile→Back returns restore120, subsequent scroll200 and dismissal returns to live opener. R9 fractional/detached/session/user-intent tests pass | Short320×500/enlarged24px fixture intentionally scrolls to retain all rows; phone bounce/finger behavior pending |
|3 Fonts/terminology/empty state / prior IR05 | Reader discussion board, generic comments and centered empty body PASS. Actual recipe projectors/config envelope, compiled cache and native defaults inspected. Reader Spectral/Newsreader, Showcase Archivo, Aesthetic Playwrite; reopen change and stale selection/session isolation PASS. Three real bundled font faces loaded in WebKit | Protected recipeState authority is mocked in browser; current configured owner Verse not inspected on device |
|4 Keyboard/detents / prior IR03 | Three visualViewport/innerHeight/offset fixtures PASS with8px internal padding and no duplicate safe-area gap. Two short rows fit when space permits; full/half/dismiss,220px anchor, draft, content-scroll isolation, reversed gesture and reduced motion PASS | Synthetic geometry is not software-keyboard or physical WKWebView proof |
|5 Personas/avatars/hierarchy / prior IR05 | Reader now renders supplied native avatar; all three recipes use ProtectedImage,40px Main avatars and prominent names. Explicit author:null stays withheld; Verse username/userId does not open Main profile. Protected-media denial/session unit checks pass | **Current viewer-authorized media-byte delivery remains UNVERIFIED.** Static mock avatars do not certify it; existing failing bytes cannot be called fixed by fallback |
|6 Inline optimistic delivery / prior IR06 | Stable muted→acknowledged row/typography, native reply ancestry, IME/Return/Shift+Enter, same-ID/exact-body status-first retry, bounded recovery and newer draft preservation PASS. Actual S2 acknowledgments match | **PARTIAL / CHANGES REQUIRED: IR-FB2-C01**. Published claim that Cancel completes requirement6 is not accepted |
|7 Reader preview / prior IR07 | One footer row at390px; all action/Enter targets≥44px; X centered within1px. Distinct native Verse/work title fonts and internal-scroll preview PASS | Extreme text enlargement may wrap; actual device, VoiceOver and broader accessibility not certified |

## Shared consumer and contract review

- `reliableActions/useReliableAction`: new failure metadata retains existing definite-first-refusal versus uncertain receipt policy; local stop prevents late aborted flights overwriting evidence. Single-action hook exposes stop; `useReliableSubmissions/submissionHandle` used by DM does not expose it. The new dead end is in the comment policy/UI. Existing real-journal tests cover DM lost response, status-first recovery, account reset, inability to clear uncertainty and durable cancellation. Two selected actual Messages UI cases pass in WebKit: offline→reconnection renders one row under one key; unknown Remove-from-phone retains evidence with no send or unhandled rejection. These use isolated transport/storage, not live messaging.
- NativePlatformBridge's entire production delta is the installed platform marker using Capacitor. No native Swift/signing/plugin implementation changed. Web/desktop and installed iOS retain existing tap highlight; own control styles remain.
- Modal/focus/gesture infrastructure: inspect captured-node pointer ownership, loss/cancel/unmount cleanup, live portal host, delayed return epoch/active-container protection, geometry interruption and native Back ownership through exit. Supplied Search/comments/Share/Inbox and nested Reader lifecycle probes pass in WebKit. The prior BODY-return app defect is corrected in these browser fixtures. One `ResizeObserver loop completed with undelivered notifications` warning occurred in the lifecycle case; all geometric/focus assertions completed, retained as a browser limitation rather than suppressed.
- Overview only publishes existing membership title metadata into an in-memory account/session cache. Request sequence rejects older payloads; boundary reset clears it. No persona data, polling expansion, storage or notification rebuild. `recipe_state.presentation.surfaces` matches the actual authenticated recipeState response. Native font assets/default variables are shared, not inferred from Verse names.
- `ReaderDiscussionEntry` is also used natively; optional subaccount profile callback remains Verse-owned. Shared RecipeActions retains accessible Save/Share labels when preview text becomes sr-only. The single changed legal binding is verified by the passing build; no legal/auth contract changed.
- Actual S2 native Reader and Showcase create services feed the exact-C acknowledgment matcher (2 PASS, real projection under mocked DB/resource authority). S2 `postId` is consumed by actual MainCommentsSheet via automatic recovery and explicit reconciled retry in WebKit (2 modes PASS); one POST, one canonical row, no added recovery count, typed native persona refresh and newer draft retention. Native recovered identity remains withheld until the typed read. The server-produced fixture is unchanged from Run14. Existing wrong-work/text/parent rejection, reply merging and count reconciliation checks also pass. These establish contract integration, not deployed backend delivery.

## Separate exact-S2 disposition — carried CHANGES REQUIRED

The scoped backend review was already completed in Run14/publication `ffb722581d16a81790149777f1288cf597d3ba82`. It was implementation review, not compatibility-only. **IR-FB2-S01 remains open on the exact requested S2**: `feedInteractionService.js:366` awaits persona projection after insert/count and before `moderateComment`; a failed identity read skips moderation, and a same-operation replay is marked replayed and never invokes it. The desired invariant passes on R9 and fails on S2 (one insert/count, zero moderation calls). Server must publish a corrected exact successor. Keep fail-closed identity reads and idempotency while fixing ordering/ownership of moderation.

Carry Run14's49 independently rerun server checks,18/19 independently authored boundaries (S01 FAIL),12 native/media extensions and R9 actual-matcher browser pass. Other44 authored server checks and19 accepted disposable PostgreSQL checks remain carried, not rerun or upgraded to new independent proof. SQL/RPC is unchanged. Reader descriptors, permitted Showcase relative paths, generic persona read/create/edit/recovery isolation, departed/deactivated/blocked cases and failed-read boundaries passed within those documented mocks. The two new cross-source initial matcher checks add integration evidence without changing the S2 verdict.

Existing W/R9 generic raw-image/Main-profile navigation gap (IR-FB2-S02) remains on those deployed clients. C addresses that wiring in reviewed source; it does not update separately deployed W or establish real media bytes. Preserve the website/Aesthetic lineage. The S2 rollout proposal is API-only and still needs the eventual reviewed source plus successful authorized rollout receipt; this run performs no rollout, migration or environment change.

## Verification, handoff and cleanup

Independent current-run evidence:46/46 focused Node checks;9/9 supplied WebKit probe functions;additional real-font probe PASS;4 Chromium tap-marker cases PASS;2 selected DM UI cases PASS;2 S2-native-create→C matcher checks PASS;2 actual-S2 recovery browser modes PASS. **Two Cancel resolution scenarios FAIL under one retained probe.** Exact-C frontend build PASS; existing four lint errors are author-documented/carried, not rerun. Build emits its existing chunk-size advisory.

Detailed reproducibility and raw results are in the adjacent evidence README/JSON/logs. Owner-facing handoff: Android corrects C01; server corrects S01; independently recheck only matching successors and affected consumers, carrying these passing proofs. No owner retry/checklist now. Both installed phones remain R9, account28 data untouched. No phone access, app replacement, signing change, live sends/calls/inbox mutations, deployment or product edit. Browsers/server stopped and4198 has no listener; review files remain, caches excluded from publication.

Verse activity belongs to its originating Verse. Native notification delivery, Overview aggregation and pagination gaps remain deferred/unverified, as do applicable broader accessibility/store obligations. Photo312, Video323/event1928 and closed recovery evidence were untouched; protected operations were not replayed. Eventual combined installation still needs fresh legitimate-state inspection and a safe owner stopping point.
