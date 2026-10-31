# CS6 recovery: older Main messages and definite native refusals

31 October 2026. PLATFORM-SWEEP r3, android-fix-continue, execution `android-mvw27ury-4r3nt`; input #1487 / `ab71af89-2e60-4b29-a2f2-d57ee8a0e510`.

This containing commit is **client-work**, based on `26a377b6ebbc494b25c0a4a5e0e0e80f32dca1e0`. It completes the bounded Main history retry follow-up from that checkpoint and the definite L1 refusal display in the staged Look Into native DM path. These subsets of PS-SAFE-API-912 are implemented on source and fixtures; the canonical finding and PS-3.26 remain **in progress**. This is not the complete CS client candidate.

## Inputs and verification before editing

The start check read context, confirmed the exact branch/base and twelve inherited untracked entries, read the dispatch updates together, and fetched Android/server refs. All three #1487 artifact hashes match the fetched commit. The preceding checkpoint already implemented Main sender states; it did not implement this older-history lookup or native removal display.

The client fixture remains byte-identical to `cs6-send-2026-10-31.1`, server `7152d52edfce540787acc93c25252961d1aeeed8`, SHA-256 `08e98dc0ebb45b92c20ec4d85dcd8862799c3279dd1dc295f0bf3ef9e1880e22`. New #1485 G1 source `164968b3a84e3abd01780090959e3e20acceb52c` publishes `.2`, SHA-256 `7164f25bfe6866786e7c62df7875f67097da79a4055c91b425f2fc75e0d2fba6`. Its consumed examples are identical. G1 changes owner byte access on source, not the client wire; its own-held-404 loading fallback still applies until release 2 and afterward when an object is not ready. Worker/moderator-quarantined posts retain their existing notice/denial under `.2`'s explicit limit. No server-work tree was merged or deployed.

Before changing recovery behavior, traced `reliableActions.js` and the native adapter: `allowFirstRefusal=false` prevents an ordinary upload error from proving non-commit. Only a definite/not_committed receipt yields a failed `fileRefusal`; an ambiguous earlier attempt stays unknown. Also checked the server history contract in `roraArch/contracts/messageCursor.js` and `models/messagingModel.js`: before pages use `(created_at,id)`, while since pages follow delivery order.

Criteria carry from the canonical CS6 finding and the owner's 31 October decision; client acceptance is the pinned CS6 send contract above. No new finding or severity change.

## Implemented

- **Main older-history retry:** a cached row locates the message but never authorizes a resend. The retry first reads fresh history. If absent from the newest 200, it selects the nearest newer loaded message as a history boundary, preserving the original timestamp (including microseconds) and bigint ID. Further pages use the server's `nextBefore` verbatim. At most four requests, each with a 15-second timeout, are allowed. Those are runtime bounds, not task estimates. It never synthesizes or advances a delivery/since cursor.
- The fresh result must belong to the selected thread; the caller still requires the owner and terminal failed verdict. Missing/changed rows, malformed pages, repeated cursors, failed reads, an exhausted bound or account/conversation retirement do not prepare a replacement, open a picker, upload, send or delete. An unresolved target asks the user to refresh. Rounded numeric IDs are refused as locators. The newer composer, deterministic replacement identity, status-first recovery and durable receipt-before-delete fence remain intact.
- **Staged native Look Into DM:** the exact definite L1 refusal renders the ordinary generic removal, with no original body, media, reason, guidelines link, Retry or alternate send control. The original operation, text, source descriptors and ordering remain in the journal across reload. No destructive local cleanup was added.
- A bare or ambiguous `invalid_media_bytes` upload error retains the existing unknown outcome and read-only Check delivery action, without Retry. It is not reclassified as proof of removal. Confirmed receipts retain their existing reconciliation behavior. Other CS1 size/type refusals are unchanged.

MAIN UI TOUCHED: approved CS6 Main retry's unresolved-check copy and staged Look Into native-DM removal display. No new styling, recipient visibility logic or backend contract. Selection-time scanning remains deferred; no new pre-send request.

## Evidence

**I — source and Node:** 76/76 tests pass across readRetryMessage, nativeAttachmentActions, admissionRetry, mediaAdmissionClient, reliableSendPolicy, cs1ReliableRefusal and mainAttachmentActions. Boundaries include >200-message history, microsecond timestamp ties, bigint IDs, deleted anchors, exact server cursors, missing/malformed/cyclic pages, read failures, account retirement, strict versus ambiguous native refusals, restart, immutable payloads and preserved recovery.

**C — actual-component Chromium:** 92 assertions at widths 1280 and 412, using the real MessagesSection, native submission rows and journals with HTTP/SDK doubles. Synthetic accounts 999/998, generated 8px blue PNG; zero runtime errors, external requests or real API requests.

- Older failed row found through a fresh targeted history read; one replacement operation; no deletion before acknowledgment; current composer retained.
- A released, missing or denied row and account retirement cause no replacement operation, upload, send or cleanup.
- Native definite removal and uncertain refusal remain distinct before and after reload; no duplicate POST, leaked preview, private reason or retry control.

Nine changed JS/JSX product/fixture files pass ESLint. Diff checks pass. Two screenshots were inspected (`older-history.png`, `native-removal.png`). The first browser attempt used an incorrect row selector; inspecting the actual DOM showed `data-message-id` on the enclosing div, and the corrected full pass succeeded. No product behavior was changed to satisfy that selector. Native picker opening is suppressed only by the existing localhost DEV fixture; generated files exercise onchange, not a physical picker.

Evidence folder: `evidence/cs6-recovery/` contains browser.json, node.txt, lint.txt, verification.json and the two screenshots. Prior Main sender 194-assertion evidence carries for unchanged behavior; it is not counted as rerun here.

## Carry and next step

- Continue the committed Verse/Look Into and Channel Hub sender paths: retain `_moderation` through normalization; ordinary held rendering/loading; removal handling; failed-scan new-operation recovery and cleanup. Then post-author consumers, respecting `.2`'s explicit quarantine limit. Inspect CP upload notices against their own contracts rather than silently treating text or moderator review as a scanner state.
- The grooming reason remains authorized but its exact reasons contract was not in this dispatch. Do not guess it or poll the board. Consume it when supplied.
- One final CS server-source incorporation, guarded ordinary build on the exact lockfile, and combined R3C+CS+719 client-source remain outstanding. Independent contract review, iPhone parity, both-phone proof and live recipient delivery remain unverified.
- BOUND FILES FINAL: **no**. Thirteen cumulative required hashes; only nativeAttachmentActions changed this turn, now `5b069bd082d577c3840f127967bec975e73a05cb6a5d2e133dbebd9662678c92`. Same seven mismatches, 342/349 match. `legal-binding-request.json` is current; no intermediate refresh. Server folds the latest request at final CS source under directive243.

No build, install, phone interaction, social action, migration, environment change or production action. No build/install gate was needed. Owned browser sweepcs6recovery and Vite PID43976 were stopped. All twelve inherited untracked entries remain. Backend/shared/admin stay at `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`; lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e` unchanged; activationAllowed=false and deployment guards preserved. Android's 23 findings and SWEEP-SOCIAL ledger unchanged. Skills used: **playwright**. No owner action needed to continue.

Implemented: the two subsets above, source/fixtures only. Independently reviewed: no new verdict. Installed/observed: none. Owner acceptance: no claim.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-recovery.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-recovery/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
