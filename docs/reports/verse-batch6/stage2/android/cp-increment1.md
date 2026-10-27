# CP increment 1 — foundation and connected prototype, awaiting freeze reconciliation

25 October 2026 · `android-after-parity` · execution `android-mvogjypp-2ah3p`.

The client implementation and isolated review prototype are committed on `android/verse-b6-s2`; the exact client commit is supplied in the handoff and artifact URLs. Base: `0e53d65d83bde9281eab6becbf0eabe49c069255` (product/parity `01b9bddb438bc9c93deabe2e228ffde253009617`). This is a **contract-request checkpoint**, not the installed increment-1 client-round. The server owns the freeze: its three expected inventory deltas prevent the build/install chain from proceeding this turn.

Contract binding: latest published server-source **`eeab17524b6c925e67b3f6a71bcb2e0d6a3caa0d`**, cumulative cp-v1 and turns 1–4, fetched from origin. Read turn 4 and the cumulative “For android” guidance; the map records the updated contracts. No server files, shared contracts, migration or freeze file were edited or merged. Published fixtures are **not deployed contracts**. W-2 remains one file until the owner's live receipt.

Parity input #800 applies to 01b9bddb, not this new source. Its report, SHA256SUMS, installed receipt and final preservation receipt at iMac `b3e8f06ed53a1823401aff375833791fb1e9a5d5` match all four supplied hashes. Coordinator parity directive is accepted; CP00-IOS-01/02 carry by source equality. Q13 is implemented below, pending independent/device review.

## Product changes (C / source; I / fixture where stated)

| Mechanism | Change and concrete verification |
|---|---|
| M1 interception | A declared embedded destination must be in this actor's available sections. Otherwise it returns unavailable without a handler call or fallback. Member Report and commands with their own moderation task page reach their handlers. Pure navigation is silent. Executable tests exercise all three boundaries. |
| M2 phone hosting | Phone task pages retain service/add-on hosts, declared resource/report controls and command rows. The blanket phone-task suppression is removed. Full mounted phone reachability is still pending the build and physical checks. |
| M3 missing slots / fallback | Groups and surfaces require an actual actor-filtered command; absent commands do not mount readers. Phone controls use a focused list → detail page, so unopened forms do not fetch. An explicit missing Setup id returns null rather than another command with the same intent. Nested Back returns from the focused form to its section; field entry is deliberate, not autofocus. |
| M4 result truth | `commands/commandOutcome.js` adapts C6-S2-RS's nine presentation states while preserving the existing six telemetry states. Intent results are retained; 202/pending and partial replies no longer become Done. 409/422 definite refusals, managed/narrowing refusals, stale writes, permission denial, unavailability and unknown outcomes are distinct. Wire bodies are excluded from shared results. Governance reasons have human wording; role_removed reloads declared role sources. The panel operation/view generation and form submission generation suppress late receipts. Cancellation/navigation do not toast. Visible results omit internal codes and raw effect keys. Confirmed generic form saves reset the panel dirty guard. |
| M5 vocabulary / information | Existing metric applicability filtering carries; channel activity now reads `summary.metrics`. Health reads `summary.verdict` and monitoring freshness before legacy coverage; an older response without freshness cannot claim “Checks look good”. Technical measurements are disclosed below a details control. Complete recipe-specific information pages remain CP-06/07. |

Resources retain the server's `pendingMine`, opaque `nextCursor` and server-side search/filter parameters. Only ordinary resources enter the generic list; direct management guards also exclude `managedBy` items. Uploader-only held states say Awaiting review, Being checked, or Not accepted. Attach/detach invalidates dependent shelves with `changedScopes`. Members use the shared shelf rather than an automatic Yours-only filter. These are the selected CP-05 consumers needed for foundation truth, not completion of resource detail/edit/lifecycle work.

The page primitives (`CommandTaskPage`, grouped rows, current values and explicit states) inherit Verse tokens, use readable type roles, growing rows, named 44px controls and heading focus. The existing panel/Back guard remains the navigation owner. No framework or native navigation rewrite.

**MAIN UI TOUCHED: owner Q13 25 Oct — optional `handleLabel` prop only, no visual change.** Main's default remains Expand/Collapse discussion; Promenade supplies sections. Two expanded/collapsed rendered-markup comparisons prove the only difference is the supplied accessible label; a third checks the nonexpandable fallback. No other Main file changed.

## Connected prototype and its limits

Entry: `rora-frontend/tests/fixtures/verse-cp02-prototype.jsx`; opt-in dev config `verse-cp02-prototype.vite.mjs`, port 4197. It composes the **production page primitives, control form renderer, result adapter and Health verdict**. Five journeys connect Overview → member → role editor → saved result → Back; moderator queue → safe target/reason → decision; resources → item → edit/refusal/held state; Health → stale summary → technical details; member/visitor About → only permitted actions.

The prototype navigation, roster wrappers, stored state and role/decision draft adapters are **test-only design examples**, not completed CP-04 pages. Requests go only to in-memory `/__cp02/…` fixture endpoints; those are not proposed product APIs. Captured server projections/refusals/pending replies retain their provenance. Synthetic role-save and report-decision envelopes follow C6-S2-GOV-ROLES/REPORTS and are labelled in the fixture. The screenshots use representative recipe palettes; the production primitives inherit the actual Verse's tokens. This is not a claim of full mounted-panel, durable persistence, native Back or keyboard proof.

`tests/visual/verse-cp02-prototype.mjs` exercises all five journeys in three schemes, saved value on re-entry, scoped receipts, dirty refusal/keep/discard, public-byte narrowing refusal, safe About disclosure, and normal/dense/empty/long/130%/200%/denied/unavailable states. **53 captures, zero runtime errors, zero external requests, no horizontal overflow**. Large text is fixture CSS scaling; no phone setting changed. Before/after pending captures load the actual 01b9bddb control renderer and current renderer in the same fixture host: false Saved becomes Awaiting review.

The original 35 assertions remain intact. Test harness changes only inject the new helper/ref dependencies; no assertions were removed, softened, skipped or marked expected failure. New cases add actual tier-denied/authorized interception, late form-subject responses, 500 uncertainty, nine-state precedence, private-body exclusion, governance reasons, held refusal and Q13.

## Verification and raw failures

| Check | Result / classification |
|---|---|
| CP contract + foundation tests | **56/56**, exit 0; original 35 moved **14 pass / 21 fail → 35/35**. Raw preparation failures remain in `cp-contract-preparation-evidence/run-4.txt`. |
| Changed product-file ESLint | **0 errors / 0 warnings**, exit 0. Earlier unused-import findings and the ref-cleanup warning were fixed; raw logs retained. |
| Browser prototype | **5 journeys × 3 schemes**, 53 captures; exit 0, no external requests or runtime errors. |
| Confirmation boundary | **31/31** after Windows path loader adaptation. No test/source assertion changed. |
| Operations isolation | **17 files clean**, sheet census 13 registered / 8 removed / 0 still to move / 10 retained. |
| Execution contract | **144/149**, exit 1. Four inherited failures: shared approve/deny arm, attention toast duration, H09 Deny presence and its local-refusal assertion. One new **obsolete source-text assertion** at test line 224 requires literal `normalizeCommandResult(raw, identity)`; implementation now normalizes `intentOutcome(raw)` through that same function. Executable outcome tests verify the actual result. This failure stays FAIL; server owns this test. |
| Windows execution/confirmation first attempt | `ERR_UNSUPPORTED_ESM_URL_SCHEME` before assertions. Test-only `windowsSourceLoader.mjs` translates absolute drive paths to file URLs; it does not transform source/assertions or freeze. Both raw attempts retained. |
| Command freeze | **9600/9603**, exit 1. Three intended helper inventory differences, detailed below. Not regenerated or bypassed. |
| Legal | Four inherited issues: prerequisites unresolved, terms selection mismatch, privacy selection mismatch, evidence incomplete. None of the changed files has a sourceBindings entry; no binding requires rewriting. `activationAllowed=false` unchanged. |

No broad historical suites repeated. No Android build/install attempted through a failed freeze, no phone touched, no current preservation claim. Prior ordinary A16 build/account30 receipt remains dated CP-00 evidence. No production reads, database changes, environment changes, deploys or real social actions.

## Contract request to server — CP03-FREEZE-01

Bind this request to **eeab17524b6c925e67b3f6a71bcb2e0d6a3caa0d**. Consume this exact client commit and review/reconcile only these three `destinations.http.viaImportedHelper` inventories; direct HTTP methods/paths, client API calls, command declarations and authority contracts are unchanged:

| Destination | Added helper uses | Removed helper uses |
|---|---|---|
| `sheets.commandPanel` | accepted, unavailable, intentOutcome, isSilentCommandOutcome | completed |
| `embedded.controlSurface` | commandOutcome, intentOutcome | completed, failed |
| `embedded.resources` | commandOutcome | none |

Machine-readable old/new inventories: `cp-increment1-evidence/freeze-request.json`. The raw 9600/9603 output is retained. Please publish a server-source with the reviewed freeze delta. Also classify/update the one source-text execution assertion above if appropriate; do not convert the four inherited failures into passes without their own evidence. This request does not include CP-04's O1/O2/O3 declaration changes; those remain batched at the design-gated people/governance boundary.

After that source arrives: consume it, run the normal gated build, install the isolated fixture and ordinary build in place with fresh preservation, collect A16 Back/keyboard/scroll evidence, then publish **client-round increment 1** for iMac adaptation and server label/contract check. Coordinator critique, iMac touch review and one owner prototype review still precede CP-04–07 families. Do not schedule the design gate as passed from these screenshots.

## Proposed register movements and remaining work

- **Scoped client source-fixed proposals:** LG-ALL-TERM-02, LG-ALL-RCPT-07, UX-ALL-RCPT-01, LG-ALL-res-01/04/08, LG-C-recipe-03. Evidence is C/I only; no reviewed/live/installed/owner-accepted promotion.
- **Remain reproduced/in progress with a repaired mechanism:** LG-ALL-AUD-03 (Report interception fixed, O1/O2 entries still missing), LG-ALL-SETUP-01m (missing-id fallback fixed, owner-only applicable steps still CP-06), LG-ALL-SVC-01 (phone host restored, actual add-on tasks need device/authority proof), LG-ALL-DIAG-02 (freshness consumer fixed, S3 live writer diagnosis still O16), UX-ALL-STATE-01 (prototype coverage, page-family completion pending).
- **CP00-IOS-03/Q13:** client source-fixed; independent review and installed label observation pending.
- Server SR-D55-01..04 source fixes consumed as contracts, not independently certified here. SR-C00-01..04, O10/custom-role packs, W-2 admission/supersession/live receipt and O16 facts remain server/release work. W-3 stays deferred. Recovered Reader favourites/notes/position contracts remain for their planned consumer rounds.
- Generic form uncertainty is made explicit and Save is disabled while that receipt remains; complete durable operation recovery and all family-specific fresh-read paths remain their existing operation-class work and CP-09 proof inventory. Prototype storage is memory, not persistence proof.
- One browser harness run used a cwd-relative output path and created synthetic captures at `C:/rw/docs/reports/verse-batch6/stage2/android/cp-increment1-evidence/`. Automatic approval review rejected moving/removing that directory (“blocked by policy”). It was left untouched; the harness now resolves output from its own file URL and the final proof was rerun wholly inside the managed worktree. These duplicate fixture files are a local cleanup limit, not product/phone data.

**VERSE DIRECTION:** D3/D4 nested Back and D12 named 44px controls advance in source/browser fixtures; no physical pass claimed. Accepted recipe layouts and shell retained. **MAIN UI TOUCHED:** owner Q13 only.

## Skills used

Impeccable `08d5b470` SKILL/operate/distill/clarify/layout/typeset/harden/adapt.native/android; craft-floor read immediately before UI edits. Clarify changed false-success copies into pending/partial/unknown states; harden led to operation/view and form-subject generations plus paging negatives; layout/typeset led to grouped rows and current values with details behind a destination. Validation: 56 executable checks and 53 fixture renders. Vercel skill `063bee94` / rules `434b7f91` command.md guided persistent labels, named controls and heading focus; the browser exposed and verified the select-label correction. Android-phone skill read for preservation rules; no phone operation occurred because the freeze held the build. Playwright skill guided isolated browser verification. All kit material was read as text; no launcher, installer or hooks.

CONTEXT FILE: `docs/batch6/agent-context/android.md` @ the client commit containing this report (full SHA in handoff).

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-increment1.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-increment1-evidence/
C:/rw/main-b4/docs/reports/verse-batch6/stage2/command-panel-experience.md
