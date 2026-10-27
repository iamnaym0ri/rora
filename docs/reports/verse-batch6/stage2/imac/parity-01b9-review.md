# CP-00 successor — scoped iPhone round-parity pass

25 October 2026. Retry `imac-mvof4y0g-sp68l.a2`, task `imac-adapt-round`, input #791 / `0bf715b5-d6ea-41d4-806d-2deaa561c593`.

**Review-pass for client 01b9bddb438bc9c93deabe2e228ffde253009617.** CP00-IOS-01 and CP00-IOS-02 pass their focused iPhone checks. The ordinary successor remains installed in place. This supplies the iMac input to the coordinator's parity gate; it does not declare that gate passed or claim owner acceptance.

## Exact source and retry reconciliation

The remote iMac branch matched local **1ebbd3997de7131dda071781f2507fa336fc5835**. Android's remote had advanced to docs/test-only **0e53d65d83bde9281eab6becbf0eabe49c069255**; #795 explicitly leaves this review on **01b9bddb**, which was fetched again. Board #796 and the actual installed entry established that the first attempt never installed either artifact. The previous ordinary28178 entry hash matched its retained artifact before this retry. No uncertain install or build was repeated.

The prior attempt's four input artifact checks, source inspection, design-kit123/123 check, text-scale11/11 result, builds and signing evidence carry unchanged. Exactly three product CSS files differ from reviewed **28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359**. Native, Main, backend, contracts and freeze are unchanged. No product source was edited by the iMac.

| Composition | Identity |
|---|---|
| Shared client | `01b9bddb438bc9c93deabe2e228ffde253009617`, tree `a650986c00481e2139aeb19cb8bde14dcfa8f472` |
| Native built in prior attempt | `e827dae526a798144d1d8264beecd3449d9d7a46`, tree `3c19c1672ae73f92c270ef583e5d9100c39490c8`, equal to current1ebbd399 and reviewedf5ab428d |
| Final ordinary ZIP | `69304ea7b064caeb88804095081e86df3090714b7ef0fef3894e049ccf926214` |
| Temporary isolated fixture ZIP | `3189b0bb2d95b830876a160543b50fc7cf0f6c1e75352f02f00fb60ddfbc096f` |
| Installed application | `com.rorasocial.app` 1.0.0(1), ordinary origin `capacitor://app.rorasocial.com`, site origin `https://rorasocial.com` |

Artifacts were rehashed, not rebuilt. Two fresh `check_go("ios-install")` grants included the verified retry state. The fixture was installed once at23:10UTC and the ordinary app once at23:17UTC. Both were upgrades in place. Deep/strict signing and prior entitlements equality carry from the artifact verification. Only generated local package paths differ in the isolated build checkout; no native app code changed.

## Physical delta findings

Physical iPhone11, portrait414×896 points, existing iOS27.1/native frame. Input is native WebDriverAgent/XCTest, under `imac-managed`; each tap uses a fresh screenshot and target/hit inspection. Web Inspector measurements are labeled measurement evidence, never native-input proof. Synthetic content runs on `capacitor://b6-reader-fixture.local` with the existing isolated transport and blocked external/write paths.

| Finding / proposed register state | Installed observation | Evidence |
|---|---|---|
| CP00-IOS-01 → reviewed and installed/observed on iPhone | Reader in all3 layouts, Channel Hub conversation and Showcase work detail each have a44×44 Back box. Both added horizontal strips hit the actual button. A native tap one point inside the added right edge returns to the correct catalogue, floor or wall. | `phone/header-summary.json`, five `*-edge-result.json` files, header/return screenshots and `phone/native-events.jsonl` |
| CP00-IOS-02 → reviewed and installed/observed on iPhone | All3 Reader work headers reflow at130/200%; full-width title row keeps whole words. Font grows28→36.4→56px. No outer pan, horizontal document overflow, zoom or scaling suppression. Returning to100% restores exact header/title/glyph/mode/menu geometry. | Nine scale states plus three restored states in `phone/*-metrics.json` and matching native screenshots |
| CP00-IOS-03 → carried, nonblocking | This source retains the old sheet handle label. Standing ownerQ13 now authorizes Android's optional handle-label prop; coordinator carries its implementation/disposition separately. | No Main edit in this source; no renewed owner question |

Measured Reader header heights, in CSS pixels/phone points at viewport scale1:

| Layout / fixture | 100% | 130% | 200% |
|---|---:|---:|---:|
| Ink Archive / Night Margins | 148.19 | 168.66 | 282.38 |
| Reading Room / Daylight Rooms | 79.19 | 107.66 | 209.38 |
| Broadsheet / Daylight Edition | 139.19 | 167.66 | 339.38 |

Reading Room's prior installed header was79.19 /142.97 /415.13px. The successor's100% header, title and reading-mode geometry match #782; the large header now uses a full-width second title row instead of narrow fragments. The supplied Android normal-geometry comparisons remain separate evidence for all three CSS deltas.

At200%, native taps also switch Paper→Ink, open/close Work options, open/close Command Panel, and return to the same work in all3 Reader layouts. Hub and Showcase header menus also open and close correctly. Existing recipe colours remain distinct. Controls stay below the48pt safe top; outer scroll remains0 across36 fixture captures. The five added-edge Back gestures are recorded separately from inspector hit tests. No new keyboard/focus suite was run: unchanged #782 evidence carries for discussion focus, keyboard dismissal, NR-1, sheets, gestures, internal scroll, previews, zoom and the other layout states.

**P2 qualification:** fresh iPhone evidence plus Android #791's exact shared-tree installed receipt and native checks. No new Android actions were performed by the iMac. Its APK is `18cb1f8f9dc89fa80a8e51c7c068f9e685ce34d37c00fe2cd3ad640de5a7f7df`; its supplied preservation receipt keeps account30. Both phones therefore have evidence for shared treea650986c, each with its native composition. The coordinator makes the gate decision.

## Preservation, including the retained failed comparison

Fresh23:08UTC preinstall read: account28, `/me`200, four raw draft rows, three failed-action rows, zero mutation rows; all seven rows, whole journal, durable copy and push state matched the prior ordinary receipt. Feed was visible, BODY focused, with no keyboard/dialog or active owner work. Fresh read-only WebKit copy before ordinary restoration again proved all seven raw rows/durable journal/push unchanged during fixture use.

The first post-restore strict comparison **failed**: raw draft count4→3 and journal hash changed; launch also arrived on the saved profile route. The failed receipt and log are retained, not relabeled PASS. Investigation established:

- The one removed draft row was timestamped **18Oct22:38:52.536UTC**, with its existing seven-day expiry at **25Oct22:38:52.536UTC**, before the fresh preinstall baseline. Its raw row had remained stored until normal recovery reconciliation on reload.
- The exact unchanged `recoveryStore.js` was run against the saved pre-restore journal in isolated memory. Its `retainAccount(28)` output hash **exactly matches the actual post-install journal**: `eaa5cfb7a44a336be376c9f0e20ee00ae96a9cd707c7409aaf6c708c43747070`.
- All six remaining rows are byte-equivalent by their recorded row hashes. All three failed actions remain. Durable storage matches the expected journal; push state is unchanged. Nothing was restored, cleared, retried or sent. Expired data was not reintroduced.

This is a reconciled preservation receipt with an explicit expiry, **not strict whole-journal equality**. See `phone/preservation-strict-failure.json`, `phone/expiry-proof.json`, `expiry-proof.mjs` and `phone/preservation-final-receipt.json`. Only hashes/counts/timestamps are published; raw drafts, database copies and real-account screenshots remain private.

Final ordinary verification: account28 and `/me`200; three remaining drafts plus all three failed actions, zero mutations;152/152 installed public assets equal the built ordinary artifact; fixture global absent, ordinary origin correct. A native Feed tap returned from the saved profile. The initial Feed screenshot caught loading, so a separate read-only settled check confirmed loaded Feed, no alerts/dialog/keyboard, BODY focus and outer scroll0. Automation and forwards were stopped and the holder released.

## Evidence boundaries, limits and next work

**C:** exact-source delta/native equality, input hashes, package/signing/ordinary isolation; no legal source binding changed and `activationAllowed=false` stays unchanged. **I:** carried textScale11/11 and successful fixture/ordinary builds; new exact-source in-memory expiry proof. Ordinary private-data-plane build check remains67 text assets/zero forbidden findings. **P2:** device proof as qualified above. **D/O:** no production/database action, deployment or owner acceptance.

The one initial helper import failed before input because a probe filename used a hyphen; it was renamed to an importable underscore form. Its raw log remains. The strict preservation failure and initial loading capture remain too. Historical product suites were not rerun or renamed PASS. The old blocked report and OS prompt evidence remain historical; the owner-requested reconnection cleared that prerequisite before this retry.

Text scaling here is installed WebView text-size stress through native-tapped fixture controls, not an OS Dynamic Type or VoiceOver certification. The fixture toolbar occupies the lower viewport and does not overlap the tested headers. Dense200% work-body titles below those headers are unchanged and outside these two fixes. No new native defect or shared-client repair is requested. The server findings SR-D55-01–04 and SR-C00-01–04 remain unchanged and outside this review.

Register proposal: the two scoped CP00 subfindings of UX-ALL-shared-01 advance to reviewed/installed; the broad UX row is not closed. CP-00 iMac catch-up is verified for this exact source, pending the coordinator's parity declaration; B6-2.04 remains in_progress because future rounds still require adaptation. CP-02 implementation and its design gate are not certified here.

Skills used: Impeccable08d5b470 SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native were read as text and verified123/123 in the prior attempt. The44pt rule led to testing the added strips with real taps; typeset/layout led to verifying actual font growth and restored geometry; audit evidence boundaries kept OS accessibility and prior keyboard passes distinct. rora-iphone provided native input, named locking, fresh target checks, preservation and cleanup. No launcher/hooks or native UI edits.

MAIN UI TOUCHED: none. VERSE DIRECTION: scoped D1/D2/D12 advanced through retained recipe schemes, correct nested Back and44pt hit targets; other D evidence carries unchanged.

Implemented: Android's two fixes. Independently reviewed: this exact client delta. Installed and observed: ordinary successor on iPhone, supplied exact-tree Android receipt. Owner accepted: no new claim. Unverified: future CP families, OS-level accessibility and final Stage2 release. Next: coordinator records the parity decision; Android proceeds only under that gate.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` at the pushed review commit. Fresh sessions read it first; full context index is `docs/reports/verse-batch6/index.md`, iMac section.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/parity-01b9-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/parity-01b9-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
