# C7 Android reconnect follow-up

## Confirmed defect on the installed candidate

Installed **pr-10**, R `b4642c052118e47f296f9373b494e0deb673d1ae`, revision1, remains unchanged. This source branch starts at accepted C `f489267a4a880f18618bd6e473f41e50339fa352`; it is a proposed follow-up for coordinator integration, **not a replacement installation or release receipt**.

During authorized C7-A on the A16/account30, a cold launch with Wi-Fi and mobile data off displayed “Rora can’t be reached” without signing out. Networking was restored at **2026-10-09T04:35:19.657Z**. The WebView reported online, but the unavailable screen persisted through04:35:50.160Z. Foregrounding at04:36:30 recovered the existing account; `/me` returned200/account30. No Retry button was pressed, no data was cleared, and both network settings were restored.

`Protect` previously made one coalesced request per online event. Android can report online before its connection can reach the API. If that first attempt fails, no later network event necessarily arrives. A fixture-driven browser test reproduced the gap: one request occurred where recovery required a second, and the unavailable screen stayed in place.

## Scoped fix

`rora-frontend/src/pages/Components/protect.jsx` retains the existing `/me` authority and coalescing. An online event can now schedule up to three further attempts after2,5 and10 seconds. Requests remain sequential; another offline event cancels the pending timer. Leaving the unavailable/warm-offline state disposes the timer, including authoritative restriction and sign-out outcomes. No account classification, response contract, backend function, storage or production configuration changed.

## Verification

- **Negative proof:** new transient reconnect case failed against accepted C: expected a second attempt, observed one. `reconnect-negative.log`.
- **PASS:** six focused browser cases: immediate and transient-first-failure reconnects each respect active, banned and anonymous results. `reconnect-focused.log`.
- **PASS:** bounded failure case stops after four total requests and retains the unavailable screen without a password form. `reconnect-bounded-final.log`.
- **PASS:** ESLint for the changed component. `reconnect-eslint.log` (empty success output).
- Initial bounded-test harness used virtual `runFor(60000)`, executing a minute of animated background frames and exhausting the test timeout. Changed the test to `fastForward`, then reran only that remaining assertion. `reconnect-bounded.log` is retained as the harness timeout, not a product failure.

## Remaining verification and integration

The proposed code is not installed on either phone or deployed. The coordinator must incorporate this exact scoped change into a revised combined candidate if accepted; existing R receipts must not certify that new code. Repeat the affected physical cold-start/reconnect case on that revised candidate. Other C7-A cases continue on unchanged R.

Evidence: `docs/reports/codex-c7-reconnect-followup-2026-10-09-evidence/`.
Android live-window report: `C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08.md`.
