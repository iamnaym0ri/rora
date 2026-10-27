# Increment 1 — iPhone review checkpoint, awaiting XCTest authorization

26 October 2026 UTC. VERSE-B6S2 revision 2, `imac-adapt-round`, execution `imac-mvoje3o8-ew1s1.a1`, input #819 / `94f05e21-42d2-4783-b1f0-398d57336fb1`.

**Blocked on the iPhone's XCTest passcode prerequisite. No round-parity verdict or design-gate pass.** Both exact-source compositions built successfully, but neither was installed. An independent browser fixture also reproduced an uncertain-result recovery defect for Android to address.

## Source and build evidence

Fetched client **4c74528cf5d9b8c6e1ac0395f2f84d4ea7a89986** from `android/verse-b6-s2`. Review baseline is accepted **01b9bddb438bc9c93deabe2e228ffde253009617**. All four validated artifact hashes match. Shared tree is **11ad77ca0995a7ddcda1a1e2ccd957245b490fde**, matching Android #819. Native source is iMac **cb2b729eb9accb6c53013d38825948e0e31ae30f**, tree **3c19c1672ae73f92c270ef583e5d9100c39490c8**, exactly equal to the client's native tree. No product file was edited.

An isolated archive under `.b6-builds/cp02-round-4c74528c` contains the exact input. Dependency manifests equal the previously verified dependency installation; reused that installation without installing packages. The generated local Swift package paths are build artifacts, not a native source change. The five inherited untracked groups remain untouched.

| Artifact | SHA256 / result |
|---|---|
| Ordinary app ZIP | `fb69d3235048d309ce21327577c046abb24fc6e4e65a3c1e19a943e49057c662` |
| Isolated CP02 fixture ZIP | `1d0f8e8697951399ebbeecb2c1117c06077be6fdf5c6498e9a38d30544fe5b05` |
| Ordinary bundle | 152 packaged assets; CP02 global and `/__cp02/` routes absent |
| Fixture bundle | 98 packaged assets; exact built-dist comparison; CP02 marker/routes present |
| Signing | Both deep/strict verification passed; entitlements exactly equal prior ordinary app |
| Ordinary private-data-plane guard | 67 text assets, zero forbidden findings |
| Focused client tests | `node --test tests/contracts/verseCommandPanel*.test.mjs`: **58/58** |

Each build, including WDA readiness, had a fresh allowed `check_go("ios-build")`. Ordinary build uses the established application identity, `https://rorasocial.com` site origin and approved API. Fixture build uses the separate `b6-reader-fixture.local` origin, the supplied in-memory adapter and restrictive CSP. Build scripts, hash receipts and focused raw test log are in the evidence directory. Full compiler logs and app archives stay in `.b6-builds/cp02-round-artifacts/`; their hashes are committed. The fixture script's success echo says ORDINARY-BUILD-OK, inherited from the copied wrapper; its paths, Xcode log and receipt identify the fixture correctly.

Historical execution145/149 and Windows Phase8 407/408 remain the supplied classifications. They were not rerun, renamed PASS or broadened into a current full-suite verdict. The initial local focused-test command had an incorrect output directory and exited before running; corrected invocation produced the retained58/58 log.

## CP02-IOS-01 — uncertain result can be resent after an edit

**P1, proposed reproduced**, CP-02/03/09; canonical **LG-ALL-TERM-02, LG-ALL-RCPT-07, UX-ALL-RCPT-01, UX-ALL-STATE-01**. This is a shared-client finding, not an iOS-native fix.

**State:** exact client's compiled CP02 prototype, Reader owner Edit role, `variant=unknown`, Chromium414×896. Evidence is **I/browser fixture and C/source**, not physical-phone evidence. The test uses the supplied `/__cp02/role` adapter; zero external requests and no account/database writes.

**Expected:** an uncertain operation remains unresolved independently of subsequent draft edits. Its identity and exact submitted payload remain available for status-first recovery; editing cannot silently unlock an identical resend.

**Observed:** set Role name to “Community helper”, press Save. The fixture loses the answer; the page correctly says it could not confirm the change, and disables Save. Edit the name to “Community helper x”, then back to “Community helper”. The warning disappears and Save is enabled. Pressing it issues a second PATCH with the **identical payload**, without any status read or recovery step. Both requests are retained in `unknown-negative.json`; the rendered state is in `unknown-negative.png`.

**Source:** `rora-frontend/src/blocks/features/commandPanelControlSurface.jsx:510` gates submission on `receipt.outcomeState === "uncertain"`, while the field change handler at line825 clears that receipt and error. `runSubmit` then accepts a new request. This is reproducible in the new primitive itself, so it does not depend on any future page-family implementation or production availability.

**Android action:** retain unresolved-operation state separately from editable fields/visible receipt; retain submitted payload and recovery identity; prevent another write while status is unresolved, with the contract's safe recovery path. Test edit-and-revert and Back/re-entry alongside ordinary confirmed/refused outcomes. Send a successor only as part of the next coherent increment. This finding blocks completion of the recovery requirement; this checkpoint does not substitute for the full physical review.

## Owner prerequisite and device boundary

WDA startup under holder `imac-managed` failed to initialize UI testing. A read-only native DVT screenshot shows **“Enter iPhone Passcode for ‘XCTest’ — Enable UI Automation.”** CoreDevice reports unlockedSinceBoot=true and passcodeRequired=false; those values do not establish XCTest authorization. See `xctest-passcode-prerequisite.png` and `device-readiness.json`.

No tap, keyboard input, install, account switch, logout, storage clearing or network change occurred. Fresh account/journal preservation could not be obtained, so no install was attempted. Last known installed receipt remains ordinary01b9 ZIP69304ea7 from #800; its current installation and account are **not freshly re-certified** here. WDA and USB forwards were stopped and the lock released. The system prompt was not dismissed by automation.

The rora-iphone skill at `/Users/josh/.codex/skills/rora-iphone/SKILL.md` says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” This is an explicit skill requirement and also matches the batch phone boundary.

**Owner action:** on the iPhone, enter the device passcode into the XCTest prompt to enable UI Automation, keep it unlocked and return to Rora. Do not send the passcode in chat. Then run:

```sh
relay admin request VERSE-B6S2 2 iphone-observation imac "XCTest UI Automation enabled; iPhone unlocked and available."
```

On resume, recheck the actual device and build identity, obtain fresh preservation, and reuse these exact artifacts if the client input is unchanged. Install the isolated fixture, complete native keyboard/Back/scroll/dirty-guard/picker/130%/200% checks, then restore the ordinary latest round in place. If Android publishes a successor, carry unchanged checks by exact source equality and build the new delta.

## Review boundaries and register proposals

**C:** exact source/native equality, four input hashes, focused source read of the new primitives/results and source-to-test defect trace. Q13 is present in source; its iPhone handle-label observation remains pending. `activationAllowed=false` remains in the input; no legal-bound file changed in this report-only turn.

**I:** builds, signing,58 focused tests, independent compiled-browser negative, read-only native system-screen capture. **P2:** no new application touch/keyboard evidence; Android #819's supplied receipt remains its separate evidence. **D/O:** none; no production action or new owner acceptance.

CP-02 and CP-09 remain in_progress; propose CP02-IOS-01 as reproduced under the canonical rows above, without advancing the whole rows or page families. B6-2.04 adaptation remains ongoing; no installed/reviewed promotion for this round. CP00-IOS-01/02 carry from #800; CP00-IOS-03/Q13 remains source-fixed, phone observation pending. DESIGN GATE still awaits complete device review, server label check, coordinator critique and owner review. No CP04–07 or release work is claimed.

**Skills used:** verified design-kit123/123 (manifest SHA `d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6`). Impeccable08d5b470 SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native were read as text only. Harden's uncertainty/concurrency boundary led to the edit-and-revert negative; audit.native kept browser proof separate from touch and text-size proof. rora-iphone supplied named locking, native readiness capture, the passcode stop and cleanup. No launcher/hooks, skill-driven product redesign or native UI edit.

**MAIN UI TOUCHED:** none by iMac; reviewed input carries owner Q13 25 Oct optional handle label. **VERSE DIRECTION:** none certified this turn; D12/Back/focus/NR-1/text-size checks await device access.

Implemented: Android's input. Independently reviewed: focused58-test/source subset plus one reproduced defect. Installed and observed: no new app installation/observation. Owner accepted: no new claim. Unverified/blocked: full native round-parity and prototype design gate.

CONTEXT FILE: `docs/batch6/agent-context/imac.md` at this report's pushed commit. Complete context index: `docs/reports/verse-batch6/index.md`, iMac section.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp02-4c74528c-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp02-4c74528c-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
