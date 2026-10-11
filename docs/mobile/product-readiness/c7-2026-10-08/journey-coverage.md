# C7 journey coverage — current R5

Candidate R `73e1f01db954f3ff482d79ee545d76d8c688e412` / C `afe687f6a2f644bf8d8d277c134998f3ec97de11`. Android **pr-15 installed/preflight PASS**; physical **14 scoped PASS,2 FAIL,6 NOT_RUN groups**. Overall affected acceptance is **not PASS**. Counts refer to the22 platform receipt groups, not22 independent end-to-end journeys. iPhone's last verified installation remains R4; no fresh R5 receipt or physical result was supplied with this cue. Android safe handoff enables iPhone's existing authorized turn once owner confirms connected/unlocked and its own safe boundary/preflight passes.

| Owner journey | Android R5 scoped result | iPhone status | Boundary/limit |
| --- | --- | --- | --- |
| Start and rotate the app | 2 PASS | Pending own R5 install/preflight and results | Portrait/source lock applies to Rora; external Android activities outside its guarantee. Camera/file/photo commands did not separately certify DocumentsUI. |
| Open an existing video and return | 1 PASS, 1 FAIL | Pending own R5 install/preflight and results | Fullscreen expansion PASS; system Back FAIL. On-screen exit and inline playback not re-certified. |
| Browse the inbox safely | 4 PASS, 1 NOT_RUN | Pending own R5 install/preflight and results | Normal fontScale1.0 only. Existing row layout fixture-limited; no invitation or live Read/Dismiss/Accept/Decline. |
| Open Look Into, visit Verse and return | 2 PASS, 1 FAIL, 1 NOT_RUN | Pending own R5 install/preflight and results | Existing name only, no extreme-long-name fixture. Return context FAIL; wrong-thread claim unproved. |
| Edit an owned message, then Cancel | 2 PASS, 1 NOT_RUN | Pending own R5 install/preflight and results | Main and legacy ordinary Edit-Cancel PASS; menu closes IME, so continuous-IME/tight-scroller and native renderer remain untested. Edit Save excluded. |
| Use normal gestures and focus | 1 PASS, 1 NOT_RUN | Pending own R5 install/preflight and results | Owner pinch and controller double-tap plus ordinary gestures PASS; broader accessibility/enlarged text deferred. |
| Lose connection, retry and recover | 1 PASS, 1 NOT_RUN | Pending own R5 install/preflight and results | Reliable zero actions before disconnect/reconnect. Phone503/rate-limit NOT_RUN; retained source/mock evidence only. |
| Finish and park safely | 1 PASS | Pending own R5 install/preflight and results | Account30/session/three draft hashes preserved;0 actions; settings restored to fresh resumed baseline, auto-rotate1; Home and no hooks/forwards. |
| Separately coordinated messaging/call/mutations | 1 NOT_RUN | Pending own R5 install/preflight and results | No new authority: missing fixtures and measured windows remain explicit. |

Physical case identifiers and evidence are preserved unchanged in [android-r5-physical.json](android-r5-physical.json); installation remains separate in [android-install.json](android-install.json). One current [findings ledger](findings-ledger.json) holds expected behavior,reproduction,root-cause status,affected surfaces and closure evidence. [Server reconciliation](../../../reports/codex-c7-server-android-r5-reconciliation-2026-10-11.md) records the evidence checks.

Device leads investigate deeper technical behavior and publish one coherent reviewed repair batch. Owner retries meaningful repaired journeys; avoid a candidate cycle per cosmetic observation. R5 remains installed/current until a reviewed successor is assembled and a coordinated transition occurs. iPhone can check unaffected behavior before Android repairs are complete, starting with actual iOS27 orientation and recording applicable return/fullscreen behavior.

No watcher,SERVER_WATCH_READY,send,call,Edit Save,live inbox mutation or recovery-fault window is opened by this method. Broader accessibility/enlarged text, extreme names, invitation/native Look Into fixtures and server A4/A8/A9/account-session obligations remain explicit. Preserve Photo312,Video323/event1928 and all closed correlations; never replay0947aa67 or20dcb1ce.
