# Server review: ce9961cd — changes required

26 Oct 2026 UTC. VERSE-B6S2 revision 2, `imac-review-server`, execution `imac-mvohs456-ctrx9`. Input #806 / `8e6d8f6f-e1b2-4529-b2a0-fe3912ae7fb9`.

**Exact reviewed source:** `ce9961cdcfc1e4e55339491ed49ff795db66fdcc`, fetched from `origin/server/verse-b6-s2`. Delta from `36899ac82be656929034b1633b3201b1f01f3ea4` (#802). Report checkpoint parent `f79455053d33ca92a5176eb94e139cfc402e6f13` on `ios/verse-b6-s2`; the board carries the pushed report commit. Review scope is turn-6 report sections 1–2 and its draft release proposal. Earlier unchanged reviews carry, including the seven repairs reviewed in #805. No product files changed.

## Changes required

### SR-D55-01 remains open — P1, CP-04, LG-ALL-members-05 (proposed members-14)

**C / carried I.** `backend-logic/verseArch/governance/verseRolesRoutes.js:207–220,276–316` and `verseModel.js:5161–5182` are unchanged from #805. When `apply_verse_custom_roles_v1` is absent, the API still saves the governance definition and then writes each holder's whole metadata snapshot using the old membership RPC. A concurrent timeout or reassignment after the last read can be erased, with HTTP 200 / completed. The two independently reproduced failures in [the preceding review](server-review-36899ac8.md) carry by exact source equality; they were not rerun.

The migrated atomic path remains reviewed. It does not make the absent-function path safe. Require either an atomic/conflict-checked fallback or a typed refusal **before any governance write** when the function is absent. Prove both timeout and reassignment interleavings. Correct the contracts, migration ledger and release proposal together.

**Draft mismatch:** `release-proposal-stage2.md` §2 “Order and why” says the API works with or without each migration and describes #2's paged fallback as sufficient. This is the same unresolved finding, not a separate regression. §5's migration-before-API plan does not justify that compatibility claim. The proposal explicitly says none of the three migrations has been applied; this review found no claim of production application.

### SR-CE9-01 — P1, CP-04 / CP-09 invite credential in failure logs

**I / C, newly reproduced baseline defect, not introduced by ce9961cd.** Canonical affected rows: `LG-ALL-members-11`, `LG-C-recipe-04`; proposed finding ID `SR-CE9-01`.

- **Trigger:** GET `/verses/join/:token`, with a failed invite lookup (isolated `verse_invites:select` timeout). Real Express handler `resolveVerseInvite`, real model and real shared logger/serializers; database and log destination are doubles. Only a synthetic credential is used.
- **Expected:** HTTP 500 may be returned, but the bearer invite value must not reach logs.
- **Observed:** HTTP 500 and the actual serialized log contains that value. `verseService.js:19537` calls `logError`; line 5563 puts `req.originalUrl` into `route`. The logger's `logPrivacy.js:5–9,27–43` strips absolute URLs and named secret fields, but this relative path under `route` survives. `verseController.js:354` binds this handler to `/join/:token` beneath `/verses`.
- **Evidence:** `server-review-ce9961cd-evidence/invite-logging-real-route.txt`: the negative assertion fails (1/1); only a Boolean is printed, never captured log text or a real credential. `invite-logging-real-route-addition.mjs` reproduces it. An initial equivalent review-route probe also failed and is retained.
- **Delta attribution:** controller, service and log privacy code are byte-equal to 36899ac8. The new CP-09 proof does not cover this failure branch. The existing hash-storage and operator-list passes are still valid.
- **Required repair:** use a safe route template or omit the credential-bearing path at the logging boundary. Cover the preview, accept and token-keyed revoke siblings that use the same helper, including database errors. Preserve request/response and authority contracts. Server owns the repair; no owner access or production action is needed.

## Reviewed portions and state proposals

These are **reviewed server subsets**, not end-to-end row closure, installation or acceptance. Propose these states to the coordinator-owned register without editing it.

| Package / IDs | Result and boundary | Proposed state |
|---|---|---|
| CP-05 / CP-08, LG-S-work-held-01 / W-1 | **C/I:** only a work's own author gets `media_held` with the existing safe admission/review projection. Independent member-author versus Verse-owner test passes; the owner does not inherit the author's admission view. Child-safety reason and extra internal fields are omitted; held bytes remain 404. Checking/refused project safely; released/unknown/missing admissions make no held claim; failed read covered by source test. | server subset reviewed; client wording and installed proof pending |
| CP-04 / CP-05 custom-role write correction, LG-ALL-members-07, LG-ALL-res-03 | **C/I:** normalization retains role definitions, role ID and real owner ID. Re-normalization is stable. Real generic-pack import through the service creates resources/links, and a member's fresh list sees the permitted welcome resource. Storage bytes are doubled. Helper, removed definition, inactive membership and forged owner cannot import (403), archived Verse returns 404; denied calls write nothing. | server subset reviewed |
| CP-07 / CP-09, S2-DEL-02 | **C/I-disposable-DB:** manifest classifies `verse_engagement_settings.updated_by` as anonymise. The repository guard rejects the old manifest and accepts the new; its exact anonymise SQL nulls the saver while preserving the setting. | reviewed isolated fix; live pending-purge impact remains an inference and owner release decision |
| CP-07 / CP-09, S2-DEL-01 | **C/I-disposable-DB:** migration #3, its guard, note/target scrub, unchanged grants and exact rollback pass; sensitivity/policy and limits below. | reviewed isolated migration; policy and application pending |
| CP-04 / CP-09, LG-ALL-members-11, LG-C-recipe-04 | **C/supplied I-PG:** I1–I5 store hash + tail (token NULL), list excludes token/hash, member mint 403, idempotent revoke and cross-Verse 404. Source uses `inviteTokenColumns` and an allowlisted operator projection. These pass within their handler/DB scope. **No blanket no-token-in-logs claim**, due SR-CE9-01. | partial reviewed; finding reproduced |
| CP-04 / CP-09, LG-ALL-members-06 | **C/supplied I-PG:** M1–M4 timeout reread, peer denial, kick and departed refusal reviewed. Handler/function plus SQL-subset harness, not full production middleware. | server proof subset reviewed |
| CP-07 Main data seams, B6-2.09 / B6-2.10 | **C/I:** lifecycle invalidates local Overview snapshots after a real transition, best effort; card loader tests cover rename/archive/restore/leave/privacy. Other replicas and Overview renames retain 45-second bounds. | server subset reviewed; Main UI unchanged |

## Migration #3 and release boundaries

- Apply SQL SHA256 `e2fd9245064ce7e200031b2dfcefd51608fdfc60674b52542ca8f717608ddd9d`; rollback `043f8a55b0f43985ff0f311e3fd556c4d79bb067fc18facbb4e9c9e05da9324d`.
- **SENSITIVE: account-deletion semantics. NOT applied to production.** The exact-token insertion changes one statement inside `purge_account_database_v2(bigint,uuid,jsonb,text)`. It requires one function and one insertion token; no-token drift refuses; normal second application is idempotent. CREATE OR REPLACE preserves the existing signature/grants, verified `service_role` versus anon/authenticated. Rollback restores the original function definition exactly in the fixture.
- The inserted update removes `target_user_id`, `target_subaccount_id` and `note` for rows about the departing account/personas and sets `target_erased`. Other subjects and event fields remain. It adds no apply-time data rewrite. When a future purge executes, the note erasure is irreversible, including after API/function rollback.
- The owner's note-text policy is explicitly named in the migration and proposal. Existing erased accounts are not backfilled. The entire account purge is **not** executed by this fixture; guard, anonymise statement and inserted statement are exercised separately against minimal neighboring schema. This is not a full-schema deletion certificate.
- S2-DEL-02 may release previously blocked pending purges. The reported live worker failure count is consistent with the source defect, not proof of cause or the pending population. Owner/operator decides at release; no live access here.
- #1 W-2 and #2 role migrations retain their prior scoped passes and application limits. `maxFiles=1` until the owner's live receipt. API rollback does not undo schema/storage changes or erased data. E1/E2 and release P0 remain operator work. No production SQL, environment changes, deploy or new grant request.

## Evidence and reproduction

Folder: `server-review-ce9961cd-evidence/`.

| Evidence | Result |
|---|---|
| Input artifact and changed legal bindings | All nine supplied artifact SHA256s match; both changed bound files match; `activationAllowed=false`. Dependency manifests equal prior extraction; reused existing node_modules, no install. |
| Exact-source focused Vitest | **73/73**: Showcase 5, governance 63, Main integration 5. `focused-vitest.txt`. |
| Additional author/role boundaries, first run | **12/13**, failure retained: actual generic pack includes a file and the first fixture lacked its storage double (`PRIVATE_STORAGE_UNAVAILABLE`). This is a fixture/environment gap, not a product failure. `independent-boundaries.txt`. |
| Corrected pack/role fixture | **7/7** (same assertions plus fresh-list assertion), with storage double; six author cases above already passed and were not repeated. `pack-and-logging.txt`; exact corrected addition retained separately. |
| Invite logging negative | **FAIL 1/1**, real path and handler; baseline product defect SR-CE9-01. Two retained runs, no captured credentials in output. |
| Account purge D1–D4 | **10/10 independent**, unchanged assertions adapted to existing PGlite 0.5.11 / PostgreSQL 18.6 WASM. No concurrency claim, network/database connection or production config. `account-purge-pglite.txt`. Server's Docker PG17 10/10 source and receipt inspected. |
| Supplied resource / panel DB proofs | Server PG17 **47/47**, **31/31** source and receipts reviewed, not rerun on iMac. P7 and I1–I5/M1–M4 are the new portions. Prior unchanged managed-image and byte-access passes carry; no wider permission grant found. |
| Broad checks | Server reports **2685/2691**, same six inherited failures. Node baseline and freeze receipts carry as supplied; not rerun. Four inherited legal issues remain; no failure renamed PASS. |

`README.md` explains exact probe assembly; original and corrected failures are retained. Only report evidence is committed; the extracted source and private build groups stay untracked.

**Skills used:** verified design kit 123/123 against SHA256SUMS; Impeccable `08d5b470` SKILL/operate/harden read as text. Harden's permission/error/concurrency boundaries drove the distinct-author, revoked-role, storage-failure and credential-log probes; operate's truthful states kept an unavailable admission separate from a released image. Artifacts and validation are the tests above. Native adaptation guidance carries from the prior phone turn; no UI edits, launcher, installer or hooks.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn.** P2: none new. I: isolated proofs as labeled. C: source/provenance review. D: no deployment. O: no owner acceptance. No phone/build/install work; existing phone receipt and five inherited untracked groups preserved.

Implemented: server's delta at ce9961cd. Independently reviewed: only the subsets above. Installed and observed: none of this delta. Owner accepted: not claimed. Unverified/remaining: SR-D55-01, SR-CE9-01, policy/live receipts, full-schema purge, client/device adoption and the full delivery chain. Prior O16 provenance clarification and S3 diagnosis remain carried limits; no new live access requested.

Next: server batches both findings into the next meaningful source, retains these passes, and corrects the proposal's #2 compatibility claim. Android's #807 is a contract request, not a client-round; adaptation waits for its validated round. CP-02 design gate remains before page families.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` on the pushed report commit named by the handoff; complete history via the iMac section of `docs/reports/verse-batch6/index.md`.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ce9961cd.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-ce9961cd-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
