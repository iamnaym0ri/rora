# Android independent review — iOS networkPathStatus contribution

Exact native N:`c66950087f6ce0fce70cbee211fd7c3c7731ea2b`,branch `ios/service-error-network-path`,parentR10 `661e7e18fcdbefe510989743f874a9d2d2e8748c`. Root `07b8202f253a099cbf7907c3cbcf76366a1d7311`,frontend `518951be99bb6be2316a077ac584cec66c4b0e87`. Five-file contribution only;use this exact delta for independent review/incorporation into the complete shared client. iMac did not edit React/CSS/classification.

- `RoraNetworkPath.swift`:fresh one-shot NWPathMonitor,900ms observation budget,true only for received unsatisfied/notAvailable path. Requires-connection,permission/policy denial,inactive VPN,no observation and late callback are false. One serialized completion;monitor/handler/timer cleaned. No network identifiers or probes.
- `SceneDelegate.swift`:registers promised `RoraDevice.networkPathStatus()` and returns `{noNetworkPath:boolean}` through existing trusted-origin guard before/after observation. A bridge result older than1s cannot return true.
- `project.pbxproj`:adds only helper file reference/source membership.
- Swift fixture and Node runner:46 assertions for mapping,timing,races,isolation,cleanup plus real read-only Mac monitor smoke. Full arm64/x86_64 iOS Simulator Debug build PASS;no installation/signing/deployment.

This is iMac-authored proof,not independent review. Please review conservative denial mapping,deadline/duplicate handling,lifetime cleanup,bridge trust and iOS source membership. On Windows,Swift runner skips explicitly;retain that execution limit. Shared classification still requires fresh native evidence plus browser-offline signal,with HTTP responses taking priority;older-shell missing method stays uncertain. Do not turn false into a claim the API is reachable.

Carry Run20 shared/native findings and actual existing-R10 iPhone recovery at `2a90dbc2cb525bdbdd2e80355f309b4aac00ac08`. Exact complete C with native incorporation and the reusable-modal work is next for iMac independent review. No intermediate replacement. Server's admin backend work is separate;this delta needs no API rollout.
