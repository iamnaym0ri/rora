# iMac independent review — native Look Into file stages (B4-S13)

**Verdict: scoped PASS** for exact server source [`0e53515ee64ddd0c0135335cfc2b47a028af419f`](https://github.com/iamnaym0ri/rora/commit/0e53515ee64ddd0c0135335cfc2b47a028af419f), fetched from origin. No blocking finding in this delta. This clears independent source review of C-8.2b file staging/status and its connected legacy block-check repair. Native staged message commit/recovery, Hub and release/device acceptance remain open. This is not permission to adopt the file stages in clients or raise the current public upload caps.

Task `imac-review-server`, execution `imac-mvbkk5hs-ob8kx`; input server #178, `e95a2c34-638a-40cd-9fd0-f4bba92d3717`. Compared with previously reviewed source `6e4473cf7479849635d1fb70916191b49c46709a`. Own branch began clean at `a3cc7eb0d69c84529ad5473d3cd3a583d8b59a02`. Only this review's documentation/tooling and the iMac index were authored. No runtime, phone, dependency-install, production, migration, build, install or deployment action occurred.

## Reviewed behavior

| Area | Independent conclusion |
| --- | --- |
| Native identity | The existing instance resolver moved byte-for-byte. Self Verses require `verseId` and the canonical membership resolver. New authorization validates returned persona owner/type/actual Verse, active self-Verse lifecycle, stored thread type and exact persona membership. The key binds account, Verse, persona, native thread, upload batch and slot. Predefined lookups retain their separate supported path. |
| Block authority | The legacy `sub_account_id` read ignored returned errors. Exact old block-check regions continue on both isolated `42703` and `PGRST000`; the candidate regions deny with `403 block_check_unavailable`. The new helper uses canonical `subaccount_id`, demands a complete exact count, resolves owners in batches of 100 and checks both block directions. Restrict remains distinct. A 1,000-peer fixture checks ten batches; 1,001 peers, truncation and unresolved owners deny. |
| Body-read boundary | Both stage registrations preserve auth/rate gates. Stage authorization runs before bounded multipart parsing and again in the handler. Independent fixtures show membership revocation or a new block between those checks prevents storage. No claim of atomic authorization across a later external storage call. |
| File identity and retry | Original name/type/length/digest must agree with actual bytes before preparation. Exact retry reuses one private object; rename or different bytes at the same slot conflicts. The source descriptor remains distinct from normalized storage digest/size/class. |
| Status read | Authority is rechecked; `no-store` is set. Absent/reserved/stored/published are file states. Reads do not finalize uploads, download stored objects, insert messages or publish media. Response has no object locator. A lost upload/finish remains reserved until an explicit exact retry. Expired/corrupt/unreadable records do not become success; published requires reconciliation. |
| Existing consumers | Source comparison limits the legacy service change to moved resolver/imports and the block region. Controller changes are exactly two registrations plus their import. Main staging/commit, schemas, native models, middleware, frontend/native/infra/worker remain unchanged from the prior source. |

The new target checks were also challenged with wrong owner, persona, Verse, thread, lifecycle, account state, source descriptor, batch and slot. Namespace changes cannot borrow another file stage. A complete zero-peer enumeration permits the existing self-thread case; a failed or incomplete enumeration does not imply permission.

Canonical `fetchSubAccountUser` and `isSubAccMemberOfThread` implementations were inspected: self-Verse resolution requires an active membership and its explicit subaccount link, and native thread membership uses `subaccount_id`. Their persistence calls are isolated boundaries in the independent execution below. No live account permission or database consistency is asserted.

## Verification and limits

[Independent execution receipt](server-0e53515e/runtime-checks.json): **16/16 case groups PASS**, using exact Git modules for access/resolver, stage/status, strict source schema, private staging, byte preparation and admission, plus integrity-pinned Zod 4.3.6. The prior review's existing private Zod source cache was reused; no package install occurred. The 64-byte structural MP4 fixture exercises byte/type admission and storage identity, not video playback or full-size media acceptance.

DB, storage, canonical model persistence and authentication boundaries are synthetic. No HTTP server or full native send handler ran in this independent suite. The legacy before/after check executes only the exact block-check statement regions extracted from their respective Git revisions; its `200` means control continues past that region, not a real message send. The candidate helper executes in full. This distinction is recorded in the [publication audit](server-0e53515e/verification.json).

The audit independently verifies:

- Seven supplied artifact hashes and seven prior input pins; all runtime and referenced evidence hashes.
- Four changed runtime modules and syntax checks; unchanged resolver text and unrelated controller/service paths.
- Contract target of 50,000,000 bytes, stage body cap 51,048,576, slots 0–2 and status-read semantics. Native commit and operation status are null; client adoption and deployed 50 MB support are false. Existing public caps remain 12,582,912 / 12,582,912 / 10,485,760 bytes.
- All **313** legal source bindings: two added, two refreshed and 309 unchanged. Other manifest fields are unchanged; `activationAllowed=false`. Existing release prerequisites remain unresolved.

The server's 150 focused Vitest cases (63 native stage/access/HTTP, 48 send consumers, 39 Main stage consumers), 55 native identity assertions and two pre-change failures were inspected as pinned evidence; **not rerun by iMac**. The first independent publication audit failed because its import matcher expected single quotes while the candidate uses double quotes. The exact matcher was corrected; final audit passes. [Initial reviewer failure](server-0e53515e/initial-audit-result.json) is retained and is not a candidate runtime defect.

Reproduce from this worktree with the existing pinned source cache (its receipt and source-fetch helper are under `server-6e4473cf/`):

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules docs/reports/main-batch4/ios/reviews/server-0e53515e/review-runtime.mjs
python3 docs/reports/main-batch4/ios/reviews/server-0e53515e/verify-publication.py
```

| Candidate tree | Exact identity |
| --- | --- |
| Backend | `ccbbf87fe77fccf8e8dbb36a0c13bea592dd91e7` |
| Shared | `0fe92622fc354b979f5bea27f72b54088f0f8aaa` |
| Frontend including iOS | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` (R12) |

## Handoff

Server may continue native staged commit and status-first message recovery, then Hub and remaining dependencies. Keep upload-batch identity separate from message operation identity. A missing or expired file stage cannot establish that a message did not commit; no legacy-send or Main-route fallback is authorized by this review. Preserve the current client caps and require matching release receipts before adoption.

Live PostgREST/storage permission and transaction behavior, real media decode/playback, full-size end-to-end transport, production dependencies, combined-source review, iPhone acceptance and delivery remain unverified here. The separate iOS evidence-only contribution remains `d98701fe06de43f4d56baabf79e9126cd99de809` / relay #169; this backend review does not change it.
