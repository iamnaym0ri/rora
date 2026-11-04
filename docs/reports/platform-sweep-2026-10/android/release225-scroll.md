# Release 2.2.5 — W-20 chat arrival count and own-send navigation

W-20 is implemented on source and verified in isolated fixtures for Main DMs, Look Into messages and the three Channel Hub layouts. The jump control appears when reading above the latest messages, shows a count of newly observed incoming messages, and returns to the bottom. An explicit Send follows its outgoing row. Independent review, physical Android/iPhone parity and owner acceptance remain pending.

Task `android-fix-continue`, execution `android-mw1d9ud3-bne1a`, input #1888. Exact base: `bb90a9d63103c8da7ae4df2873a1053f8aca31da`; source: the commit containing this report. The remote base was fetched and all seven supplied artifact hashes matched. The tracked tree was initially clean. All 14 pre-existing untracked paths were preserved, including the two prior root Playwright snapshots. Only this turn's files are staged.

Criteria: owner walkthrough W-20, 3 November 2026; existing receipt-first recovery and account/identity boundaries; 48-pixel control requirement. W-20 is source-implemented/fixture-verified. PS-3.11 remains `in_progress`: this is one client-work checkpoint in the continuing package, not a release or batch completion.

## Findings and implementation

The existing Main scroll hook exposed an uncounted jump control only beyond its larger distance threshold. Its newest-own-row heuristic could move the reader on a late own-send acknowledgement. Channel Hub's mounted message lists had no equivalent shared arrival-count behavior. The change reuses the existing message scroll hook and each layout's existing scroller; it introduces no second scrolling container or new API.

`messageArrivals.js` maintains a server timestamp boundary and IDs at that boundary. Initial history, refreshes, older-page prepends, duplicate IDs, removals and own rows do not count as incoming arrivals. A bounded history window can count newer visible rows even when its length stays constant. Pending rows are excluded from the timestamp boundary, so a local clock ahead of the server cannot hide the next incoming message. Main user IDs and Verse subaccount IDs are checked separately.

This is a **local new-message count for the authorized rows observed by the client**, not a server unread total or an estimate of unseen messages outside a bounded response. W-09 server unread totals remain a separate package item. The visible badge caps at 99+; its accessible label retains the full observed count.

`useMessageScroll.js` resets the count and boundary when the account, conversation or readiness changes. It shows the jump control once the reader leaves the existing 120-pixel latest-message threshold. Incoming messages preserve the reading position when scrolled up, and follow only while already at the latest position. The count clears on jump or a manual return to the bottom. Empty history now participates in the same initialization.

Main and Look Into's valid send paths explicitly request bottom navigation before inserting their outgoing row. The hook keeps following late React layout and media sizing, including durable pending rows outside the canonical message array. An older reading-anchor restoration cannot override that explicit destination. A later acknowledgement after the user scrolls away neither counts as incoming nor drags the reader back. Existing send persistence, payloads, authority checks, retry handlers and receipt-first recovery are unchanged.

`useChannelMessageScroll.js` adapts the same behavior to the actual Switchboard, Stage Rail and Community Map scrollers. It wraps the existing composer action without replacing its transport or permissions. All phone layouts use their existing ChannelHubPhone/Switchboard path; the two alternative desktop roots also receive the behavior. Switchboard's older-history jump uses the existing `showLatest` action. Older-page projections are not treated as live arrivals.

`ChatJump.jsx` renders one 48 × 48 control and count badge. Main keeps its existing appearance with the larger target. Hub colours come from its Verse theme variables. A browser screenshot exposed an inherited phone button reset that hid the new control's background and border; the selector now preserves that themed surface, and the browser check asserts it. Scroll animations respect reduced motion. Conversation replacement, readiness changes and unmount cancel pending smooth-scroll work; a pointer, wheel or keyboard takeover releases following.

One inherited test-fixture mismatch was confirmed on the exact base: the Look Into return-validation test extracted the current send handler without providing its existing `savedDraft` dependency. It failed with `ReferenceError: savedDraft is not defined`. The harness now supplies an empty draft and includes the new jump callback in its existing zero-write assertion. This repairs the fixture and strengthens the guarantee that an unvalidated return cannot cause navigation or mutation; no product authorization was weakened.

## Verification

I/C — source and isolated fixtures:

- **51/51 focused Node tests passed**, zero failures or skips: arrival identity/boundary cases, older history, send-copy retirement, actual Look Into return handlers, layout registry and composer adapter contracts.
- **Focused lint: 0 errors, 4 warnings**. Two inherited alternative-layout export warnings and two dev-fixture Fast Refresh export warnings are recorded; no warning-free claim.
- **13 Chromium scenarios passed**, with zero page errors. Eight matrix cases cover all three actual Hub layout roots at 390- and 1280-pixel widths, plus Main and Look Into at 390 pixels. Each checks initial bottom, scrolling up, incoming batches, stable reading position, refresh without count inflation, jump/reset, one explicit send, late own acknowledgement without hijacking, account reset and zero API transport calls.
- Four boundary scenarios cover empty history, incoming batches, bounded 100-row replacement, 99+ display, older-page exclusion, late media sizing, channel replacement and interrupted/unmounted smooth navigation. A separate restored-anchor scenario preserves message 15's reading offset on entry, then confirms that explicit Send owns the destination even when an 800-pixel media block arrives later.
- The actual controls measured **48 × 48**. The phone Hub control retained its visible theme background (`rgb(21, 21, 22)`) and 1-pixel border. Screenshot `hub-count.png` was inspected.
- Main's fixture uses the real scroll hook, jump control and composer with a shell wrapper; it does **not** mount the full MessagesSection app. Look Into uses its actual conversation component. Hub uses the actual presentation host/layout roots. Work-discussion comments are a separate composer and are not runtime-certified by this chat fixture. Synthetic browser events do not certify physical touch, hardware Back or IME behavior.
- **Guarded ordinary `npm run build`: exit 0**, after relay `check_go`. Command Panel isolation 17 clean files; operations 18/18; freeze 9813/9813; Vite 3006 modules. Private-data-plane guard: 94 text assets, zero forbidden findings. Entry asset `index-BzSDLd9e.js`. Ordinary chunk-size and mixed-import warnings are retained in the log.
- All **357 legal source bindings match**, `activationAllowed=false`; no bound source file was changed. Lockfile SHA-256 remains `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. All three Vercel deployment guards remain false. Unique fixture markers are absent from the ordinary dist. Diff whitespace checks pass. No exact-head CI claim.

Focused test command:

```powershell
node --test rora-frontend/tests/message-arrivals.test.mjs rora-frontend/src/main/contracts/olderHistory.test.mjs rora-frontend/src/main/contracts/sendCopies.test.mjs rora-frontend/src/main/contracts/lookIntoReturnRefresh.test.mjs rora-frontend/src/blocks/features/channel-hub/presentation/__tests__/channelHubLayoutRegistry.contract.mjs rora-frontend/src/blocks/features/channel-hub/runtime/send/__tests__/composerPresentationAdapter.contract.mjs
```

Fixture: `rora-frontend/tests/fixtures/sweep225-scroll.html`, with synthetic accounts 900001/900002 and transport methods that throw/count if used. No live content or credentials. Results, scripts, baseline failure, logs, input hashes and screenshot are in `evidence/release225-scroll/`. This turn's browser `sweep225-scroll` and Vite server on port 5193 were stopped. Other sessions were not touched.

## Handoff and limits

MAIN UI TOUCHED: approved W-20 Main DM/Look Into jump control, count and explicit-send navigation; existing Main control target grows to 48 pixels. Hub retains its Verse theme.

SWEEP-SOCIAL delta: zero. No phone access, APK build/install, live request, social action, upload, email, migration, production or environment change. No reversal owed. A16 preservation remains historical: R2.2.4 installed, account 30 with six drafts/session/push preserved at the last read; fresh preservation is required before any future device step.

Skills used: Playwright, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`.

Grouped board updates were read once through #1889. Server #1886 at `7b7ffd6c384a27fac384fd246d4a84fc632cc174` is an incomplete provider-GIF checkpoint, not a new W-20 dependency. No server source was merged. `HUB_PROVIDER_GIF_RELEASE.enabled=false` remains in place pending reviewed incorporation. Existing W-17 analytics rejection catch was already delivered at fa8c6235.

BOUND FILES FINAL: no for the package. The cumulative legal-binding request is current, with no intermediate fold requested.

Next: coordinator reviews this W-20 delta; Android continues a coherent Main feed/DM navigation chunk (W-01/W-03/W-12), then remaining walkthrough/carried items and reviewed server incorporation. The full fix client-source precedes one iPhone physical parity; W-18 call UI remains last. Physical parity must check native scrolling, new-message counts, own Send, late acknowledgements, interruption and conversation switching across Main, Look Into and Hub. Source/fixture verification does not claim installation or owner acceptance.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-scroll.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-scroll/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
