# Release 2.2.3 client parity — f147a603

**Physical review blocked; source/fixture review and the signed development build are complete.** WebDriverAgent failed to initialize: `Timed out while enabling automation mode.` No fresh screen or account-28 preservation read was available, so no install, tap, social action, setting change or account action was attempted. This is not a client product failure or a parity pass.

Task `imac-parity-client`, execution `imac-mvyzzzzt-hi64h`, input #1782 / `ef9ff427-f022-4068-a56e-c5e6e7811e53`. Exact fetched client **f147a603bdddcc5e4b3a200181e975c6bc0e6abc**, branch `android/platform-sweep`. Delta only from **65c5bb7a531aeea579dd32947528dc7ada789c1c**. The three supplied artifact hashes match. Existing #1744/#1755 acceptance carries for unchanged facets. Native source is **35b27392b4df3f7147fbccf2111988492968991c**; all 42 native files equal the client and current iMac branch bytes.

## Completed review

| Item | Source and independent fixture result | Remaining |
|---|---|---|
| R222-A1/A2, #286, 912 | Confirmed Create receipts appear in the author's Feed and own profile despite empty mocked server lists. Cache is scoped to account/Verse/persona, bounded, session-cleared and document-local. Independent local URLs survive composer unmount. Canonical removal revokes local bytes. The actual component fixture shows a normal post without scan/review/Done copy. Another persona receives none of it. The exact cs6-send .7 fixture retains author-held media and removal precedence. | Physical author-held behavior against the released server; no live authority claim. |
| PS-FUNC-IOS-731 | Direct matching `/feed/item?postId=` deletion closes the route after confirmation; other focus, failed deletion and unrelated drafts stay intact in executed callback tests. | One owner-generated test post and its deletion on the iPhone; confirm direct focus closes. |
| PS-UX-IOS-733 | Room layout uses the existing runtime keyboard/top variables. Browser composer bottom follows the configured visible viewport; forcing the old bottom-zero style reproduces coverage. | Real native empty-room focus, keyboard, safe area and dismissal. Browser geometry is not phone proof. |
| R222-A3/A4 | Reader completion retires only its panel return origin; cancel retains the panel flow. Confirmed room deletion removes only its matching original seed. Only known empty draft fields qualify for cleanup; unknown/recovery fields, nonempty text, reply and files remain. | Relevant physical checks in the authorized phone pass/release. No journal row was edited here. |
| #1754 P3s | Status-specific recovery copy; explicit separate-post confirmation with warning; status read before separation; original uncertain operation retained; no automatic create/re-upload. Matching snapshot-only draft cleanup and removed-only notice branch verified by source/tests. | Native labels/large text on touched controls remain unobserved. |

Independent local tests: **55/55** across `release223Client`, `release223HeldReads`, `aestheticPostDelete` and `composerStageRecovery`. They execute the real modules/callbacks with synthetic data and doubled I/O. Initial execution lacked installed TypeScript; the exact-lock dependency installation resolved the harness prerequisite, and the final run is green.

Independent isolated browser fixture: **14/14**, zero external requests and zero runtime errors. Composer → author Feed → own profile uses a generated two-colour image; another-persona negative passes. Keyboard samples use 390×844 geometry with closed, overlay and panned parameters. This is bundled headless Chromium, not Safari/WKWebView or native input. The three screenshots contain synthetic fixture data only. The first launch named an absent Chrome executable; using the already-installed Playwright Chromium cache completed the proof. Only this task's fixture server/browser were started and stopped.

## Built artifact, not installed

Relay `check_go(ios-build)` returned GO before the dependency/build stages, Capacitor sync and signed Xcode build. One ordinary mobile build and one signed device build completed, without altered product bytes or fixture injection:

- Exact-lock `npm ci`; lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
- Legal source bindings **356/356**, `activationAllowed=false`.
- Operations isolation 17 files; operations **18/18**; freeze **9813/9813**; Vite **2992 modules**; private-data-plane bundle assertion **0 forbidden findings**.
- Xcode **26.3 (17C529)**, iOS SDK **26.2**, ordinary Debug **1.0.0 (1)**, bundle `com.rorasocial.app`, iPhone-only family `[1]`, normal site origin `https://rorasocial.com`. No native source changes.
- Strict deep code-sign verification passes. Development entitlements include Sign in with Apple and Declared Age Range. No account/consent UI was used.
- **154 packaged assets**, **15 aggregate privacy types**, including PhoneNumber. Privacy manifest SHA-256 `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`.
- ZIP **34f60c1f2d0e83ee5b7bb334295cdc3068864eb4d50e208cbbbd38bb8fc1bed9** at `/Users/josh/Projects/rora-main-b4/.b6-builds/parity223-f147a603/Rora-f147a603.app.zip`.
- App executable **7b21bf8bea1d4f0e05ccb215cb23ecb63c61dd39d94e338edca0d008059ee410**; debug dylib **3f54f972248cf3cfcc000de3679134af48e556ae082b661ce94d81a0bfae0b2a**.

Exact-head CI independently read: all three workflows successful, **9 executed jobs passed**, **2 configured skips** (standalone Legal Artifact Integrity, Public Schema Exposure Gate). The normal frontend CI build performs its legal guard; local 356/356 integrity independently passed. Run IDs: Baseline `41412458865`, Secret Scan `41412458919`, Backend Suites `41412620233`, each bound to f147a603. No failing-job exception; final combined release-branch CI remains a separate gate.

## Device stop and preservation

`iphone start` at 2026-11-02T08:30:25Z launched the existing WDA test runner, which failed with:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

The foreground app and any device prompt were **not observable**; this report does not assert that a passcode prompt was seen. No screenshot, native input, Web Inspector operation, fresh preservation read or install occurred. The task requires fresh account/draft/pending-work preservation before installing; that prerequisite could not be met. The unsuccessful start wait was stopped, the runner had exited, and both USB forwards were stopped. Final status: WDA null, runner null, 8100/9100 null. No daemon restart.

Last known installed receipt remains R2.2.2 **a69e98682a25c5ad6f5e21218ba994c8e9228e5b**, #1763. Account 28 and its retained drafts/failed actions were not touched by this turn; current device state requires a fresh read. No social-ledger mutation entry is needed because no social action occurred. No install gate was requested or consumed. No archive, App Store Connect record, validation, upload, production change or user email.

**Owner step:** unlock the iPhone, resolve its UI Automation permission/passcode prompt on the device if shown, return Rora to Main Feed, leave it available, then **admin retry imac imac-mvyzzzzt-hi64h**. Do not send a passcode in a message.

On retry, read this context first. Reuse the verified signed artifact; do not repeat the build or source/fixture proofs. Start automation, read account 28/current installed assets/all journal rows/push state freshly, call `check_go(ios-install)`, and install exactly once in place if preservation and foreground checks pass. Then perform only the approved 733/731 observations on existing test surfaces, generated content only, reverse the post, ledger the actions and restore Feed. Stop on any prompt or other app. The live backend remains R2.2.2: room images for Verses 1–4 need the later 2.2.3 deployment; do not treat that known 732 boundary as a client regression.

731 and 733 proposed **fixed-unverified (source/fixture)**; physical facets stay open. 912 source/fixture facets accepted, physical parity pending. Server correction 734 remains a separate open server review from #1780, not re-reviewed or fixed here. No release assembly approval or owner acceptance is implied.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), native automation attempted only. GitHub connector read-only for CI. MAIN UI TOUCHED: none authored; the reviewed cumulative delta contains the approved Look Into empty-draft cleanup. Five inherited untracked entries preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-f147a603.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-f147a603/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
