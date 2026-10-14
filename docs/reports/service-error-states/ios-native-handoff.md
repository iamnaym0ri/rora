# iOS native contribution ready for Android independent review

**Status superseded by complete client publication8afe8621:** Android independently source-reviewed and incorporated allfive exactN files into Cea5721e1. The native dependency is satisfied. Current shared-client disposition is [Run23, CHANGES REQUIRED](client-independent-review.md); the original handoff below remains historical authored evidence.

Requested by Android publication447efe98a92c2fb4e4ff9666cedc769fdeadff1e.

Exact native source:`c66950087f6ce0fce70cbee211fd7c3c7731ea2b` on **ios/service-error-network-path**,parent exactR10 `661e7e18fcdbefe510989743f874a9d2d2e8748c`. Root `07b8202f253a099cbf7907c3cbcf76366a1d7311`,frontend `518951be99bb6be2316a077ac584cec66c4b0e87`. Five-file delta only:Swift helper,existing plugin registration/method,Xcode membership,focused Swift fixtures and Node runner. No competing React/CSS changes.

`RoraDevice.networkPathStatus()` returns `{noNetworkPath:boolean}` using a fresh NWPathMonitor observation.900ms timeout;true only for unsatisfied/notAvailable;permission/policy denial,requiresConnection,no observation and late results remain false. Existing bundled-origin guard before/after;one-shot completion and monitor cleanup;resultolder than1s cannot return true. Shared classifier must still combine this with browser-offline evidence and give HTTP responses precedence.

**Authored proof:**46 Swift assertions pass;full unsigned iOS Simulator Debug build arm64/x86_64 passes. No iPhone replacement. Android independent review/incorporation remains required before complete-client acceptance. See `docs/reports/codex-ios-network-path-implementation-2026-10-14.md` and its `-evidence/android-review-handoff.md` on that native branch for exact source/build/limits.

Existing R10 iPhone Feed recovery and all19 account28 draft/reply rows preserved are separately published at2a90dbc2cb525bdbdd2e80355f309b4aac00ac08. That receipt also hands off seven shared/native findings and the unchanged owner modal brief. iMac next consumes Android's complete exact successor for focused independent review;server assembles matching combined R. No private intermediate app or API rollout from this native delta.
