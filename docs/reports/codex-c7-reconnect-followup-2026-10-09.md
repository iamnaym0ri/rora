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

## Additional scoped repair: retry after selecting the wrong attachment

On unchanged pr-10, operation **20dcb1ce** survived an offline restart and correctly requested the same JPEG. The attached picker remained in the document while open, preserving F-I1. Selecting a different controlled JPEG was correctly refused at **04:54:50.946Z**, with no accepted send. However, the failed job retained `needsFiles: false`, so its next Retry retried the rejected bytes and never reopened the picker. The new browser continuation reproduces this: the second file-chooser event times out before the patch.

`MessagesSection.jsx` now restores `job.needsFiles = true` only for the existing `attachment_reselect` error. The failed job keeps its saved operation and caption, and Retry opens the attached input again. Both guards in the overlapping journal-recovery effect remain untouched. Four affected Chromium cases pass, including refusal followed by the original file under the same operation, attached input lifetime and online/offline row cardinality. Changed-file ESLint passes.

On installed R, an explicit restart served as a workaround to reconstitute the saved job. Reselecting the original file then accepted **318**, operation **20dcb1ce**, at04:57:51.851Z, released04:57:55.689449Z, one copy and no remaining journal action. The original file descriptor remained JPEG86239bytes/SHA25692dd8d68ad4d6ec6171d804d88497f3aa52f43826e7eb0c03a80c545f27890bb; the server returned its processed JPEG77878bytes. The source patch itself is not installed and is not physically certified.

### Separate unresolved persistence timing gap

Operation0947aa67 was visible in `localStorage` at04:50:08.893Z, then the app was force-stopped04:50:09.116Z. After restart, there was no action row or server copy; its caption and attachment reminder were restored as a draft. A later case waited an additional six seconds before stopping, and its journal survived. These observations establish a timing-dependent durability gap under abrupt foreground force-stop. Asynchronous WebView storage persistence is a plausible cause, not yet a proved implementation diagnosis. A persistence design change would affect both native platforms and requires coordinated ownership; this patch does not claim to fix it. No native storage architecture or signing/install was changed.

The helper initially filtered saved `body` instead of `text`, and another attempt clicked Messages before startup navigation existed. Their raw results and corrected continuations are retained in the Android live-window evidence. They are not additional product defects.
