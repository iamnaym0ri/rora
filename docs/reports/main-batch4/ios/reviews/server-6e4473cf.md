# iMac independent review — Main staged attachments 6e4473cf

2026-10-16 · MAIN-B4 / `imac-review-server` · execution `imac-mvbig0q5-mnr5f` · input #166 (`af08f117-5988-457e-bc65-ef9acb73d685`).

**Scoped PASS** for exact server publication [`6e4473cf7479849635d1fb70916191b49c46709a`](https://github.com/iamnaym0ri/rora/commit/6e4473cf7479849635d1fb70916191b49c46709a). No blocking defect found in this Main-only stage/status/commit delta. This does not clear complete 50 MB delivery, other Look Into surfaces, deployment or installed acceptance. The prior [transport review](server-01c4f7f4.md) carries only for unchanged code.

## Source and contracts

Fetched the exact commit from origin without switching, merging or editing backend files. All seven supplied artifact hashes match. The [publication audit](server-6e4473cf/verify-publication.py) and [receipt](server-6e4473cf/verification.json) verify six runtime files, three additive routes, unchanged legacy send schema, source lineage and legal bindings.

Backend tree: `aad5a9d923d6208fab8be0e4abfdb80c475502f4`. Shared tree: `6b9317fc76cf7f2d6c3bf5934866daac23127f4a`. Frontend/native, infrastructure, media worker, SQL, Main persistence/reliability, ordinary Look Into/Hub, upload byte preparation and multipart transport remain unchanged from the reviewed input `01c4f7f4`.

| Boundary | Review result |
| --- | --- |
| Main stage | One file, 50,000,000 inclusive bytes; complete body 51,048,576 bytes. Existing actor/process admission, timeout and handler lifetime retained. Authority runs before buffering and again after parsing. |
| Safe status | POST keeps the filename out of query strings. `Cache-Control: no-store`; reads authority, receipt and stage metadata only. No upload completion, object download or message mutation. |
| Commit | Dedicated `/messages/send-staged`, one to three distinct slots, at most 150,000,000 original bytes by per-file/count bounds. All stages resolve before one existing held Main message insert. |
| Compatibility | Old `/messages/send` schema remains unchanged and would strip staged data. The new dedicated route avoids this silent text-only fallback on old deployments; clients must not fall back on 404/503. |
| Release | C-8.2a is Main-only source readiness. Current legacy 12 MiB/10 MiB limits and operator/client activation gates remain explicit. No schema change. |

C-8.2a explicitly supersedes the earlier contracts' historical statement that no larger-file route exists in source. Those older statements are publication history, not the present route inventory. No missing release receipt is treated as permission to enable larger uploads.

## Authority, identity and recovery

`mainMessageAttachments.js` derives identity exclusively from authenticated actor plus validated thread/operation/slot coordinates. Account lifecycle must be definitively active. Current Main membership, DM blocking, prior operation receipt and cancellation are checked; unknown authority fails closed. Commit additionally retains current send membership/block, receipt, cancellation, reply-target and media-admission checks. No new membership or thread-creation path was introduced.

The request key binds actor, owned authority, canonical thread/operation folder and slot. Original name, canonical MIME, source byte count and source digest bind the immutable intent. Changing a filename under the same slot conflicts instead of reserving another object. Actual bytes, byte count and MIME must match before preparation. Storage keys remain server-generated; descriptor schemas reject supplied URLs/storage fields and unsafe filenames. Original Unicode display names are preserved independently of multipart filename encoding.

Resolution checks owner, bucket, authority, audience, folder, object UUID, normalized digest/MIME/class, byte bound, state and expiry. Array order is retained; no more than three rows are read. The source's normalized media class is checked against the MIME table, including its allowed animated-image case. Only `stored` unexpired stages become server-produced attachment/admission objects. No storage descriptor from the client becomes an authority grant. The owned-media URL format and exact-reference matching are existing mechanisms.

The existing keyed operation fingerprint covers the validated body, including ordered slots/source descriptors, target and text. A known committed receipt is returned before consulting stage expiry/publication. A partial or missing stage never creates a partial message. `reserved`, absent or published stage states do not certify a message outcome; clients must use the existing action lookup after uncertain commits. Lost insert responses remain `outcome_unknown`. The same upload identity can recover uncertain storage completion without another object. Expiry, changed identity and cancellation retain distinct answers.

The real send service resolves all attachments, constructs the existing media admission and calls the existing persistence entry once with `held: true`. Recipient reopen/signals remain outside the held branch. SQL inspection confirms the existing unique receipt/cancellation guards and stage reference finalization; no SQL was executed. The existing finalize function checks readiness, expiry, owner, parent authority and stored size while locking stage rows. Database atomicity and concurrent transaction behavior are carried architecture/source evidence, not proven by this review's in-memory fixture.

## Independent verification

**16 isolated checks PASS** under Node 22.23.3. The [harness](server-6e4473cf/review-runtime.mjs) loads exact Git modules for the staging service, send service, descriptor schemas, operation identity, protected fingerprint, staging helper, structural video validation and media admission together. It uses the candidate's exact Zod 4.3.6, fetched as an integrity-verified virtual source map; no package installation or package scripts ran. [Zod receipt](server-6e4473cf/zod-source-receipt.json), [runtime results](server-6e4473cf/runtime-checks.json).

The checks cover three stages through the real resolver into one held send; ordered original names; known-receipt precedence without repeat writes/effects; changed text/target/name/order conflicts; same-stage reuse; safe status recovery; reserved-stage refusal and uncertain completion recovery; actor/thread/operation/slot isolation; pre/post-body authority failures; descriptor/count bounds; source byte/hash/MIME mismatches; corrupt/expired/cleanup metadata; incomplete multiselect refusal; operation/membership/cancel/hold prerequisites; lost insert outcome; dedicated-schema compatibility; and published/committed reconciliation.

Injected boundaries are authentication/membership, database/RPC/storage, projection, moderation and recipient effects. Structural 64-byte MP4 fixtures exercise validation and wiring, not playback. No image decoder, real HTTP request, database transaction, live storage or phone was used in these new checks. Actual HTTP/parser boundaries carry from the unchanged prior transport review. The real original-filename source/normalized-byte relationship is checked for video here; the server's real animated GIF decode remains attributed evidence.

The first independent run stopped during VM linkage because the allowed loader list omitted the existing `attachmentInspection.js` dependency. The [failed harness receipt](server-6e4473cf/initial-runtime-checks.json) is retained. Adding that exact source resolved it; the failed attempt exercised no candidate runtime behavior.

Publication audit: seven current artifact pins and seven input pins match; server receipt hashes and all **311 legal bindings** match. Three bindings were refreshed, three added and 305 retained. Other manifest fields are unchanged; `activationAllowed=false` and legal activation prerequisites remain unresolved. All six changed runtime modules pass syntax checks. The controller's entire other content and the legacy schema compare unchanged. Server's **93 focused cases** (39 stage/HTTP/identity, 46 send consumers, 8 staging consumers), its initial fixture failure and its prior valid-image evidence are verified as published receipts, not rerun or relabelled as independent results.

Run from the repository root:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules docs/reports/main-batch4/ios/reviews/server-6e4473cf/review-runtime.mjs
python3 docs/reports/main-batch4/ios/reviews/server-6e4473cf/verify-publication.py
```

On a fresh host, `python3 docs/reports/main-batch4/ios/reviews/server-6e4473cf/fetch-zod-source.py` retrieves the locked archive into the ignored source map without installing dependencies. The publication audit can verify committed results offline without that map.

## Disposition

No correction requested for this exact partial source. Continue ordinary Look Into and Hub staging/commit/recovery, Hub schema/configuration alignment, operator storage/proxy/worker dependencies and the remaining backend units. Android must persist exact source descriptors/operation payloads, keep status-first uncertainty and avoid any legacy send fallback. B4-08.5/.6 remain partial; .7/.8/.10 advance only within Main's isolated source scope. Native previews/selection/memory/playback, deployed access and final combined delivery remain open.

Only iMac review documentation/evidence and its index section changed. No backend/shared/native runtime, database, production environment, phone, account, owner draft, build, install, migration, deploy or daemon was touched. The existing iOS source contribution remains exact `d98701fe` as declared in #169; this later review checkpoint does not supersede it with native code.
