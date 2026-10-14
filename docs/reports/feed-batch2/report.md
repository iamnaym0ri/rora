# Feed Batch 2 complete shared client

Current successor: IR-FB2-C01 is corrected in `review-c01/report.md`; that report and `publication.json` supersede the original Cancel reservation limitation and S2 dependency below. Accepted UI evidence is carried from independent review `273eb62d3e6c6b76edad668d0063c35de0b7ec41`. Required backend successor is S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84` / reconciliation `c2ffff8bd8221ce95fdc37ff3132f82939c28c4d`, still pending review and rollout.

Android owns this complete successor for both phones on `android/feed-repair-batch2`, based on installed R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e` / accepted C `87a255e536564adf9e940507ee41c2d2921d4b18`. Exact new C, root/frontend/backend/shared trees and changed-file inventory are in `publication.json` beside this report. The documentation publication is not a combined device-build source.

The single requirement ledger is `ledger.md`; the unabridged owner brief is `brief.md`. Android's published tap fix `0b2ce40f4e3a5d43bb69c4c7c8aa47c20c0fb013` is included. Generic Android WebView highlight is suppressed only in the installed Android root; controls' own active styling, keyboard focus and selection remain.

## Consumed review and contracts

- iMac investigation `78e7e69c49788163c26c94f1a2b76459a5f315ad`: exact platform report, companion android-handoff, and retained desired-outcome regressions read. IR-FB2-01–07 are reproduced R9 findings and now reconciled into the implementation/ledger. No independent exact-successor PASS is implied.
- Server publication `a82a1daf63ebfaa01d62c0c33d35085d391836bc`: contracts, findings and verification read. S2 implementation `802668777139f01d7ff459203352587c58a93d35`, backend tree `326959d9a5332708882c7911f99c32c0c2baed4c`, is an API deployment dependency. Deployed S remains `ad5159af8b7157ff8a38319a364ca6b833403191`.
- S2 resolves Reader descriptors, preserves permitted Showcase relative URLs, removes generic Verse/Main identity substitution and supplies canonical recovery `interaction.postId`. The old server prose overclaimed that field; this client does not waive its real acknowledgment matcher to accommodate the omission. No backend source was changed here.

## Implementation and connected corrections

Friends removes trailing row margins instead of hiding the overflow. Five-row height uses actual fractional border boxes, padding and borders, rounded outward to a device pixel. Small lists fit naturally; available-height constraints still permit scrolling for short screens, expanded rows or enlarged text. R9 restoration still verifies the actual assigned position on the current connected measurable list, preserving its target across layout changes and cancelling on user intent/dismissal/session change. A live trigger resolver handles route-return focus. Shared deferred focus cleanup has modal-ownership guards.

Search and Inbox retain their shared grip dimensions and release policy (>72px travel or >24px with directional speed>0.45, including reversal protection). Only the grip owns dismissal. Gesture cancellation now releases capture/observer/styles; animation cancellation uses the animation lifecycle API rather than a persistent inline override. Interrupted entry/settle begins at the current visual position.

Comments open at half available height. The layer anchors against the fixed viewport's bottom and existing keyboard inset, so a WKWebView viewport already shifted/shrunken is not displaced by offsetTop again. Keyboard-open safe-area padding becomes ordinary 8px padding. The typing detent measures header/composer and ordinary row geometry to aim for two short rows where possible. A very long comment does not force an unbounded detent. Grip up expands, down from full collapses, down from half dismisses; body scroll is independent. Full height respects safe areas/keyboard bounds. Geometry observes live header/footer/content changes, including asynchronous title font changes. Empty state fills only the comments body.

Verse title data already fetched by Overview is reused through an in-memory title-only account/session cache and `verseTitlePresentation`. Older reads and previous session generations cannot publish into it; it stores neither persona nor profile payload. No extra Overview poll is issued for fonts. Existing authorized recipeState presentation and native Reader/Showcase/Channel Hub projectors provide missing or role-specific fonts. Reader work-title and Verse-name roles are separate. Native default font declarations are shared with their existing recipe consumers; predefined Aesthetic uses its native Playwrite face rather than Main's different font class. Configuration re-reads on reopen when required; unavailable maps retain native defaults.

Reader now renders permitted `author.avatar.src`; all generic Main-sheet avatar rendering uses ProtectedImage, as Showcase already does. Explicit author:null remains withheld, including when a fixture supplies conflicting Main username/pfp. A Verse persona never opens a Main profile through its raw account coordinate. Avatars are 40px in the sheet; names 16px/650 and body 15px. Body family/size/line-height remain identical from pending through acknowledgment. No avatar descriptor is stringified or fetched from storage outside existing gates.

Pending comments use the final recipe renderer from their first paint and a stable row key. Unknown Verse identity is not borrowed from Main. Acknowledgment restores normal tone and canonical data, without clearing a newer draft. Recovery makes at most two automatic status-only checks per uncertain attempt; it never automatically POSTs. A compact inline retry checks status first and, only after the existing safe not-found outcome, reuses the operation ID, resource/account and exact original payload (including native parent and paired body/header ID). IME and Enter behavior remain protected. A connected transient Retry flash between POST failure and the recovery effect was found by the committed-retry fixture and removed.

Access/expiry/conflict/committed-unavailable dispositions are non-retryable. Cancel durably stops local attempts and retains the original journal; it sends no unsupported main_comment cancellation request and claims no server rollback. An unresolved stopped operation continues to reserve its resource's send slot so a fresh ID cannot duplicate it. A failure before durable submission can dismiss the local optimistic row while retaining the draft. Known canonical acknowledgment alone clears the matched journal. Recovered/reconciled native results pass the real matcher then refresh typed persona/capabilities; they never borrow nested Main user data.

Reader preview preserves its centered 80% maximum and internal scrolling. Its close SVG is centered in a 44px circular target; normal phone footer actions and Enter Verse share one row with 44px targets and a visible gap. Extremely enlarged text may wrap controls to retain access rather than clip.

Final screenshot review found a connected layer-order defect: comments used desktop z-index 3500 while the phone preview used 2147483001. The inert preview still painted over its interactive child sheet. Comments now use the existing phone overlay scale (+24); desktop layering remains unchanged. The added visual regression checks the two actual sibling layer values, and screenshots confirm the sheet paints above the preview. Focus/hit testing alone did not expose this because inert layers are excluded from hit testing.

## Focused evidence

All requests/mutations in browser fixtures are isolated; unmatched external/API traffic is blocked and WebSockets are closed. No owner phone, live account switch, send/comment, collector or protected operation was used.

- `evidence/focused-unit-tests.txt`: 46 focused tests, including R9 fractional/detached/session/user-scroll protections, packet reconciliation, comment matching/IME, durable stop, compiled-title session/stale protection, and credentialed protected-media denial/revocation/stale-response behavior.
- `evidence/layout.json`: 1/2/5 Friends rows actual scroll range 0; 6/10 show five full rows; 320×500 at 24px text retains adaptive scrolling. Centered empty body, half/full/collapse/dismiss, reversed gesture and draft cleanup.
- `evidence/lifecycle.json`: three settled Friends profile→Back returns restore 120px, live sheet focus/isolation and current opener on Close; Search result isolation/cancel cleanup; Reader supplied avatar, one-row footer/44px targets/centered X; nested Escape and 8px keyboard padding.
- `evidence/keyboard.json`: shifted and shrunken viewport coordinate proxies; two ordinary rows fit where available; 220px reading position survives expansion/collapse, content movement cannot change detents, reduced motion and retained draft.
- `evidence/presentation.json`: distinct configured Reader name/work faces, configured Showcase face, native Aesthetic face, compiled-title reuse without a new read, reopened config, delayed selection and session reset; three recipe avatar renderings and explicit-null persona isolation.
- `evidence/delivery.json`: muted→canonical typography equality, stable row key, one canonical reply, newer draft retained, IME safe, exact native paired-ID/payload retry after status, access-refused non-retryable row, durable Cancel and restart without resend.
- `evidence/recovered.json`: S2-shaped canonical postId runs through actual MainCommentsSheet/acknowledgedComment for automatic recovery and explicit retry whose status returns committed. Each makes one POST, one canonical row and typed native persona refresh.
- Retained supplied `inbox-lifecycle` and `nested-dismiss` probes carry affected shared-focus/Back evidence: exit/interruption/unmount preserve isolation, prior inert state and body lock; desktop Inbox remains nonmodal; comments and Share own one dismissal layer.
- `evidence/visual.json` and the two Reader PNGs: author-inspected 390×844 preview/discussion, including actual nested paint order (2147483024 above 2147483001). Nested Escape/Back evidence was rerun after the layering correction.
- `evidence/build.txt`: production web build plus repository-mandated prebuild gates (18 contract checks, 9,526 frozen assertions) and private-data-plane bundle assertion pass. Existing bundle-size/npm environment warnings remain. This is not a new native device build or a broad owner checklist.
- `evidence/lint-comparison.json`: changed source lint has no new errors. FeedSection retains the same four pre-existing unused declarations as exact R9; all other checked changed source files pass. `git diff --check` passes. Only the existing FeedSection legal source binding is refreshed; activation/documents/requirements unchanged. Server assembly must preserve S2's separate backend binding.

Focused units are reproducible from `rora-frontend` with:

```powershell
node --test src/main/feed/commentDelivery.test.mjs src/main/feed/feedBatch.test.mjs src/main/feed/friendsScrollRestore.test.mjs src/main/feed/packetReconciliation.test.mjs src/main/feed/verseTitleCache.test.mjs src/platform/protectedMedia.test.mjs src/platform/recovery.test.mjs
```

`prepare-probes.py` prepares the existing Batch 1 isolated fixture and retained review consumers. Start the generated local Vite config on 4198, then `run-probe.ps1 -Name <probe>` runs each probe in a fresh browser with its routes in the same invocation. Early reused CLI sessions left navigation/static requests pending; fresh per-probe sessions resolved that harness issue. The first shifted-viewport proxy incorrectly kept innerHeight unshrunk while changing offsetTop; it was corrected to the actual hook coordinate model without weakening the keyboard-bound assertion. No fixture workaround alters product timing or accepts Friends reset.

## Installed/proposed state and limitations

Both phones remain R9. Android account 30/pr-20, signing/session/drafts/data are untouched. Old draft/pending counts are historical; they are not a replacement-boundary inspection. No intermediate APK, installation, deployment, migration or environment change occurred.

These are author Chromium/isolated checks, not WKWebView/Android physical keyboard, finger sensitivity, VoiceOver/TalkBack, current viewer media bytes or owner acceptance. Native font/asset and unrelated Batch 1/R9 evidence carries only within its prior scope. Long-list fixture availability on the owner accounts and extreme accessibility combinations remain explicit. Normal-size geometry is measured; variable-height comments cannot promise a fixed row count, and adaptive Friends scrolling is intentional when necessary for access.

Independent iMac exact-source recheck, server assembly and successful authorized S2 API rollout receipts must precede an exact combined-R build. Installation then uses a safe stopping point and fresh account/session/signing/draft/pending inspection under existing authority. No owner retry is requested now.

Website W/Aesthetic remains separate and preserved. Native Verse notification delivery, Overview aggregation/preferences, generic Main-emitter mismatch and pagination/reply-continuation gaps remain deferred, not passed. Automatic deployments remain disabled. Photo312, Video323/event1928 and closed recovery proof are preserved; 0947aa67 and 20dcb1ce were never replayed.
