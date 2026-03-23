# Friend Request Flow Fix Report

Date: 2026-03-22

## Summary

The active friend request send flow was failing because the backend social layer no longer matched the live frontend payload and session model. The frontend sends requests through `/rora/main/notifications`, but the backend validator and service still assumed a client-trusted `sender` and left several request-state edge cases unguarded. The legacy `/rora/main/friendsList` accept route also had an internal contract mismatch between its schema and service.

## Fixed

### 1. Active `/notifications` send path now aligns with the authenticated session

Files:
- `backend-logic/roraArch/services/socialService.js`
- `backend-logic/roraArch/schemas/notificationsSchema.js`

Changes:
- The notification sender is now derived from `req.user` or `req.session.user` instead of trusting the client payload.
- The notifications schema now accepts the active frontend request shape even when `sender` is omitted and `senderPfp` is nullish.
- The service now normalizes sender identity before insert.
- The service now returns explicit errors for:
  - missing receiver
  - self-request attempts
  - already-friends attempts
  - duplicate pending outgoing requests
- Inbox event emission is now limited to actual `friend_request` notifications.

Result:
- The current frontend payload used by `ProfileSection` and `MainShell` is accepted again and inserts against the normalized backend path.

### 2. Legacy `/friendsList` route no longer has a schema-service mismatch

Files:
- `backend-logic/roraArch/schemas/friendRequestSchema.js`
- `backend-logic/roraArch/services/socialService.js`

Changes:
- The schema now accepts either `targetUserId` or `friendU`.
- The service now uses the authenticated user instead of trusting `req.body.user`.
- The service now resolves the friend target from either supported identifier shape.
- The service now rejects self-friending explicitly.

Result:
- The legacy friend-accept route is internally coherent again instead of validating one request shape and consuming another.

### 3. Outgoing request cancellation now handles real pending rows more reliably

File:
- `backend-logic/roraArch/models/socialModel.js`

Changes:
- Cancellation no longer assumes that only `friend_status IS NULL` is pending.
- The model now fetches candidate request rows and marks any non-terminal state as `removed`.

Result:
- Canceling a sent request is more resilient if older rows carry an empty or non-terminal status instead of strict null.

## Partially Fixed

### 1. Legacy and inbox systems still coexist

The active accept/reject flow in the profile UI uses `/rora/main/inbox/action`, while older compatibility logic still writes to the legacy notifications table. This task fixed the broken social contracts inside that mixed model, but it did not remove the dual-system architecture.

## Deferred

### 1. No live end-to-end browser or database-backed smoke test was executed

Verification in this task was limited to code-path inspection, syntax checks, and schema parse checks. I did not run a live send/accept/cancel flow against a running app and database in this pass.

### 2. Legacy `/friendsList` duplicate-friend idempotency was not expanded

The route now accepts the correct payload shapes and authenticated user source, but I did not broaden it beyond that to mirror every defensive behavior already present in the inbox acceptance path.

## Audit Mismatch

### 1. The real active send path is `/rora/main/notifications`, not `/rora/main/friendsList`

The current frontend sends friend requests through:
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/MainShell.jsx`

That means the user-visible break was in the notification path first, even though the legacy `friendsList` route also had an internal mismatch.

## Verification

Commands run:

```powershell
node --check backend-logic/roraArch/services/socialService.js
node --check backend-logic/roraArch/models/socialModel.js
@'
import { notificationsSchema } from "./backend-logic/roraArch/schemas/notificationsSchema.js";
import { friendRequestSchema } from "./backend-logic/roraArch/schemas/friendRequestSchema.js";

const cases = [
  {
    name: "notifications active frontend payload",
    result: notificationsSchema.safeParse({
      notification: {
        reciver: "targetuser",
        type: "friend_request",
        senderU: "senderuser",
        senderPfp: null,
      },
    }),
  },
  {
    name: "friendsList legacy targetUserId payload",
    result: friendRequestSchema.safeParse({ targetUserId: 42 }),
  },
  {
    name: "friendsList legacy friendU payload",
    result: friendRequestSchema.safeParse({ friendU: "targetuser" }),
  },
];

for (const testCase of cases) {
  console.log(`${testCase.name}: ${testCase.result.success ? "PASS" : "FAIL"}`);
}
'@ | node --input-type=module -
```

Observed results:
- `socialService.js` syntax check: pass
- `socialModel.js` syntax check: pass
- Active `/notifications` payload schema parse: pass
- Legacy `/friendsList` payload with `targetUserId`: pass
- Legacy `/friendsList` payload with `friendU`: pass
