# Server calendar delta review — 3ea20bb2

**REVIEW-PASS. SR6-08 is fixed and independently verified.** Exact reviewed source **3ea20bb25922dc3d65add57c69979db2ea2953bb**, delta from **d36df7d993a6b64a7e58c3225c0015088228b33f**. All unchanged passes from the [d36 review](server-review-d36df7d9.md), including SR6-06 and SR6-07, carry. No new finding in this bounded delta.

Task `imac-review-server`, execution `imac-mvhskaaw-xpc33`; input #636 (`41f84c2a-334d-4e05-9264-a2dd1e38e655`),21 October2026. **C** = source/integrity, **I** = isolated execution. No phone/production proof or owner acceptance is claimed. Rows B6-1.12 and B6-1.25 advance in progress; this is not whole-Stage1 completion.

## SR6-08 closure [C/I]

`backend-logic/verseArch/verseService.js:10490` now validates the timestamp's string fields directly. Four decimal year digits plus the positive-year check admit1–9999; month/day checks use the real Gregorian month length, including century/400-year leap rules. Hour0–23, minute/second0–59, offset minutes0–59 and absolute offset at most14:00 are enforced. No `Date` normalization or timestamp serialization occurs in the validator/decoder. The accepted original string, including fractional precision and offset spelling, reaches the keyset unchanged. UUID validation, room/channel binding, authority and the model/query are unchanged.

The original repro runs the real `getChatMessages` handler with an authorized synthetic member and the existing in-memory model. “No read” below means no **history model read**; the normal authorization checks still run.

| Exact cursor timestamp | Old d36 source | Reviewed3ea source |
| --- | --- | --- |
| `2026-02-30T00:00:00.123456+00:00` |200; invalid keyset passed to model |400 `CHAT_CURSOR_INVALID`;0 history reads |
| `2026-04-31T00:00:00.123456Z` |200; invalid keyset passed to model |400 `CHAT_CURSOR_INVALID`;0 history reads |
| `0000-01-01T00:00:00.123456Z` |200; invalid keyset passed to model |400 `CHAT_CURSOR_INVALID`;0 history reads |

Original valid controls—2024 leap day,2000 leap day and a `+05:30` timestamp with microseconds—pass on both sources with exact keyset strings. Additional reviewer boundaries cover1900/2100/common-year February29 rejection, month/day zero and month13, hour24, minute/second60, both signs of14:01 and15:00, offset-minute60 and five-digit year rejection. Year0001/9999,2400 leap day,2100 February28,±14:00, a one-digit fraction at+13:45 and the final microsecond of a year at−12:00 are accepted unchanged.

Verification:

- **38/38** supplied history/grants cases pass locally: [head suite](evidence/server-review-3ea20bb2/head-suite.txt).
- **29/29** independent reviewer cases pass through the real handler: [head probes](evidence/server-review-3ea20bb2/head-reviewer.txt).
- The six original reviewer cases against d36 produce the expected **3 invalid-case failures /3 valid passes**: [negative controls](evidence/server-review-3ea20bb2/base-original-controls.txt). These failures are old-source sensitivity evidence, not failures at3ea.

## Bounded source and carried evidence [C/I]

Seven files changed: the validator/decoder, its test file, the one legal source hash and four documentation/evidence files. No other executable product change. [Source delta](evidence/server-review-3ea20bb2/source-delta.diff) and [integrity receipt](evidence/server-review-3ea20bb2/source-verification.json):2112 archived backend/shared blobs match exact Git source; all349 legal bindings match. Only verseService's binding changes; the rest of the release manifest is equal and `activationAllowed=false`. Dependency locks are equal and reused without installation.

Whole frontend/admin trees, verseModel, SQL migrations, the Main stage-error mapper and deletion manifest are byte-identical to d36. Thus SR6-01–07, Q4 anonymity/share, Q5 mute, Q6 grant authority/deletion and SC-4/SC-OP retain their previous scoped passes. No backend fix is inferred from a client result. C6-CH-HIST revision11 accurately records the stricter field validation; clients still return the opaque cursor unchanged.

The server's [set11 receipt](evidence/server-review-3ea20bb2/set11-tests.txt) reports zero new whole-backend failures versusdec33, combined de6ddf4a freeze9568/9568, operations18/18 and the same four inherited legal readiness issues. These broader executions are attributed to the server and were not repeated in this bounded review. The prior SQL proof and its limitation (server-executed disposable PostgreSQL, independently inspected; local Docker unavailable) carry unchanged.

## Release conditions and separate owner decisions

Source review passes; release still requires the existing owner-granted proposal and application receipts. The unchanged **SENSITIVE grants migration** (`6f383961…`, rollback `370c1675…`) goes **BEFORE the API**; the report-uniqueness index goes **AFTER the API**. Both remain unapplied. Rollback must name its grant-row deletion and API-before-database order. This review grants no migration/deployment authority and does not declare server-complete.

The two server-raised items remain **outside this review and unshipped**, for owner disposition:

- **MAIN UI CHANGE PROPOSED:** type raw byte-inspector refusals at the common staging boundary, which would change Main attachment/profile error presentation. Reader is already repaired at its own boundary; no common-stage change is included here.
- **Track A deletion-manifest gap:** server reports `audience_token_verse_grants.granted_by_user_id` lacks an anonymise classification. It is a pre-existing, separate-track issue; no live census or repair was performed in this review.

The separate client I6-SLICE-04 repair remains with Android; this server pass does not clear UnitB. No phone action was needed.

MAIN UI TOUCHED: none in this delta; earlier approved **owner Q5 21 Oct** remains unchanged. The common-stage proposal stays unshipped.

VERSE DIRECTION: D3 continuation error boundary verified (C/I); D10 unchanged Main source verified (C). Other scoped passes carry; no new visual certification.

NEW SYSTEM: none. Existing owner-Q6 grants system is unchanged.

Next: server carries this exact-source pass, the unchanged passes and named release conditions into its remaining Stage1 work/release proposal. Fresh-session context: [iMac index](../index.md#imac) and [reproduction README](evidence/server-review-3ea20bb2/README.md).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-3ea20bb2.md

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-3ea20bb2/

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
