# Release 1 iPhone checkpoint — XCTest prerequisite

**Blocked before the upload. No installed/ios-installed receipt is claimed.**
The iPhone requires the owner's on-device XCTest UI Automation passcode step.
Zero taps, typing, uploads or social actions occurred. No Rora build or install.
The owned automation startup was terminated; WDA, both USB forwards and the
exclusive device lock are stopped/free.

Task `ios-release`, execution `imac-mvu1jig4-hdels`, revision2.
Release **R = 662e3cf2f48468b657189c424bf9c95a12ab5f41** (#1188),
deploy-verified #1226/message `57a73948-a4c7-4fc3-a131-6d454f452a74`.
Standing phone terms #1145; owner backend-live #1221. The coordinator explicitly
requires reuse of the current build for this server-only release.

## Evidence completed

- **C/source:** fetched R and the exact proposal/deployment evidence commits.
  All three supplied artifact hashes match. R's complete `rora-frontend` tree
  equals both `ca86a9e1` and installed-source `ccee4b3f`; native iOS tree also
  equals `1023f9a1`. No rebuild/install is required. The Round2 native changes
  on the working branch are not part of this release.
- **C/carried artifact:** the local ordinary ZIP rehash is
  `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
  Historical installed app is `com.rorasocial.app` 1.0.0(1), ordinary signed
  Debug, executable hash
  `a06f76996191df6d3d065f9e4d390f66f3950673257b3655485fc660860b6216`.
  These are carried install identity plus a fresh local ZIP hash, **not** fresh
  on-device asset verification this turn.
- **L/passive HTTP, 2026-10-29 21:16:10.818Z:** `/health` returns200, statusok,
  deployedSha=R. knownContent is `holding/not_checked`, scans0,
  holds `{not_ready:0, matcher_error:0}`, Arachnid enabled, PhotoDNA slot off,
  evidence key/alert route present, evidence store unchecked. This is the
  expected idle baseline; no scan/publication proof. A first Python HTTP read
  received403; the ordinary curl GET above succeeded.
- **P2/native capture only:** CoreDevice lock-state read said unlocked since
  boot and passcodeRequired=false. The prestart Web Inspector preservation
  read returned `no Rora page (app not running, or not an inspectable build)`.
  The existing WDA runner was started with `test-without-building` (no compiler
  or Rora installation). Native DVT capture then showed **“Enter iPhone
  Passcode for XCTest — Enable UI Automation.”** No native input followed.
- **Cleanup:** terminated this turn's startup process, called `iphone stop`,
  then confirmed runner_pid=null, WDA=null, forwards8100/9100=null, lockfree.
  No shared daemon was restarted. Returning to Feed could not be certified.

Fresh account28, draft, failed-action and pending-work reads could not finish.
The prior 04:35:59Z receipt remains historical: two drafts, three failed actions,
zero mutations. Nothing in those stores was read as content, edited, retried,
erased or submitted this turn. The existing717 draft remains outside this task;
peer #1224's upload reconciliation is context only and does not authorize cleanup.
All five inherited untracked entries remain intact.

## Required owner step and retry

The applied skill is
[rora-iphone/SKILL.md](/Users/josh/.codex/skills/rora-iphone/SKILL.md), with
[/Users/josh/.local/share/rora-ios-device/README.md](/Users/josh/.local/share/rora-ios-device/README.md).
Its explicit rule is: **“If the phone is locked or shows an OS passcode/trust
prompt, stop and request that one owner prerequisite.”** The XCTest prompt
matches that condition. No passcode is requested in text.

Owner: have the iPhone unlocked with Rora open on Feed, preserve account28,
and be present to complete the **XCTest Enable UI Automation** prompt on the
phone when the runner starts again. Then run:

```text
admin retry imac imac-mvu1jig4-hdels
```

This is an `ios-release` task with no permitted progress handoff type, so the
owner-step stop uses `blocked`, per the task and standing directive. No new
build, install, store action or general permission is requested.

Retry resumes with fresh preservation and installed-asset verification, then
exactly one ordinary benign generated-image upload on an existing test surface,
`[sweep-test]` caption, publication/readiness proof, deletion and ledger reversal.
Do not repeat the server review, build, old media audit,337 cleanup or717 upload.
Read `/health` again for the actual before/after; another phone may have scanned
in the meantime. The block path remains mock-only.

## States and scope

PS-3.11, PS-3.12 and PS-U.04 remain in_progress.709–714 remain fixed-unverified
pending the benign phone proof and the server's final reconciliation. Source
reviews and deployment proof carry; no owner acceptance or release completion.
#1220 on7d5d944b is already published and remains separate.

Skills used: rora-iphone (path above). MAIN UI TOUCHED: none. Social ledger
records zero new actions. No production write, variable change, deploy, account
switch, logout, network/settings change, store record creation or upload.
Three Vercel guards remain false; legal activationAllowed=false.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at this
checkpoint's publication commit. Evidence includes source identity, the passive
health baseline and a hashed private native capture in blocked-checkpoint.json.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release1-iphone-checkpoint.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release1/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
