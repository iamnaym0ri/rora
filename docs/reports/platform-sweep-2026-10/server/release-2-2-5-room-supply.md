# Release 2.2.5 — W26 room command supply and CI exception

PLATFORM-SWEEP r3, server-address-review `server-mw1qjclb-rjis4.a3`.
Turn base: `e26c7882ece38ed3053c9ed4651089c4c0982f7b`.
Previously reviewed package: `1411632c32059fc8865cc54895d19303249fed7a`.
Android request #1980: `ac2383af290fbfb7759c2a7248b657ed0276defc`.

## Change and evidence

The command supply fixture now includes an explicit `canCreateRooms` projection
under `rawPayload.verse.capabilities`. Its positive lane is allowed; the
`roomPermission` selector also models denied and missing projections. Invalid
fixture selectors throw. The existing owner gate remains separate: an allowed
capability does not enable a non-owner command. This is fixture data, not runtime
permission logic. Prior `canShare` fixture changes carry intact.

The only test-framework change is `commandPanelFreeze/contexts.mjs`.
All existing supply assertions, ownership checks, 3,024 matrix cases and frozen
baselines are unchanged. No runtime, client, native, migration, dependency,
workflow, release guard or legal-binding change. The original two request file
hashes match1411632c; the new change is additive to b1e666f7's share fixture.

The exact Android modules are loaded virtually from Git, including the new room
capability module. The loader resolves that new virtual path without writing
client files or rewriting the module. Actual peer checks:

- Existing operations contract: 18/18.
- Share permission: 120 cases across six layouts and four actors.
- Room permission: 69 cases across three Hub layouts, active/drifted owners,
  moderators and members; true/false/missing/string/null; conflicting projections
  where false wins; predefined Aesthetic refused using the real server policy.
- Negative control: the exact e26c7882 context fails the original Hub supply
  assertion (`rooms` references missing `owner:create-room`).
- Full peer freeze: **9,811/9,813**, with exactly two Android W26 handler-hash
  changes described below. This is not reported as a passing full peer build.

Fresh local verification: whole Vitest4,609/4,609 in294 files, disposable
migration31–37 assertions110/110, existing ciGate11/11. No live migration applied.
Environment-file reads are prevented by the prior test-process guard; only
fixture credentials and isolated IO are used.

## Exact hosted CI and approved exception

The owner restored the Actions budget and reran b1e666f7. Fresh API reads show
nine required jobs green and Frontend Lint And Build red, plus the configured
schema skip. Its downloaded job log confirms exactly one freeze assertion:
`9812/9813`, `sheets.commandPanel.http` lacks these already-folded baseline entries
because the server branch still has the older shared client:

- GET `/verses/:x/content-policy`
- GET `/verses/showcase/public/:x/wall`

Parsing the before/after JSON proves all other HTTP fields equal. This is the
coordinator-approved server-only fold exception; it does not change ciGate or
permit a red job on the combined release. R225-CI-1's account-level stop is
resolved; raw `evaluateCi` still refuses the one red job, as designed.

The new source is pushed once without `[skip ci]`, then required jobs and the
failed frontend log are read on that exact source. Final source/result are in
the handoff and a docs-only `[skip ci]` receipt checkpoint. No rerun is triggered.
Only this exact approved freeze mismatch may remain red.

## Final source and hosted receipt

Source: `83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306`, pushed on
`server/platform-sweep-22-r`. Final read: `2026-11-04T08:13:09.435Z`.
All three push runs completed on attempt 1; this turn triggered no rerun.

| Workflow | Run | Result |
| --- | --- | --- |
| Rora Backend Suites | [41796832658](https://github.com/iamnaym0ri/rora/actions/runs/41796832658) | All four required jobs passed |
| Secret Scan | [41796832635](https://github.com/iamnaym0ri/rora/actions/runs/41796832635) | Both required jobs passed |
| Rora Baseline Checks | [41796832536](https://github.com/iamnaym0ri/rora/actions/runs/41796832536) | Three required jobs passed; frontend has only the approved fold exception; configured schema skip |

Nine required jobs passed. Frontend job126462806006 is the sole required failure,
with the exact 9,812/9,813 two-GET mismatch verified above. No additional failure
is accepted. The unchanged raw release gate returns false for that workflow and
job; `ci-disposition.json` records the coordinator exception separately. This is
source review readiness, not release readiness. The combined release must pass
every required job.

`source-integrity.json` confirms the cumulative product/test delta from1411632c
is only the command context fixture and all28 carried migration artifacts retain
their hashes. Following receipt/context commits are docs-only with `[skip ci]`;
independent review and hosted CI remain bound to source83dcb9dc.

## Final client fold limit

The exact ac2383af client intentionally adds permission checks to both room-create
navigation intents. The unchanged full peer freeze reports only these two hashes:
`channel_hub / owner:create-room.handlerBodyHash` and
`OPEN_CHATROOM_CREATE_SHEET|OPEN_ROOM_CREATE_SHEET.bodyHash`, both
`3f10b2590b1914b6` → `7d353fa49e5130b6`.

The final client incorporation needs a mechanical refresh of those two hashes
from reviewed client bytes and a fully green combined freeze. They are NOT an
additional server-only hosted exception. Updating them before incorporating the
client would introduce extra red checks on this server-only head, so no baseline
is changed here. See `peer-freeze.txt` and `peer-freeze-disposition.json`.
Android's cumulative bindings still say `boundFilesFinal=false`; no intermediate
binding fold is made. This is an agent-resolvable final-fold item, not an owner
permission request or a runtime defect.

## Register and carried package

PS-FUNC-API-084 gains room fixture evidence; PS-SEC-CI-102 gains CI evidence.
Statuses remain fixed-unverified; PS-3.01/3.11 remain in_progress. All accepted
facets from iMac1969 carry. Review only actual changes since1411632c and CI.
The complete package/findings, R2.2.4 base77f4db66, migrations31–37 hashes,
rollbacks and grant order, www hosting and deferred P3s stay indexed in
`release-2-2-5-server-source.md` and its immutable evidence manifests.

Final client/bindings, combined release CI, grant/catalog/D-066, www200JSON,
C-PRIV/provider/portal live checks, phone parity, legal/store/seal remain separate.
No release or activation grant is implied; E2EE remains OFF.
MAIN UI TOUCHED: none. SWEEP-SOCIAL delta:0. Skills used:none applicable.
No production/env/phone/account/email/build/install/deploy action. Protected
media, closed recovery, three deployment guards and activation false preserved.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-room-supply.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-room-supply/
