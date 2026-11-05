# Corrected 2.2.5 client parity — automation prerequisite blocked

Task: imac-parity-client / imac-mw3ahsos-i7uu1.a1. Client source:
8c98051d0a7a0ff542072ba0e45e53c285f914c7 (#2054), delta from
5d5127165aa171777ca312deecc40ab9542c054c (#2046). Docs receipt:
eea4c066439fb418719295ebcd19a0776e6f3ff4. Native source remains
d2c298e715dafa0a30bcee6260f50e8eefd36601; server f780f221 PASS #2053 carries.
Pinned criteria: PLATFORM-SWEEP r3, CS-6 owner rule #286, targeted coordinator
note for this execution (742/745, C731 and internal post swipe only).

## Result and exact stop

**Blocked before fresh preservation, product build or install.** One startup of
the existing signed WebDriverAgent runner (`xcodebuild test-without-building`)
started at 2026-11-05T08:39:03Z and failed at 08:40:21.960Z:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

CoreDevice at 08:40:34Z reported passcodeRequired=false and unlockedSinceBoot=true.
This is an automation initialization failure, not an observed lock screen or
specific prompt. No screenshot, foreground, account, drafts, pending-work or
installed-asset read was possible. The runner exited; the startup/status waiters
and this attempt's two USB forwards were stopped. Final tooling status has no
runner or forwards. No restart loop, input, new social content or reversal needed.
No Rora build, install, test suite, production action or check_go request occurred.

## Completed source and CI checks

- Fetched android/platform-sweep; exact source and docs objects are present.
  All nine supplied artifact SHA256 hashes match. Docs differ only in Android
  report/evidence files. The client's bytes equal correction c1fcfd075.
- Backend, shared, infra and embed-worker trees equal reviewed server f780f221.
  The bounded delta contains sixteen client/test/fixture paths and three existing
  binding values. All 357 Git-blob SHA256s match; 354 other bindings and all
  metadata are unchanged. activationAllowed=false and three local branch deploy
  guards=false. No foreign product edits.
- Source inspection covered the four composer callbacks, author projection,
  durable submission fences and direct legacy-response adapter. It shows the new
  pre-response author callback and bounded legacy 200 acceptance. Source tracing
  is not fixture or installed/live acceptance. Independent behavioral review and
  all four targeted phone checks remain incomplete.
- Independently fetched the latest jobs of runs 41994228319, 41994228285 and
  41994228181: all ten required jobs succeed, with the configured non-required
  Public Schema Exposure Gate skipped. Their exact-source association comes from
  the hash-verified Android API receipt. No CI rerun or exception was used.
- Android's 143 Node / 16 React Chromium / three negative-control results remain
  peer fixture evidence; not rerun or represented as iMac proof here.

Evidence: evidence/client-parity-8c98051d/{input-integrity,source-scope,bindings,
ci-association,ci-jobs-fresh,ci-summary,automation-stop,device-lock}.json.

## Preservation and remaining work

PS-UX-IOS-742 and PS-FUNC-IOS-745 remain fixed-unverified by Android, pending the
independent parity verdict; no register closure in this turn. PS-FUNC-IOS-722's
historical account28 reconciliation remains separate. Last verified installed
artifact is 5d512716 with native d2c298e7, not freshly attested this turn. The
previous 11 rows / durable journal SHA d2c7f638f99300b73c7282a6cb893674529c5bb0feafafeabf74caa645e1dacd
and draft:aesthetic:1:1:new hash b5a5fb885d2aa15cff1382c27a4430d5cfc8c3c257d4714e7a6bd74c6187f87b
are historical preservation evidence. No app data was touched. Five inherited
untracked paths remain. No new finding is filed for a tooling prerequisite.

Owner: check Settings > Developer > Enable UI Automation, handle any automation
authorization prompt locally, and leave Rora open and awake. Then admin retry
imac imac-mw3ahsos-i7uu1. Never send the passcode in text.

On retry inspect actual board/build/install state first, then fresh screen and
preservation. Only if safe: finish the delta review, ONE guarded new-source build
and ONE in-place install, then one NEW text-only Only-me post in a separate empty
scope of an existing Verse. Prove immediate author presentation, normal legacy200
success with exactly one POST, internal post swipe, cold direct-link deletion and
view close; reverse the new content. Never resend or overwrite #2009's unknown.
Other half sheets, Save/zoom, incoming island and calls wait for post-release proof.
The source review task cannot supply a parity pass without physical evidence.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Its explicit rule is: “If the phone is locked or shows an OS passcode/trust
prompt, stop and request that one owner prerequisite.” No such prompt was
observed; treating the failed automation initialization as an owner prerequisite
is our application of the fresh-preservation and native-input requirements.
MAIN UI TOUCHED: none. No product changes, deploy, environment change, migration,
store upload or user email. This report does not grant a release.
