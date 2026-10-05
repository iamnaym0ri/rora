# Product readiness — server, 5 October 2026

Living report. **Backend stable; shared application review active / Main.** Not M or product ready.
The replacement `rora/docs/parking.md` governs this continuation. Original dirty
owner checkouts remain preserved. This assigned worktree was clean at startup.

Current deployed source is `880f9bbfb2e0025ddf16b7f1751b8ff030f6e317`, independently
confirmed through live health. API `471c481a-a0a4-4cb2-8e94-cfabf8d6f240` and
dispatcher `1f35afe1-9ddf-40dc-b1aa-a7e98fe98623` are successful. All GitHub
deployment contexts, including Vercel, are successful.
The unchanged embedding service retains its previous source. Health is not a
provider inference or phone acceptance test.

Published docs successor `38a910cf85739dd9a7cbfd81f47aa73e2f0c43fb` has tree
`ddab02935de4bf8b88e25a8287d8eb073b8e3985`, identical to preserved local starting
commit `08d817cad81743ee3930e14dfecb474a9af4319c`. Git SSH/HTTPS transport currently
has no working authentication; the existing GitHub connector reads/publishes Git
objects and refs. No access was requested again.

Work in progress:

- Persistent Main posts: smallest additive authorized profile query and exact
  contract; shared UI remains Android-owned. Keep Verse-library profile and Feed.
- Deletion: reproduced a separate database partial-failure defect on the isolated
  current schema. Failing the final post DELETE leaves the post but removes its
  saves, likes and comments. Transactional RPC repair and scoped migration proof
  are underway. Prior CDN failure/durable cleanup proof remains valid.
- Inbox: current implementation validated against the contract; document exact
  counts/error/snapshot behavior and prevent unsafe automatic expiry retries.
- Named-window read-only correlation tooling and current Verse/API inventory.

Peer inputs were read from published Android head
`7e7765cd3da3052877e6f2009e409ad25ebb4356` and iOS head
`698541d335a5f715cb8fa8445f2dd7423f58ccbc`. The latter is the actual build-helper
commit, descended from report `5124908aae2600d4367b008e860a20261a454e19`, native
text-size change `04ffe41f0274487fa8f3829746c8bdc9b32edff5` and B merge. The helper
commit is not `5124908a`. No product-readiness peer status receipt was yet present.
Phone reports describe A16 `a8bda4575b7af72dc44712ade4980cad3f63f7cc` and iPhone
B `6397f654d895604caede416f54693beeedb30b41`; matching source is **not established**.

Prior real-root evidence and cleanup of fixtures 3471/3472 are retained. New
verification uses configuration-only synthetic data. W-A/W-I/W-S/W-M require
named device windows and actual phone/second-viewer evidence. No phone verdict,
sound, rendering, installed source or reserved window is inferred from traffic.

The live status is `docs/mobile/product-readiness/server-status.json`. This report
will be updated in place as fixes, contracts, deployments and dependencies settle.

## Server implementation checkpoint (20:31Z)

Published usable profile/inbox source is `5fa47d3d427edc64cca9d139e939e526af3678c6`,
status receipt `cfd763cf2f10e1a8e953764b97ea23f895158ae3`. Runtime rollout follows
this checkpoint; do not infer it from that publication. Profile stack9/9 passes,
inbox stack13/13 passes. Inbox r2 clarifies current executable fields, global
count/read-all scope, errors and safe expiry handling; it changes no runtime API.

Three reproduced deletion defects are now repaired in the integrated source:

1. A failed final post delete previously lost dependent interactions. The new
   exact-set RPC locks owned Main rows and deletes interactions/post/trigger work
   atomically. Injected database failure now leaves the whole snapshot intact.
2. A delayed save could pass source authorization then insert after deletion,
   returning success with an orphan snapshot. Main save now locks the same parent
   inside its RPC; deletion winning returns404, while a committed save is removed
   by the waiting delete.
3. Seven existing accepted saved-post aliases could address a Main row, but delete
   cleaned only two. Cleanup now covers all seven for the exact locked Main IDs;
   unrelated and actual Verse rows remain preserved.

Current integrated proofs: deletion7/7, concurrency/save6/6, profile9/9; neighboring
Vitest61/61; collector/legal Node7/7. A preliminary Node invocation of a Vitest
file failed at setup; using the repository's Vitest runner passed. The new failure
case initially exhausted the five-request batch limiter; its test now resets only
that synthetic account's limiter between independent cases, retaining real route
rate limiting. Neither harness mistake is reported as a production failure.

`TRACK_B_2026-10-05_main_content_delete.sql` is applied, not pending. Its two
SECURITY INVOKER functions grant execution only to service_role. Rehearsal proved
forward twice, exact rollback, transaction failure restoration and reapply; live
catalog and runtime safe-empty calls match. No existing rows, table grants or RLS
were changed by migration. Recovery `rora-recovery-20261005T201819Z.cms` completed
20:18:34Z, downloaded encrypted and verified privately. It is same-host recovery.
Rollback requires reverting new API callers before removing only these functions.

The named-run read-only collector is committed and validated with bounded retained
DB, HTTP/runtime and supplied diagnostic NSE evidence. The Verse inventory is
prepared without opening V. Its prior resource contract harness reports129/131:
two stale fake-DB cleanup RPC cases are explicitly recorded, not claimed as live
resource failures. Retirement contracts36/36 and authority parity7/7 pass.

Android now publishes C0 `32b75fb04eb02180e64c8ecc354af0eda4b9a2e6` as interim
for iPhone testing, with C1 pending. Its receipt declares no active/reserved window.
The C0 shared-source review is in progress. Android's A-2 receipt still proposes
`/content/list?authorUserId=`; that legacy route lacks the new profile privacy,
owner review notices and bounded filtered paging. The exact new profile contract
and usable source are published for integration; no peer work order was sent.

## Verified rollout (20:36Z)

`880f9bbfb2e0025ddf16b7f1751b8ff030f6e317` is deployed and healthy. Its exact tree
`92c116844b7a2db46d6456ee0ee9925ae0ff1774` equals tested local integration
`67da3cb0ec85eda948cc03675c1ca72823f0d2c0`. Source publication and runtime evidence
are separate and now both verified. The profile r1 and inbox r2 contracts above
are usable against this server. Production push remains r5/protocol2/cohort28,30.

A separate normal controlled browser created private Main post3476(201), closed
and reopened its request context, retrieved it through the profile route(200),
and deleted it through the existing author endpoint(200). Repeat deletion and
an authenticated later detail are404; the profile no longer contains it. The
first runner expected anonymous detail404 but correctly received the existing
requireAuth401; this harness error remains in `live-main.json`. The follow-up
corrects that expectation, completes the remaining checks and does not repeat
the fixture. Live peer-profile GET, v2 list/count, old inbox and limit validation
passed. No inbox action or DM read was performed.

Fixture3476 and its comments/likes/saves are absent. Four derived activity rows
were removed only after checking that exact controlled post was gone. No media
was uploaded; audit records are preserved. Both separate browser sessions were
logged out. Real supplied root remains active and reachable. Phone bindings remain
account30/revision21 and account28/revision19, confirmed protocol2/development.
The same-source physical UI and live eligible second-viewer journey are not
claimed from these server checks.

Direct Vercel credentials still return403; supported GitHub deployment statuses
verify the rollout. Railway's old local access token now refuses, but existing
BUILD_RAILWAY_TOKEN works and the read-only tools support it. No new credential,
production variable, native setting or privileged substitute was created.

## Shared application integration checkpoint

All183 outside-native C0 paths have a disposition in `c0-path-disposition.json`:
135 exact C0 paths integrated,5 with recorded corrections,10 phone-packaging
paths excluded,23 inner-Verse paths deferred until V,8 unfinished inbox paths
await C1,2 cross-phase assertion files excluded. Native directories are not
part of this website rollout. Main entry/hub/profile library remain in scope.

The assembled production build passes (Command Panel9526 and private-plane69
assets/zero forbidden findings), as do account-state100/100, mobile/platform155/155,
and reduced-motion source contracts5/5. Thirteen production-bundle browser cases
pass after the preserved setup/harness corrections; five explicit-origin realtime
browser cases pass. These use synthetic HTTP/SSE, not physical phones.

A newly reproduced C0 desktop Escape bug is repaired: cancelling the nested
delete confirmation no longer also closes the composer. Failure copy now admits
an unknown deletion outcome; exact-id retry is unchanged. The source deviations
and failing/passing evidence are committed for the common application owner.

The live backend omits a `changed` flag from mark-read; C0 safely rereads on that
legacy response. No speculative backend echo-suppression optimization was added.
Messages queued behind a dispatched operation are still memory-only; this work
does not claim process-kill recovery for every queued draft. C1 and physical
acceptance dependencies remain, and source parity has not been established.

This checkpoint verifies code for scoped publication. It does not yet claim that
the newly assembled shared website is deployed; the live receipt follows rollout.
