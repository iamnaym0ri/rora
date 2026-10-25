# iMac independent server review — d55c902b

25 October 2026. VERSE-B6S2 r2, `imac-review-server`, execution `imac-mvoe46zp-prge0`. **Verdict: changes-required.** Two role-removal defects can lose moderation state or silently restore authority. Activity classification and a documented refusal also need correction. No product files changed by iMac.

## Exact source and scope

Fetched `server/verse-b6-s2` from origin. Reviewed **d55c902b4a9d8b5db5827dee58c0af9032573c28**, including **a18d52adf201ea1451c5c1952bdec87fa55b97d3**, as a delta from R **9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc**. All six #784 artifact hashes match. The delta is 64 files; no SQL/migration, dependency-manifest, shared-client, Android, iOS or admin-portal changes. Six changed files already bound by legal/release.json match their hashes; `activationAllowed=false`.

Read the changed implementations and affected callers for Resource Core, role assignment/removal, roster restrictions, report summaries, activity/drift and recovered Reader/design-position changes. This is a source/fixture review; not an installed or production verification. Own baseline is ios branch parent `499622c1b7a4e730a6925c089bfb368dc5d3a053`. Isolated exact-source checkout: `.b6-builds/server-review-d55c902b`. Dependencies reuse the retained R installation after package.json/package-lock.json equality was established.

## Changes required

### SR-D55-01 — P1: removing a role can erase a concurrent timeout

Canonical scope: **LG-ALL-members-05 / proposed LG-ALL-members-14**, CP-04. Source: `backend-logic/verseArch/governance/verseRolesRoutes.js:271`–279, `verseModel.js:4009`–4041; existing RPC `scripts/sql/2026-08-06_self_verse_membership_identity_authority.sql:161`–224.

The route reads all holder metadata before saving governance, then writes that old object through `updateMembershipById`. The model reads the current row but supplies the route's old metadata to the RPC, which replaces the whole column. A moderator can commit a timeout after the owner enumerates holders and before the owner clears the role. The clear then silently deletes the new `muted_until` and note and returns `outcome.state: completed`.

**I / fixture reproduced:** independent probe commits a synthetic curator timeout through the same RPC double immediately before the role-clear RPC. Role removal returns 200 and clears the role, but expected `muted_until=2999-01-01T00:00:00.000Z` becomes undefined. No real membership was touched. The server's sequential KEEP-META fix remains useful; this newly added bulk-clear path still loses data under interleaving.

**Requested fix:** atomically remove only the matching custom-role key from the current locked membership, or use a conflict-checked mutation that refuses a stale snapshot. Preserve unrelated current metadata and a concurrently reassigned role. Coordinate assignment/definition changes so a stale assignment cannot repopulate a removed id. Prove both interleavings on disposable Postgres; preserve all refusal/partial outcomes. Any migration remains server-owned and production application stays at release.

### SR-D55-02 — P1: capped holder reads bypass confirmation and retired-id protection

Canonical scope: **LG-ALL-members-04/05**, CP-04. Source: `verseModel.js:5112`–5122; consumers `verseRolesRoutes.js:223`–253 and 271.

`listCustomRoleHolderRows` performs one unpaged query and treats the returned array as complete. A holder after the PostgREST response cap is absent from `activeHolders`, `anyHolders` and the clear loop. Removal can therefore answer completed without `ROLE_IN_USE`, leave the id on the unseen member, and then permit a new role with that id instead of `ROLE_ID_HAS_HOLDERS`. That member silently regains the new role's authority.

**I / fixture reproduced:** 1,001 holders, with the only `helper` holder last and a 1,000-row response cap: removing helper without confirmation returns **200, expected409**; recreating helper also returns **200, expected409**, while the original holder retains `custom_role: helper`. The cap is modeled explicitly; repository `tests/helpers/currentSchemaProofDatabase.mjs:121` configures the same 1,000-row limit. No claim about current live population or live server configuration.

**Requested fix:** enumerate deterministically through all pages, or use transactional database existence/count/clear operations. Detect incomplete/error reads before changing definitions. Prove below/at/above-cap holders, inactive holders, and id reuse after removal, with no silent grant. Coordinate with SR-D55-01 for concurrency.

### SR-D55-03 — P2: Activity still labels system events authored

Canonical scope: **LG-ALL-LOG-01/02**, CP-06. Source: `controlPlane/ownerAuditService.js:249`–267; C6-S2-ACT at `docs/reports/verse-batch6/contracts.md:818`.

`kind` depends only on a four-action list. An actorless resource-created event has `actor.kind: system` but **`activity.kind: authored`**, contrary to the contract's “An entry without an actor is system.” `resource.resource_created` with an actor also remains authored, although brief CP-06 places resource_created technical events in the technical view. A client filtering by `kind === authored` will keep this noise in Activity.

**I / fixture reproduced:** both actorless and actor-bearing resource-created probes return authored, expected system. The supplied governance test checks only `.actor`, so it misses the incorrect `.kind`.

**Requested fix:** align classification with the brief and contract; test the complete projection and client filter with authored and technical controls. Reconcile the resource-created contract description as part of the same fix.

### SR-D55-04 — P2 contract mismatch: kick has no promised refusal reason

Canonical scope: **LG-ALL-members-06**, CP-04. Source: `verseService.js:7392`–7394; C6-S2-GOV-RANK at contracts.md:762. A kick on a departed member returns400 without `reason`, while the contract promises `member_not_active` for both mute and kick. C6-S2-GOV-ASSIGN also overstates that every refusal has a reason; several unchanged branches do not.

**I / fixture reproduced:** real handler returns400 and `reason === undefined`, expected member_not_active. Authorization still refuses the action; this is contract truth, not a permission bypass. Fold the missing reason and wording reconciliation into the governance correction; add an exact serialized refusal fixture.

## Additional boundary observation, not a release blocker on its own

The new role-clear loop ignores the return value of `updateMembershipById`. An injected empty RPC answer produces `clearedHolders: {helper:1}` and completed while the synthetic holder retains helper. This is one failing robustness probe, **not a demonstrated production-RPC outcome**: the checked-in SQL RPC returns a row or throws, although the model can return null if its preceding read finds no row. Check the persisted return when repairing the clear path; do not count a non-acknowledgement as a proved write. The actual RPC-error control returns partially_applied correctly and leaves the holder intact.

## Passed evidence and limits

| Surface | Independent result | Evidence class |
|---|---|---|
| Managed-image lists and direct HTTP edit/archive/delete/attach refusal before storage effects; ordinary controls; narrowing409; reserved metadata preservation | Resource integrity **63/63** | I, synthetic DB/storage |
| Showcase wall/private-work image gate versus generic content404 | **2/2**; member wall200, private owner-only gate preserved | I, byte streamer doubled |
| Custom role HTTP assignment, unknown/reserved ids, O7 peer refusal, revoked roles, owner-only role assignment; safe restriction projection | Supplied governance **50/50** | I, real handlers with column-aware DB double |
| Result-state and serializer fixture agreement | **12/12**, plus governance/wall fixtures in their suites | I |
| Recovered C6-S2-POS, S2-R-FAV, S2-R-NOTES | Settings **17/17** | I; not full persistence certification |
| Existing member moderation response compatibility | **20/20** | I |
| Command freeze and authority contract | **9603/9603**, **51/51** | C, pure contracts |
| Independent adverse-boundary probes | **1/7 pass, 6 fail**: five confirmed behavior/contract failures grouped into four findings; one injected empty-return robustness failure | I; raw failures retained |
| Disposable resource integrity | Server receipt **44/44**, harness and SQL reviewed; **not rerun here** | Server-supplied I-PG; Docker/Postgres unavailable on this Mac |

The six focused suites total **164/164**. No full-backend rerun: supplied comparison remains 2628/2634 versus2564/2570, with six identical inherited failing tests and 60/594 files not passing. Those failures are not PASS and remain unexplained by this review. Supplied node execution145/149, moderation18/26, resources129/131, lifecycle13/14 and Phase4 abort remain their recorded baseline states. Phase4's obsolete source-text assertion is the server's documented classification. Legal readiness retains four inherited issues; no release readiness claim.

An initial review-harness import failed before any test because its docs directory lacked dependency resolution; retained as `independent-boundaries-harness-import-failure.txt`. Adding a local dependency symlink in the disposable checkout fixed that environment issue. The initial five-probe output is retained too; final seven-probe output is `independent-boundaries.txt`. No assertion was renamed PASS. The review probe is published as `.probe.mjs` to avoid automatic test discovery on the iOS branch.

No real API, production SQL, credentials, phone input, build, install, environment change or deployment. No migration was introduced anywhere in the reviewed delta. Existing migration files used by the server's PG proof are unchanged. No check_go build/install action was needed because none occurred. The ordinary iPhone catch-up build and stopped automation state from #782 remain untouched.

Report summaries match the supplied owner/moderator fixtures, including held-message excerpt suppression and reporter omission; this review does not certify every private-target/history transition. Drift identity unit cases pass; repeated real-route/disposable-DB and clear→recur sequences were not independently exercised. O1/O2/O3 manifest flags, resource-pack custom-role limitation, S5 and O16 live facts remain named dependencies from the server handoff. CP-00 parity remains pending android's successor; this review does not pass it.

## Register and handoff

Propose reviewed **server subsets only** for LG-ALL-res-13/res-05, proposed LG-S-res-14/LG-ALL-res-15; sequential LG-ALL-members-07/-14, O7 authority subset of members-06, restriction subset of members-01, report-summary fixture subset of LG-C-mod-02, and recovered Reader/design contracts. No entire client-facing row is closed. Keep members-04/05 and LOG-01/02 unresolved; attach SR-D55-01..04 as reproduced review findings under those canonical rows. Coordinator owns final register state/placement.

Pinboard: CP-04/CP-06 remain in_progress with these review findings; CP-05/CP-08 may record the reviewed server subsets while full packages remain incomplete. Server should batch corrections and refreshed contracts/fixtures into one successor source. Re-review only its delta and affected consumers; carry exact-source resource/authority passes where unchanged. No owner action needed.

MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn (server review, no new device/D-check certification).

Skills-used: Impeccable **08d5b470**, `harden` “Concurrent operations”, “Large datasets”, “Permission states” and “Test error scenarios” changed the review from happy-path fixture agreement to interleaved role clearing, capped holder reads and typed refusal checks. Artifact: independent probe and this report; validation: 164 focused passes and seven explicit boundary results. Kit123/123 provenance carries from readiness; text only, no hooks/launcher/native UI edits. Context: `docs/batch6/agent-context/imac.md` at this report's pushed iOS commit (named in the relay handoff).

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-d55c902b.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-d55c902b-evidence/
