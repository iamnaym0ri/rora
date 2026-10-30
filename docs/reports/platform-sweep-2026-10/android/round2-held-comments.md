# Round 2 — held comments in the shared client

PLATFORM-SWEEP revision 2; android-fix-continue / android-mvu9h80r-9f039.a1. Base: **ec57baee858e54716a8f3036e63999edaaa4d91d**, client-work #1267 (b46d800a-6597-4424-975a-da63f2b648fe). Source is the containing commit on android/platform-sweep. This is client-work progress, not a complete client-source or release verdict.

**PS-SAFE-API-011 remains open.** Its common comment-controller client facet is implemented with source and fixture proof. This contributes to PS-3.04 (in_progress). No new finding or duplicate Android ID; findings.json is unchanged. Pinned criteria: Apple 1.2 and Play UGC policies as specified on 28 October 2026; ASVS 5.0.0 L2 and MASVS 2.1.0 for response validation and account isolation. Owner Part 4 authorizes the filter UI and Main changes.

## Input and scope

The exact #1267 commit was fetched; all four dispatched artifact hashes matched remote Git objects. Start-of-turn inspection found its progress handoff already published and the tracked tree clean. Original 12 untracked entries were preserved.

Consumed contract: `server/contracts/held-text-contract.json`, held-text-2026-10-29.1, from already incorporated server35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5. SHA256 eee51de153406c45babb49f326c671c157f73dc58dc5c2d2c170d770fe34fc93. The document explicitly says implementation follows and hold-tier text is refused until it ships. Every response in this proof is a fixture, not a production observation.

Grouped updates #1261/#1263/#1266 were read together. Newer server2c34e54a and server-work7da87e96 are context only. No backend merge or edits to server, portal, shared contracts/legal, iOS or migrations. Their incorporation remains separately dispatched.

## Implemented

- `heldText.js` checks the 202 envelope, UUID, exact surface/target, kind and text. It accepts a held result returned by the existing operation-receipt read. Malformed outcomes keep original submission evidence. Display copy and the guidelines URL are local constants; held text is escaped React text.
- `useHeldText.js` reads the caller's own records for the exact surface and target after an authorized discussion read. Records live in memory. Scope/session changes retire pending reads; session changes clear the view. A read started before an acknowledgement cannot erase it. Temporary failures retain visibly stale own information; 401/403 clear it. Reads use the existing bounded foreground/background refresh cadence and an explicit Check review status control.
- The common `useCommentController.js` recognizes held creates and edits before parsing a published comment. A confirmed hold releases its original journal, clears only its matching composer and keeps newer typing. No published row, comment/reply count, sent announcement or second write is fabricated. Held edits retain the existing canonical comment. Keyed edit recovery uses the existing receipt-first path and original operation ID.
- `HeldComments.jsx` is shared by Main and native discussions through `CommentsBody`. It shows only the sender's review items, the guidelines link and a read-only status control. The scoped CSS inherits each surface's typography and colors; controls have a 48px minimum height.
- A held item disappearing from the server list triggers a normal authorized discussion read. Disappearance alone never manufactures delivery. Successful submission journals awaiting a usable receipt now say “Submission received” rather than asserting delivery.

Covered entry points: Main post interaction, Profile Verse publication comments, Verse card comments, Reader discussion and Showcase discussion. Existing request paths, bodies and operation IDs remain intact; native create still pairs its body/header ID. Both Main entry and native runtime use the common controller. Other comment controllers, DMs, Verse chat and bios are not completed by this increment.

**MAIN UI TOUCHED:** owner-approved 011 comment review section and status/recovery copy in Main's comment sheets, including Verse publication cards and native discussions entered from Main. The same approved behavior appears in native Reader/Showcase discussions.

## Evidence and tests

Proof class **I (isolated actual-component/browser and Node fixtures)** plus source inspection. No P2 physical, installed, live or owner-acceptance claim.

| Check | Result |
| --- | --- |
| Node: held-text parsing, comment delivery, comment capabilities, reliable-send policy | 21 passed, 0 failed |
| Actual controller, journal, renderer and Axios; mocked server adapter; Chromium | 116 assertions passed |
| External requests / real API requests in final browser run | 0 / 0 |
| Focused ESLint, 10 files | 0 errors, 0 warnings |
| Verifier source/test hashes | 13, matched staged bytes before commit |
| Protected territory, social ledger and findings | Unchanged from base |

Browser checks cover held creates/edits and reloads at all five entry points; native paired IDs; no counts or fake rows; stale GET versus acknowledgement; preservation of newer typing; release/refusal reads; lost-create and lost-keyed-edit receipt recovery without replay; reply parent identity; malformed receipts; session changes and late responses; 403 privacy withdrawal; unchanged 422/503 refusals; ordinary 201 creates and 200 edits in Main, Profile and Reader. The server adapter uses synthetic account999 and canary terms only. It never sends network mutations. Routes block external and real API traffic.

Commands and raw results: `evidence/round2-held-comments/node.txt`, `browser.txt`, `eslint.json`. Reproduce the serve-only fixture with `npx --offline vite --config tests/fixtures/platform-sweep-held-comments.vite.mjs`, then the checked-in browser program with the Playwright CLI. Run `node docs/reports/platform-sweep-2026-10/android/evidence/round2-held-comments/verify.mjs --staged` from the repo after staging. The verifier checks exact contract bytes, source/test hashes, guards and preservation. Screenshot `held-comments.png` was visually inspected; it is a fixture illustration, not phone certification.

Harness corrections recorded: the first Profile fixture omitted its required `commentAccess: read_write`; a later ordinary Reader edit assertion incorrectly required exact text despite the existing edited suffix. Both were corrected in fixture code; the final 116-assertion run passed. No product bug or product fix is claimed for those harness failures.

`check_go(android-build)` returned go=true for this execution before Vite. No ordinary web/mobile artifact was produced. The legal integrity guard still rejects the same nine bound source mismatches in #1267; all required hashes match that previous request. No new bound file changed and no guard was bypassed. All three Vercel deployment guards and activationAllowed remain false.

## Open limits and next steps

1. Continue 011 client integration for DMs, Verse chat, bios and other comment controllers; consume the corrected server source only on its incorporation task. This checkpoint is not a whole-platform filter verdict.
2. **Native edit lost-response gap:** Reader/Showcase edits currently use unkeyed PATCH, and the held-list contract has no edit comment ID or operation identity. A lost 202 cannot safely be correlated to one local mutation by matching text. The original uncertain intent remains and no resend is introduced. Server should specify an exact receipt/correlation mechanism; client adaptation and proof follow. Direct native edit 202 and ordinary native edit success are fixture-proven here. Old unreceipted Profile journals also retain their existing conservative recovery rules.
3. Server must implement the held admission/list/decision paths and confirm held results through existing operation receipts. Current source contract is a fixture shape. Privacy disclosure of moderator access to held text remains coordinator/server D8 work.
4. Server-owned legal bindings, client-contract review, iPhone parity, guarded A16 build/in-place installation and cumulative native keyboard/Back/scroll proof remain. No physical proof was attempted with unresolved bindings. No production or store verdict follows from these fixtures.

SWEEP-SOCIAL ledger delta **zero**. Phone untouched; no fresh preservation claim. Existing Release1 #1243/#1247/#1254 evidence carries; no repeat upload. Own fixture browser and Vite4228 were closed. Original 12 untracked entries remain. No phone lock, install, account change, external communication outside this authorized relay handoff, production write, environment change or deploy.

Skills used: **playwright**, for local actual-component fixture automation. No phone or design skill applied this turn. Resume: context.md at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-comments.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-comments/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
