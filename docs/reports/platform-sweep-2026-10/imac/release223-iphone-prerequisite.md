# Release 2.2.3 iPhone prerequisite — 2 November 2026

Task ios-release, execution `imac-mvzibx96-2zu0j`, attempt 1. Inputs: release-source #1804, deploy-verified #1809, phones-available #1395 and the current coordinator note. Exact release: `758c6998ea84b949c58b2170a53b20fbe8b2620d`; native: `35b27392b4df3f7147fbccf2111988492968991c`.

## Outcome

**Blocked before the Rora build and install.** One attempt to start the existing WebDriverAgent runner failed at 2026-11-02 17:04:58 UTC:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

The coordinator reported that the owner had unlocked the phone and accepted UI Automation. This attempt still failed. No fresh native screen, foreground/owner-use check, account 28 preservation read or installed-asset inspection could be established. The error does not prove which prompt is currently on the device. No phone gesture was attempted and no prompt was dismissed. The batch requires fresh preservation before this build/install; no alternate route bypassed it.

The waiting local startup wrapper was terminated after Xcode had already failed. `iphone stop` stopped both USB forwards. Final `iphone status`: WDA null, runner null, ports 8100 and 9100 null. This is local tool status, not evidence of the phone's current screen.

## Completed evidence (I/C source only)

- Fetched the exact combined release from origin/server/platform-sweep-22-r and the deploy-verification report commit from origin/server/platform-sweep.
- All eight supplied artifact hashes match their fetched Git blobs.
- Prepared a separate source snapshot under `.b6-builds/platform-sweep-release223-758c6998/source`; 5,111 selected source files. All 356 legal bindings match; `activationAllowed=false`.
- All 42 native files are byte-identical to reviewed native35b27392. Frontend tree `2ad3fc79247973e844c0d3adaebc5b2c85ba1bf4`, native tree `50736967b4959a3030f30445692a191f430d2867`.
- Frontend package-lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`.
- Toolchain read: Xcode26.3, build17C529. No dependency install, Rora build, archive or install was attempted; neither ios-build nor ios-install guard was invoked because their side effects were not reached. WDA used its prebuilt runner via test-without-building.

## Pending physical proof and truthful states

No finding is closed. PS-FUNC-IOS-732, PS-UX-IOS-733 and PS-FUNC-IOS-731 retain their reviewed-source/fixture states, with live iPhone verification pending. Owner rule #286, author Feed/profile image visibility, and the requested removal notice remain unverified on this release. PS-3.11 and PS-3.26 remain in_progress. No P2/physical, installed, live or owner-accepted claim is made for release2.2.3.

Resume with one guarded ordinary release build and in-place install, after a successful fresh preservation read. Then prove: (1) one generated room image in an existing Verse1-4 room renders from its server URL, delete it; (2) one generated Only-me post appears immediately with its image in author Feed/profile, remove it and inspect the removal notice; (3) empty native-room composer remains above the physical keyboard, with visualViewport geometry; (4) direct-route focus closes after deletion. Ledger every social action and reversal. No Apple ID, consent tap or call.

## Preservation and limits

No social action this turn, hence no new ledger item requiring reversal. Last installed artifact remains historical receipt#1763: R2.2.2a69e9868, ZIP SHA-256 `a4763515deb86f6b1d1ba531c7d4fff3a11e483eae38fd06d6ee0ff11d4ff466`. That prior account28/session/recovery proof is carried, not freshly verified. All five inherited untracked entries remain. No shared/native/backend product edit, production access/write, migration, environment change, deploy, user email, account switch or network change. MAIN UI TOUCHED: none.

Skill used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md). Its device prerequisite rule and the task's preservation rule require stopping when automation cannot establish safe phone access.

## Required owner action

On the iPhone, leave Rora open and the device unlocked; complete any pending Enable UI Automation/passcode prompt on the device only. Then run `relay admin retry imac imac-mvzibx96-2zu0j`. Do not send the passcode in text. On retry, inspect the current state first; no build or install exists for this release from this attempt. Do not use the earlier client-only parity ZIP as the combined-release artifact.

Evidence: `evidence/release223/input-artifacts.json`, `source-identity.json`, `automation-stop.json`. Complete resume state: `context.md`.
