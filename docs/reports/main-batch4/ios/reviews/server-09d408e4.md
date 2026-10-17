# iMac independent review — catalog, ordering, media and reporting

**Verdict: changes required** for exact server source [`09d408e44f57d5b02a75f0aea0b6ce0ce4fe1ab5`](https://github.com/iamnaym0ri/rora/commit/09d408e44f57d5b02a75f0aea0b6ce0ce4fe1ab5). One blocking finding: the new catalog's containment filter does not recognize the real helper's IDs. No additional blocking finding in the reviewed ordering, media projections, reporting delta or two SQL proposals.

Task `imac-review-server`, execution `imac-mvbm86uy-awgh7`; input #188 / `08886272-8773-4ac0-8306-3907529ae818`. Fetched the exact source from origin. Compared implementation `058486aa` with its parent `a9202026`, and inspected the intervening, unwired native operation-identity foundation since prior review `0e53515e`. Own branch began clean at `6cf1b760`. Only this report, two evidence records and the iMac index changed.

## B4-S15-R1 — P1: contained Verses enter catalog results and pagination

At [`verseModel.js:3639`](https://github.com/iamnaym0ri/rora/blob/09d408e44f57d5b02a75f0aea0b6ce0ce4fe1ab5/backend-logic/verseArch/verseModel.js#L3639), `withheld.has(Number(row.verse_id))` checks numbers. The real [`containedVerseIds` helper](https://github.com/iamnaym0ri/rora/blob/09d408e44f57d5b02a75f0aea0b6ce0ce4fe1ab5/backend-logic/verseSupportArch/verseContainmentGate.js#L218) returns a `Set` of **strings**. Thus even a successful containment read never removes a matching Verse. Restricted/quarantined public and invite-only catalog metadata remains exposed and is included in `total`, sorting and pagination. This does not establish a bypass of content endpoints.

Independent execution used the exact catalog and helper function regions with an isolated DB. Three active invite-only rows, IDs 101/102/103, included restricted 101 and quarantined 102. Expected `[103]`, total 1; actual `[101,102,103]`, total 3. The helper returned `["101","102"]`. The `/verses` router gate has no Verse coordinate on `/discover`, so it passes through; it does not filter the response afterwards.

The published test substitutes `h.contained` and inserts numeric `6`, masking the mismatch (`mainBatch4CatalogMedia.test.mjs:25`, containment case). **Requested correction:** use the helper's canonical string identity at the filter, and cover both restricted and quarantined states using the actual helper or its exact string contract. Assert exclusion before `total`/`nextOffset`, section filtering and search. Preserve invite-only discoverability, the separate content permissions, draft exclusions and the pending unlisted decision.

Minimal explanation of the reproduced boundary:

```js
const withheld = new Set(["101", "102"]); // actual helper's return shape
withheld.has(Number(101));                // false: candidate check
withheld.has(String(101));                // true: required identity match
```

The existing containment helper also returns an empty set on a read error. That inherited policy was observed, not introduced by this delta; this review does not request a global containment-policy change. C-11.1's blanket statement that catalog dependency failures return 500 should distinguish this inherited exception. The new persisted-draft read does fail closed.

## Other reviewed areas

| Area | Conclusion and limits |
| --- | --- |
| C-10.1 ordering | The comparator runs on the full returned collection before consumer slicing. Independent 1,005-row checks cover default, earliest known favourite dates, legacy unknown dates, alphabetical/ID ties, deduplication and Owned's lack of default priority. Numeric predefined timestamp precedence passes. Membership reads already page at 250; Owned enrichment now batches 200 IDs. The pinned live `get_my_verses` definition aggregates full arrays without a SQL limit. No fresh production enumeration was performed. |
| C-11.1 catalog | Independent 5,102-row fixture confirms keyset source scanning, full-catalog search and filtering before alphabetical pagination. Exact projected fields are reconstructed for the existing surface resolver. Invite-only metrics are null; output contains catalog fields rather than routes/member lists. Positive ID+slug legacy mapping avoids classifying every missing recipe as legacy. Draft IDs, unbound reserved slugs, unlisted and inactive rows are excluded in isolated checks; the draft read traversed 503 exclusions and rejected failure. Containment remains defective as above. |
| C-13.1 Overview | Source carries canonical surface authority and projected `heroUi`, selects configured banner then the same Verse's hero then black, and retains final media projection. No new media authority or template fallback was added to the carousel descriptor. Server's GIF byte/frame evidence is attributed; no fresh GIF fetch or installed rendering check occurred here. |
| C-9.1 Showcase | The legacy-public descriptor uses the existing media projector; resource and protected-legacy branches remain unchanged. Server's account28 permit / anonymous and account30 denial evidence remains attributed. Authorized account28 image decode and compact preview remain device work. |
| C-15.1 reporting | Exact target resolver checks passed for invalid/absent/self targets, storage-read failure and reporter-persona ownership/scope. Exact submit/repository regions returned the stored receipt after a policy failure, propagated insertion failure, and mapped unique conflict to 409 only after confirming the same reporter/subject. Router auth/rate/schema gates remain in source. Admin queue persistence/HTTP/SQL are supported by the server's isolated evidence, not independently executed here. |

The six active unlisted IDs **139, 153, 219, 228, 231, 234** remain excluded. The owner decides that policy conflict. This review neither widens their discovery nor certifies the every-Verse requirement complete.

## SQL proposals

Both proposals remain **operator release dependencies, unapplied to production**. No SQL was executed by iMac.

- `batch4VerseFavouriteProposal.mjs`: compared with the prior function and pinned live definition. Row locking, eligibility checks, signature, security-definer search path and service-role grants are unchanged. Only genuine false-to-true transitions record server time; repeat true retains it; false removes it. Existing unknown dates are not backfilled. The existing backend setter returns the RPC result and invalidates the snapshot. Server's eight disposable PostgreSQL checks include runtime-role execution and concurrency; those checks were inspected, not rerun.
- `batch4ReportDuplicateProposal.mjs`: partial unique index matches the existing reporter/subject duplicate predicate across statuses; null reporters remain exempt. Existing duplicate groups must block application without deleting reports. `IF NOT EXISTS` is not proof of an existing index's definition, so the proposed post-apply definition/validity check remains required. Rollback removes only the new index. Production grants/RLS and operator approval remain outside this source review.

## Verification and handoff

[Independent execution record](server-09d408e4/runtime-checks.json): **nine passing control groups, one reproduced requirement failure, one inherited-behavior observation**. Executed exact pure modules and function regions with synthetic DB/policy boundaries using the host's pinned Node 22.23.3. No dependency install, new persistent harness, HTTP server, production access or SQL execution. The first reporting command had an unmatched fixture-object brace and failed before candidate execution; corrected inline and rerun successfully.

[Publication verification](server-09d408e4/verification.json): all seven supplied artifact hashes match; all **325** legal source bindings match, `activationAllowed=false`; 25 changed/new JS files since the previous source parse. Backend `d375f413f63a83f09a6f67216e416673a27973f8`, shared `8e1b236b5deb49c47301e2bcc0010f8cdbeb07af`. Frontend/native remains R12 `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; infrastructure and Aesthetic worker trees are unchanged. Server Vitest, disposable PostgreSQL and live-read receipts remain attributed, not rerun. Source binding integrity is not legal activation readiness.

Server: resolve B4-S15-R1 and publish a new exact server-source for review. Carry unaffected evidence. No backend/native/client implementation, migration, environment, deploy, build, install, phone interaction or real social action occurred in this review. B4-R.8 stays in progress with this bounded preservation evidence; other assigned iPhone items did not advance. The native contribution remains `d98701fe` / ios-complete #169. Section 1 isolation/root pan/edit gap and initial caret B4-03.6 still require actual iPhone proof at combined-R installation. Owner acceptance remains pending.
