# MAIN-B4 relay stall diagnosis — 2026-10-16

Observed at 2026-10-16T18:19:57.992343+00:00. Owner-requested read-only diagnosis of stalled execution; no runtime or relay implementation change.

## Result

The coordination board and local server runner are active systemd services. All three runner heartbeats are current, globally unpaused and connected to Codex. Work has nevertheless stalled at separate task-state boundaries. Service availability does not establish task progress.

| Role | Verified state | Recovery needed |
| --- | --- | --- |
| Server | Backend continuation `server-mvauzp2n-ns3ti` remains blocked following an earlier usage-limit failure with 51 recorded side-effect items. Later iOS review completed successfully. No active managed execution or queued continuation. | Operator retries that exact blocked execution after reconciling current work. Its 14 unfinished upload files are preserved. Do not replay earlier mutations. |
| iMac | `imac-continue-after-source` has reached its 8-cycle manifest limit. A separate unit 9 checkpoint still lacks fresh safe phone-readiness evidence. Later reporting correction/review completed. | Operator addresses the continuation budget with preserved source/review bindings, then the platform lead establishes fresh device readiness. Merely retrying an old input may be superseded by the newer iOS source. |
| Android | Heartbeat still marks execution `android-mvb668yc-7ol6z` running, started 16:18:11 UTC, while handoff #148 was published at 16:47:30 UTC and next execution `android-mvb7as9k-i73f0` is scheduled. Queue length is 1. | Inspect the exact Codex turn and reconcile the completed/active state before dispatching the queued unit. A handoff alone does not prove the turn ended; do not blindly interrupt or replay it. |

Android's last heartbeat error is `fetch failed`; its timing/cause is not established. Server/iMac usage-limit errors are historical records and do not establish a current quota failure. Android's private turn state was not directly inspected, so a missed completion event remains a hypothesis.

## Supported recovery boundaries

The existing operator command for the server task is:

```sh
relay admin retry server server-mvauzp2n-ns3ti
```

The installed retry path first checks the old Codex turn and any exact execution handoff, then either reconciles it or schedules a retry with prior side-effect evidence. The server's last published backend source is still 2739c342; review documentation after it does not complete the upload unit.

The manifest currently gives iMac continuation 8 cycles. Its documented budget mechanism is a new manifest revision. That mechanism invalidates earlier-revision gate inputs, so a budget change requires a deliberate source/review carry-forward plan; do not casually restart the batch or synthesize completion messages. No manifest was changed or proposed as already authorized here.

For Android, `applyOwnerRetry` accepts only blocked executions. It cannot directly reconcile the execution currently marked running. The operator needs the actual turn outcome before choosing recovery. Current code reconciles running turns on connection/startup, while normal scheduling continues to hold queued work behind the active execution. No shared daemon/app-server restart is authorized by this diagnosis.

`docs/batch4/launch.md` explicitly states: “No agent registers the batch, sends the kickoff, confirms an owner gate, deploys, or handles the admin token.” This managed server task therefore records exact recovery needs without using operator credentials, changing budgets, restarting shared services or altering another machine's session.

## Evidence and preservation

[Sanitized snapshot](relay-stall-2026-10-16.json) contains heartbeat/task/handoff references and the relevant blocker records. Local services were inspected with `systemctl --user show`; board and runner SQLite reads used `mode=ro`. Runtime scheduling/retry behavior was checked in the installed relay `src/runner.js`; workflow/budget rules were read from the prepared context checkout.

All 14 pending server upload files match the prior committed preservation inventory byte for byte. Only this report and its evidence JSON were created. No source fix, production change, device action, task restart, budget increase, approval, social action or relay handoff was performed. Unrelated service failures seen while listing units were left untouched.
