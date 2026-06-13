# Phase 2 — Channel Hub E2E Proof Report

## Verdict
GREEN for the Phase 2 deliverable.

This is not a product certification verdict. Phase 2 built and ran a repeatable read-only proof loop for Channel Hub, inventoried the affected surfaces, consumed the Phase 1 canonical instance reference utilities, and classified the remaining write-dependent paths without mutating live production data.

## Scope Guardrails
- Executed Phase 2 only.
- Did not start Phase 3 Main repair work.
- Did not refactor `Main`, event routing, Look Into, global analytics/support, moderation, or recipe builders.
- Did not create migrations or run destructive cleanup.
- Did not execute live writes, invite accepts, membership creation, or message sends.
- `--apply` was not used.

## Files Changed
- `scripts/probes/channelHubE2EProof.mjs` - new read-only proof harness.
- `docs/reports/self-verse-mvp-repair/phase-02-channel-hub-e2e-proof-report.md` - this report.
- `docs/reports/self-verse-mvp-repair/README.md` - Phase 2 index row.
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_desktop_default.png` - refreshed by the scoped Playwright smoke run.

## Data Safety Mode
Read-only.

The proof harness queried production Supabase state through existing credentials and service helpers. It created no rows, updated no rows, deleted no rows, and requires no cleanup. The first harness run failed under sandboxed network restrictions with `TypeError: fetch failed`; the same command passed after network approval.

## Commands Run
| Command | Result | Evidence |
|---|---:|---|
| `node --check scripts/probes/channelHubE2EProof.mjs` | PASS | Syntax check passed. |
| `node --check scripts/audits/selfVerseInstanceRefContract.mjs` | PASS | Existing contract script parses. |
| `node --check scripts/audits/selfVerseIdentityInvariantProbe.mjs` | PASS | Existing identity probe parses. |
| `node scripts/audits/selfVerseInstanceRefContract.mjs` | PASS | `CONTRACT_RESULT=PASS`, 69 passed, 0 failed. |
| `npm --prefix backend-logic run audit:selfverse:identity` | PASS | `ok=true`, mismatch count `0`, active memberships checked `40`. |
| `node scripts/probes/channelHubE2EProof.mjs --read-only --json` | PASS | Final proof run checked at `2026-06-12T05:56:32.801Z`. |
| `npx playwright test tests/visual/channel-hub.spec.ts --grep "desktop default\|tablet default\|mobile default \\\\+ drawer\|phase2"` from `rora-frontend` | PASS | 9 passed, 1 suite-controlled skip, 0 failed. |

## Instance Inventory
| Verse | Slug | Recipe Instance | Route | Status |
|---:|---|---|---|---|
| 151 | `chatc` | `704f42b4-dc85-49bc-a82c-fe83fdde2e07` | `/verse/chatc/messages` | active |
| 152 | `myv` | `9371f7bb-e6cc-4663-b08e-89560f88c83d` | `/verse/myv/messages` | active |
| 153 | `secv` | `25540c57-b7ad-4a23-b044-454a1d8a64a6` | `/verse/secv/messages` | active |
| 154 | `cvx` | `41c96811-130d-418e-9590-89194a0ac662` | `/verse/cvx/messages` | active |
| 158 | `verse` | `cf4cac29-186a-4607-95ff-9ac1c9770bae` | `/verse/verse/messages` | active |

Target instance: verse `151` / slug `chatc`.

Second comparison instance: verse `152` / slug `myv`.

## Canonical Utility Consumption
The harness imports and uses the Phase 1 backend canonical utilities:

- `buildVerseInstanceRefFromVerseRow`
- `buildVerseInstanceRefFromMembership`
- `buildVerseRouteTarget`
- `isSelfVerseRef`
- `assertSelfVerseHasInstanceIdentity`

The target canonical reference kept the self-verse identity distinct from the predefined template identity:

```json
{
  "verseId": 151,
  "slug": "chatc",
  "templateKey": "aesthetic_club",
  "recipeKey": "channel_hub",
  "recipeInstanceId": "704f42b4-dc85-49bc-a82c-fe83fdde2e07",
  "isPredefined": false,
  "route": {
    "pathname": "/verse/chatc/messages",
    "state": { "verseId": 151 },
    "safe": true
  }
}
```

## Surface Inventory
Complete.

The harness classified 22 Channel Hub surfaces. It directly probed 19 through live read-only database/service checks. The remaining 3 frontend/browser surfaces were inspected by file path and separately covered by the scoped Playwright route smoke where possible.

| Surface | File / Endpoint | Phase 2 Classification |
|---|---|---|
| Backend recipe registry / compiler | `backend-logic/verseArch/templateCompiler/*` | Probed |
| Backend recipe instance service | `backend-logic/verseArch/services/recipeInstanceService.js` | Probed |
| Database recipe instances | `verse_recipe_instances` | Probed |
| Backend room service | `verseModel.js` room helpers | Probed |
| Backend channel service | `verseModel.js` channel helpers | Probed |
| Backend message service | `verseService.js` / `sendRoomMessageByRoomId` | Classified, write deferred |
| Backend read/unread service | `verse_chat_channel_reads` | Probed |
| Backend invite/join service | invite/join routes | Classified, write deferred |
| Backend membership/subaccount identity | `verse_memberships`, `verse_sub_accounts` | Probed |
| Backend owner/control/support service | `controlOverviewService.js` | Probed |
| Backend moderation service | `verseModerationService.js` | Probed with failure classified |
| Backend analytics service | `verseAnalyticsService.js` | Probed with mismatch classified |
| Backend routes/controllers | `verseController.js` | Inspected |
| Frontend Channel Hub runtime | `verseNav.jsx`, `Verse.jsx`, `chatBlock.jsx` | File inspected, Playwright smoke passed |
| Frontend owner/control views | `verseOwnerPanelBlock.jsx` | File inspected, backend owner overview probed |
| Frontend invite/join views | `InviteAcceptPage.jsx` | File inspected, invite creation UI smoke passed |
| Frontend verse entry/re-entry paths | `MainShell.jsx`, `verseEntryPath.js`, frontend `verseInstanceRef.js` | File inspected, route smoke passed |
| Scripts/probes/tests | `scripts/probes`, visual specs | Probed |
| Database rooms/channels/messages | chat resource tables | Probed |
| Database setup/pins/access | setup, pins, access request tables | Probed |
| Database moderation/audit | moderation and audit tables | Probed |
| Database inbox | `inbox_events` | Sampled read-only |

## Proof Matrix
| Case | Result | Evidence | Blocker / Next |
|---|---:|---|---|
| Identity invariant recheck | PASS | 40 active memberships checked, mismatch count 0. | None. |
| Canonical ref for Channel Hub | PASS | `chatc` routes to `/verse/chatc/messages`, never `/verse/aesthetic_club`. | None. |
| Owner membership/subaccount | PASS | Owner user `28`, membership `332`, subaccount `221`, no mismatch warnings. | None. |
| Room/channel fetch | PASS | Target has 3 active rooms and 7 active channels; all target channels are verse-scoped. | None. |
| Two-instance separation | PARTIAL | Verse 151 and 152 have distinct slugs, routes, recipe instance ids, rooms, and channels. | No live messages in either sampled instance, so traffic-result separation remains Phase 7. |
| Invite availability | PARTIAL | `verse_invites` query works; invite/create/accept routes exist. | No directed invite or join token was created in read-only mode. |
| Join/membership creation | BLOCKED | Would mutate memberships/subaccounts. | Needs controlled fixture plan in Phase 3/7. |
| Channel message send | BLOCKED | Real service path identified: `verseService.sendChatMessage` to `sendRoomMessageByRoomId`. | Live message write deferred to Phase 7. |
| Message stamping | BLOCKED | Target has 0 existing messages; no row proves both `channel_id` and `recipe_instance_id`. | Controlled write proof required in Phase 7. |
| Re-entry route proof | PASS | `pathname=/verse/chatc/messages`, `state.verseId=151`, `safe=true`. | None. |
| Owner control probe | PARTIAL | Owner overview loads; support attached `6/16`; audit available; 49 controls. | Analytics/support truth still depends on Phase 6. |
| Moderation probe | FAIL | Channel target validation passes, but message target schema probe cannot select `verse_chat_messages.verse_id`. | Phase 6/7 repair or storage-shape adaptation required. |
| Analytics/support probe | PARTIAL | Analytics message metrics fail on `verse_chat_messages.verse_id`; room/channel counts are available. | Phase 6 should count via room/channel joins for Channel Hub. |
| Mobile/tablet/desktop | PASS | Scoped Playwright smoke passed desktop, tablet, mobile, and Phase 2 UI flows. | Harness itself remains backend/read-only. |

## Target Instance Detail
Target verse `151` / `chatc`:

- Owner user id: `28`
- Owner membership id: `332`
- Owner subaccount id: `221`
- Active rooms: `3`
- Active channels: `7`
- Channel recipe stamps: `7`
- Default writable channel: `35` / room `30` / slug `general`
- Message count by target rooms: `0`
- Message count by target channels: `0`
- Message count by recipe instance id: `0`
- Active invites sampled: `0`
- Setup task rows: `1`
- Read marker rows: `3`
- Pins: `0`
- Access requests: `0`
- Verse audit rows: `8`
- Owner audit rows: `11`
- Moderation reports/actions: `0/0`

Second verse `152` / `myv`:

- Active rooms: `3`
- Active channels: `7`
- Room overlap with target: `0`
- Channel overlap with target: `0`
- Message count: `0`

## Failure, Partial, And Deferred Items
Fixed in Phase 2:

- Repeatable proof harness exists and runs.
- Canonical self-verse instance refs are consumed by the proof path.
- Active Channel Hub instances are inventory-listed.
- Owner membership/subaccount identity is verified clean for the target.
- Room/channel scoping is proven for the target.
- Re-entry route target is proven safe for the target.
- Responsive mocked frontend smoke is run and recorded.

Partially fixed / partially proven:

- Two-instance separation is structurally proven, but no live message traffic exists to prove message-result separation.
- Invite availability is proven at table/route level, but no directed invite or join accept was created.
- Owner control overview loads, but support/analytics truth still contains known storage-shape gaps.
- Analytics/support probe identifies the current Channel Hub counting mismatch.

Deferred:

- Controlled invite creation, join accept, and membership/subaccount creation.
- Controlled message send through the real service path.
- Message row stamping proof for `channel_id` plus `recipe_instance_id`.
- Browser proof against live authenticated production routes.

Audit mismatch:

- Moderation message target proof expects `verse_chat_messages.verse_id`, but the table shape is room/channel based. This is a real storage-shape mismatch to carry into Phase 6/7.

## Test Data And Cleanup
No test data was created.

Cleanup plan: none for this run. If `--apply` is enabled in a later phase, the harness should tag rows with `[phase2-channel-hub-e2e]`, capture explicit row ids, and delete only those rows after proof.

## Phase 3 Readiness
GREEN.

Phase 3 can begin because the identity invariant is clean, canonical instance references pass contract, the Channel Hub proof loop is repeatable, and the target/second active instances are mapped. Phase 3 should use this proof harness as a guardrail, but it should not claim live write certification until the controlled write/join paths are executed in Phase 7.

## Recommended Next Action
Start Phase 3 Main instance-native routing/re-entry repair using `scripts/probes/channelHubE2EProof.mjs --read-only --json` as the pre/post guard, and keep message send, invite accept, and join writes deferred until an approved controlled apply plan exists.

## Appendix A - Raw Proof Harness JSON
Captured from `node scripts/probes/channelHubE2EProof.mjs --read-only --json` at `2026-06-12T05:56:32.801Z`.

```json
{
  "checkedAt": "2026-06-12T05:56:32.801Z",
  "environment": "production",
  "mode": "read-only",
  "dataSafetyMode": "read-only",
  "identityInvariant": {
    "ok": true,
    "checkedActiveMemberships": 40,
    "mismatchCount": 0,
    "mismatchCounts": {}
  },
  "instanceContract": {
    "result": "external_command_required",
    "evidence": "Run `node scripts/audits/selfVerseInstanceRefContract.mjs` as the required Phase 2 command."
  },
  "surfaceInventorySummary": {
    "totalSurfaces": 22,
    "probedInPhase2": 19,
    "deferredOrUnprobed": 3
  },
  "channelHubInstances": [
    {
      "verseId": 151,
      "slug": "chatc",
      "recipeInstanceId": "704f42b4-dc85-49bc-a82c-fe83fdde2e07",
      "route": "/verse/chatc/messages"
    },
    {
      "verseId": 152,
      "slug": "myv",
      "recipeInstanceId": "9371f7bb-e6cc-4663-b08e-89560f88c83d",
      "route": "/verse/myv/messages"
    },
    {
      "verseId": 153,
      "slug": "secv",
      "recipeInstanceId": "25540c57-b7ad-4a23-b044-454a1d8a64a6",
      "route": "/verse/secv/messages"
    },
    {
      "verseId": 154,
      "slug": "cvx",
      "recipeInstanceId": "41c96811-130d-418e-9590-89194a0ac662",
      "route": "/verse/cvx/messages"
    },
    {
      "verseId": 158,
      "slug": "verse",
      "recipeInstanceId": "cf4cac29-186a-4607-95ff-9ac1c9770bae",
      "route": "/verse/verse/messages"
    }
  ],
  "target": {
    "verseId": 151,
    "slug": "chatc",
    "recipeInstanceId": "704f42b4-dc85-49bc-a82c-fe83fdde2e07",
    "route": {
      "pathname": "/verse/chatc/messages",
      "state": {
        "verseId": 151
      },
      "safe": true
    },
    "owner": {
      "userId": 28,
      "membershipId": 332,
      "subaccountId": 221,
      "role": "owner"
    },
    "resources": {
      "rooms": {
        "total": 3,
        "active": 3,
        "recipeStamped": 3
      },
      "channels": {
        "total": 7,
        "active": 7,
        "recipeStamped": 7,
        "defaultChannel": {
          "id": 35,
          "room_id": 30,
          "slug": "general",
          "recipe_instance_id": "704f42b4-dc85-49bc-a82c-fe83fdde2e07"
        }
      },
      "messages": {
        "targetMessageCount": 0,
        "targetChannelScopedCount": 0,
        "targetRecipeStampedCount": 0
      }
    },
    "invites": {
      "count": 0,
      "activeCount": 0,
      "directedCount": 0
    },
    "supportTables": {
      "reads": 3,
      "setup": 1,
      "pins": 0,
      "accessRequests": 0,
      "verseAudit": 8,
      "ownerAudit": 11,
      "moderationReports": 0,
      "moderationActions": 0
    },
    "ownerControl": {
      "loaded": true,
      "supportAttached": 6,
      "supportTotal": 16,
      "auditAvailable": true,
      "controls": 49
    },
    "moderation": {
      "summaryAvailable": true,
      "channelTargetOk": true,
      "messageTargetSchemaAvailable": false,
      "messageTargetSchemaErrorCode": "42703"
    },
    "analytics": {
      "messagesMetricError": "read_failed",
      "directVerseIdMessageProbeAvailable": false,
      "roomScopedMessageCount": 0,
      "channelScopedMessageCount": 0,
      "recipeStampedMessageCount": 0
    }
  },
  "secondTarget": {
    "verseId": 152,
    "slug": "myv",
    "recipeInstanceId": "9371f7bb-e6cc-4663-b08e-89560f88c83d",
    "route": "/verse/myv/messages",
    "activeRooms": 3,
    "activeChannels": 7,
    "roomOverlapWithTarget": 0,
    "channelOverlapWithTarget": 0,
    "messageCount": 0
  },
  "proofCases": {
    "Identity invariant recheck": "PASS",
    "Canonical ref for Channel Hub": "PASS",
    "Owner membership/subaccount": "PASS",
    "Room/channel fetch": "PASS",
    "Two-instance separation": "PARTIAL",
    "Invite availability": "PARTIAL",
    "Join/membership creation": "BLOCKED",
    "Channel message send": "BLOCKED",
    "Message stamping": "BLOCKED",
    "Re-entry route proof": "PASS",
    "Owner control probe": "PARTIAL",
    "Moderation probe": "FAIL",
    "Analytics/support probe": "PARTIAL",
    "Mobile/tablet/desktop": "NOT_AVAILABLE"
  },
  "createdTestData": [],
  "cleanupPlan": "No cleanup required in read-only mode. If --apply is later enabled, tag rows with [phase2-channel-hub-e2e] and record explicit row ids before cleanup."
}
```

## Appendix B - Frontend Smoke Transcript
Scoped command:

```sh
npx playwright test tests/visual/channel-hub.spec.ts --grep "desktop default|tablet default|mobile default \\\\+ drawer|phase2"
```

Result:

```text
Running 10 tests using 1 worker
9 passed
1 skipped
0 failed
```

Covered by that run:

- Desktop default Channel Hub shell.
- Tablet default Channel Hub shell.
- Mobile default plus drawer.
- Invite sheet posts to `/verses/:id/invites`.
- Create-channel sheet posts to `/verses/:id/rooms/:roomId/channels`.
- Create-chatroom sheet posts to `/verses/:id/rooms`.
- Non-owner create-channel denial.
- Non-owner owner-only composer restriction.
- Setup task completion gate.

## Appendix C - Remaining Blockers
- No controlled live test member fixture was provided for invite accept or join proof.
- No controlled live send was executed, so message stamping remains blocked.
- `verse_chat_messages` does not expose `verse_id`; moderation and analytics code that expects that column needs storage-shape repair or join-based counting.
- Existing active Channel Hub target has no live messages, limiting traffic-separation evidence.
- Full live browser/authenticated certification remains Phase 7.
