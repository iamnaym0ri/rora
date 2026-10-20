# MAIN-B5 round 3: independent server review — changes required

Reviewed source: **`525ec276594ae6f88a196487464f4ca5c2dc478a`**, `server/main-batch5`, publication #484. Bounded delta: `353dd5bf82e13503482544d51290a98671d7a1ac..525ec276594ae6f88a196487464f4ca5c2dc478a`. Base code equals accepted R3 `c61133d3`. Review date: 2026-10-20.

Fetched the exact source from origin and inspected an archive inside this managed worktree. The iMac branch remains `ios/main-batch5`; no backend, shared-client or native implementation was edited. This publication adds review documentation and isolated reproductions only.

## Required corrections

### R1 — P1: an in-flight Accept can lose the actionable request after membership failure

**B5-3.04.3, B5-3.04.4, B5-3.04.6 / U4.**

The new [approval claim and recovery](https://github.com/iamnaym0ri/rora/blob/525ec276594ae6f88a196487464f4ca5c2dc478a/backend-logic/roraArch/services/inboxService.js#L1930) stores `approved` before creating membership. A concurrent action sees that intermediate status and resolves the inbox card at lines 1888–1894 (or 1934–1938). If the membership operation fails, lines 1948–1961 reopen the request but do not restore the consumed card.

The independent fixture pauses only the existing synthetic identity boundary, sends a second Accept, and then fails the first membership attempt:

| Observation | Actual result |
|---|---|
| Requester's status while identity creation is paused | `joinState: "requestable"` |
| Second owner Accept | `200`, `alreadyDecided: "approved"`; card resolved |
| First owner Accept after identity failure | `503 join_request_accept_failed` |
| Durable request afterward | `pending`, no requester membership |
| Owner retries Accept after failure is removed | `404`, because card is still resolved |

This breaks the stated recovery contract and also exposes an unfinished approval as a new request opportunity. The existing sequential failure test passes because it never overlaps a duplicate action.

**Requested correction:** represent or reconcile an in-progress approval until the membership outcome is known. A duplicate action must not consume the card on an unfinished claim; a failed membership attempt must remain retryable, and the status-first read must not advertise a new ask during acceptance. Preserve the single winning membership write and cancel/accept exclusion. Add a deterministic overlap-and-failure regression fixture; do not repair this by blindly resending membership writes.

### R2 — P1: the new acceptance message is erased by the current v2 inbox presenter

**B5-3.04.5 / owner answer B1, U10.**

The [new emitter](https://github.com/iamnaym0ri/rora/blob/525ec276594ae6f88a196487464f4ca5c2dc478a/backend-logic/roraArch/services/inboxService.js#L1111) correctly persists an actor-less `verse_join_accepted` event. However, [the v2 presenter](https://github.com/iamnaym0ri/rora/blob/525ec276594ae6f88a196487464f4ca5c2dc478a/backend-logic/roraArch/services/inboxConversationService.js#L75) does not recognize this actor-less event and applies its unavailable-person fallback.

The fixture accepts through the real action handler, then passes the stored event through the real v2 filtering and presentation code. Only the snapshot transport is replaced:

| Field | Stored | Returned by `listInboxV2` |
|---|---|---|
| `message` | `MY LIBLARY invitation request accepted` | `Activity from an unavailable account` |
| `actor_display_name` | `MY LIBLARY` | `Unavailable account` |
| `identityState` | — | `unavailable` |

The Verse preview navigation survives, but the required acceptance wording does not. The shared client already consumes `/rora/main/inbox/v2`; this is not merely an unused legacy presenter.

**Requested correction:** explicitly present this actor-less Verse outcome with the acceptance message and Verse identity intact. Keep the owner's identity absent; do not fix it by populating `actor_id` with the accepting owner. Cover the serialized v2 response, and preserve existing anonymous-event and unavailable-account protections. Android's separate registry/native-font integration remains required.

## Other scoped results

| Area | Independent result |
|---|---|
| Owner authority | Source rechecks current ownership. Existing fixture covers member/requester refusals. Supplemental fixture also covers stranger and blocked-user action refusal, status isolation, and ownership transfer before action: all pass. |
| Ordinary request/accept/cancel | Existing fixtures pass: one pending ask, idempotent retry, immediate membership/no invite, cancel dismisses the card, sequential membership failure can retry. R1 limits concurrent recovery. |
| Decline and cooldown | Existing fixtures pass: no requester event, 24-hour mask returns pending with no decision time, re-ask does not notify during cooldown, cancel/re-ask retains the original decline history. |
| Admission boundaries | Supplied first-generation, predefined, ban, block, hidden-account, containment and outreach tests pass. Request and cancel rate limits remain 10/hour and 20/minute in `mainController.js`. |
| Identity/description privacy | The additive identity is applied after card eligibility checks. Catalog-only descriptions are withheld from non-members; authoritative descriptions and native-font projections pass. Existing anonymous owner, blocked viewer and shared-content access tests pass. No additional leak found in this delta's tested projections. |
| Profile share | Real recipient-policy fixtures pass for open strangers, friends-only strangers/friends, nobody, and unset policy. Existing send-handler fixtures independently pass for a permitted non-friend and refused messaging policy; those send fixtures stub the policy result, while search fixtures exercise the real policy code. No real sends. |
| Recipient cap | Strict schema accepts exactly one destination, refuses destination arrays and extra recipient-list fields. There is no multi-recipient server send endpoint in this flow; the 10-selection limit remains the client responsibility. |
| Query cost | Existing fixed-read-count engagement test passes; registry is fetched once per batch, not once per card. Join-request checks concern one Verse per call. No phone performance claim. |
| Frontend parity | Server documents three expected inbox-registry parity failures pending Android's registry update. This is a declared assembly dependency, separate from R2's backend presentation defect. |

## D11 migration review

The migration extends the existing event-type CHECK rather than replacing its allowed vocabulary. It changes no existing row, RLS policy, grant or index and creates no table; D-066 is not applicable. Constraint validation does read existing rows under the ALTER lock, despite the draft's shorthand “no row is read”; the release draft correctly notes validation and the exclusive lock.

The rollback refuses while any accepted-event row exists, deletes nothing, and is idempotent when it can run. Both hashes match the server's release draft:

- Migration: `ca604eb954c7bd98dea83d3e8fc4877df8d0e3f9332110dd61eb7d1ef7c84918`.
- Rollback: `5afba3a75830fe489091b483279a009319cc26b4f23ed8015401ed7c8b3c7ba6`.

Reviewed the server's pre-migration live-catalog receipt and its eight-check PostgreSQL 17.6 result. Independently reran the same SQL and proof assertions on a fresh loopback-only PostgreSQL **18.4** supplied by the existing local test dependency: **8/8 pass**. Docker is unavailable here, so only the helper transport and awaited cleanup changed. The proof file comparison verifies those are the only differences. The disposable cluster was stopped afterward. This is additional cross-version evidence, not a replacement claim for PostgreSQL 17.6.

D11 is correctly listed for the owner's release grant under E3. No production migration or deployment was attempted; the final combined release proposal and post-apply catalog verification remain server/operator work.

## Verification and reproduction

- **152/152** supplied tests pass across the same nine focused files as the server's report: [first four files, 72 tests](focused-tests.txt), [remaining five files, 80 tests](privacy-regression-tests.txt).
- **Three supplemental scenarios:** authority/status isolation passes; R1 concurrency recovery and R2 serialized v2 message fail as reported. The 14 copied original scenarios are skipped in this supplemental run, because the unchanged source tests already passed above. [Output](recovery-probe.txt).
- **8/8 D11 checks** pass on local disposable PostgreSQL 18.4: [output](d11-independent-proof.txt).
- Artifact hashes: [evidence.json](evidence.json).

For the supplemental scenarios, copy [reviewJoinRequestRecovery.test.mjs](reviewJoinRequestRecovery.test.mjs) into `backend-logic/tests/` of an isolated archive of exactly `525ec276`, then run Vitest with `-t 'review:'`. It preserves the server's original in-memory fixtures and modifies only the fixture's identity mock to allow a deterministic pause; no production implementation is patched. All requests use synthetic accounts and rows.

For the independent SQL rerun, copy [reviewJoinAccepted.pgproof.mjs](reviewJoinAccepted.pgproof.mjs) into `tests/` and [reviewEmbeddedPostgres.mjs](reviewEmbeddedPostgres.mjs) into `tests/helpers/`. Run with Node 22 and the existing `embedded-postgres` dependency. Neither runner loads production credentials.

## Preservation, coexistence and handoff

No phone access, build or install this turn. The actual iPhone baseline remains the previously documented **29 drafts + 3 failed actions**, pending a fresh read before any future install. No real messages, comments, shares, likes, joins, join requests, notifications or reports were created. The unrelated untracked `ios/device-readiness-20261020.md` was left untouched.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. The exact server source reuses first-generation, identity, catalog and owner-surface helpers without editing Verse-lane territory. No Verse-lane branch or worktree was used.

**Next:** server corrects R1 and R2, adds regressions, and publishes a new exact server-source for bounded re-review. D11 itself has no blocking finding. This is not a server-review pass, release approval, installed-device observation or owner acceptance.
