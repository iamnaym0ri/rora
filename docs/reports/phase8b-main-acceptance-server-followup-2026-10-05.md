# Main acceptance server follow-up — 5 October 2026

Status: implementation, isolated proof and production SQL complete; scoped code
rollout and deployed checks follow. This checkpoint is not READY_MAIN.
The owner confirmed no active or scheduled phone window and authorized an idle
window. Any later named phone window freezes deployment, schema and unrelated
session/traffic changes until its end.

## Starting state and scope

- Server S: `1941fe5ef4d6d41136f347e2a6946315b646930c`; published docs successor
  `62adecf95a53fdb87aa65c1f46442d877aab3b97`. Starting local integration
  `ad9c5d83c7e3d15bbb2475730cc33e5acba65f6a` has the same tree as that successor.
- Accepted integration/test B: `6397f654d895604caede416f54693beeedb30b41`;
  Android report head resolved to `7f93d4c03b59f39ee096b503dce94901ea28536b`.
  Published iOS report head `5351f034269d22dc72f0943eabe62b9e09f2da09` still
  describes mc2 from `046d6e5ea36e66845eda176b842b2ac8e2ae621a`; branch activity
  is not evidence of a new installed build. B-next and M remain phone-track outputs.
- Original dirty owner checkout `/home/iamnaym0ri/projects/rora` and prior
  `/home/iamnaym0ri/projects/rora-p8b-r3` are preserved. Backend work integrates in
  `rora-p8b-main`; three bounded helpers use separate worktrees. No mobile UI is
  merged to Git main. No production environment values change.
- Root access is independently verified using the owner's actual active session,
  including a fresh portal reload at 18:32:41Z. Separate ordinary authentication
  verified adult controlled account 28 at 18:37:21Z. Neither phone's session or
  installation was replaced. Private credentials/session files are excluded.

## Recovery and verification tiers

Fresh encrypted recovery point `rora-recovery-20261005T183530Z.cms` completed
18:35:44.892612Z: 164,404,727 bytes, 471 objects. Decryption verified hashes.
This is same-host recovery, not host-loss resilience. A configuration-only schema
restore contains zero person accounts, messages and storage objects. Helpers use
independent disposable clones. The generated decrypted recovery directory was
removed after successful setup; the encrypted point remains private.

Initial read-only health reports S, healthy Supabase/session store/Redis and active
protocol-2 development bindings for Android 30 and iPhone 28. The first Railway
snapshot failed because the CLI token had expired; normal `railway whoami`
refreshed existing local authentication and deployment queries succeeded. Direct
Vercel credentials still return 403; GitHub deployment statuses remain available.

## Prerequisites available to the coordinator

- Exact attachment contract: `phase8b-main-acceptance-attachment-contract-2026-10-05.md`.
  Main/Look Into allow three files, each at most 12,582,912 bytes, with the stated
  MIME and byte-validation rules. Legacy Verse routes retain their documented
  single-file persistence limitation; no type expansion is included.
- Main create/retry adds `review: {status: "in_review", reason:
  "awaiting_human_review"}` when CURRENT canonical state is pending review and
  soft-hidden/quarantined. The reason may be another existing canonical hold
  reason. Clearing the item removes the marker on replay; HTTP 201 and the
  original committed id remain. Required-state failure returns 500, not false
  publication success. See the content report for exact examples.
- Main older history returns opaque `pagination.nextBefore` as
  `<created_at>|<id>`; pass unchanged as `before`. Legacy bare timestamps retain
  their old strict-before meaning. Common B already passes cursors unchanged.
  The historical equal-time fixture improved from 4/7 to 7/7 messages. Current
  production contains no equal-time Main or Verse DM groups, so this is not a
  claim of live lost messages.
- Authenticated inbox v2 is implemented and its four additive service-role-only
  functions are applied and verified in production. Contract:
  `docs/mobile/main-inbox-v2-contract-2026-10-05.md`. Stable conversation grouping
  precedes pagination; protected identity, exact counts, explicit acknowledgment
  versus DM read, signed observed snapshots and legacy compatibility are proven.

## Defects and acceptance tiers

| Item | Isolated/source evidence | Live evidence / dependency |
|---|---|---|
| F1 author lookup | Composer/handler/PostgREST reproduce old 404 after author RPC succeeds; predefined-vs-self-Verse repair passes author and privacy negatives | New private account-28 post 3472 reproduces S's 404; retest after successor deployment |
| Main review marker | New create, early receipt retry, unique-conflict retry, current clear and failure recovery pass | Private post 3471 returned 201 without review while root read showed pending/soft-hidden; successor replay test pending |
| S8 timestamp | UTC storage confirmed from live catalog/default/session settings; scoped formatter tested in UTC/Chicago and both DST boundaries | Deployed joined-feed offset check pending |
| Attachment/cursor | Detailed messages report and independent parser/decoder/current-schema proofs | Phone picker/history acceptance remains device-owned |
| Main delete | Existing author-only route, batch and durable media cleanup proof in progress | Controlled fixture deletion/cleanup pending |
| Inbox §2A | Additive contract, authorized identities and full-result conversation grouping under implementation | Shared Android UI and same-source phone acceptance pending |
| Root moderation | Prior current-schema proof retained | Real supplied root review/decisions/audit checks running |
| Notifications/session | Existing r5 protocol 2 and controlled cohort retained | Historical correlation running; actual normal replacement and end-this-session remain named device-window dependencies |

Content evidence: `phase8b-main-acceptance-content-2026-10-05.md` and its adjacent
directory. Message evidence: `phase8b-main-acceptance-messages-2026-10-05.md` and
its adjacent directory. Tests distinguish actual route handlers, isolated
Express/PostgREST requests, live authenticated API calls and physical phones.

## Controlled fixtures and outstanding work

Only benign private blue-square media fixtures 3471 (Main) and 3472 (predefined
Aesthetic) are created by this follow-up. Exact live results are recorded in
the adjacent `live-operator.json`. No harmful material, extra privileged account,
synthetic live privileged session or broad revocation is used. Cleanup will use
the author's supported delete routes and verify durable media cleanup. The
separate account-28 test browser session will be logged out alone.

Completed before rollout: 20 integrated current-stack tests, 68 Vitest tests and
38 Node tests; inbox migration forward/rollback/atomic-failure rehearsal; live
service-role-only catalog and backend runtime RPC proof; exact legal artifact
fingerprints (activation remains false). Initial combined test invocation used
Vitest for two Node suites; corrected runner outputs both pass. The failed
invocation is retained transparently. Historical correlation and actual supplied
root moderation decisions/audit checks are complete; see companion reports and
live-operator/audit evidence. Pending: scoped S-next code deployment; deployed
author/review/timestamp/inbox checks; fixture cleanup and final ready checkpoint. Physical W-A/W-I/W-S/W-M and a suitable accessible third
adult for two-sender group acceptance remain coordinated through the owner.
No installed-device, sensory, common-source M or final release acceptance is
claimed by server fixture tests.

Rollback: application repair revert restores S behavior. Clients holding new
composite older cursors must reload the thread if reverting to S. Any inbox SQL
receives a paired rollback, configuration-only rehearsal, live catalog and backend
runtime grant proof before rollout; no migration is considered complete unapplied.

## Applied SQL checkpoint

`TRACK_B_2026-10-05_inbox_conversations.sql` is applied, not merely checked in.
The live baseline was empty and exactly matched the recovery-clone rehearsal.
Four additive functions match rehearsed definitions and owners, deny anon and
authenticated direct execution, and allow service_role. Backend runtime reads
return the expected empty results for a nonexistent principal. Existing tables,
RLS, table grants, rows, auth and legal activation are unchanged. Revert new API
and unread-count callers before applying the paired function-only rollback.
Receipts: `inbox-migration-rehearsal.json`, `inbox-migration-preflight.json` and
`inbox-migration-live.json` in the adjacent evidence directory.
