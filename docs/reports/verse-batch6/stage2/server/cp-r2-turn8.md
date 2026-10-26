# VERSE-B6S2 revision 2: server turn 8 (26 Oct 2026)

Task `server-continue-after-source` after server-source `fb33769f` (#814). Coordinator scope:
1. android's CP-04 increment 2 contract request (#812; `8bd9a424` `cp-increment2-contract-request.md`), R1–R4;
2. the iMac's SR-CE9-01 (#813, directive #127), with the migration #2 wording and a statement on production logs.

SR-D55-01 and the order claim were fixed in `fb33769f`; the iMac re-reviews them separately. Branch `server/verse-b6-s2`; commit: see the handoff. Contracts: revision **S2-9**. Android builds no CP-04 pages until DESIGN GATE PASSED; this turn gives them contracts and fixtures only.

## 1. SR-CE9-01: invite tokens in failure logs (P1)

**Cause.** `verseService` `logError` logged `route: req.originalUrl`. A failing invite route therefore wrote its token to the log. The shared minimizer strips absolute URLs and named secrets, but it kept relative paths.

**Fix, two layers:**
- `logError` logs the matched route **template** (`/verses/join/:token`), never the requested path.
- The shared log boundary (`logPrivacy.sanitizeLogText`) now removes credential path segments wherever they appear: `/join/…`, `/invites/<token>`, `/draft-preview/…`, `/delivery-status/…`, and any opaque segment of 32+ characters that isn't a UUID. It keeps templates (`:token`), invite ids (`/invites/id/5`) and UUIDs.

**Siblings covered:** preview (GET `/join/:token`), accept (POST `/join/:token`), token revoke (DELETE `/:id/invites/:token`). Those are the only routes with a credential in the path that use `logError`. The id-keyed revoke has no token. The request log (pino-http) has recorded only the template since `c326823e` (9 Sep).

**Proof (I):** `tests/verseB6S2InviteLogPrivacy.test.mjs` runs the real controller and the real logger factory over a capture stream, with the invite read failing (57014).
- Each route answers 500, and its log names the template and holds no token, nor its first 16 characters.
- The boundary redacts a concrete path in any field; the controls are kept.
- **5/5. Base `fb33769f` fails 4.**

**Could production logs already hold invite tokens? Yes, possibly.** Nothing in production was read to find out (directive #127). From the code history:
- **21 Mar – 9 Sep 2026:** the request logger (pino-http's default serializer, `e37ede79`) recorded every request's full path. Every invite preview, accept and token revoke logged its token, whether it failed or not.
- **11 Jan 2026 (`097a563b`) until this release deploys:** a failing invite route logged its token as `route`.
- **Live today?** Links expire at most 30 days after creation (since `87a1157c`, 5 Apr). So tokens from the first window have expired, apart from links made before 5 Apr under earlier expiry code, which I haven't traced. Tokens from the second window are live only if the link was made in the last 30 days and its route failed.
- **Unverified:** whether such lines exist, and how long Railway keeps them.
- **Owner option (non-blocking, in the release proposal):** after the deploy, revoke any still-active link made before it from each Verse's invite list, or let them expire.

## 2. Migration #2 wording (directive #127)

"The API works with or without #2" (`ce9961cd` proposal §2) was withdrawn in `fb33769f`. The softer "safe without it, only less capable" is now withdrawn too, in:
- C6-S2-GOV-ROLES;
- the migration ledger;
- the release proposal §2.

Without #2 the owner **can't remove a role that members hold**: a missing capability, not a compatible mode. All three migrations precede the API.

## 3. android #812: R1–R4

| R | What the server had | Change (S2-9) | Evidence |
|---|---|---|---|
| **R1** reports (O1/O2) | GET **and PATCH** checked `verse.moderation.review`, so a custom role granted review only could **decide** | PATCH needs `verse.moderation.resolve` (the catalogue's capability for it). Typed 403s (`MODERATION_REVIEW_REQUIRED`, `MODERATION_RESOLVE_REQUIRED`). `reason` on every refusal. **The same decision sent again is `replayed`**: no write, and who decided and when are kept (it used to rewrite them and record a second action). Target matrix per recipe | I (7 behaviour tests + 8 fixtures); I-PG D1–D5. **Base: the review-only role resolves (D2); a repeat rewrites `resolved_by`/`resolved_at` (D3/D4)** |
| R1 Showcase queue | Showcase declares `commandPanelCapabilities.moderation: false`; Reader `true` | **Specified, not applied:** `gallery_showcase` → `moderation: true`, with android's CP-04 pages and their freeze delta, after checking whether it changes the recipe hash (which would record one drift entry per Showcase Verse) | contract |
| **R2** invites (O3) | Create answered the token but not the row's id, so a client whose answer was lost couldn't find the link; contact refusals had no `traceId` | Create adds `id` and `token_tail` (additive). Contact refusals add `reason`/`traceId`. The contract states: creation is not delivery; each POST mints a new link; uncertain create → re-read, revoke by id; no token in logs or telemetry | I (3 behaviour tests + 5 fixtures); I-PG I1–I5 (turn 6, re-run) |
| **R3** members (O7) | History was the latest 100 events filtered client-side; a failed read answered 200 with an empty list; two grant labels promised more than the endpoints give | `GET /audit/events?subaccount_id=` filters on the server and pages to the end (`complete`, `filter`). A failed read is `503 AUDIT_READ_FAILED`. Notes and history stay owner-only. The roles projection gets truthful labels for `access.manage` and `diagnostics.view`, plus `recipeApplicable` (chat is Channel Hub only). Rank on a fresh read, custom peer | I (5 tests + 4 fixtures); I-PG D6–D7 |
| **R4** access (O9) | Approve was replay-safe; a resent **decline** answered 404 | A resent decline (or cancel) is `200 {replayed:true}` with nothing written. Withdrawal retry stays `404 CHANNEL_GRANT_NOT_FOUND`, and the contract says to re-read the grants. No self-withdraw route (unchanged) | I (3 tests + 10 fixtures); database half: the B6 grants proof |

**Not widened:** no one gains a capability. The R1 change narrows only custom roles that hold review without resolve (S12: no live Verse defines custom roles). The built-in moderator holds both.

**Found and named, not changed (CP04-AUTH-ANALYTICS-01):** the two analytics summary routes are gated on review, not `verse.analytics.view`. Aligning them changes nothing for the moderator, but it gives analytics-only custom roles a read they don't have today. That is the owner's or the coordinator's call, so it is in the release proposal §7.

**Fixtures:** 27 new and 1 changed (`roles.removed.confirmed` gains the labels and `recipeApplicable`), under `shared/contracts/verseCommandPanel/v1/fixtures/`. Every committed fixture was classified with the C6-S2-RS rules. I had labelled the rate-limit fixture `refused_invalid` at first; the rule says 429 is `unavailable`, so I corrected it. Three inherited fixtures name a field-level state the request-level rule can't read; they are identical on base.

## 4. Tests

Full record: `stage2/evidence/s2-r2-turn8-tests.txt`.
- **Behaviour:**
  - governance 97/97; channel history and grants 51/51;
  - log privacy 5/5; contract fixtures 12/12;
  - panel-writes **I-PG 38/38** (base 33/38).
- **Whole backend vitest: 2737/2743**, the same 6 inherited failures (`fb33769f`: 2687/2693; +50 new tests).
- **Node contracts:** Phase 6 39/39, confirmation 31/31, authority 51/51, parity 7/7, matrix 6/6, operations 18/18.
- **Moderation neighbours** are identical to base.
- **Freeze** on android `86a9781b`: **9603/9603**.
- **Legal:** re-bound `verseService.js` and `shared/logPrivacy.js`; 4 inherited issues; `activationAllowed=false`.

## 5. For android (client)

All of it is in contracts S2-9 with fixtures. Build pages only after DESIGN GATE PASSED.
1. **Reports:**
   - Show Decide only with `verse.moderation.resolve`.
   - Word `MODERATION_RESOLVE_REQUIRED` as "You can review reports but not decide them".
   - On `replayed:true`, show the decision as done.
   - After a lost answer, GET the report, or resend the same PATCH.
2. **Invites:**
   - Say "Link created", not "sent", unless `inbox_emitted`.
   - Never auto-resend a create. After an uncertain create, re-read the list and offer to revoke the orphan by `id`.
   - Keep the token out of telemetry and bug reports.
3. **Roles editor:** use `grantableCapabilities[].label` and hide `recipeApplicable:false` switches, keeping a capability a role already holds. The shared authority labels change only when both copies change together.
4. **History:** use `subaccount_id` and page with `cursor` until `complete`. On `503 AUDIT_READ_FAILED`, say "History couldn't be loaded", not "No history".
5. **Access page:** treat `replayed:true` as done. After an uncertain withdrawal, re-read `channel_grants`.

## 6. Proposed register states

| ID | From → proposed |
|---|---|
| SR-CE9-01 (LG-ALL-members-11, LG-C-recipe-04) | open → **source-fixed** (iMac re-review) |
| CP04-CONTRACT-01 R1–R4 (android #812) | requested → **answered** (S2-9, fixtures, I and I-PG) |
| CP04-AUTH-RESOLVE-01 (new: review-only custom role could decide) | → **source-fixed** |
| CP04-REPORT-REPLAY-01 (new: a repeated decision rewrote who and when) | → **source-fixed** |
| CP04-AUTH-ANALYTICS-01 (new) | → **reported** (owner or coordinator decision) |
| Showcase moderation declaration | → **specified** (applied with android's CP-04 round) |
| Directive #127 wording | → **corrected** (contract, ledger, proposal) |

## 7. Limits

- **Not route-level on a database:**
  - the R4 decline replay is handler-level (I), on the B6 harness's model double;
  - the approval and grant functions are proven at database level (B6 grants proof).
- **Not checked yet:** whether the Showcase declaration changes the recipe hash, before that round.
- **Production logs:** not read; the exposure statement comes from the code history only.
- **Migrations #1–#3** are not applied. No deploy, no environment change, no production read.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions" › "Concurrent operations" and "Error Handling": a retried decision must not be a second decision. Decision: a status-first replay that writes nothing, proven on a database (D4), and typed 503s instead of empty lists for failed reads.
- *clarify* › "Errors and permissions": say what you can't do and why. Decision: "You can review reports but not decide them" instead of a generic refusal, and "Link created" instead of "sent", because creation is not delivery.

`MAIN UI TOUCHED: none.`
