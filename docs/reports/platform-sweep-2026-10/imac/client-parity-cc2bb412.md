# iPhone parity checkpoint — cc2bb412

**Blocked on the owner unlocking the iPhone. No client-parity verdict yet.** The fresh device check reported `passcodeRequired: true`; native automation was unavailable. Account 28, session, drafts, failed actions, pending work and the installed build could not be inspected freshly. Historical preservation receipts do not authorize this install.

PLATFORM-SWEEP revision 3, task `imac-parity-client`, execution `imac-mvwahnry-6xq9g`. Input #1540, causation `1fdc756b-2841-4cff-a425-2caa4140cc54`.

- Client: `cc2bb412aac9d47ced8d639497f15286aff5d0a2`, fetched from `origin/android/platform-sweep`.
- Review base: `3eef61b3212a2a24bbebf739abd1d13b20a643ce`; prior results carry.
- Native composition: `2f5ea072a27f21cf2c1786af13b683bcd01112d2`, previously reviewed by server #1442. Its native product is `fa7b653b6968f610844ac871e99c05343d09f435`.
- Prior server verdict #1539 on `7bff04a5208d3b596a9767588555051c91cccf03` carries unchanged.

## Completed preparation

**C — source evidence:** all five validated artifact hashes match their exact Git blobs. The report and complete client delta were read. A fresh disposable snapshot under `.b6-builds/platform-sweep-client-parity-cc2bb412/source` contains the client source with exactly 42 reviewed native files overlaid; the native bytes were compared with `2f5ea072`. No shared source was authored. Legal activation remains false and the frontend deployment guard remains false. Existing untracked files are untouched.

The first extraction attempt encountered the host Python 3.9 `tarfile.extractall(filter=...)` incompatibility. Preparation then completed using `git archive` piped to system `tar`, limited to the new review directory. This local preparation issue is resolved and is not the blocker.

`check_go("ios-build")` returned GO. No dependency installation, app build, archive or app installation was started. There is no new build SHA-256 or preservation claim. `ios-install` was not requested.

## Device evidence and cleanup

At `2026-10-31T11:01:08Z`, `devicectl device info lockState` reported `passcodeRequired: true` and `unlockedSinceBoot: true` for the paired iPhone. WDA was initially stopped. Its existing runner was started, but native automation remained unavailable. The waiting start command was terminated and `iphone stop` stopped this turn's runner and both forwards. Final status confirms no runner, WDA or USB forwards.

**P2:** no touch, keyboard, screenshot, safe-area, VoiceOver or text-size proof. **I/D:** no new isolated runtime or database test. **O:** no owner observation or acceptance. No Apple consent prompt was tapped. No app data, draft, failed action, account setting or network setting was changed by this work. No current installed identity is asserted beyond the carried historical receipt.

The stopping rule comes from the owner phone-safety directive and [rora-iphone SKILL.md](/Users/josh/.codex/skills/rora-iphone/SKILL.md): “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” This review task has no progress-handoff alternative, so it publishes `blocked`.

## Resume and scope

Owner: unlock the iPhone; open Rora at Main Feed and leave it idle. Complete the on-device UI Automation passcode prompt if it appears; do not enter or send the passcode in chat and do not answer an Apple age or sign-in consent prompt. Then run:

```text
relay admin retry imac imac-mvwahnry-6xq9g
```

On retry, re-check current context/source and fresh preservation. Build this exact composition under a fresh `check_go("ios-build")`, then one in-place installation only after `check_go("ios-install")` and a safe stopping point. Review only CS-6 sender states/recovery, native-room Remove-only behavior, CS-1 refusal copy, 719 keyboard/large-text geometry, R3C-1/R3C-2 and touched accessibility/navigation surfaces using isolated fixtures or benign content. Never tap Apple consent. Carry unchanged 3eef61b3/2f5ea072 evidence.

PS-SAFE-API-906/912, PS-UX-IOS-719, PS-AGE-API-904, PS-SAFE-API-014 and PS-LEGAL-API-041 gain no new physical verification here. PS-3.11 remains in_progress. No source defect, finding closure, release permission or owner acceptance is inferred. Shared-client fixes belong to Android. Production, migrations, legal activation and store gates remain separate.

**MAIN UI TOUCHED: none. Skills used: rora-iphone. Social-ledger delta: zero.**

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing iMac documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-cc2bb412.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-cc2bb412/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
