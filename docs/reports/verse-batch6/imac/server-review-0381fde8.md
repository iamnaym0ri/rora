# Cumulative server review — 0381fde8

**REVIEW-PASS. No new acceptance defects found in the reviewed delta.** Exact source **0381fde8db8534ce417b7d6440653c08803c6242**, compared with last server pass #662, **ad661a16398d68ed4161e6e840d2ce7a45274da5**. Earlier SR6-01–09 passes carry by inspected equality for unchanged behavior.

22 October 2026. Task `imac-review-server`, execution `imac-mvj5f2co-cwd37`, input #723 / `782e1fd3-e55b-4a4e-b3b4-c0a4257a1385`. B6-1.25 advances the independent backend review and remains in progress. This is C/I review only: no phone, build, install, production access, SQL application or deployment.

## Scope and evidence

The cumulative delta contains 37 files, including nine backend product files, test/freeze data, contracts/reports and four updated legal bindings. Frontend and admin trees, middleware, reliability primitives, audience-token authority/model, all SQL and the captured authority/purge fixture are unchanged. [Source inventory](evidence/server-review-0381fde8/source-verification.json), [integrity and release receipt](evidence/server-review-0381fde8/integrity-and-release.json).

- **I, independently executed:** 23/23 targeted tests across four files; 47 unrelated cases deliberately skipped. Covers the new persona projection, by-id report recovery, public share and create-capability projection. [Output](evidence/server-review-0381fde8/targeted-tests.txt).
- **I, reviewer-added:** 6/6 boundary probes; original cases skipped in the derived harness. Covers mismatched persona ownership/Verse, 401 members across three lookup chunks, persona-store failure, by-id resource snapshots, revoked membership before database access, absent Verse and unsafe report ID. [Output](evidence/server-review-0381fde8/independent-tests.txt), [persona probes](evidence/server-review-0381fde8/verseB6ChannelAccessMembers-extra.mjs), [report probes](evidence/server-review-0381fde8/verseB6ReportRecovery-extra.mjs).
- **C/I:** command freeze 9603/9603 against exact client **1a41e69613a1d44c3db769445d5ff09d554f3991**. An independent read-only derivation matches all five frozen structures except informational line positions. [Suite output](evidence/server-review-0381fde8/freeze-test.txt), [full comparison](evidence/server-review-0381fde8/freeze-comparison.json).
- **C:** all four validated artifact hashes, 2,161 server/root/shared snapshot blobs, 1,425 client snapshot blobs and all 349 legal source bindings verified. No dependency installation. Existing lock-matched dependencies reused in a disposable snapshot under the managed checkout. Activation remains false; earlier four legal-readiness issues carry, with no binding mismatch.

## Changed contracts

**S-GRANT-NAME — pass [C/I].** `channelGrants.js` obtains only active seats in the requested Verse, then the seat's persona in that Verse, and checks both user and subaccount identity. Purged, inactive, unnamed, mismatched and inaccessible personas yield no name. No Main profile query or fallback exists. Names are bounded to 96 characters; lookup chunks are 200 unique positive safe-integer IDs. `getVerseRecipeStateHandler` enriches only the owner's request/grant lists. Ordinary members still receive only their own requests without the member field and no grants. Read failure preserves the lists with `member:null`; it does not invent identity or widen authority.

**D-RECOVERY-01 — pass [C/I].** The new report-by-ID route requires authentication and the same canonical `MODERATION_REVIEW` capability as the queue. The database query includes both Verse and report IDs. The response uses the existing redacted queue projector: no reporter account ID or raw metadata; resource snapshots hydrate through the same helper as list reads. Unknown/cross-Verse reports answer404, unsafe IDs400, denied actors403, absent authentication401. A failed report read answers503 `REPORT_READ_FAILED`, and a failed queue read answers503 `REPORTS_READ_FAILED`, instead of false absence/empty success. Missing-table `available:false` remains distinguishable.

The client consumer's pending-decision read accepts only the exact ID and valid status, preserves unknown/error state, and checks both desired status and note before reporting “The report’s current decision is confirmed.” This endpoint establishes **current resource state**, not an operation receipt proving which request or moderator produced it. It does not replay a write. A still-running request can race a read; this review does not expand the endpoint into exactly-once mutation semantics. Existing transition enforcement remains unchanged.

**E-PUBLIC-SHARE-01 — pass [C/I].** Public wall output gains only `{share:{wallUrl}}`, using the same canonical absolute `/s/verse/<id>/<slug>` link as member sharing. No configured public origin yields null, not a relative WebView URL. The unchanged public context still refuses private/invite-only walls and excludes restricted works, membership/management fields and anonymous author identity as previously reviewed. The new share value is viewer-independent and changes neither byte authority nor public-cache scope. Signed-out output receives no create operation signal.

**E-CREATE-RECOVERY-01 — pass [C/I].** Reader and member Showcase runtime projections now copy `{keyedCreateReplay:true}` from a frozen constant beside the existing replay implementation. The replay algorithm, fingerprints, transaction/receipt primitives and authority remain unchanged; the Reader replay file adds only that constant and its explanation. Reader/Showcase handler wiring continues through the existing keyed create/recovery path. Mutating one projection cannot change the shared constant.

The changed signal is consumed by Showcase only after a typed absent receipt, a fresh runtime read and `mayReplay`; resend retains the original request. Missing/false/read-failed signals remain read-only recovery. Reader currently remains conservatively read-only for an ambiguous create and does not need the new signal to avoid resend. The documented API rollback interval between a fresh capability read and resend remains an operational limit: owner-controlled rollout/rollback must retain the release proposal's treatment of that window. This is not a production compatibility claim for an unverified deployment.

## Q11 siblings and release inputs

**Q11 + siblings — pass [C; reviewed server I].** The only new deletion entries are `audience_service_tokens.created_by_user_id` → ANONYMISE and `audience_token_verse_grants.granted_owner_user_id` → PURGE. The original Q11 operator-grant entry remains. The historical schema makes the operator columns nullable and the owner binding NOT NULL. The unchanged API model reads neither operator column. The unchanged authority rejects a grant whose recorded owner differs from the Verse's current owner. Thus operator anonymisation retains the token/grant; purging a deleted former owner's binding removes an already-void grant, while grants attached to their deleted Verse cascade normally.

Independently inspected the exact seven-cell PostgreSQL17.11 proof and receipt: verbatim historical Track A schema; real manifest/nullability; rolled-back negative control; operator deletion; former-owner transfer case; current-owner deletion; service_role read of all API columns. The captured purge definition's MD5 is **9772ff20bb95261259ab035613c2f616**, and the manifest-loop SHA256 is **77b8e82359b09da472c179694bede5ea9843d21418d51afe0cb6cbe056dba278**. Both match the receipt. The loop anonymises before purging. [Received receipt](evidence/server-review-0381fde8/received-pgproof.json), [captured loop](evidence/server-review-0381fde8/purge-manifest-loop.sql.txt).

**Attribution limit:** PostgreSQL execution was the server's disposable proof, not re-execution on iMac; local Docker/PostgreSQL executables are unavailable. The proof runs the captured manifest loop with synthetic account/Verse cascades, not the entire live purge lifecycle. Owner-run catalog/definition checks remain necessary. No new migration was authored or applied in this delta/review.

Release inputs match exact files and preserve the reviewed ordering:

| Item | SHA256 | Ordering / rollback |
|---|---|---|
| Channel grants migration | `6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92` | Before API; SENSITIVE authorization/account deletion. |
| Grants rollback | `370c1675ef471b7de270f680290762cf31265e92764651dcea6e3682f53856c1` | Roll API back first, then restore authorities/drop grants table promptly; removed grant rows are not recoverable by this rollback. |
| Report index | `d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59` | After API is live and verified; duplicate-open-report precheck. |
| Report-index rollback | `0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f` | Drop only this index; required on rollback to pre-B6 API too. |

The API step separately carries Q10 and SENSITIVE Q11 plus siblings; rolling back API bytes cannot restore cleared identifiers or deleted void-grant rows. Rollback target must be re-read at execution; never use the prohibited Railway releases. Owner preapproval #96 is not execution through the relay. Keep direct owner grant, authority/purge MD5 checks, pending-request/open-report duplicate checks, post-apply catalog checks and runtime service_role reads (D-066 for the new grants table). No environment change is authorized here.

## Freeze reconciliations and limits

The actual cumulative delta includes reconciliations **4–9**, including the requested5–8. Source reasons match the current client: accent-only legacy controls preserve stored fields/locks; reports/restricted/access destinations reach their role-filtered pages; selected-channel analytics receives its channel; shared capability filtering only removes unusable rows; root exits add Hub/Showcase senders; Showcase Setup reaches the existing embedded page; the existing statement capability gains its command; four form imports add `useId`. Server authorization remains independent of presentation. The statement command's frozen generic runtime-authority annotation is documented: its actual writer is owner-checked `admin/config` with top-level `tagline`.

The comparison file has 528 indexed leaf differences from the prior baseline because inserting a command shifts subsequent array positions; this is not 528 behavioral changes. All final derived structures match, without regenerating or editing frozen source. Earlier physical layout/command passes carry; no new visual/phone claim follows from this server test.

**No new blocking server finding.** Named limits remain: owner execution/catalog verification; the already recorded wider deletion census and Main post/legacy Feed refusal mapping; the one-request API rollback window; and independent client **I6-F-AESTHETIC-01 / NR-1/C6-NATIVE-01**, which this server pass does not clear. iOS source **79221d4155078dd3d8fad16f86b65fc720256ef2**, formal ios-complete, client acceptance, assembly, deployment verification and both release installs remain separate gates. B6-1.26 remains open; no owner implementation acceptance is claimed.

**MAIN UI TOUCHED: none this delta.** Prior approved owner Q5/Q10/Q12 21 Oct remain carried. **VERSE DIRECTION: D5** native persona identity [C/I]; **D6/D8** authorized usable destinations and truthful recovery/failure [C/I]; **D10** unchanged Main source [C]. Other direction evidence carries. **NEW SYSTEM: none this delta**; existing approved C6-CH-GRANT carries.

Fresh-session entry: [iMac index](../index.md) and [context](../../../batch6/agent-context/imac.md). Server can consume this exact-source pass for assembly after the remaining independent gates clear.
