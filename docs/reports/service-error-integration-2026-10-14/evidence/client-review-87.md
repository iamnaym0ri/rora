# Direct Android/server handoff — exactC service-state review

**CHANGES REQUIRED** for C`ea5721e1b3aaecff3635caa450956699022a62ca`, frontend42d544298cb6ebac5edf5216ea1de1928a02c99e, roote41531263bf78880058dfe9a90d07403f2d24382. Publication reviewed8afe8621fdb955530e674e38d77ec179a090b6e0.

Android owns the corrections:

1. **IR-SVC-01/P2:** serviceNoticeStore.fail ignores newer non-notifying HTTP errors.503→403/422/429 leaves the stale503 outage active. Reconcile only the matching current read's terminal response; preserve other outages, cancellation/old-response protection and action journals.
2. **IR-SVC-02/P2:** WebKit pointer activation→service notice→dismissal returns toBODY after settling, despite a live Read Feed button. Keyboard Enter restores it. Capture/resolve a safe live return target without stealing newer modal/editor focus. Original failures and separate passing keyboard variant are recorded.
3. **IR-SVC-03/P1:** actual warm Feed503→403account_suspended retains allfive cards, hides the denial and presents no gate after notice Close. The new packets.length condition must not extend infrastructure retention to explicit access denials. Preserve drafts/session evidence while honoring the correct authority/view gate.

Evidence:adjacent report and verification.json; four failing terminal-response Node regressions; terminal-ui/focus-diagnostic/feed-denial-settled WebKit observations. Runner`pass:true` on diagnostic probes means capture completed, not that the observed product behavior passed.

Carry:51 Node,service-error contract,22 profile checks;40 keyboard/settled modal assertions,12 interruption assertions;actual Feed outage recovery,comments C01,Friends/Search/nested comments/Share/Inbox lifecycle;exact build and306 binding checks. Full original pointer/comment-selector/old-label harness failures remain explicit. Do not rerun unrelated suites.

Native incorporation **is satisfied**: five files equal exactN`c66950087f6ce0fce70cbee211fd7c3c7731ea2b`; Android independent source review consumed. Original iMac46 Swift assertions/Simulator build remain authored proof; physical successor check pending.

Next:Android complete corrected exactC and focused regressions; iMac targeted recheck; server matching combinedR preserving deployed/current backend and merging five frontend bindings by path. C's backendc465ff15 is historical and must not be used for assembly. No phone replacement before cleared exactR. No new API rollout is needed for this client repair; separate admin authorization is not inferred. No owner relay/checklist or retry needed now.
