# Release 2.2.3 server delta — independent iMac review

**Verdict: REVIEW-PASS**, bound only to `73bce26d5e376b37fd4cc7bfb8260de890df593e`
(`server/platform-sweep-22`). Review base: release 2.2.2
`a69e98682a25c5ad6f5e21218ba994c8e9228e5b`. Input #1769 / message
`32a35b4b-450e-4619-9d9b-2a28d69a5ca3`; execution `imac-mvyx5a0f-9yxmh`.
This accepts the scoped source changes, not production application, phone
verification, release completion or owner acceptance. PS-SEC-API-071 remains
an acknowledged, unresolved privacy finding outside this fix delta.

## Scope and provenance

Fetched the exact source from origin; all four validated artifact SHA256s match.
Reviewed migration 28 and rollback; migration 29 and rollback; resource cleanup
and logging; files-hold classification and portal projection/bundle delta;
cs6-send contract .6; two legal-binding changes; release evidence amendments.
Earlier accepted facets carry from server review #1750 and the R2.2.2 assembly.
No inherited test was rerun merely to recreate history. Five inherited untracked
entries remain intact. No tracked backend, shared-client or native product file
was edited. Tests ran in an extracted source snapshot inside the managed tree.

## Accepted changes

**PS-FUNC-IOS-732 (P1, authorization): fixed-unverified, independently reviewed.**
Migration 28 changes exactly three anchors in the live v4 definition. The room
channel is bound to its sender's explicit Verse or resolved predefined seat;
the legacy viewer needs membership in the message's resolved Verse. The
room/channel/Verse hierarchy, membership, private-room and channel-policy
conditions remain. The function retains its signature, SECURITY DEFINER,
search_path and grants. A drifted preimage refuses atomically. Reapplication is
idempotent; rollback restores the original definition, with drift refusal.

The exact source proof independently passes 10/10 on local disposable PostgreSQL
18.4: live v4 md5 `1592aaed67aacbe012d5030725b3fbe1` becomes
`24efe4de` (full hash in the proof output), rollback restores it. All 78 custom
Verse answers are unchanged. Service-role calls through `authorize_owned_media`
work and anonymous database execution remains denied.

Reviewer extensions pass three additional groups: 104 byte/API comparisons using
the **actual** `createChannelHubChatAuthority` resolver with SQL-backed model
reads, with 18 byte grants and zero grants outside API authority; positive seat
checks for every predefined Verse 1–4; removed/left/banned/pending membership,
other-Verse and anonymous negatives; reverse blocking; inactive rooms/channels;
room/channel Verse mismatch; revoked grants; grants without membership or
private-room admission; and the held author losing/regaining membership.
The owner hold view remains subject to room authority. This is disposable
SQL/fixture evidence, not an HTTP gateway or installed-phone proof.

Sibling audit: no current JS caller of v2/v3 was found; the public wrapper calls
v4. The source's read-only live-catalog receipt records those dormant definitions
and the lifecycle predicate. Its raw sender-Verse join tests archived-Verse
visibility, rather than denying a resolved predefined seat. No new production
catalog query was made by iMac. Live cleanup of dormant functions is not in scope.

**PS-FUNC-API-070 (P2): source/fixture/disposable-DB fix accepted.**
The exact CHECK reproduces SQLSTATE 23514 for deletion scrubs of all five resource
types. Migration 29 adds only the deleted-row exemption; active and archived
content-free rows still refuse. The API uses one scrub definition and retains
the byte-removal → purge checkpoint → link cleanup → row scrub order. Failed
scrubs remain retryable; successful cleanup can repeat. Logging tests prove
step/SQLSTATE rather than cause message or object key is emitted. No wire,
authorization or purge-checkpoint relaxation was found.

**PS-FUNC-ADMIN-069 (P3): source/fixture/disposable-DB fix accepted.**
The server/portal classify a pure `awaiting_attached_file` hold as checking;
reason codes and gate errors still require a person. The worker auto-release
list is unchanged. Migration 27 still owns the file-dependent release decision.
Portal source changes are only this classification and its label; the committed
dist replacement and source build provenance are recorded by the server. iMac
ran the mount proof, not a new portal build.

Migration 29 cancels only deleted resources' checking/eligible operational
admissions, skips their pending jobs and restores its temporary writer setting.
The exact proof passes 9/9 with the captured live write guard; direct admission
writes still fail RMS02. Two reviewer groups additionally preserve actual L4
case restrictions, cross-subject isolation and unknown/null restriction results,
and compare **every resource/admission field** before and after rollback.
Classifier holds, human decisions, refusals and safety cases stay unchanged.
The first null-restriction probe hit a reviewer harness parameter-name mismatch;
after matching `p_admission_id`, it passes. The initial error is retained and is
not a product failure. Extended total: 11 passing groups (the original script's
printed denominator remains 9).

Migration 29's sensitive backfill and constraint lock are disclosed. The proposal
requires prerequisite counts, the CHECK hash, storage/fence counts, the expected
single operational row, subsequent scheduler completion and live catalog/runtime
verification. Rollback keeps scrubbed rows using NOT VALID when necessary and
does not reopen cancelled checks. No table is created, so D-066's new-table rule
is not triggered; independent service-role execution proofs nevertheless pass.
The grant must retain these prerequisites. No live migration application is
claimed or authorized by this review.

**R222-A1/A2 and PS-SAFE-API-912:** the contract correction is supported by source:
the create response contains the projected post; direct detail uses the owner
read filter; the byte authority retains the owner's hold view. The ranked feed
depends on candidate/feature availability and cannot provide immediate author
insertion. Android must consume the create response and render its media fields.
This is an existing response contract; no new wire shape. Local parent-read,
contract and byte proofs carry the held/clear/refused distinctions. Every hold
must still render as a normal post for its author under owner directive #286.

The profile-list trace also confirms the server's **PS-SEC-API-071** finding:
`verseModel.js:3220` lists every persona post, and
`verseService.js:17439` applies account privacy but no per-post visibility,
moderation or lifecycle filter. Author access there is not evidence of correct
nonauthor privacy. It remains open and must be addressed/routed by the coordinator
before assembly; this pass does not close or accept that risk.

## Evidence and limits

| Proof | Independently observed result |
|---|---|
| D: exact migration 28 / 29 | 10/10 and 9/9, local PostgreSQL 18.4 |
| D/I: reviewer extensions | 13 room groups and 11 deletion groups, including originals |
| D: unchanged owner-held media boundary | 10/10 |
| I: cleanup, send contract, parent reads | 16/16 Vitest |
| I: publication gate / portal mount | 11/11 and 10/10 |
| C: exact-head GitHub CI | all 16 executed jobs succeeded; 2 configured public-schema skips |
| C: full backend CI / PG17 security job | 271 files, 3910/3910; all 19 configured PG proofs succeeded |
| C: legal | 352 exact bindings; only 2 changed; other manifest fields unchanged; activationAllowed=false |

CI source branch runs: baseline `41404325310`, secret scan `41404325454`.
Same-head assembly branch runs: baseline `41404327570`, secret scan
`41404327608`, backend suites `41404327564`. Exact-lock CI covers dependencies;
local targeted tests used the previously cached dependency tree (Vitest 4.1.11),
not a newly installed lockfile. Local PG18.4 uses the repository proofs with only
the launcher replaced; CI executes them on PG17. Public-schema skips are not
passes. No remote provider or production DB is contacted by local fixtures.
One added blank EOF line in the server's evidence text is nonblocking.

**P2:** no phone actions this turn. **O:** no owner action performed or acceptance
claimed. No build, install, deploy, environment change, migration on production,
social action or user email. MAIN UI TOUCHED: none. SKILLS USED: none; GitHub
connector used read-only for CI. The phone stays on R2.2.2 with preservation
state documented in `release222-iphone-receipt.md`; automation remains stopped.

PS-3.01, PS-3.11 and PS-3.26 remain in_progress. Server/Android may use this exact
review for the next source/assembly steps, subject to resolving 071 and their
own independent gates. 732 still requires a rendered benign room image from the
server-minted URL on both phones after the granted migration/deploy. 070/069 need
their live completion/count receipts. 731/733 and R222-A1/A2 client fixes are
outside this server verdict and still require client review and physical proof.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-73bce26d.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-73bce26d/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/findings.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
