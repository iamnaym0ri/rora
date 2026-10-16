# MAIN-B4 independent iMac review — server 59f9d63c

**Verdict: scoped PASS for exact partial server-source
`59f9d63cee96d30a45591f7d521707f9b9cb038f`. No blocking finding in the
Share recipient avatar change.** This is a source review, not complete-backend
clearance, deployment verification, a phone observation or owner acceptance.

Task `imac-review-server`, execution `imac-mvasual9-6r4l6`, causation
`60b2c654-07b3-4717-927e-ed9bceac7980` (#94), 2026-10-16. Started from clean
`0f5dcf68bdade33fd6af723b69c52f285e0a6342` on the managed `ios/main-batch4`
branch. Authored only this review/evidence and the iMac index.

## Exact scope

Fetched the full server commit from origin and verified all six supplied artifact
hashes. Previously reviewed `e321625bf7ec415829898bb4fd8d0d19c03be805` and R12
are ancestors. The sole runtime delta is
`backend-logic/roraArch/services/feedShareRecipientsService.js`; the other backend
changes are one new test file and two fixture adjustments. Contract C-5.2 describes
the implemented behavior. The separate historical iOS review included in this
publication is outside this verdict; its findings remain assigned separately.

Backend tree `163db0235fe21e42252b81be4becff2e84f13ab5`; frontend remains
`21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`. Native iOS, shared and scripts trees
are unchanged. No schema, migration, production configuration, signing, legal
manifest or send/mutation path changes. Earlier Feed/Reader/reply changes carry
their scoped reviews; they are not represented here as deployed or re-observed.

## Review findings and reasoning

**Main identity is correctly keyed.** Lines34–53 read `user_profiles` by the exact
numeric `user_id` from the already-admitted recipient page. The response joins the
picture back by that same ID. No Verse persona, viewer picture, display-name match
or whole friend-list fallback is introduced. Duplicate-name/shuffled-profile
fixtures return the correct distinct picture identities. Response fields remain
the existing six friend fields; profile privacy JSON is never projected.

**Profile privacy remains a separate gate.** The service uses the existing
`getEffectiveProfileVisibilityMany` helper: current Main settings override legacy
profile settings, with the established public default only when a preference is
genuinely absent. Private/no_one/none/self withhold the picture while preserving
the eligible recipient. Friends visibility is appropriate because the unchanged
eligibility RPC requires reciprocal friendship, excludes self/hidden accounts and
bidirectional blocks, and checks the recipient's DM policy. That premise was
reviewed in the unchanged SQL source; this turn did not rerun PostgreSQL.

**Dependency errors do not widen access.** Failed or thrown profile reads return
null pictures. Failed or thrown settings reads make the shared helper resolve
private for the unresolved batch. Valid recipient rows and their cursor survive;
lookup diagnostics do not appear in the response. An eligibility-RPC failure
still returns503 with Retry-After, without falling back to a profile list.
Malformed/non-string/blank pictures stay null. Legacy `"null"`/`"undefined"` and
the retired default retain the existing helper's local-default behavior.

**Pagination and query work are bounded and preserved.** Lines73–79 select the
page and compute the cursor before decoration. Only emitted IDs are hydrated;
the extra sentinel is excluded. Nonempty pages make two batch reads for at most50
IDs; empty pages make none. The same RPC arguments, full-relation search, ranking,
share counts, cursor account/query/expiry bindings, `asOf`, `hasMore` and response
order remain. `Cache-Control: private, no-store` is retained, and subsequent reads
re-evaluate the current picture and settings. The independent matrix compares
prior/candidate responses apart from picture values across76 simulated pages.
It tests service decoration, not the database's ranking implementation or latency.

**Media identity is preserved without granting bytes.** The real unchanged
`resolveProfilePicture`/media-reference helpers turn the trusted historical URL
into a signed reference to the same bucket/object key, preserving `v` and dropping
other upstream query state. Already-projected/root-relative/external URLs retain
their existing behavior; there is no blind hostname replacement or stored-data
rewrite. The service does not download images. For owned media, unchanged gateway
code resolves current byte authority/session/restrictions and rechecks before
the response. External URLs retain their existing provider/link policy; this
review does not claim that those hosts pass through Rora's gateway.

No iOS-native adaptation is required by this server change. Android still needs
the protected-image renderer, circular clipping and null/error fallbacks. A
permitted reference is not proof of a successful installed decode.

## Independent verification

The [review harness](server-59f9d63c/review-runtime.mjs) executes exact Git blobs
for the changed service and five real privacy/profile/media-reference helpers in
a Node VM. Database/RPC boundaries are synthetic and read-only; unexpected table
or RPC access fails. No live database, Express server, HTTP/Storage request,
production credential or device is available in this harness.

| Check | Result |
|---|---|
| Exact publication, ancestry and delta | **6/6 artifact hashes**, one runtime hash, expected backend tree and scope match |
| Independent service/helper checks | **19/19 PASS**, including prior null reproduction, exact numeric identity, missing/default/external pictures, failure handling, auth/query/cursor boundaries and bounded queries |
| Privacy matrix | **54 combinations PASS**: current Main vs legacy settings, aliases and genuine absence |
| Decoration/pagination comparisons | **76 simulated RPC pages PASS**,61 recipients at limits1/7/20/50; same prior/candidate non-picture response and no sentinel hydration |
| Original media identity | Actual media-reference signing/parsing retains selected bucket/key and cache version; no byte-fetch/decode claim |
| Existing authority/fixture audit | Eligibility SQL, controller, gateway, streaming and byte-authority files unchanged; shared fixture only adds the existing `order()` query method |
| Legal integrity | **306 bindings PASS**, activation false; every reviewed binding equals checked HEAD and no changed runtime binding |

[Runtime results](server-59f9d63c/runtime-checks.json),
[publication verifier](server-59f9d63c/verify-publication.py),
[verification receipt](server-59f9d63c/verification.json).

Reproduce offline from this managed repository, without installing dependencies:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules --no-warnings docs/reports/main-batch4/ios/reviews/server-59f9d63c/review-runtime.mjs
python3 docs/reports/main-batch4/ios/reviews/server-59f9d63c/verify-publication.py
```

The first local harness attempt had a missing object-closing brace; the first
publication-verifier attempt named a nonexistent streaming file. Both review-tooling
mistakes were corrected and their full affected checks passed. Neither was a
server regression or required a runtime edit.

## Attributed server evidence and limits

Server's test source/transcripts report77/77 across the new avatar suite and four
existing recipient/share/media consumers, plus4/4 delivery-revocation cases.
These **81 cases were read, not independently rerun**: the managed iMac checkout
has no installed backend test dependencies. The independent19 checks above are
separate evidence and do not impersonate the server's HTTP/decode tests.

The three initial null-projection regressions and nine preliminary mock-chain
failures remain recorded in the source. The helper correction adds `order()` to
the fake DB chain used by all three gateway consumers; it does not relax runtime
authority or change expected gateway responses. Their subsequent passes are
attributed server results.

The server's read-only media capture was audited and its receipt consistency
checked, but not rerun. It distinguishes service-role eligibility/profile/settings
reads from admin provenance/authority evaluation and approved anonymous GETs.
Profiles28/30/54 have recorded full public decodes at736×736,514×483 and625×313.
Profile31's authority allows28 and denies anonymous/30; its authenticated bytes
were not fetched. Profiles72/74 have no configured image. None of this is an
authenticated candidate recipient API response or physical rendering proof.

Actual production PostgREST behavior/latency, deployed candidate responses, current
phone crop/fallbacks, account30 rendering and authenticated profile31 decoding
remain open. No build, dependency install, phone access, deployment, production
mutation or social operation occurred during this review.

## Handoff

Accept this exact partial source for B4-S07/C-5.2. No correction requested for
this delta. Carry the projection into the combined release proposal and preserve
its current authority paths. Backend deployment and Android renderer integration
must precede installed acceptance. Keep profile31 authenticated decode and the
genuinely absent72/74 fallbacks explicit in later phone receipts. Remaining backend
units, assigned iOS evidence corrections, complete-source declarations and delivery
remain separate; this verdict supplies `server-review` only.
