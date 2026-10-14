# Run16 — independent IR-FB2-S01 backend successor recheck

**PASS — scoped backend disposition for exact S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`. IR-FB2-S01 is fixed on this source.** This supersedes the S01 rejection only for S3; historical S2 remains rejected. Android's independent client finding IR-FB2-C01 remains open on C1ac20913. No combined-client, rollout or installation clearance is issued here.

## Exact source

| Item | Verified identity |
| --- | --- |
| S3 source | `d075861bf4a0d3281db2665fad7e68f73e6e1e84` |
| Backend tree | `9c70636bf7c0d085f64228a4f7fd88644d1546a1` |
| Root tree | `3f40aeabcbdc7a4b7817642884d6ab732549f6e0` |
| Server report/rollout publication read | `c2ffff8bd8221ce95fdc37ff3132f82939c28c4d` |
| Prior S2 reviewed source | `802668777139f01d7ff459203352587c58a93d35` |
| Prior independent reviews | `ffb722581d16a81790149777f1288cf597d3ba82` (backend), `273eb62d3e6c6b76edad668d0063c35de0b7ec41` (client/integration) |

Materialized the complete13,467-file checkout and verified original commit bytes, root/backend hashes and clean tracked state. Relative to S2 there are22 changed paths: one production service, one added regression test and documentation. The implementation commit's parent is fc70a1c1345abd57811de93d5cc2d4da4ad4768b; its later report publication is not the reviewed runtime source. Frontend, shared/legal, native projects, dependencies, SQL/RPC and deployment guards remain exact S2. No iMac product edit.

## Correction and focused proof

At `backend-logic/roraArch/services/feedInteractionService.js:365`, the existing guarded `moderateComment` invocation now precedes `projectVerseComments`. The `operationReplayed` guard and `.catch` logger remain. Authority, validation, parent visibility, commit and root counter logic remain before the hook. Persona failure still yields an error response with no Main identity fallback; response/receipt contracts and notification emitter position remain unchanged.

| Independent execution | Result |
| --- | --- |
| Server-supplied new regression: persona/Verse/membership/block query failure × root/reply, exact S3 |8/8PASS |
| Same byte-identical supplied regression, exact old S2 |8/8EXPECTED FAIL: zero moderation invocations |
| Original iMac S01 assertion, exact S3 |1PASS;18 unrelated checks in that file unselected/carried |
| Existing affected comment authority/parent/native-route/replay boundary checks, exact S3 |14/14PASS |
| Additional iMac failure/replay extensions, exact S3 |14/14PASS |
| Total positive checks this run |**37PASS**, with no failures on S3 |

The14 new assertions cover two consecutive projection failures followed by two successful replays for all four identity-query classes and both roots/replies. They prove moderation invocation after insert and before identity queries, Verse origin/identity, one insert, one root count increment (zero for replies), one moderation call, canonical replay and no Main-profile fallback. Separate delayed-hook and rejected-hook cases preserve single invocation and error logging. Precommit access/missing-parent denials cause no insert, counter or moderation call.

The original fixture equals the server-published copy byte-for-byte; the S2 negative uses the identical S3 regression, without changing the desired assertion. A local setup attempt failed a trailing-newline copy check before preparing extra fixtures; its no-test log is retained, then exact bytes restored. This was a harness setup issue, not a product failure. No passing test was rerun. Syntax and tracked diff checks pass.

## Limits and carried evidence

The service and persona projector execute for real with mocked database/RPC/receipt/authority/hook boundaries. This closes the specific skipped-invocation regression. The existing hook remains fire-and-forget; it does not prove durable moderation completion, process-failure recovery or close preexisting counter-failure windows. `moderationHooks.moderateComment` was inspected: its existing internal catch/logger remains unchanged. No migration, queue redesign or notification retry was introduced or recommended as a condition of this scoped fix.

Carry the unaffected Run14 backend persona/read/edit/recovery/native-avatar/media-boundary and unchanged SQL/RPC evidence, plus Run15 exact-C initial/recovered/reconciled acknowledgment integration. The server's total68 author checks are not relabelled as68 newly independent passes: this run independently executes23 supplied/prior checks and14 additional iMac checks. Unchanged recipe avatar/descriptor, general projection, operation matcher, website normalizer and accepted disposable PostgreSQL cases were not restarted.

Current viewer-authorized media-byte delivery remains unverified. W/R9 generic media/profile routing gap IR-FB2-S02 remains on those deployed clients. Verse-native notifications, Overview aggregation, pagination and broader accessibility/store obligations retain prior dispositions. Notification emitter routing/position is unchanged; no generic Main inbox substitution is approved by this review. Preserve the separately deployed W/Aesthetic lineage and the protected Photo312, Video323/event1928/closed recovery evidence.

## Handoff and current state

Server may consume this matching **backend review PASS** while Android completes C01. Review the exact forthcoming client successor and affected integration; retain unaffected passing evidence. No reviewed combined R exists for this new pair yet. Prepared historical C+S3 tree is not an installation instruction.

The read rollout/authorization receipts record a conditional owner grant for exact S2 and a revised S3 proposal. This run performs no production prerequisite or deployment action and requests no approval. Coordinator/operator owns reconciliation of the exact source authority and successful rollout receipt at that later boundary; source review does not establish either. No API/production environment/schema change or phone action.

Installed phones remain R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`, iPhone account28 untouched. API S remains `ad5159af8b7157ff8a38319a364ca6b833403191`; website W remains `deddcfb937bbd2327cf7d319259a76a187b6f057`. Historical account/draft/pending receipts remain historical, not fresh replacement inspection. No live sends, calls, social fixtures or owner testing. Test processes completed; no browser/server started; source fixtures/logs retained and prior untracked artifacts preserved.

Detailed commands, all positive/negative logs and verification JSON are in the adjacent evidence folder; coordinator handoff is included. This run's owner copy is under roraDev/rora-main refinement.
