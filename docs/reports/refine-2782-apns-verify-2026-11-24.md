# APNs re-entered by the owner: D.1, D.2 and D.3 verified (#2782): server report

Server agent, rora-Server, 24 Nov 2026. Request #2782 (re-run of #2765's D.1–D.3 after the 2.2.19z.5 release).
Production reads plus the test sends allowed under `production-test-push` (check_go: go). No code changes, no
deploys, no variable changes.

## Summary

| Step | Result |
|---|---|
| 1. Deployments | **Both SUCCESS on the expected commits; no build failed** |
| D.1 Config in both live containers | **PASS**: ready on both, identical value, new Key ID, `available.ios: true` |
| D.2 Production accepts the key | **PASS**: `BadDeviceToken` to a placeholder token |
| D.3 "Rora test" to the iPhone (account 28) | **PASS**: accepted by APNs sandbox; apns-id `5462316a-5f29-4c7c-8f77-febe40f5923f`, environment `development` |
| Old key `UBY895JY5H` | **GO to revoke** (it is not loaded anywhere) |

## 1. Deployments (read 21:33Z, re-read 22:46Z: unchanged)

| Service | Newest deployment | Commit | Status | Variable fingerprint |
|---|---|---|---|---|
| API (`rora`) | `42e15301` 21:21:05Z (my 2.2.19z.5 deploy, after the owner's re-entry at ~20:47Z) | `8530521f0` = prod-pin | SUCCESS | `981a2cbca4ce3dab` |
| push dispatcher | `2673b605` 20:47:08Z "redeploy" (the owner's apply) | `02bef6e46` (its live commit since 2.2.19z.1) | SUCCESS | `b070c5e182281a1e` |

- The API's newer prod-pin trigger build `b05858b1` (21:24:38Z) is SKIPPED (same commit), as expected.
- `pushArch` is identical at `02bef6e46` and `8530521f0` (`git diff --stat` is empty).
- The dispatcher's start log, 20:48:36.916Z: `Push dispatcher starting`, providers `{ android: true, ios: true }`.

## 2. D.1: config (run in each live container on its own environment, 21:35Z)

A short script ran in the API and dispatcher containers. It called the deployed `apnsConfig()` and
`pushProviderStatus()` on the container's own environment and printed only readiness, digests and booleans.

| | API | Dispatcher |
|---|---|---|
| `apnsConfig()` | `ready: true` | `ready: true` |
| value digest (sha256/12) | `7446deabf06c` | `7446deabf06c` (identical) |
| Key ID digest | `19096d96f808` | `19096d96f808` |
| Key ID is `UBY895JY5H` | false (old Key ID digest `3f8080ea70fe` ≠ `19096d96f808`) | false |
| key / topic | EC P-256, topic `com.rorasocial.app` | same |
| `pushProviderStatus().available` | `{ ios: true, android: true }` | `{ ios: true, android: true }` |

- **`/push/state`, read safely:**
  - Method: the API container called the route's own handler body `readPushState({ userId: 28 })` with its default
    dependencies. It reads only, and it needs no session or cookie.
  - Answer: `200`, `available: { ios: true, android: true }`, `environment: development`, `enabled: true`.
  - At 21:35Z, account 28's only device was its Android install, because the iPhone had not opened Rora yet.

## 3. D.2: production placeholder (21:35:35Z)

- Method: one request to `api.push.apple.com`, made in the dispatcher container through the deployed `sendApns()`
  with the container's own `apnsConfig()`. The token was a random 64-hex placeholder.
- Sent 21:35:35.728Z, answered 21:35:35.785Z: **`BadDeviceToken`** (class `invalid_token`). No apns-id.
- What it proves:
  - This is a token-level answer, so production accepts the new key.
  - It was not `InvalidProviderToken`, `BadEnvironmentKeyIdInToken` or `TopicDisallowed`.

## 4. D.3: "Rora test" to the iPhone on account 28

1. **Waiting for the install:**
   - From 21:36Z I polled the data VPS read-only every ~30 s.
   - At first, the iPhone's one live iOS install was still bound to 30, last seen 06:36:53Z.
   - At **21:43:07Z** the iPhone registered on resume. The same install is now bound to **28** (live iOS installs:
     28 = 1, 30 = 0).
2. **Sending:**
   - The send ran in the dispatcher container through the deployed learning send step
     `sendApnsLearningEnvironment` (what `sendOne` calls), with its default dependencies, the installation row and
     the `assertSendableBinding` check.
   - A guard allowed only exactly one live iOS install bound to 28. It would never send to 30.
3. **Checks before the send:**
   - account 28's push switch was on;
   - the binding was ok, in partition `development`;
   - the remembered APNs environment was `development`.
4. **Answer:**
   - The learning step used the remembered environment and went straight to the sandbox host.
   - Sent 21:43:27.504Z, answered 21:43:27.736Z: **accepted**, apns-id **`5462316a-5f29-4c7c-8f77-febe40f5923f`**,
     environment **`development`** (sandbox). The remembered environment is still `development` afterwards.
5. **Not checked here:**
   - Whether the banner showed on the iPhone (no device access from rora-Server).
   - This direct send creates no `push_deliveries` row, the same as the 2.2.19z.1 test.

## 5. Old key

**Go: the old Key ID `UBY895JY5H` can be revoked in the Apple Developer account.**
- Both services load only the new key.
- Production and sandbox both work with the new key.
- Revoking the old key changes nothing live.

## 6. Housekeeping

- A temporary Railway SSH key, `rora-2782-ops`, was used for the container steps. It has been removed, with its local
  key files and known_hosts files. `railway ssh keys` shows none registered.
- The container files in `/tmp/r2782` are deleted on both services.
- Local kit (no secrets stored): `~/rora-refine-2782/prod` (`d1.mjs`, `d2.mjs`, `d3.mjs`, `d3.out`, `ios.sql`,
  `poll.sql`). `st.mjs` comes from `~/rora-refine-2765/prod`.
- Tests: none. There was no code change. The checks above are the verification.
- Retry note: the first attempt (exec `.a1`) stopped on a usage limit after D.3. This retry found the D.3 answer on
  disk and did **not** send a second push.
