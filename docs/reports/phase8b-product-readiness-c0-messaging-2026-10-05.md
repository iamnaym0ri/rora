# C0 messaging integration review — 5 October 2026

The bounded C0 messaging/reliable-action source is reviewed and usable with the lead's dependency bundle. This is source and isolated Node evidence, not a browser deployment, installed-phone verdict, or Main completion declaration. No production, account, database, migration, or external service mutation was performed.

Input: published candidate `32b75fb04eb02180e64c8ecc354af0eda4b9a2e6`, blob-verified source snapshot supplied by lead. Integration base: `fec33418f65f2e7c755e5299fc0783592c18eced`. The live backend is lead-reported `880f9bbfb2e0025ddf16b7f1751b8ff030f6e317`, tree `92c116844b7a2db46d6456ee0ee9925ae0ff1774`, exactly matching local backend `67da3cb0ec85eda948cc03675c1ca72823f0d2c0`. The published docs successor `66690b371198ac3ed6909ab6fc5e839458e9c1b3` has tree `8dc11ec7ecb9cd5d16349ea5201f9d76f69bfa3d`, matching the integration base. The lead's publication receipt owns deployment proof. Actual backend call/response source was inspected in the lead worktree. The helper never substitutes Git HEAD for live source.

## Reviewed behavior

- Thread loads retain older loaded rows beyond a bounded 200-row reread, apply edits/deletes within the returned window, preserve the older cursor through since loads, and do not move the since cursor forward just because our own send resolved. Load ordering prevents an earlier full response from replacing a later since response.
- Reliable actions retain durable intent before dispatch and query the authenticated receipt endpoint by operation ID. The new read-only `peek` does not replace the journal, start a POST, or settle another account. Messages use its canonical returned payload ID to replace the optimistic row; identical text is not identity. Retry still resolves the journal and reuses the original operation ID.
- The live service shape is compatible: `GET /rora/main/actions/main_message/:operationId` returns `{state, operationId, result: {message, threadId, payload}}`; missing receipts are `404 operation_not_found`; no-longer-accessible committed content is `410 operation_committed_unavailable` with `committed: true`. Existing POST contracts are unchanged.
- Doorbells coalesce reads; the SSE connection reduces fallback polling while open. The current backend read response omits `changed`. C0 handles that conservatively as false and performs a full reread if needed. This preserves edit/delete safety; it is a compatible fallback, not a server blocker or reason to change the backend during this pass.
- Attachment rules match the existing per-surface parser contracts: Main chat three files/12 MiB, smaller supported Channel Hub limits, rejection guidance, and no claim that client checks replace byte verification. The imported attachment tests compare the actual backend parser declarations.
- Message action menus preserve nested-control intent, keyboard entry and focus return, phone gesture direction/edge guards, and confirmation behavior. Composer/search/dialog labels and reply/grouping presentation remain part of the shared C0 source. Desktop/browser visual acceptance remains with the combined lead run.

## Validation

`targeted-tests.txt` records **73 passed, 0 failed, 0 skipped** across 11 focused Node files. This includes the 69 imported C0 tests and four independent behavioral integration cases in `c0MessagingIntegration.test.mjs`:

1. 320 loaded rows, five new rows, an edit and a deletion: retain older rows outside the reread and apply the authoritative 200-row window without duplicates.
2. Two intentional identical-text submissions lose their responses: each recovers its own operation ID and canonical message; no extra POST.
3. A late receipt after account reset does not settle the new account view.
4. A committed but inaccessible receipt remains uncertain through read-only peek, then resolves as committed through retry without posting again.

All 35 selected JS/JSX/MJS files parse through the installed Babel parser. All **36 selected files match their pinned C0 Git blobs exactly**, including imported tests; the independent review test is separate. Direct relative-import audit reports only the two coordinated dependencies below. No full build or browser test was run by this helper, following the one-heavy-job lead coordination rule. Existing tests that assert component source wiring are identified as such in their source; they are not presented as mounted browser behavior.

Reproduction command from `rora-frontend`:

```sh
node --test src/platform/coalescedRuns.test.mjs src/platform/conversationKey.test.mjs src/platform/ownReadEcho.test.mjs src/platform/reliableSendPolicy.test.mjs src/platform/threadLoadOrder.test.mjs src/platform/recovery.test.mjs src/main/contracts/threadPaging.test.mjs src/main/contracts/attachmentTypes.test.mjs src/main/contracts/messagesLoading.test.mjs src/main/contracts/messagesSendReconcile.test.mjs src/main/contracts/c0MessagingIntegration.test.mjs
```

## Integration dependencies and limits

The lead confirmed ownership/integration of these exact paths. They are deliberately absent from this bounded helper commit:

| Path | Needed behavior |
| --- | --- |
| `rora-frontend/src/platform/notificationBridge.js` | `conversationRead` / `setActiveThread`; absent base import, correlation helper supplies |
| `rora-frontend/src/main/mobile/swipeGestures.js` | `useSwipeBack`; absent base import, profile helper supplies |
| `rora-frontend/src/main/MainContext.jsx` | C0 `options.returnTo` input closure; lead supplies |
| `rora-frontend/src/main/main.css` | Grouped/pending/failed rows and jump button presentation; lead supplies |

The helper commit alone is not a deployable frontend closure. The lead must combine these reviewed dependencies before its build/browser evidence.

**C1 remains pending:** C0's mounted rereads preserve more than 200 rows, but its module remount cache still retains only 40 per thread. Returning from a DM profile with older history/scroll is not declared fixed here; the pending paths are `MessagesSection.jsx`, `hooks/useMessageScroll.js` and their profile/navigation integration. The concrete C0 retention and reconciliation improvements are usable independently of that remaining C1 work.

Two further boundaries constrain the evidence: retained rows outside the server's latest 200-row window are only as fresh as their original page; and queue jobs awaiting the active durable journal slot exist in component refs, so the durable receipt tests do not prove process-kill recovery of every queued draft. The review neither labels pending rows confirmed nor claims full queued-outbox durability.

No reviewed assigned path was rejected. `tests/visual/messages-realtime-polling.spec.ts` and `tests/visual/mobile-messages-phase3.spec.ts` were not imported/run in this helper batch; their execution depends on the combined frontend/browser fixtures and belongs to lead coordination. No MainShell, Auth, native-platform, peer-branch, or backend runtime file was edited.

## Exact selected source paths

The adjacent `selected-c0-blobs.json` records the exact per-file source blob and size. These 36 paths are selected unchanged from C0:

- `rora-frontend/src/components/threadActions/MessageRow.jsx`
- `rora-frontend/src/components/threadActions/ThreadMessageActions.jsx`
- `rora-frontend/src/components/threadActions/innerControl.js`
- `rora-frontend/src/components/threadActions/inputModality.js`
- `rora-frontend/src/components/threadActions/menuFocus.js`
- `rora-frontend/src/components/threadActions/threadActions.css`
- `rora-frontend/src/components/threadActions/useMessageGestures.js`
- `rora-frontend/src/main/contracts/attachmentTypes.test.mjs`
- `rora-frontend/src/main/contracts/messagesLoading.test.mjs`
- `rora-frontend/src/main/contracts/messagesSendReconcile.test.mjs`
- `rora-frontend/src/main/contracts/threadPaging.test.mjs`
- `rora-frontend/src/main/lib/roraRealtimeAdapter.js`
- `rora-frontend/src/main/lib/roraRealtimeClient.js`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/messages/components/GifPickerModal.jsx`
- `rora-frontend/src/main/messages/components/JoinVerseModal.jsx`
- `rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx`
- `rora-frontend/src/main/messages/components/MessageComposer.jsx`
- `rora-frontend/src/main/messages/components/SharedPostCard.jsx`
- `rora-frontend/src/main/messages/components/ThreadList.jsx`
- `rora-frontend/src/main/messages/hooks/useMessageScroll.js`
- `rora-frontend/src/main/messages/lib/attachmentTypes.js`
- `rora-frontend/src/main/messages/lib/threadPaging.js`
- `rora-frontend/src/platform/coalescedRuns.js`
- `rora-frontend/src/platform/coalescedRuns.test.mjs`
- `rora-frontend/src/platform/conversationKey.js`
- `rora-frontend/src/platform/conversationKey.test.mjs`
- `rora-frontend/src/platform/ownReadEcho.js`
- `rora-frontend/src/platform/ownReadEcho.test.mjs`
- `rora-frontend/src/platform/recovery.test.mjs`
- `rora-frontend/src/platform/reliableActions.js`
- `rora-frontend/src/platform/reliableSendPolicy.js`
- `rora-frontend/src/platform/reliableSendPolicy.test.mjs`
- `rora-frontend/src/platform/threadLoadOrder.js`
- `rora-frontend/src/platform/threadLoadOrder.test.mjs`
- `rora-frontend/src/platform/useReliableAction.js`

Added locally: `rora-frontend/src/main/contracts/c0MessagingIntegration.test.mjs`, this report and its compact evidence directory. The helper's committed SHA is returned separately to the lead; the receipt does not invent its own commit ID.
