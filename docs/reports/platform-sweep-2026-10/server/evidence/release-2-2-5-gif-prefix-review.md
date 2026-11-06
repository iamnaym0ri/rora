# R2.2.5 GIPHY tracking-prefix correction — review only

6 Nov 2026. Base: `9f9cb21075d0e6c768a476b542d782cb301e5328`.
Branch: `server/platform-sweep-225-del-r`. This report accompanies the correction commit; the exact-SHA CI gate and run IDs are recorded in the operator handoff after push.

## Failure and evidence

The approved GIF + text smoke was refused with `external_media_unverified` before creating a message or receipt (both retained counts zero). No retry was made. GIPHY search and by-ID resolution returned the same item and original GIF rendition but different provider tracking prefixes. The old complete-path equality refused that valid pair.

The segment is **`v1.<base64url provider metadata>` immediately after `/media/`**. The captured metadata has fields `cid`, `ep`, `ct`; search's `ep` is `v1_gifs_search`, by-ID's is `v1_gifs_gifId`, and both `ct` values are `g`. No metadata is treated as an authorization claim.

Real captured public provider URLs, without Rora user data, session, API key or request headers:

Search, `2026-11-06T09:25:04.627Z`:

```text
https://media0.giphy.com/media/v1.Y2lkPTM0ZTJjNzE1enVlb2duanJ1ZHY1aHY4Mm0zdnU1eGJmcWszMGV1dHk5YXZoN2ZyMiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/tIeCLkB8geYtW/giphy.gif
```

By-ID, `2026-11-06T09:41:04.994Z`:

```text
https://media0.giphy.com/media/v1.Y2lkPTM0ZTJjNzE1a2FvNGlkcjRnangwdnBpemFpcW83M2IwMHhrcTBhYXJnZHZpZGwzcCZlcD12MV9naWZzX2dpZklkJmN0PWc/tIeCLkB8geYtW/giphy.gif
```

Both compare as `/media/tIeCLkB8geYtW/giphy.gif`. The fixture contains these complete captures. The fresh metadata-read session was dropped immediately; no phone session was touched and no message was sent by that capture. The action is recorded in the pending social ledger.

## Narrow change and retained checks

Only `backend-logic/shared/externalMediaImport.js` changes product behavior. Its private comparison helper removes at most one segment matching `/media/v1.[A-Za-z0-9_-]+/`, anchored at the start of the parsed path. The dot after `v1` is literal. It requires the remaining path to start with `/media/<requested provider item ID>/`; the entire remaining rendition/file path must match the trusted by-ID answer exactly. The by-ID response's item ID must still exactly equal the requested provider item ID.

Both URLs must still pass the existing HTTPS, credential-free GIPHY CDN allowlist (`media.giphy.com`, `media0` through `media9.giphy.com`, and `i.giphy.com`). No host is added, and another host, item, rendition, filename or provider remains refused. Prefix normalization is only for comparison: the bytes are fetched from the **untouched trusted by-ID URL**. Its original exact-path redirect guard is unchanged. The existing DNS/public-address guard, timeout, byte limit, MIME sniff, provenance binding, L1 known-content check, staging, clearance and release rules are unchanged. Client query parameters still are not fetched.

## Changed files

- `backend-logic/shared/externalMediaImport.js`: comparison only.
- `backend-logic/tests/walkthrough225GifImport.test.mjs`: regression and refusal proofs.
- `backend-logic/tests/fixtures/giphyTrackingPaths-2026-11-06.json`: public captured pair.
- This review report.

No workflow, `shared/legal/release.json`, public legal text, client, worker, dependency, portal or migration file changes. Legal artifact integrity passes with all **357 bindings** and **`activationAllowed=false`** unchanged. No migration 42 work is included.

## Local validation

Node 22.23.4, fixture service configuration only; no real database or service dependencies in tests.

- Before the fix: the new regression suite reproduced three failures (captured pair, search-only prefix, by-ID-only prefix); 41 passed.
- After the fix: seven Vitest files, **211 tests passed**: `walkthrough225GifImport`, `walkthrough225GifResolver`, `providerGifClearance`, `hubProviderGifStage`, `hubProviderGifDelivery`, `msgMediaSafetySend`, `mainBatch4StagedLookIntoMessage`.
- Node test suites `msgMediaSafetyRelease` and `msgMediaSafetyUnits`: **37 tests passed**.
- The new import suite has 44 cases: the actual captures and prefix/no-prefix variants pass; differing requested/by-ID item identities, path item identity, hosts, renditions, files, non-GIPHY URLs and unrecognized/duplicated/misplaced prefix segments are refused before byte fetching. The redirect path stays exact. Byte-bound internal provenance and import limits are checked.
- Node syntax, `git diff --check`, and legal source integrity pass. Publication secret checks run before push; findings are reported separately by count only.
- Handoff requires `node infra/release/rel.mjs ci <this commit>` to report all ten required jobs successful on the exact commit, including Legal Artifact Integrity. No skipped or missing required job is accepted.

## Deployment proposal — not applied

After coordinator review and owner approval, deploy **only the API** from this correction's exact green SHA using the existing guarded SHA deploy. Re-read the live API and use that verified deployment as the prior; the last recorded API is `e6efdd99-d657-484a-927c-5e439236bea9` at `9f9cb210`. Recheck health, G-0 and the guard's unchanged-variable fingerprint. No SQL, provider configuration or variable change is needed.

Keep the worker (`577d7bc1-b4c8-4cbf-b1f7-10e4aa77bcfb`) and web (`dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`) at `9f9cb210`: their product trees are unchanged. This is the least-redeploy proposal and requires the owner to accept explicit component SHA alignment in the receipt: release/prod-pin/API at the corrected SHA, worker/web at `9f9cb210` with byte-identical component inputs. If the owner retains the earlier exact web `gitSource.sha` requirement for the new release head, perform the existing one-POST web deployment from that head after approval instead. Do not redeploy unchanged components without that decision.

After approval/deploy, resume the approved single benign picker GIF + text proof in the existing test DM using fresh disposable sessions, verify receipt on the other side, unsend, ledger and drop the sessions. The earlier refused attempt created no message/receipt and is not retried. Keep prod-pin and receipt publication paused until the GIF smoke passes; then complete the remaining reconciliation/release steps under the grant. Migration 42 follows separately for review.

A rollback from this API correction to `9f9cb210` restores the known GIF refusal and retains the same keyed-create/call/deletion protocol. This does not establish the separate traffic fence required to return to `77f4db66`.

## Stop state

Review preparation only. No migration, deployment, production retry, deletion trigger, prod-pin movement or receipt publication is authorized by this task. Existing deployments stay as they are. The known canonical-history deletion blocker remains open for the later migration 42 review.
