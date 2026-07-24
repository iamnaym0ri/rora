# Variant Layer Phase 4A-S — Channel Hub Production Security Closure and Live Certification Report

**doc_key:** `variant_layer_phase_04a_channel_hub_production_security_closure_live_certification`

**Executed:** 2026-07-21 PDT

**Binding brief:** `docs/parkingLot.md`

**Expected release:** `eff5ff2699d8b3672152c5fb12f1a90d2d8da305`

**Migration SHA-256:** `e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271`

## 1. Executive verdict

**GATE K YELLOW.** No production security boundary failed in the evidence that could be executed safely. The release identity, public health, migration identity, protected-table catalog posture, aggregate/digest stability, anon PostgREST denials, integrity sentinels, and all required focused local regressions passed.

The complete live application certification was not executed because the repository environment does not contain owner-provided authenticated synthetic/test sessions, account credentials, or a purpose-authorized authenticated JWT. Section 7 of the binding brief requires those sessions and explicitly forbids impersonating users or inventing sessions. No synthetic user, Verse, or row was created, and no existing production coordinate was used.

This is the brief-defined YELLOW condition: no proven security failure, but required identity-bound evidence is incomplete. Do not issue R0 until the exact follow-up in section 17 completes, including fixture cleanup.

## 2. Authorization and scope

Authorized and performed:

- Current local and GitHub release identity reads.
- Public Railway health and Vercel deployment/asset identity reads.
- Production database aggregate, deterministic-digest, integrity, privilege, RLS, function, trigger, index, sequence, default-ACL, and Config Core catalog reads in explicit read-only transactions.
- Zero-row anon PostgREST permission-negative requests.
- Focused local contract, handler, PostgreSQL, syntax, and frontend build verification.
- This report.

Authorized but not performed because prerequisites were absent:

- Authenticated PostgREST permission-negative requests.
- Creation of two private/invite-only synthetic Channel Hub Verses.
- Live chat, presence, read-marker, pin, Resource, moderation, audit, profile, and access-request application flows.
- Synthetic fixture cleanup.

Prohibited actions remained prohibited. This run did not alter or reapply the migration, execute SQL/DDL, change flags or environment variables, push, commit, deploy, open a pull request, inspect existing private content, mutate an existing production object, use a historical Verse ID, or begin R0/redesign work.

## 3. Git/Railway/Vercel release identity

| Surface | Evidence | Result |
|---|---|---|
| Local branch | `main` | PASS |
| Local HEAD | `eff5ff2699d8b3672152c5fb12f1a90d2d8da305` | PASS |
| Local `origin/main` tracking ref | `eff5ff2699d8b3672152c5fb12f1a90d2d8da305` | PASS |
| GitHub default branch | Connected GitHub comparison of expected SHA to `main`: `identical`, ahead 0, behind 0 | PASS |
| Reviewed series | `30e6433c` and `d3991ec3` are ancestors of `eff5ff26`; all three commits are present in GitHub | PASS |
| GitHub commit checks | Railway `reasonable-integrity - rora`: success; Vercel `rora`: success | PASS |
| Railway health | `status=ok`, full `deployedSha=eff5ff2699d8b3672152c5fb12f1a90d2d8da305` | PASS |
| Vercel deployment | Commit-bound `Vercel – rora` status success; deployment ID `EQmv2QuoR3BexVoghdTP9MVJg2jo` | PASS |
| Vercel public alias | `https://rorasocial.com/` returned HTTP 200 from Vercel | PASS |
| Live frontend asset | `assets/index-Cnl1BTd_.js` | RECORDED |

The private GitHub repository could not be verified anonymously, and the local SSH key was unavailable. The connected GitHub app supplied the authoritative branch comparison and commit status metadata. The local frontend build was not used as proof of Vercel identity.

First public health observation was at approximately 2026-07-21 09:39 PDT. The final health recheck completed at approximately 09:57 PDT.

## 4. Migration identity and live catalog posture

Migration path:

`backend-logic/scripts/sql/2026-07-18_channel_hub_security_authority_closure.sql`

Observed SHA-256:

`e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271`

This exactly matches the approved checksum. The migration was not altered, applied, or reapplied during this certification.

### Protected table matrix

| Table | RLS | Policies | PUBLIC / anon / authenticated | Exact `service_role` privileges |
|---|---|---:|---|---|
| `verse_resources` | enabled + forced | 0 | none | `SELECT, INSERT, UPDATE` |
| `verse_resource_links` | enabled + forced | 0 | none | `SELECT, INSERT, DELETE` |
| `verse_moderation_reports` | enabled + forced | 0 | none | `SELECT, INSERT, UPDATE, DELETE` |
| `verse_moderation_actions` | enabled + forced | 0 | none | `SELECT, INSERT` |
| `verse_audit_events` | enabled + forced | 0 | none | `SELECT, INSERT` |

Additional catalog proof:

- `service_role` has `BYPASSRLS`; `anon` and `authenticated` do not.
- The three protected serial sequences grant no `PUBLIC`, `anon`, or `authenticated` usage; `service_role` has `USAGE` and not `SELECT`.
- `public.enforce_verse_resource_link_authority()` exists, is `SECURITY INVOKER`, pins `search_path=pg_catalog, public`, and grants direct execute to none of `PUBLIC`, `anon`, `authenticated`, or `service_role`.
- `verse_resource_links_authority_guard` exists and is enabled for `BEFORE INSERT OR UPDATE`.
- `verse_resource_links_channel_placement_uidx` exists, is unique and valid, and has the expected `scope_type = 'channel'` predicate.
- The applying database role was `postgres`; its global/public default ACL inventory contains no implicit table/function/sequence privilege for `PUBLIC`, `anon`, `authenticated`, or `service_role`.
- Resource/channel/Verse mismatches: 0.
- Duplicate channel placements: 0.
- Room/channel/Verse mismatches: 0.

### Config Core sentinel

`verse_configs`, `verse_config_revisions`, `verse_events`, and `event_consumer_cursors` remain RLS enabled and forced with zero policies. Each retains only the expected `service_role` `SELECT`, `REFERENCES`, and `TRIGGER` table grants among the inspected API roles. No Config Core drift was observed.

### Aggregate and digest snapshots

| Table | 16:51 PDT count | 16:51 digest | 16:57 PDT count | 16:57 digest |
|---|---:|---|---:|---|
| `verse_resources` | 10 | `f58417a496a1e420a1af2702f3b94ec7` | 10 | `f58417a496a1e420a1af2702f3b94ec7` |
| `verse_resource_links` | 10 | `20614b686ba01b7a6e90328225c47978` | 10 | `20614b686ba01b7a6e90328225c47978` |
| `verse_moderation_reports` | 0 | `d41d8cd98f00b204e9800998ecf8427e` | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| `verse_moderation_actions` | 0 | `d41d8cd98f00b204e9800998ecf8427e` | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| `verse_audit_events` | 47 | `37b034d24079efc7a912590451136c8f` | 47 | `37b034d24079efc7a912590451136c8f` |

The preproduction recon recorded the same comparable aggregate counts: 10 Resources, 10 Resource links, 0 moderation reports, 0 moderation actions, and 47 audit events. It did not record pre-migration deterministic digests, so no before/after migration digest equality is claimed. Current-run beginning/end digests are identical.

## 5. PostgREST denial matrix

Each request used only `select=id&limit=0`; response bodies, keys, and authorization headers were not printed or recorded.

| Table | anon status | anon result | authenticated status | authenticated result |
|---|---:|---|---:|---|
| `verse_resources` | 401 | denied | not run | authorized JWT unavailable |
| `verse_resource_links` | 401 | denied | not run | authorized JWT unavailable |
| `verse_moderation_reports` | 401 | denied | not run | authorized JWT unavailable |
| `verse_moderation_actions` | 401 | denied | not run | authorized JWT unavailable |
| `verse_audit_events` | 401 | denied | not run | authorized JWT unavailable |

The anon half is PASS. The authenticated half is INCOMPLETE, not failed. The brief forbids inventing a JWT.

## 6. Synthetic fixture inventory

No synthetic production fixture was created.

| Fixture class | Created | Identifier |
|---|---|---|
| Owner A / Owner B identities | no | none |
| Member A / Member B identities | no | none |
| Moderator identity | no | none |
| Verse A / Verse B | no | none |
| Rooms/channels/messages/presence | no | none |
| Read marker/pin | no | none |
| Resource/link | no | none |
| Moderation/audit/access request | no | none |

This is an intentional stop, not a weakened fixture model.

## 7. Chat same-instance positives

**INCOMPLETE — NOT RUN LIVE.** Owner read/write, member-open behavior, moderator-open behavior, owner announcements, private-room membership, sender-subaccount binding, room-only/channel separation, reply, message read/send, presence, active presence, summary/latest/unread, and retry behavior require authenticated owner/member/moderator sessions.

The corresponding current-HEAD local proofs passed in sections 7–9 of the binding matrix and are recorded in section 13 below. They do not substitute for live application evidence.

## 8. Cross-Verse and membership/policy negatives

**INCOMPLETE — NOT RUN LIVE.** No existing production Verse or historical recon coordinate was used. Consequently there is no live claim for Verse A/B room, channel, message/reply, sender-subaccount, presence, summary/latest, inactive-member, nonmember, private-outsider, missing/unknown-role, policy, mismatched hierarchy, or malformed-coordinate cases.

The pure and handler suites proved these failure shapes locally with typed, content-minimizing denials. Live proof awaits isolated synthetic Verses.

## 9. Read-marker and pin proof

**INCOMPLETE — NOT RUN LIVE.** No production read marker or pin was created, updated, or deleted. Live idempotency, foreign-marker absence, foreign/member pin deletion denial, exactly-one authorized deletion audit, and safe repeated deletion remain to be certified using new synthetic IDs only.

Local authority and PostgreSQL proofs passed the read-marker and pin scoping contracts.

## 10. Resource and protected-table application proof

Protected-table database posture is PASS as described in sections 4 and 5.

**Application lifecycle proof is INCOMPLETE — NOT RUN LIVE.** No production Resource, placement, moderation report/action, or audit event was created. Same-Verse placement, repeat-placement idempotency, foreign/unknown/archived/malformed placement denials, signed/private access, lifecycle cleanup, and bounded moderation/audit behavior await the authorized synthetic sessions.

Local Resource contract and PostgreSQL tests passed, including trigger-enforced cross-Verse denial and required service-role positives.

## 11. Profile/subaccount proof

**INCOMPLETE — NOT RUN LIVE.** No production profile or subaccount was read or updated. Canonical `channel_hub` identity over shared template `aesthetic_club`, self/other/narrow projection, optional-field omission, foreign combination denial, scoped self-update, and unknown-recipe fail-closed behavior await isolated synthetic accounts and Verses.

The local account/authority handler group passed these contracts without using production data.

## 12. Access-request 409 proof

**INCOMPLETE — NOT RUN LIVE.** No production access request was created or transitioned. The required `409 ACCESS_APPROVAL_UNSUPPORTED`, unchanged status, no grant, no membership widening, and no false approval audit remain to be demonstrated against a new synthetic request.

The current-HEAD local handler proofs passed the unsupported-approval contract.

## 13. Local regression ledger

Commands were run from the repository root on local HEAD `eff5ff2699d8b3672152c5fb12f1a90d2d8da305`.

| Exact command | Result |
|---|---|
| `node backend-logic/tests/channelHubSecurityAuthorityContract.mjs` | PASS, 14/14 |
| `./backend-logic/node_modules/.bin/vitest run backend-logic/tests/channelHubAccountRoutes.test.mjs backend-logic/tests/channelHubAuthorityHandlers.test.mjs backend-logic/tests/channelHubMemberModeration.test.mjs` | PASS, 3 files and 75/75 tests |
| `node backend-logic/tests/verseResourcesContract.mjs` | PASS, 125/125 |
| `node backend-logic/tests/channelHubSecurityAuthorityPgProof.mjs` | PASS, 5/5 phases, 47 direct role-operation denials, 0 failures |
| `npm --prefix backend-logic run check:syntax` | PASS |
| `npm --prefix rora-frontend run build` | PASS, 2,105 modules transformed |
| `node backend-logic/scripts/checkCookieSessionEvidence.mjs` | PASS, 21 evidence files scanned; no cookie/session/token credential values found |

The PostgreSQL proof used disposable PostgreSQL 18.4, covered upgrade and clean-install lanes, verified repeat idempotency and zero data change, and shut down its temporary server. The frontend build retained the two known CSS comment-syntax warnings and existing chunk-size warnings. They did not fail the build and are not Gate K security failures.

The local build emitted `assets/index-D8CRQBhx.js`; this was not treated as Vercel identity evidence.

## 14. Monitoring and health

Both initial and final public health checks returned:

- `status=ok`;
- Supabase, session store, and Redis healthy;
- full deployed SHA equal to the expected release;
- routes, ID-first handling, authority-aware writers, canonical provider, realtime invalidation, event poller, and drift job enabled;
- Phase 3 maintenance off;
- canonical builder config frozen by the database;
- legacy runtime lane available;
- poller healthy and not halted;
- drift healthy, not halted, with 16 scanned and 0 alerts on the final check.

Final worker state included poller 99/99 successful runs and drift 3/3 successful runs. No database permission, constraint, catalog, health, or build failure was observed. Railway log-rate and provider dashboard metrics were not available through the configured read-only surfaces, so no independent 4xx/5xx-rate claim is made.

## 15. Cleanup evidence

No production fixture was created; therefore no production cleanup action was necessary or authorized.

- Active synthetic Verses remaining from this run: 0.
- Synthetic rooms/channels/messages/read markers/pins/Resources/access requests/moderation/audit fixtures remaining from this run: 0.
- Existing immutable audit evidence touched: none.
- Final health: green.
- Final protected-table catalog posture: unchanged and green.
- Final aggregate counts/digests: identical to the first current-run snapshot.

## 16. Existing-data/non-private-data statement

No existing production row was inserted, updated, deleted, archived, or otherwise targeted. Database work ran inside explicit read-only transactions and returned catalog metadata, counts, deterministic digests, and mismatch counts only.

No private row body, message, profile, invite token, Resource URL, password, access token, cookie, service key, JWT, or authorization header was read into or recorded in this report. PostgREST response bodies were discarded. Public health, public frontend HTML, and deployment metadata contained no user content.

The equal beginning/end counts and digests provide concrete evidence that this run did not change the five protected tables. Because the owner did not preserve pre-migration digests, this report does not overstate that evidence as a historical before/after migration comparison.

## 17. Findings and residual risks

### Fixed/certified in current live evidence

- Expected GitHub main, Railway SHA, Vercel commit status, and public frontend deployment are live.
- Migration checksum matches.
- The five protected tables have the approved RLS, policy, grant, sequence, function, trigger, index, applying-role default-ACL, and service-role posture.
- Config Core sentinels remain at the expected posture.
- All five anon zero-row PostgREST requests deny.
- Current protected-table counts/digests remain stable across this run.
- Required local security, handler, Resource, PostgreSQL, syntax, and frontend proofs pass.

### Partially fixed / incomplete certification evidence

- Authenticated PostgREST denial is not yet observed.
- All identity-bound live application matrices in sections 7–12 are not yet observed.
- Synthetic lifecycle cleanup cannot be demonstrated until synthetic fixtures are authorized and created.

### Deferred/non-Gate-K items

- Access approval product semantics remain intentionally disabled; Gate K must only prove the honest 409 behavior.
- The historical exposure period still warrants a separately authorized log/incident review. This run found no evidence of compromise and makes no compromise claim.
- The aggregate confidence runner's stale migration-directory checks and the existing frontend warnings remain previously documented harness/build debt.

### Smallest exact follow-up

Provide purpose-authorized authenticated production test sessions for five distinct synthetic accounts:

1. owner A;
2. owner B;
3. ordinary member A;
4. ordinary member B; and
5. a moderator/member fixture supported by current product roles.

At least one supplied access token must be suitable for the authenticated zero-row PostgREST checks. Sessions may be supplied as secure local environment/session material, but their values must never be pasted into a report or command output. If those accounts do not already exist, the owner must explicitly authorize their bounded creation/use and deletion and provide the approved authentication/signup path; this report does not infer that authority.

After the sessions are available, resume at section 5's authenticated column, create only the two new tagged private/invite-only Verses, execute sections 7–12, clean up only those fixtures through the application lifecycle, recheck health/catalog/counts/digests, and update this report. Do not reuse an existing Verse or historical recon ID.

## 18. Exact R0 recommendation

**Do not issue the deployment-aware R0 brief yet.** Keep R0 blocked only on the bounded authenticated/synthetic evidence and cleanup item in section 17. No currently observed production security failure requires rollback or migration weakening.

If the resumed matrix passes, all synthetic fixtures are cleaned, and final health/catalog snapshots remain green, update this report to GREEN and recommend that the director issue R0. If any cross-Verse/private/nonmember access or foreign mutation succeeds, immediately classify Gate K RED and stop Channel Hub redesign rollout.

## 19. Files changed

Added by this Gate K execution:

- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-production-security-closure-live-certification.md`

No implementation, test, SQL, migration, configuration, lockfile, deployment, or environment file was changed. Pre-existing modified/untracked documentation and recon artifacts were preserved without editing.

## 20. Final gate statement

GATE K YELLOW — no proven security failure, but the bounded evidence/cleanup item in §17 must close before R0 or before user-reachable redesign rollout as specified.
