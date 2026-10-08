# C7 A4 isolated failure and review evidence

This work uses synthetic adults, synthetic harmless PNGs, simulated provider results, real API handlers, real PostgREST and a disposable Supabase PostgreSQL 17.6 database. It does not use production rows, the production database URL, live provider requests, phone traffic, privileged production sessions, email or push dispatch.

The accepted F-MW2 source remains `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`. The isolated C7 extension found an additional owner-state mismatch after provider retries are exhausted. The C7 read-state reconciliation fixes that mismatch in the working tree; the final real-schema API rehearsal passes **24/24**, and the existing decisions proof passes **19/19**. Deployment and main remain held; this is not a live fix claim.

## Reused and extended evidence

| Receipt | Result | Meaning |
| --- | --- | --- |
| `decisions.json` | 19 passed, 0 failed | Existing real-schema decisions proof rerun: claim fencing, policy/digest/revision checks, pending polling, incomplete coverage, timeout/error exhaustion, human precedence, restricted review, slot replacement and upload-stage lifetime. |
| `api-cases-baseline.json` | 23 passed, 1 failed | Corrected C7 API extension on accepted F-MW2. Only timeout exhaustion produces inconsistent owner state. Recipient byte access and release effects remain denied. |
| `api-cases.json` | 24 passed, 0 failed | After C7 read-state reconciliation: ledger, owner history, thread preview and operation agree on checking/review/refusal, including timeout exhaustion. Runtime and test content hashes are in `source-manifest.json`. |
| `api-cases-first-run.json`, `api-cases-pre-ledger-fix.json` | Harness-development failures retained | Earlier expectations wrongly required held items to appear in the thread-list preview and required refused messages to omit the existing empty removed shell. These are not additional product defects. |

The timeout negative control invokes the existing `media_safety_fail_job_v1` with a test-local maximum of three attempts. Before the C7 reconciliation the ledger became `awaiting_review` with `screening_unavailable`, while the history, thread preview and operation response still said `checking`. In the final run all of these states agree on `awaiting_review`. The existing decisions proof separately verifies the normal eight-attempt cap. No production failure configuration is set.

The API extension verifies checking, timeout/error, incomplete analysis, explicit review/refusal, cancellation and a valid synthetic reviewer hold followed by a stale worker completion. For every held/refused case it checks no release outbox, push job, recipient inbox event or unread count; recipient, outsider and anonymous media authorization all deny access. It checks actual handler responses, not rendered phone UI. The existing API rehearsal additionally proves release effects occur once and the recipient since cursor advances only after release.

Preserved contracts: thread-list previews include delivered messages only, including for the sender; held first deliveries do not reorder that rail. A refused message may leave the established empty removed shell in recipient history/preview, with no body, attachments, admission details or media bytes. A nonmember cannot open the thread.

## Isolation and reproduction

The private schema-only dump stays outside the repository. The harness restores its public/storage schema into a fresh Supabase container and applies the fifteen existing migrations only to that disposable database. Restore counts match the dump and have zero errors. This is not a production migration application.

The database and PostgREST share an internal Docker network with no published ports. The in-process API gateway listens only on an ephemeral loopback port. The optional C7 mode rejects production database/worker/Redis environment values and refuses a local `.env` file. Its fetch seam permits only the two local test origins; a deliberate external-fetch negative control is blocked before network access. No dispatcher or provider process starts. The runner removes its own database/PostgREST containers and network in `finally`.

From `backend-logic`, with `RORA_C7_PRIVATE_DUMP` already pointing privately to the existing schema dump:

```sh
env -i PATH="$PATH" HOME="$HOME" \
  RORA_MEDIA_SAFETY_SCHEMA_DUMP="$RORA_C7_PRIVATE_DUMP" \
  node tests/mediaSafetyDecisions.pgproof.mjs --out=/absolute/path/a4/decisions.json

env -i PATH="$PATH" HOME="$HOME" RORA_C7_A4=1 \
  RORA_MEDIA_SAFETY_SCHEMA_DUMP="$RORA_C7_PRIVATE_DUMP" \
  node tests/msgMediaSafetyApi.rehearsal.mjs --out=/absolute/path/a4/api-cases.json
```

Test source changes are limited to `tests/c7A4ApiCases.mjs` and the optional extension/isolation hook in `tests/msgMediaSafetyApi.rehearsal.mjs`. The PostgREST readiness query now reads an empty relation instead of repeatedly rendering its large OpenAPI root. The first run's approximately 152 seconds fell to approximately 13 seconds after that harness-only correction.

Both test files pass `node --check`; `git diff --check` passes. `source-manifest.json` records hashes of the accepted baseline and the exact tested runtime/test files, receipt hashes, and successful removal of the final run's own containers/network. The API rerun took 14.280 seconds; the decisions proof took 9.208 seconds. The C7 lead owns the separate runtime reconciliation and final source commit/receipt; this A4 lane changed no runtime, migration, legal or production configuration file.

## Boundaries still requiring coordinated evidence

Storage is the existing in-process stand-in enforcing MIME rules and recording synthetic storage objects. API handlers run directly after synthetic authenticated-user construction; this does not certify a complete HTTP session or physical-device flow. A4 phone labels/restart observations, authorized live reviewer actions on held message 278, and any selected live harmless fixture observations remain reserved for C7-S and the corresponding client windows. No unsafe media is needed or used. These results do not establish Main/Verse/store readiness.
