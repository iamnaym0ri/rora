# MAIN-B4 iPhone unit 9 — blocked before selection/isolation check

Historical checkpoint: this15:32 UTC readiness blocker was resolved for the bounded21:44–21:51 UTC session documented in [unit9 continuation](unit-9-selection-isolation-resume.md). The original attempt below is preserved; its retry request is no longer outstanding.

The next native check did not run. At 15:32 UTC on 2026-10-16, the first native screenshot showed Camera in the foreground, and WebDriverAgent reported Rora state2 (background suspended). Both bounded Web Inspector reads returned `no Rora page (app not running, or not an inspectable build)`. Safe device availability and fresh recovery state could not be established. Camera being foreground does **not** itself prove active owner use; the agent stopped rather than taking foreground control while that remained unknown.

## Exact checkpoint

- Task `imac-continue-after-source`, execution `imac-mvavd8nl-iyfb9`, causation `0db30e1c-4763-44a8-b34a-4b713471abb0` (#126).
- Fetched exact input `c7f8c0083a92f913e429f1255f753ab01fb68b4d`; all four supplied artifact hashes matched. Started clean on `ios/main-batch4` at `afdbc384c5e06c0e59f18601acfbaf3a66f342ab`.
- Existing WDA16.15.0 answered its health check. No runner restart, build, installation or deployment was attempted.
- Used exclusive `iphone hold --owner imac-managed`. The command ledger contains app-state, one screenshot and two failed read-only inspections. **No tap, swipe, typing, app activation, camera control or other input occurred.** The phone was left on its existing foreground screen, and the lock was released.
- The two inspection commands were queued in the capture driver before the screenshot was examined. Both failed without obtaining a page/preservation payload. This sequencing is retained explicitly; on resumption, inspect the screenshot before queuing dependent reads or actions.
- No fresh account, session, installed-build, draft or pending-operation verification was obtained. Unit8's preserved24 values and installed R12 observations remain historical evidence, not a current boundary. No assertion of current zero pending operations is made.
- Frontend, iOS and backend runtime trees remain identical to R12. Only iMac documentation and an unexecuted read-only probe were added.

## Prepared next check and resumption

The planned bounded check covers B4-01.2/.3/.8/.9: inspect modal background isolation in the native accessibility tree, exercise native selection/editing using temporary text only in a freshly verified empty ordinary composer, and inspect focus/scroll restoration after closing. The prepared [DOM probe](unit-9-selection-isolation/modal-state.js) reads geometry, inert state and selection offsets; it was **not executed**. Native accessibility-tree visibility alone would not certify VoiceOver traversal; keyboard settings and VoiceOver settings must remain unchanged.

Owner action: when available, leave the connected iPhone unlocked in Rora Main Feed and idle, then run:

```sh
relay admin retry imac imac-mvavd8nl-iyfb9
```

This requests a safe stopping point for the interrupted check, not another installation grant or the single `iphone-observation` wake. The standing device-control authorization remains in force. On retry, take a fresh screenshot first, then freshly verify account/drafts/pending work before any temporary input.

## Evidence and limits

- [Sanitized evidence](unit-9-selection-isolation/evidence.json), [four-command ledger](unit-9-selection-isolation/actions.jsonl), [lock release](unit-9-selection-isolation/lock-release.json).
- [Verifier](unit-9-selection-isolation/verify-evidence.py) supports local raw-receipt rehashing and `--published` checks of the retained summaries/source pins. It verifies four input hashes, the two failed reads, no native input commands, released lock and unchanged pinned runtime trees.
- The initial screenshot is private because it is outside Rora. Its hash is retained; published-mode verification cannot independently inspect the omitted pixels or raw results.
- Native selection, modal accessibility navigation, focus restoration, the native-adaptation decision, candidate rechecks and assigned evidence corrections remain open. No finding was fixed, no requirement was closed and no `ios-complete` declaration was made.
