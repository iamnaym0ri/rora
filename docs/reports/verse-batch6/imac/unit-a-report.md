# B6 iMac Unit A — source/design checkpoint; phone round blocked

20 October 2026 Central / 21 October UTC. Managed task `imac-start`, execution `imac-mvhcm0lp-d9e47`. Scope: B6-1.01 import and B6-1.02 reconciliation, with design inputs for 1.04–1.10, 1.16 and 1.24.

**The import, exact baseline verification, source reconciliation and Reader comparison boards are available. The current physical round is not complete.** WDA failed to initialize with “Authentication canceled. Canceled by user.” The existing runner and USB forwards were stopped. No native implementation, Rora build/install, in-app touch, typed text or social test was performed. No P2 or O acceptance is claimed.

MAIN UI TOUCHED: none.

## Exact source and preservation boundary (C)

Created and pushed `ios/verse-b6` from `dec33f2181d378b97cae4d62e7281a672d27692d`. A diff excluding `docs/` is empty against `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da`. Full frontend, shared, backend and both native tree hashes are recorded in [source-verification.json](evidence/unit-a/source-verification.json). This publication changes documentation only. Legal bindings and `activationAllowed=false` remain untouched. No deployment, environment or database action occurred.

The unrelated untracked B5 note `docs/reports/main-batch5/ios/device-readiness-20261020.md` was read as historical context and left untouched/uncommitted. No other worktree was changed, reset or cleaned.

The earlier iPhone receipt is at `ios/b5-owner-fixes` commit `5580cc29d5c5073c6e3b68884c0b8f16c89c4e1f`, `docs/reports/main-batch5/ios/owner-fixes-2026-10-20/report.md`, Pass 2. It records source `dec33f21`, ZIP SHA-256 `d9b568b7392846110806912e87d7d53f8b2ce434506afeaa8f6d2c86dcdf5f85`, certificate `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`, install 2026-10-20 19:58:28Z, account 28 with 30 drafts and 3 failed actions. **These remain historical observations. Current installed assets, signing, account, drafts and pending work were not freshly verified in this blocked attempt.**

Owner availability #565 is standing, subject to fresh connected/unlocked/not-in-use checks. `check_go(ios-build)` returned go=true before invoking the existing WDA runner via `test-without-building`. There was no Rora build or install. CoreDevice reported paired, wired, connected, booted iOS 27.0 (24A437), developer mode enabled. This does not prove UI automation authorization, unlock or absence of owner activity. The runner log and cleanup are in [device-blocker.txt](evidence/unit-a/device-blocker.txt). Final foreground surface could not be confirmed; no claim of a fresh return to Feed is made.

## Investigation import (B6-1.01, C/I)

Read-only import from `/Users/josh/Projects/rora-verse-reader`, HEAD `ce477fc694f2805db541b2a8eec67dae869cd584`. [Provenance](../investigations/imac/PROVENANCE.md) and [manifest](../investigations/imac/import-manifest.json) cover 138 copied files: seven reports, the synthetic prototype, the evidence index and measurements, all annotated boards and their synthetic capture set. No `.spec.ts`, product tree or executable evidence tools were imported. No code from the old product tree was built or run. Cached Playwright tooling was used only to render the new local documentation board.

The historical investigation's absent lane notice, suggested `verse/*` branch and ownership claims are superseded by B6. Its source and browser evidence remain useful, but its production references and privacy/authority conclusions are not fresh release evidence. Its P2 priority labels must not be confused with B6's physical-pair evidence code.

## Reconciled findings for Android (B6-1.02, C with historical I)

The [exact B5 delta](evidence/unit-a/b5-reader-delta.patch) preserves the newer work. All four Reader CSS files, `useReaderRuntime.js`, `ReaderDialog.jsx`, the presentation registry/catalog and the launcher JS/CSS are byte-identical to the investigation base. The three roots and shared row component differ only in their Share icon import. `ReaderView.jsx` additionally has the B5 `timestamp` and `editedSuffix` integration. Those props, shared discussion/controller behavior, current Share and reliable actions must be preserved.

| Finding | Current source and expected behavior | Evidence and confidence |
|---|---|---|
| B6-A01 · 1.05 · list/work position | `useReaderRuntime.js:418` opens a work and changes URL/state without position save/restore. All roots reuse `.rd-scroll`. Work should start at its title; Back should restore the correct live list. | C, unchanged relevant implementation. Historical I R-01 measured list-offset inheritance and lost return position. Not freshly reproduced on either phone. |
| B6-A02 · 1.04/1.05 · root exit | `verseNav.jsx:982` still seals unstamped Back through the self-Verse guard. Existing `returnToDeepLinkOrigin()` is an exception and must survive. Root exit should reach the stored Main origin without a re-entry loop. | C; historical I R-02. Do not generalize the sealed-root finding to every Main deep link. |
| B6-A03 · 1.04/1.06 · launcher isolation | The floating launcher uses z-index 220; `ReaderDialog` inerts siblings inside its own parent, not the external launcher. Reserve a bar slot and isolate all background controls while modal. | C; historical I R-03 collision evidence. Current phone interception not claimed. |
| B6-A04 · 1.06 · outer WebView | `RoraMainScrollPolicy.swift:4` holds Main and Main profile, explicitly excluding `/verse/...`. Existing Reader DOM overflow containment is present. Whether focus moves the native outer WebView is still unknown. | C hypothesis only. No native widening is justified until measured; preserve B4/B5 hold. |
| B6-A05 · 1.07/1.24 · reading fit | Reader styles retain the horizontal fixed-height page and Focus toolbar. Owner's target is continuous phone reading and fitted optional Focus. | C, historical I R-07/R-08. No current font-scale or device-fit pass. |
| B6-A06 · 1.08–1.10 · useful arrival | Roots retain the same hierarchy; historical synthetic dense archive put Ink's first work at 1,519px for a member and 1,845px for an owner. Recompose per layout rather than copy one home. | C plus historical I only. Values are not current production geometry. See three boards. |
| B6-A07 · 1.16 · phone panel | `commandPanelBlock.jsx:525` focuses search for operator tier. Full phone page, nested Back and capability-specific tasks are required. Preserve its added owner-only `VerseCommentsSetting`. | C and historical I. No physical keyboard opening reproduced this turn. |
| B6-A08 · 1.02 · observation side effects | `useReaderRuntime.js:1252` posts work presence immediately and every 25 seconds while visible. | C; a work open is not HTTP-read-only even if no social control is tapped. Record normal presence when observing; use isolated fixtures for fabricated activity/mutations. No work was opened here. |

These findings guide the first slice; they do not certify a fix. Current channel/showcase inventories and physical reviews remain later assigned work, with no invented coverage from Reader.

## Physical matrix: every missing check remains explicit

| Required observation | iPhone this attempt | Android |
|---|---|---|
| Arrival and useful first work, visible identity | Unverified: automation authorization failed before capture | Pending Android's current observations |
| Root exit, deep Back, Main re-entry | Unverified | Pending, including hardware Back |
| Collection → work → same collection position | Unverified | Pending |
| Command page/index navigation and nested Back | Unverified | Pending |
| Discussion focus, keyboard dismissal | Unverified | Pending |
| Editor focus moving the outer WebView | Unverified; DOM containment is not proof | Pending relevant inset/keyboard evidence |
| Modal isolation and focus return | Unverified | Pending |
| Safe areas and large text | Unverified; simulated 47/34 is not iPhone evidence | Pending |

No Android source was consumed as a physical receipt in this task. The board was read for current controls, not polled for results. P2 stays open. Missing live layouts/roles should use isolated fixtures, not joins or new real content.

## Ready for the next turn

[Reader direction](reader-direction.md) and [comparison board](boards/reader-direction.html) reconcile V13/V14, identity, Ink/Paper, Share/Send icons, the versioned appearance contracts, truthful outcomes and the Main seams. The Broadsheet compact-title trade-off is ready for the coordinator's visual checkpoint; current phone evidence must accompany it before calling that round complete.

Prepared next capture sequence: fresh installed-asset and preservation hashes; current native screenshot/target before each input; Main origin → Reader root → existing work → discussion focus/dismiss → command navigation → Back → collection → Main; sampled viewport/outer geometry with native capture; safe-area and permitted text-scale checks; final preservation comparison and Feed. Do not send, save, share, join, change network or touch legitimate draft content. Where a handler creates a journal row or presence, record it rather than calling the journey side-effect-free.

**External prerequisite:** owner unlocks the iPhone with the passcode, leaves Rora on Main Feed at a safe stopping point, and permits the UI Automation authorization prompt if shown. Then run:

```sh
relay admin request VERSE-B6 1 iphone-observation imac "iPhone unlocked on Rora Feed and available; UI Automation prompt accepted if shown; resume the bounded Reader evidence round"
```

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” No prompt was successfully captured here; the explicit XCTest authentication rejection is the reason to stop rather than keep driving the device. `check_go` allowed the action; this is a device authentication failure, not an automatic relay approval rejection.

## Verification and status

- C: base/code equality and historical source delta recorded; authored paths limited to B6 docs. Main, native, backend and shared source unchanged.
- I: current `readerLayoutSelectionContract.mjs` — **35 passed, 0 failed**. Imported 138-file byte/hash manifest checked; local comparison board rendered with all eight images loaded. These are contract/docs checks, not phone proof.
- P2: incomplete; iPhone authorization blocker and Android evidence dependency remain. D: not applicable. O: pending.
- Implemented: documentation import, reconciled source/design checkpoint. Independently reviewed: no B6 source review. Installed and observed: no new installation/observation. Fixed product defects: none. Owner accepted: none claimed.

Fresh session entry: [iMac index section](../index.md#imac). Resume from these files without repeating the import or changing unrelated B5 material.
