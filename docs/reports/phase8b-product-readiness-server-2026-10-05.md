# Product readiness — server, 5 October 2026

**MAIN_SERVER_STABLE / Main. Session disposition: DEPENDENCY_ONLY.** Known Main
server defects are repaired, compatible contracts are live, the reviewed C0 Main
website integration is deployed, and controlled fixtures are cleaned. This is
neither Main acceptance nor product readiness. Matching phone source and physical
acceptance remain unproved; the coordinator alone declares M and opens Verse.

The replacement brief governs this work. Original dirty `rora` and `rora-p8b-r3`
checkouts were preserved. Work used `rora-p8b-main` on
`server/phase8b-main-closure`; existing reports and raw failure evidence remain.

## Published source and actual production

Published code **`4a2f0b542090ffe3f48935fae3b676febff0ebe4`** is on main and the
server branch. Its tree `bcb79880e7a512c49d1fdbe4d749849925f6588f` exactly matches
local tested integration `0fb2829d9e48f75ec6ea218b58604f286aef9b60`. Backend code
is unchanged from the separately verified backend publication
`880f9bbfb2e0025ddf16b7f1751b8ff030f6e317`; prior docs successor was
`66690b371198ac3ed6909ab6fc5e839458e9c1b3`. The final receipt is a docs-only
successor; its full publication mapping accompanies the owner copy, avoiding a
self-referencing commit SHA inside this report.

At 21:47Z, Railway API `921fc395-bfff-4e42-8a56-9e0360863dc2` and dispatcher
`54b37d62-539d-41a0-a520-4729287e1d9b` both report SUCCESS on `4a2f0b54…`.
Live health reports that exact source, HTTP 200/ok, healthy Supabase/session
store/Redis, and successful poller/essential workers. All GitHub deployment
contexts succeeded, including Vercel app, landing and waitlist. The unchanged
embedding service remains on its earlier `1941fe5e` source; its watch trigger
skipped. This does not establish a provider inference test.

The live app serves `/assets/index-C3hH-Out.js`, 4,147,587 bytes, SHA-256
`b22bff2ed62d9a88498f24c7300d963da6c8093841931e8af939a9d8f3e94019`.
A separate normal browser for account 28 logged in, opened Main's phone-width
menu, chose Create, verified the empty composer, cancelled and logged out:
all passed, with zero content writes or DM read actions. This is live website
evidence, not a phone installation or sensory verdict.

Git SSH/HTTPS authentication remained unavailable. The existing GitHub connector
published exact trees with normal fast-forward updates. Direct Vercel API returned
403; GitHub deployment statuses and the live website independently verify its
rollout. Existing Railway BUILD_RAILWAY_TOKEN works. No credential request,
production environment change or privileged substitute was needed.

## Server changes and verification

The additive profile query `GET /rora/main/profile/:userId/posts` supplies bounded
opaque-cursor access after the composer closes. Contract r1 enforces author,
relationship, audience, block, age, lifecycle and moderation rules, exposes safe
owner review notices, withholds held/removed bodies and media, and reuses existing
author deletion. Canonical media authority is preserved. Empty filtered pages may
legitimately have an advancing cursor; callers must honor `hasMore`.

Inbox contract r2 matches the live v2 implementation: authenticated identity,
flat count response, grouping before filtering/paging, global counts/read-all,
account-bound action tokens and filter-bound cursors, explicit ack/read/dismiss
semantics, exact error shapes and safe expiry handling. Existing clients and
notification r5/protocol 2 remain compatible. After expiry, a refreshed snapshot
requires a renewed explicit user action; unchanged visible counts do not prove
that the underlying global snapshot is unchanged.

Three reproduced Main deletion defects were repaired:

- Final database DELETE failure previously removed interactions while leaving the
  post. The exact-owned-set RPC now locks and deletes interactions, post and
  trigger work atomically. Injected failure preserves the whole prior snapshot;
  retry succeeds. Existing CDN failure/durable cleanup proof remains valid.
- A delayed save previously inserted an orphan after deletion. Save now locks the
  same Main parent: deletion winning returns 404; otherwise the waiting deletion
  removes the committed save.
- Delete now cleans all seven already accepted saved-post aliases for the exact
  owned Main IDs, preserving unrelated rows and actual Verse content.

Router/current-schema PostgREST proofs pass: profile 9/9, inbox 13/13, delete 7/7,
independent save/delete concurrency 6/6. Affected Vitest cases pass 61/61 and
collector/legal Node cases 7/7. Setup mistakes (a Vitest file initially invoked
with Node, and the synthetic batch limiter exhausted between independent cases)
are retained with corrected passing runs, not presented as production failures.

Migration `TRACK_B_2026-10-05_main_content_delete.sql` was applied at
20:28:29Z. It adds two SECURITY INVOKER, service-role-only RPCs; no existing-row
rewrite, table grant or RLS change. Rehearsal proved repeated forward application,
exact rollback, failure restoration and reapplication. Live catalog and backend
runtime safe-empty calls matched. SQL SHA-256:
`233fd2d605ca4878cbe246563abc4939869a9c69912a9dd5f1d3d2d2731ebba8`;
rollback SHA-256:
`8efd81fbeaf890e57c5562600493b09d3ef4f740e027e95d8d115bcb454f6849`.
Revert API callers before dropping these RPCs. Rolling back only this shared web
integration to the prior backend source does not require a database rollback.
Encrypted recovery `rora-recovery-20261005T201819Z.cms` completed at 20:18:34Z;
164,526,665 bytes and SHA-256 were verified privately. It is same-host recovery,
not evidence of host-loss resilience.

## Reviewed shared integration

Pinned interim C0 is `32b75fb04eb02180e64c8ecc354af0eda4b9a2e6`. Its accepted inputs
account for server `6b88d0c3a341061a2e078bde50852f3663331330` via docs `38a910cf…`,
Android `a8bda4575b7af72dc44712ade4980cad3f63f7cc`, iOS text-size
`04ffe41f0274487fa8f3829746c8bdc9b32edff5`, report
`5124908aae2600d4367b008e860a20261a454e19`, and actual build-helper
`698541d335a5f715cb8fa8445f2dd7423f58ccbc`.

All 183 outside-native C0 paths have a recorded disposition: 135 exact paths and
5 adapted paths integrated; 10 native packaging paths excluded, 23 inner-Verse
paths deferred, 8 unfinished inbox paths awaiting C1, and 2 cross-phase test files
excluded. Native directories were excluded. Reviewed areas include Main menu and
composer, auth/session boundaries, protected media, messaging, profiles, Saved,
library, settings, navigation and Main Verse entry/preview dependencies.

Two narrow integration corrections are included: Escape cancelling the nested
delete confirmation now preserves the composer and focus; deletion failure copy
admits an unconfirmed outcome instead of falsely claiming nothing was deleted.
Safe exact-ID retries retain their existing behavior.

Production build passes, including Command Panel 9,526 checks and the private
plane scan (69 text assets, zero forbidden findings). Account-state 100/100,
mobile/platform 155/155 and reduced-motion source checks 5/5 pass. Thirteen
production-bundle browser cases and five explicit-origin realtime browser cases
pass. These cover composer, profile, settings, Feed, open/hidden conversation
read behavior, reconnect and fallback polling using synthetic HTTP/SSE. All 306
legal source bindings verify; only genuinely changed fingerprints were refreshed,
with no policy activation.

Raw failures and corrections remain: browser startup timeout under workstation
pressure, a local realtime setup missing its API origin, and stale assertions
about Feed background clearance and hidden-page full reloads. Corrected assertions
check text clearance and no hidden read credit followed by visibility refresh.
No physical accessibility or sound acceptance is inferred. The backend omits a
mark-read `changed` flag; C0 safely uses its conservative reread fallback. Queued
messages behind a dispatched operation remain memory-only; process-kill recovery
for every queued draft is not established.

## Live controlled evidence and restoration

A normal account-28 request session created private post 3476 (201), closed and
reopened its context, found the post through the new profile route (200), deleted
it (200), then observed repeat-delete/detail 404 and persistent profile absence.
The original script expected anonymous detail 404 but correctly received the
existing auth gate's 401. The preserved follow-up finishes the checks without
recreating the fixture. Peer-profile read, inbox v2 list/count, legacy inbox and
limit validation pass. These checks did not read DM bodies or perform inbox
read/ack/dismiss actions.

Post 3476 and its comments/likes/saves are absent. Four derived activity rows were
removed only after verifying that exact controlled post was gone. No media was
uploaded; audit records remain. Separate test sessions were logged out. The
supplied real root session was verified active/reachable (200) and preserved.
Latest binding receipt retains account 28 iOS revision 19 and account 30 Android
revision 21, confirmed protocol 2/development. Four disposable proof containers
and task-created decrypted recovery directories were removed; encrypted recovery
is retained and verified.

## Exact remaining dependencies

The final published peer check found Android head
**`b864faaa3cfde267b4ea3de7078841e66167eb89`**, but its status receipt still pins
C0 and describes C1 work in progress. Its new inbox implementation is excluded
from production: no usable receipt marks it integration-ready, and bounded review
reproduced an unsafe expiry retry. The exact published `canRetryAfterRefresh`
helper permits a fresh-token read-all when visible non-DM rows and global counts
are unchanged, even if an old hidden unread message was read elsewhere and a new
hidden unread message arrived. The fresh global action can therefore read unseen
new content. See `b864faaa-expiry-review.json` for the pinned module hash, synthetic
counterexample and actual result. This is a client defect; live backend r2 already
preserves the original token boundary. No peer-owned source was patched.

Remaining prerequisites are a usable corrected C1 receipt (inbox, durable profile
Posts using r1, history on profile return, text/reflow/motion/launcher changes),
matching final application installs, and owner-reserved W-A/W-I/W-S/W-M windows.
The live eligible second-adult viewer and normal phone create/review/refusal/delete,
session replacement, push display/sound and accessibility results require those
physical actors/windows. Account 54 needs established access/relationship; minor
78 remains minor. There is no available server-only substitute for these proofs.

Android reports A16 mc-n1 source `a8bda4575b7af72dc44712ade4980cad3f63f7cc`, installed
18:52:30Z and verified 20:12Z, APK SHA-256
`efc8d5873d1526d5d862557872bbd8222ba55bbf4c0629a185a8ccadc69618fa`.
iOS branch remains `698541d335a5f715cb8fa8445f2dd7423f58ccbc`; its new status file
is absent (404). Its carried report describes B
`6397f654d895604caede416f54693beeedb30b41`, not a current independently verified
installation. **Matching application source is not established.** Android declares
no active/reserved window; no coordinator reservation was supplied.

The bounded, sanitized read-only named-run collector is committed and validated.
Verse/API/role inventory is prepared; V execution remains unopened. Inventory
carries two stale fake-DB cleanup-RPC cases (129/131 resource harness), with
retirement 36/36 and authority parity 7/7 passing. These are deferred test-harness
debt, not claimed live failures. All independent authorized Main server work and
usable scoped C0 integration are complete. Next work is dependency consumption
and correlated physical acceptance under the same brief; no stopped-session
monitoring is promised.

Status: `docs/mobile/product-readiness/server-status.json`. Adjacent evidence
contains the compact receipt, path review, test logs, migration, rollout, root,
fixture and peer observations. Owner packet is under
`/mnt/c/Users/roras/Downloads/roraDev/2026-10-05-phase8b-main-closure-server/`.
