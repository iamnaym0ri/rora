# CP-00 successor: builds ready, iPhone automation authorization required

25 October 2026. Task `imac-adapt-round`, execution `imac-mvof4y0g-sp68l`, input #791 / `0bf715b5-d6ea-41d4-806d-2deaa561c593`.

**Blocked before installation or physical review.** The iPhone displays “Enter iPhone Passcode for XCTest — Enable UI Automation”. The existing XCTest runner timed out enabling automation. A read-only device screenshot confirms the actual OS prompt; this is not an inferred connectivity failure. CP00-IOS-01 and CP00-IOS-02 have no successor iPhone verdict yet. The coordinator's parity gate remains open.

## Exact source and completed preparation

Fetched client **01b9bddb438bc9c93deabe2e228ffde253009617**, branch `android/verse-b6-s2`, from origin. All four supplied artifact hashes match. Compared against reviewed client **28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359**. Exactly three product CSS files change: Reader, Channel Hub and Showcase phone headers. The diff expands Back targets with negative margins, preserving their layout allocation, and adds the Reader larger-text header grid. It does not suppress text scaling. This is source evidence, not installed proof.

The isolated checkout is `/Users/josh/Projects/rora-main-b4/.b6-builds/cp00-parity-01b9`. Its shared tree is **a650986c00481e2139aeb19cb8bde14dcfa8f472**, the tree recorded on Android. Its native tree **3c19c1672ae73f92c270ef583e5d9100c39490c8** equals current iMac source **e827dae526a798144d1d8264beecd3449d9d7a46** and previously reviewed native source f5ab428d. No shared-client or native product edits were made. Capacitor's only tracked generated change resolves six local package paths through the reused, unchanged-lockfile dependency directory.

Both builds received `check_go("ios-build") = go:true`:

| Artifact | SHA-256 | Result |
|---|---|---|
| Isolated CP00 fixture ZIP | `3189b0bb2d95b830876a160543b50fc7cf0f6c1e75352f02f00fb60ddfbc096f` | Vite and Xcode succeeded; not installed |
| Ordinary ZIP | `69304ea7b064caeb88804095081e86df3090714b7ef0fef3894e049ccf926214` | Ordinary mobile profile and Xcode succeeded; not installed |

Artifacts are retained privately under `/Users/josh/Projects/rora-main-b4/.b6-builds/cp00-parity-artifacts/`, as `fixture.app`, `fixture.zip`, `ordinary.app`, and `ordinary.zip`. Both use `com.rorasocial.app` 1.0.0(1), pass deep/strict code-sign verification, and retain the preceding ordinary app's exact entitlements. Ordinary host is `app.rorasocial.com`, site origin `https://rorasocial.com`. The fixture uses a separate origin. Ordinary assets number 152; scans find none of the CP00/Reader fixture globals, fixture hostname, toolbar or scale-control markers. This is artifact verification, not device asset readback.

**I:** existing `node --test src/platform/textScale.test.mjs`: **11/11 pass**. Ordinary build's private-data-plane check: **67 text assets, zero forbidden findings**. Existing font/chunk-size warnings remain warnings. No broader historical suites were rerun or reclassified. **C:** four input hashes, exact product delta, equal native source, signing, fixture isolation and `git diff --check` verified. `activationAllowed=false` is unchanged; no bound product file was edited here.

## Device boundary and preservation limits

CoreDevice reports connected, unlocked-since-boot and `passcodeRequired=false`; this normal lock-state result does **not** establish XCTest authorization. One existing WDA test-without-building attempt failed with “Timed out while enabling automation mode.” Native screenshot through the read-only DVT service shows the separate authorization prompt. No passcode was entered, requested in chat or captured. No tap, navigation, install, app-data change, account switch, network setting change or social action occurred.

The automation startup used the helper's default `cli` holder, rather than the required `imac-managed` name. No input was sent under it. Its startup ended; cleanup ran under `imac-managed`, stopped both USB forwards and confirmed the holder is free. Future starts must also use the named holder. A concurrent status call timed out on that startup lock; the raw timeout is not a device/product failure. The eventual startup returned `ok:false`. Shared daemons were untouched.

The last installed Rora app remains the ordinary 28178d0a composition from #782 because **no installation was attempted**. Its prior account28, four drafts and three failed actions, session and durable-storage receipt remain historical evidence only. There is no fresh preservation receipt this turn. Before any future install, read the account currently signed in and all pending/draft data afresh; preserve it without assumptions. No physical rendering, touch, large-text, VoiceOver or OS Dynamic Type pass is claimed here.

**P2:** no new paired-phone evidence. Android #791's installed proof is supplied evidence; the earlier iPhone #782 passes carry only for unchanged source. **D/O:** no deployment, database work or owner acceptance.

## Owner prerequisite and remaining review

The applicable [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) requires: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one prerequisite.” The batch's physical-prerequisite rule also requires one blocked handoff and ending this turn.

**Requested action:** owner: on the iPhone, complete the displayed **XCTest / Enable UI Automation** passcode prompt and keep the phone connected and unlocked; do not send the passcode. If the prompt has disappeared, enable **Settings → Developer → Enable UI Automation** on-device. Then run:

```text
relay admin request VERSE-B6S2 2 iphone-observation imac "XCTest UI Automation authorized; iPhone connected and unlocked. Resume CP-00 successor 01b9bddb."
```

After authorization: confirm existing artifact hashes, establish fresh preservation, call `check_go("ios-install")`, install the isolated fixture in place, and review **only** CP00-IOS-01/02: Back target hit regions and actual added-edge taps in all three recipes, plus all three Reader work headers at 100/130/200% and adjacent controls. Then restore the built ordinary app under a fresh install gate/preservation boundary, verify its 152 assets and final session/data, return to Feed, stop automation, and publish round-parity bound to exact01b9bddb. If a rebuild becomes necessary, get a new build gate. No repeated historical review is needed.

CP00-IOS-03 is carried as a nonblocking coordinator item; standing owner Q13 now authorizes Android's optional sheet handle label, with Main defaults unchanged. This source does not yet contain it. No extra owner decision is requested.

## Register and skills

- CP-00 and B6-2.04 remain **in_progress**. CP00-IOS-01/02 remain source-fixed with supplied Android installation evidence; do not promote them to independently reviewed or installed on iPhone. These are scoped subfindings of UX-ALL-shared-01; the broad row is not closed.
- Earlier server findings SR-D55-01–04 and SR-C00-01–04 are unchanged, outside this task. They do not justify expanding this physical delta review.
- Impeccable **08d5b470**: kit SHA256SUMS verified **123/123**; read SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native as text only. The iOS44pt rule and typeset/layout guidance determine the remaining measured hit-strip and unsuppressed reflow checks. Evidence boundaries prevent a build or inspector geometry from substituting for native touch. No launcher/hooks or native UI edits.
- rora-iphone: OS authorization boundary caused the stop; read-only prompt capture and explicit cleanup are the artifacts. No skill-driven product redesign.

MAIN UI TOUCHED: none. VERSE DIRECTION: none newly physically verified this turn; prior unchanged D-check evidence carries. No new system, no production action, no acceptance claim.

Fresh-session entry: `docs/batch6/agent-context/imac.md` at this report's pushed commit; index: `docs/reports/verse-batch6/index.md`, iMac section. Five inherited untracked groups are preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/parity-01b9-blocked.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/parity-01b9-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
