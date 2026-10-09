# Android C7-A R2 — owner PAUSE handoff

**PAUSED.** Owner stopped testing/development because the coordinator is unavailable, and requested readiness to report when it returns. Cleanup completed **2026-10-09 22:18:39.098 UTC**. No automatic resume, watchers, sends, builds, installation or deployment.

## Coordinator status packet

- Installed Android **pr-12 / R1605270d40847ee95a9d9c869b7c0fa3496cd683 / Ccaf423b2f4fd4d6ab202467500c793b26f311a9c / revision2**, combined frontend **21f1ab9f43597c8418f3456e8425e307145f4cd1**, unchanged. Production remains compatible R1. Existing installation receipt stays authoritative.
- Fresh recovery proof:534e3158→319 after strict preparation/force-stop/reselection;2698d2b2 strict attempt recovery followed by confirmed cancellation, aborted/repeated local removal with truthful UI and no send;73c885e3→320 after a scoped lost successful response;58ba8c2f→321 video with concurrentdb37a665→322 text. Server confirmed exact cardinality/cancellation. Offline reconnect and measured Back anchor passed.
- Incoming video **323 / ef83ce92… / event1928** is **PASS**: one acceptance/receipt/provider delivery, native identity match, owner saw one notification, one tap opened thread210 and correct video, advancing decoded playback and seek/206 passed. Do not repeat. Photo312 stays closed;0947aa67/20dcb1ce never replayed. Banner/sound/vibration were not separately certified.
- **R-JUMP fails on installed R2** under a reduced-motion WebView override: reached bottom, then337.6px gap from late layout. Source fix already published before PAUSE: **8d7dac39fa3d1f184936b67b1d6423c270127b42**, frontend **0189f23b7545fe5ba32315900edc5c7eac4e9595**, guarded `android/c7-reconnect-fix`; documentation head **979b99b16377640bb4a935dcef8480352f695415**.16 affected Chromium cases,13 contracts and hook lint pass; old runtime fails the new two-mode reproducer. Automatic latest scrolling is explicitly covered. Proposal is not installed or deployed; matching iMac review and a coordinated combined candidate remain pending.
- **R-EDIT is unresolved, not a confirmed additional source defect.** Owner saw Save/Cancel hidden after a helper scrolled/refocused the field. A corrected normal-autofocus path produced visible bounds above keyboard; owner confirmation was outstanding when PAUSE arrived. No keyboard code changed. Resume with that distinction; do not repeat the faulty helper or carry its initial PASS as full layout certification.
- Pending-action migration remains NOT_RUN because no real pending action existed before upgrade. Timeout/late deletion and other cancellation variants have isolated source evidence, not full fresh physical coverage. Camera, accessibility sizing/TalkBack, counterpart call and destination export remain unrun in this R2 window; privileged/account cases remain C7-S.

## Safe parked state

`r2-window-1/pause-cleanup.json` records: original account30 session hash unchanged; both original draft key/value hashes unchanged in legacy and durable stores; zero pending actions; test edit cancelled without saving; no send during cleanup; video paused; app at Android Home; no CDP forward or temporary observer. Wi-Fi/data restored1/1, animator preference restored to original absence, WebView reduced-motion override cleared. All worktrees retained. Owner files `.claude/settings.json`, `docs/parking.md`, `docs/parking2.md`, `docs/parking3.md` and the unrelated untracked report were not included in commits.

Native notification capture ended22:00:04.473; tap observer ended22:08:04.065. Server collector stopped at deadline22:06:14.469, confirmed by owner relay. No collector may restart on its old readiness receipt. Outstanding async physical requests are suspended by PAUSE.

## Resume order

1. On explicit owner/coordinator resume, report the status packet above. Read current handoff/receipts once at that boundary; preserve pr-12 and all existing data. Do not infer resume from a late answer to a previous async question.
2. Resolve the edit-layout observation through the normal UI/autofocus path, without extra field scrolling; obtain owner observation and capture native keyboard-cover/body/control bounds if needed. Treat any correction as new source requiring review, never as installed R2.
3. Have iMac review exact scrolling source8d7dac39 and the real failed/passing evidence. Coordinator/server decides the next combined candidate; preserve server test correction and all earlier runtime fixes. No interim APK or source substitution.
4. Continue remaining independent physical cases when authorized. New measured message cases need fresh owner-relayed SERVER_WATCH_READY; incoming323 and photo312 are already closed. Calls require an explicit owner-relayed counterpart cue. No historical replay.
5. On an agreed revised install, rerun affected auto/latest scrolling, Back/late media, immediate Jump in both motion modes, user takeover, older paging and edit exclusion. Carry unaffected R2 evidence within its limits.

## Main files and worktrees

- Main case report: `C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-r2-window-2026-10-09.md`.
- Pause handoff: this file.
- Current receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-c7-a.json`; detailed ten-case ledger: `android-repair-rerun-plan.json`; proposed source: `android-repair-source.json`.
- Actual R2 physical evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r2-window-1/`.
- Source repair report: `docs/reports/codex-c7-latest-scroll-2026-10-09.md`; source evidence: sibling `r2-latest-scroll/`.
- Primary worktree `C:/Users/Joshua/projects/rora-android-testing`, branch `android/phase8b-device-testing`; repair worktree `C:/rw/c7reconnect`, branch `android/c7-reconnect-fix`; exact installed-R2 build worktree `C:/rw/c7r2`. Preserve all other worktrees too.

This handoff preserves a paused investigation. It is not an all-cases pass, candidate acceptance or beta-ready declaration.
