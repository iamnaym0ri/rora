# iOS update 006 — strict IndexedDB support and persistence review

## Owner relay to Android

**Strict IndexedDB is a supported WebKit path worth pursuing without a new native interface.** The disposable desktop WebKit probe acknowledged strict transactions and recovered the exact synthetic operation after immediate process-group termination in **3/3 cycles**. It also proved that request success alone is insufficient: aborting after a successful put left no record. Gate send preparation on successful transaction completion, not put success, readback, or merely calling commit.

This is support/feasibility evidence, **not closure of Android operation0947aa67 or certification of installed iOS force-stop recovery**. No shared or native source was rewritten. The installed/live R revision1, account28, signing and data remain unchanged. No phone control, thread read, message, account change or live test was performed.

## Support and semantics

The IndexedDB 3.0 specification lists `IDBTransaction.durability` support from Safari15. It accepts the `strict` option for transaction creation and defines transaction completion as the acknowledgement after commit. Strict requests stronger persistence handling than relaxed/default; it remains a durability hint rather than an unconditional hardware guarantee. An individual request can succeed before its transaction later aborts. [W3C IndexedDB](https://www.w3.org/TR/IndexedDB/#durability-hint).

WebKit's implementation work landed in July2021. Its implementation record describes syncing the database file for strict durability; this establishes that the feature is more than an unknown options object silently accepted by the API. [WebKit implementation issue228289](https://bugs.webkit.org/show_bug.cgi?id=228289), [implementation commit240055](https://results.webkit.org/commit?id=240055%40main&repository_id=webkit).

Given the previously verified iOS27 installed target, support is expected from the platform lineage. This session did not probe that phone's actual WKWebView, so actual app-origin execution remains a revised-candidate check. It also did not establish a latest WebKit source-to-installed-binary mapping: an optional GitHub source retrieval stalled and was terminated. The conclusion uses the primary implementation record, specification and concrete local runtime probe, not a claim to have audited today's entire storage backend.

The existing iOS bridge does not choose a nonpersistent WKWebsiteDataStore or provide a submission-journal persistence API. It uses Capacitor's ordinary WebView configuration and the established `capacitor://app.rorasocial.com` app origin. No new native interface is shown necessary by this review; final validation must use this actual origin and unchanged container/signing. A desktop localhost database does not prove iOS custom-scheme behavior or storage migration.

## Concrete local probe

Evidence: `006-indexeddb-review-evidence/probe.cjs`, `run-probe.py`, `webkit-persistence-results.json`.

- Used installed Playwright WebKit with a disposable persistent profile and localhost-only static document. Reported browser version26.0 in the user agent; this is desktop test WebKit, not the iPhone's OS engine.
- For each of three unique synthetic operation IDs, created a readwrite transaction with `{durability: "strict"}`. Checked `tx.durability === "strict"`; an invalid durability option threw TypeError.
- Recorded request-success followed by transaction-complete. Only after the completion message reached the controller, issued SIGKILL to that worker's isolated process group, without closing its browser context first. There was no deliberate persistence wait. Recorded controller-ack-to-kill timing in the JSON; this does not measure the full browser-to-controller IPC interval.
- Reopened the same persistent profile and localhost origin in a fresh browser launch. Exact operation ID, state, attempt count and snapshot matched in **3/3** cycles.
- On each reopen, successfully put a second synthetic row, then aborted from the request-success callback. Received transaction-abort and found that row absent in a new read transaction: **3/3**. This catches the incorrect acknowledgement boundary directly.
- Deleted the disposable profile and stopped the local server. No production app storage or credentials were used.

Limits: process-group termination does not prove power-loss survival, termination of every OS-managed WebKit storage helper, storage-pressure eviction behavior, or physical iOS app force-stop. Three passes establish feasibility, not a statistical durability guarantee or the Android failure mechanism. The probe is not a localStorage-versus-IDB controlled comparison and must not be represented as one.

## Implementation constraints for Android's repair review

These are handoff criteria, not a shared-code patch or native-interface request:

1. Complete hashing/snapshot preparation before opening the transaction; avoid unrelated awaits that let the transaction become inactive. Enqueue its writes together and acknowledge only `oncomplete`. Abort, quota errors, open/upgrade blocking or a bounded timeout must not clear the draft or dispatch the send. A late completion after a timeout must be reconciled by the same ID, not treated as proof of no saved intent.
2. Feature-detect actual transaction options and the reported durability. Do not silently downgrade to localStorage/readback or relaxed durability and still call the same save durable. A fallback needs an explicit contract and evidence.
3. Preserve operation identity, snapshot, attempt count and state across hydration, retries and receipt reconciliation. Await the relevant strict commit before composer clearing and before dispatch/attempt advancement. Maintain current live-journal re-read and preparation/queue ownership protections across the new async boundary.
4. Serialize mutation ownership or use transactional read-modify-write. An older in-memory whole-document snapshot must not overwrite a newer operation. Include draft/action transitions and deletion acknowledgements: an acknowledged deletion that reappears can cause duplicate recovery too.
5. Hydrate before recovery enumerates pending operations. Legacy migration should preserve IDs and be idempotent; commit imported rows and its migration marker before treating import as done. Otherwise a stale localStorage copy can resurrect an already completed/deleted action on later startup. Keep existing account reset boundaries and prevent late writes from reviving another account's state. Do not redesign auth semantics as part of this storage fix.
6. Test blocked upgrades, abort/quota/error handling, interruption around acknowledgement, startup races, original-file reselection, offline recovery and server-committed/lost-response resolution. Retain the failing0947aa67 evidence and longer-wait20dcb1ce comparison. Server receipt correlation must not replay sends.

Strict transaction durability and storage eviction policy are different concerns. WebKit documents quota failures and origin-level eviction, with persistent-storage permission managed separately by StorageManager. Strict does not automatically grant that permission or protect against intentional clearing/uninstall. No persistence permission was requested in this session. [WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/).

## Remaining coordinated proof

Once Android supplies final repair source, review its async write/hydration/migration behavior locally. On the agreed revised candidate and named window, perform physical iOS app-origin commit/force-stop/relaunch checks at the storage and dispatch boundaries, retaining account and data. These must cover same-operation recovery and duplicate prevention, not just a marker readback. Existing R1 receipts cannot certify new storage code.

The previously published IOS-REVIEW-EARLY-JUMP finding remains a separate owner/Android item in update005. This feasibility finding does not close it or authorize a candidate, rebuild, deployment or live test window.
