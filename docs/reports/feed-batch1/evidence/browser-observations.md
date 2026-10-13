# Isolated browser observations — Feed Batch 1

These are recorded observations from Playwright CLI against local Vite at 127.0.0.1:5193, Chromium 390×844, fake viewer 1001 and isolated mocked API responses. No real owner account is signed into this browser. Native-device coverage is pending. The CLI probes are included beside this file; use `run-code --filename <probe> --raw`. `boot.cjs` derives the existing visual helper/recipe fixtures and corrects their like endpoint to the published `/like` contract. Temporary `inboxFixture.jsx` mounts the actual Inbox with delayed callbacks; it must be served at its original `rora-frontend/output/playwright/feed-batch1/` location because of relative imports. Copy probes there for replay, run boot, then the relevant checks. Probes model specific sequences and are not a new broad suite.

## B1 Search/history

`search-history.cjs`: displays newest/second/third; simulated touch left-swipe reveals an empty-text circular X (50% radius, rgb(207,116,124)), accessible as Remove recent search. Deleting newest reveals second/third/older. Other-account history is untouched; swipe does not dismiss.

`search.cjs`: 24-row stress response fully scrolls (172px viewport, 1674px content, scrollTop 1502). Slow query response cannot replace fast query results. This deliberately stresses beyond the API's real max 20; no server pagination claim. Thin grip has transparent 36px-high hit region. `gestures.cjs`: dragging results does not dismiss; reversing the handle drag cancels; upward completion enters closing state before removal. Focus returns to the trigger without touch outline; empty results show No results found. These pointer/DOM tests do not prove trusted native touch/IME.

## B2 Friends/layout/navigation

`friends.cjs`: ten rows, scrollTop 200; opening Friend 2 profile then browser Back restores open Friends at 200. Explicit X plus reload does not reopen. Navigation context code also retires session-owned snapshots (Node test).

`layout-motion.cjs`: normal list height 539px versus measured first-five span 538.828125px; total content 1098px. With simulated 400px available height / 444px keyboard inset and root font 24px, sheet top 12/bottom 400; list is independently scrollable (244px visible,1157px content). This caught and fixed animated max-height overshoot. Screenshot `friends-small-large-text.png`.

## B3 Inbox

`inbox.cjs`: callbacks delayed 550ms. Double activation causes one read or refresh; read pending is announced, confirmed success appears, failed read has visible error and no success check. Refresh spins only during its promise. Handle 104×36, visible grip 3px. `inbox-layout.cjs`: delete color normal→red→immediately normal after cancellation; 24px root font wraps six pills within 366px (no horizontal label overflow), bar 64px; settled success color rgb(112,181,139). Screenshots `inbox-success.png`, `inbox-large-text.png`. Parent fixture retains its earlier mock error deliberately; these are no-op callbacks, not live inbox mutations.

## B4 Reader preview/like/save

`layout-motion.cjs`: clicking non-control card padding opens preview; equal top/bottom spaces 84.40625px; maximum 675.2px at 844px viewport; internal long-text scrolling; one Enter action. Screenshot `reader-final.png`. `negative-actions.cjs`: refused like rolls back to two/unliked, overlapping activation blocked; lost response causes authoritative feed read with no second POST. `save-share.cjs`: Reader native desired-state PUT acknowledged Saved; overlapping activation causes one save; nested save does not open preview.

## B5 Comments

`comments.cjs`: composition Enter/229 causes zero POSTs; Shift+Enter remains multiline; ordinary Enter sends once. Immediate muted row exists, acknowledgment retains text, newer composer text stays. Sheet is 422px high with composer bottom 836. `comments-late.cjs`: delayed empty read cannot erase an acknowledged row or flash empty state. Keyboard proxy (400px available) gives 200px sheet, top200/bottom400, textarea348–392. Screenshots `comments.png`, `comments-keyboard-proxy.png`.

`native-comments.cjs`: exact Reader20/work reader-1; first empty native page advances `?cursor=filtered-page`. Lost POST acknowledgment recovers via main_comment with one POST, paired body/header ID, same outer DOM row and newer draft preserved. Native typed read restores Reader persona; Main recovery username is never shown. Disabling native write capabilities retains readable comments and disables submission. Screenshot `native-comments.png` includes a web-host connection notice caused by the local lost-response fixture, not evidence of the native notice host.

`negative-actions.cjs`: exact Showcase30/work showcase-1 returns two native rows with one management-control set; denial keeps reply text and parent across dismissal/reopen. Screenshot `showcase-denial.png`. Generic Aesthetic, Reader and Showcase have rendered checks. Atlas/Discovery/other generic renderer plumbing is source/build checked, not a separate interaction certification.

`legacy-reply.cjs`: R7 generic text/reply imported; Cancel reply then full reload retains text without resurrecting the old parent. Account/work recovery boundaries, retry after restart, receipt denial and age/attempt bounds have focused Node coverage. Real cross-account device UI acceptance remains pending.

## B6 Motion/feedback/cleanup

Handle reversal/animated exit is covered by B1 and Node release-policy tests. `layout-motion.cjs`: reduced-motion sheet computed transform none; closes within the short fade, zero inert leftovers/body overflow restored, focus returns to Friends trigger. `save-share.cjs`: black Saved pill mounts directly in BODY, around52px top (measured48.48px during entrance); successful clipboard emits one Copied pill. Dismiss/reopen while a mocked share is pending prevents duplicate POST. A subsequent intentional confirmed mock send emits Sent to Mock Friend. Zero overlay/inert/body-lock residue after close. Two intentional mock sends total; no production send. Screenshot `save-share-confirmation.png`.

Native chooser completion/cancellation produces no Sent path in source; real chooser, clipboard OS notices, safe-area offsets and assistive announcement are platform-review items. Existing error notices remain under their current host; only the requested action confirmations use the shared new pill.

All results above are isolated checks, not installation or owner acceptance. Where an early probe failed from a selector/fixture mismatch it was corrected and rerun. Actual product findings (five-row mounting measurement, max-height overshoot, red transition, history display cap, legacy reply clearing) were repaired and retested. No unfiltered console/trace dump or owner data is included.
