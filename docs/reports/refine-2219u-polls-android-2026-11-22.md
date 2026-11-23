# 2.2.19u follow-up, android: calls/active and shared-post reads (22 Nov 2026)

Request #2589. Branch `android/refine`, fast-forwarded to origin/main `aed4dd897` (release 2.2.19u, which already holds my list 03 head `aa5ba77f8`). Code commit `4260c3be9`. Ships in the next release; nothing installed.

## 1. `calls/active` every 30 s with a conversation open: fixed

**Cause:**
- List 03 part 2 already put `calls/active` on the `calls.incoming` doorbell: `useCallController` had a `createDoorbellPoll` with its own subscription.
- The incoming-call island (`IncomingCallIsland`, `GET /calls/incoming`) also has one, and it subscribes first.
- `roraRealtimeClient.subscribeRealtime` confirms a topic (the subscribe answer's resync) only to the handlers on it when the topic is added. A second handler on a topic that is already confirmed hears nothing until an event or a reconnect.
- So while idle the controller's poll never counted as live and stayed at its 30 s fallback. That is the iPhone's 19 in 10 minutes (#2587).
- In the opposite order (the controller subscribing first, e.g. a deep link into a thread), the island would have stayed at 5 s.

**Fix:**
- New `main/lib/callsDoorbell.js`: one shared `calls.incoming` doorbell (`createSharedDoorbell`), the same design as `heldTextDoorbell`.
- `createDoorbellPoll` takes `doorbell` (`doorbellPoll.js`). It listens to the shared doorbell and asks it whether it is live: topic confirmed and stream open.
- `IncomingCallIsland.jsx` and `useCallController.js` use it; neither subscribes on its own any more.

**Behaviour, unchanged otherwise:**
- Reads happen on a ring (the controller only for its own thread, or one without a thread), on a resync, and on returning to the foreground.
- While live, the fallback is 60 s. Without a stream, or with the topic refused, the old rates stay: controller 30 s, island 5 s.

## 2. `shared-post` every ~63 s with a conversation open: dropped to once every 5 min

**Cause:**
- While realtime is live, MessagesSection's floor poll does a gap read of the open conversation every 60 s (list 01).
- Every gap read called `markSharedPostsGap()`. That bumps the cache epoch, so every shared post on screen was read again (a 304) on every tick, overriding the post's 5-minute freshness.
- Nothing rings for a shared post in a chat, so these reads only re-confirmed an unchanged post.

**Fix:**
- `gapReadOpenConversation(threadId, { floor: true })` comes from the floor poll.
- When only the floor poll asked, `loadThread(..., { floorGap: true })` calls the new `checkSharedPostsDue()`. A post shown is read again only once it is due: 5 minutes, or a failed read's 60 s retry.
- Any other ask in the same coalesced run (a resync, a resume, a doorbell while off screen, the list naming a newer message) still calls `markSharedPostsGap()` and rereads at once, as before.
- `sharedPostCache.js` adds `watchSharedPost(target)`, the hook's effect body moved out unchanged so it can be tested without React.

## Tests (counts over 10 idle minutes, fake clock)

`node --test src/main/contracts/refine2219uPollsAndroid.test.mjs`: 5/5. It uses a realtime client stand-in that confirms a topic only to the handler that added it, as the real one does.

| Reader | Before (two subscriptions) | After (shared doorbell) |
|---|---|---|
| calls/active, live | 20 | 10 |
| calls/incoming, live | 10 | 10 |
| calls/active, no stream | — | 20 (30 s, unchanged) |
| calls/incoming, no stream | — | 120 (5 s, unchanged) |
| shared-post (floor ticks every 63 s) | 1 + 10 | 1 + 2 (ETag, 304) |

- A ring for this thread reads both; one for another thread reads only the island; a resync and the foreground read both once.
- The controller is live the moment it starts on a topic already confirmed. One subscription serves both, and it ends with the last reader.
- A real gap still rereads the shared post at once; a post off screen is never read.
- The real `sharedPostCache.js` runs under node with `axios.jsx` stubbed through `module.registerHooks`.

**Covering suites:**
- 10 suites together: `refine2219uPollsAndroid`, `refineList03AndroidPart2`, `list01DmScreen`, `refineList02Android`, `refineList03Android`, `heldTextDoorbell03`, `vc/__tests__/call227Controls`, `callAnswer227`, `callExit`, `callLifecycle225`. Result: 102/102.
- Four source pins were updated to the new lines: list 01 floor call and gap read, list 02 gap mark, part 2 island and controller wiring.

**Build and bindings:**
- `npx vite build`: OK (18.8 s).
- `checkBindingsAtRef HEAD`: 355 bound files, 0 problems. No changed file is bound.

## Unresolved
1. **The A16 smoke for 2.2.19u (#2581) has still not run.** The phone is still locked (secure PIN, `deviceLocked=1`), as in #2585.
   - Unlocking it is the owner's step. Stay-awake on USB is set so an unlock holds.
   - The 2.2.19u build (`index-8O26NiO0.js`) is installed.
2. **Not measured on a device:** these counts are unit-test counts. A device count needs a build with this commit (next release) and an unlocked A16 or the iPhone.
