# Phase 6 reliability contract

September 23, 2026. Construction on `track-b/p6-lifecycle-reliability` from
`2ac5e6267aa16ddc619fbdc7e5ae81ed191e1cfe`. This is a software contract, not
certification of phone behavior or permission to deploy. See the
[surface matrix](phase6-surface-matrix.md), [push closure](phase6-push-closure.md)
and [Phase 7 handoff](phase7-handoff.md).

## Lifecycle authority

`NativePlatformBridge` remains the single owner of native app-state, launch URL,
URL-open, back and push-tap listeners. `lifecycleRecovery` coordinates its work;
it installs no additional OS listener. `sessionBoundary` supplies account and
generation authority to transfers, taps, drafts, actions and calls.

| Transition | Behavior |
| --- | --- |
| Cold start | Existing authoritative `/me` gate runs; a late cold response cannot overwrite a newer login. Pending opaque taps wait for the verified account/installation attachment. |
| Foreground / reconnect | Coalesce concurrent recovery; refresh the session, resume the existing realtime adapter and media, silently reconcile push, then replay pending destinations. |
| Background / offline | Invalidate that recovery epoch; suspend realtime, stop active media/transfers and end foreground calls. Draft saving does not depend on receiving this callback. |
| Transport failure | Preserve the known account and its draft principal, show the existing unavailable state, and allow another refresh. A connection failure is not logout. |
| Invalid session | Existing auth handling clears the session boundary. No old generation can navigate or apply a submission result. |
| Confirmed restriction | Gate account data and stop active work. A reset to the same principal preserves drafts for recovery; it does not authorize sends. |
| Account replacement / logout | Clear local recovery and tap records, retire push callbacks and HTTP work, close realtime, release media and calls. The existing native account-document transition still reloads the bundled document. |

Session refresh has a ten-second deadline and coalesces within one generation.
Lifecycle recovery has a twenty-second deadline; an obsolete or hung task cannot
hold the recovery slot forever. Push registration has its own fifteen-second
deadline. Silent reconciliation never requests permission. Listener installation
is awaited before OS registration, token callbacks are serialized, and a token
rotation retains the installation ID. An opaque installation-ID hint is local;
the token and attachment tag are not persisted in that hint. A sixty-second
cooldown coalesces rapid repeated foreground registration; later reconciliation
renews the existing server attachment with its unchanged ninety-day lifetime.
Revocation and attachment-revision checks remain server authority.

Realtime keeps one multiplexed SSE connection. Redundant resumes reuse it;
suspension retains topic intent but closes the transport. A new ready frame asks
consumers to reread their authoritative endpoints/cursors. Overlap is merged by
canonical IDs, not by push counts. Obsolete stream callbacks and subscription
responses are ignored. Reconnect attempts are bounded at eight with exponential
backoff up to thirty seconds; foreground recovery can initiate a fresh attempt.
The debug history remains bounded at 200 entries.

## Local recovery storage

`rora.recovery.v1` is app-origin WebView/browser storage. It is private authored
draft data, not a new credential store or encrypted-vault claim. Native app
sandbox/backup policy and the existing authenticated app boundary still apply.

- Versioned envelope, exact account plus destination/recipe keys, seven-day
  expiry since the last saved edit/state, at most fifty records and a conservative 768 KiB UTF-16 size budget.
  One record also has a 300 Ki-character serialized bound. Draft eviction is
  oldest-first; an unresolved action is never evicted to admit another send.
- Actual editor setters save incrementally. Only authored fields, minimal reply
  context, message caret position, resource IDs and attachment metadata are
  retained. No feed, conversation, cookie, bearer token, LiveKit credential,
  temporary file URI or file bytes are stored.
- Files/GIF selection that cannot survive a restart gets a reselection notice.
  Main post recovery can reapply the saved image-bake instructions to reselected
  originals; its exact file fingerprint must still match. An engine change or
  different bytes causes a refusal, not a changed-payload retry.
- Successful normal submission clears the matching draft; new edits are kept
  separate. Explicit discard clears the draft. Account replacement/logout
  clears the store; same-account restriction recovery retains it. Captured
  account/target generations prevent late callbacks from recreating old work.
- Storage errors keep the current draft in the live editor with an explicit
  warning. A durable create operation cannot dispatch unless its intent was
  saved. Corrupt storage does not crash the app. A newer envelope is preserved
  and refuses writes rather than being silently downgraded. Storage itself
  remains subject to OS eviction; it is not a server backup.

`rora.push.taps.v1` is separate: fifty opaque event/binding/status entries,
twenty-four-hour pending lifetime, five-minute completion/refusal dedupe. A
processing row becomes retryable after restart. Navigation completion requires
successful authentication, current attachment/access and accepted route
dispatch. Navigation uses replacement, making duplicate dispatch harmless at
that boundary. There is no atomic transaction spanning OS callback, local
storage and navigation, and tap bookkeeping never substitutes for inbox read
receipts.

## Submission identity and outcomes

Main message, post and comment creation opt in using an `Idempotency-Key` UUID.
The request bodies and established response shapes remain unchanged. The action
journal captures user intent and immutable fields/files before POST; it is not
a general background mutation queue. Only explicit retry/check actions run
after an interrupted attempt. Editing a draft cannot alter an existing intent.

| State | Meaning / permitted next step |
| --- | --- |
| pending | Intent is durably saved, no dispatch confirmed yet. |
| sending | The current process owns an in-flight request, bounded at thirty seconds. A restored sending record is displayed as unknown. |
| confirmed | Server response or authenticated receipt confirms the operation. The receipt can be cleared. A committed result that is now inaccessible is still reported as committed. |
| failed | A definite first-attempt refusal; preserve the draft and allow clearing/revising it. |
| unknown | Timeout, cancellation, interrupted upload, lost response or ambiguous refusal. Check or retry the same identity; do not mint a replacement automatically. |

Before retrying, the client calls authenticated, rate-limited
`GET /rora/main/actions/:kind/:operationId`. A current result is returned without
another POST. A missing result permits explicit retry of the same ID; it is not
proof that a concurrent server transaction can never commit. Attempts are
limited to six and dispatch age to twenty-four hours. Checking the outcome
remains possible while the local journal exists. Stop-waiting aborts local I/O;
it does not assert server rollback. Uncertain attempts cannot simply be cleared
as unsent. There is no automatic replay of deletes, settings, invitation
acceptance, ownership changes or legacy mutations without a safe retry contract.

`client_operation_receipts` has a `(user_id, kind, operation_id)` primary key.
An AFTER INSERT trigger on `main_messages`, `rora_posts` and `rora_comments`
records the result in the same transaction. A racing duplicate rolls back its
resource and DM producer job, then reads the winner. A keyed HMAC covers the
canonical request, target and exact file bytes; changed payload reuse returns
409. Retained verifier key IDs support rotation. Receipts survive removal of
their resource, so retry cannot recreate deleted content during the thirty-day
receipt lifetime. This is not a promise of deduplication forever after retention
cleanup. Optional headerless clients keep their previous contracts.

Authority is checked before a retry mutates anything. Main thread and post
rules still apply. Reliable Verse feed comments additionally resolve the exact
persisted Verse, current membership/subaccount, blocks, private-author policy,
target moderation and account status; the Phase 4 compatibility verdict runs
only after access checks. Restored payloads cannot grant a role or reroute a
deleted target. Receipt lookup also rechecks current access.

Main uploads reuse `stageMediaUpload` and its reserve/finish/expiry mechanism,
with operation ID plus file ordinal as the upload request identity. A lost
publication response does not require another upload. Resuming an uncommitted
upload requires matching reselected bytes; it does not rely on Phase 4 export
caches. Channel Hub retains its established send/staging receipts and server
contract. Its browser adapter now persists draft/action metadata, restores
uncertain work, refuses blind replacement after cancellation, and bounds waits,
age and attempts. It never automatically retries on reconnect.

## Lifetimes, compatibility and limits

| Resource | Owner / release rule |
| --- | --- |
| Protected image/video requests and decoder | Existing Phase 4 controllers and Bridge; abort/detach on obsolete generation or suspension; restore position without autoplay. |
| Capture/export temporary files | Existing bounded native namespace and transfer owner; no use as durable attachment storage. An explicit OS share/save copy cannot later be revoked by Rora. |
| Composer object URLs | Composer owns/revokes them on removal, replacement, success or unmount. Persist metadata only. |
| LiveKit room and tracks | Hook owns one room; unbind before disconnect, stop publications, clear call credentials on leave/background/account reset. Late connect/permission results stop their own tracks and cannot revive the old room. Foreground requires an explicit rejoin. |
| Navigation/tap state | Sole Bridge and existing URL/back router; no second native listener or read-authority cache. `/p/:token` retains the intentional browser fallback. |
| Authorized content lists | Existing bounded list/cursor consumers and auth cleanup; no new private prefetch/cache plane. Realtime and operation results must match their original generation/target. |

The installed-client header remains contract revision 1. Absent capability
declaration remains distinct from an explicitly empty declaration; server
verdicts take precedence. Recipe identity remains persisted/server-derived;
recovery keys include target/recipe version and unknown local formats remain
opaque. No final store identifiers, minimum OS support promise, server-wide
minimum app version or OTA delivery system is invented here. Phase 7 must bind
the actual version/build/capability declaration to the binaries and prepare the
existing update-required UX/configuration.

Local database/browser/fake-provider checks and Android compilation are real
evidence. iOS compilation, physical process death, permissions/audio routes,
provider acceptance and OS notification behavior are Phase 8 test–fix–retest.
