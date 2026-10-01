# Phase 8B iMac execution — initial preflight

September 28, 2026, America/Chicago. **8B started; current-source acquisition and physical installation are pending owner setup. No app was compiled or installed during this checkpoint.**

## Authority and scope

The owner explicitly requested execution of `/Users/josh/Downloads/roraDev/Rora-Phase-8B-iMac-Execution-Brief.md`. Its September 28 instruction supersedes the older all-8A-before-8B gate. Remaining server/account dependencies do not prohibit available native work. The completed server closure is accepted as supplied evidence, not independently re-audited here. Production environment variables, deployments and server secrets remain with the original-machine operator.

Read the current local `AGENTS.md`, the iMac brief, the owner-facing folder README, the earlier GitHub push handoff, mobile README, 8B handoff/status, deferred register, device-evidence plan, capability inventory, release/build scripts, Capacitor configuration and tracked iOS project. The latest rollout report and current-main contracts still require a successful fetch; the local checkout is older than the brief's source anchors.

## Observed repository and machine

| Item | Direct observation |
| --- | --- |
| Existing checkout | `/Users/josh/Projects/rora` |
| Initial branch | `audit/phase-08a-prerequisite-20260927` |
| Initial full source SHA | `336e6f8c31101df243da2720ac0cf9e9702a5107` |
| Initial tracked/untracked status | Clean before this report was added |
| Remote | `git@github.com:iamnaym0ri/rora.git` |
| Worktrees | Only the original checkout; suggested isolated worktree does not yet exist |
| Cached `origin/main` | `3bec2537f79d8394c0e7aad7b07ae91e24b272b0`; **stale, not a fresh remote result** |
| Required anchors | `fd68b2c0` and `6616ddb7` are absent from the local object database; full SHAs/ancestry not yet established |
| macOS | 15.7.9, build `24G830` |
| Developer directory | `/Applications/Xcode.app/Contents/Developer` |
| Xcode | 26.3, build `17C529` |
| iPhoneOS SDK | 26.2 |
| Node | v22.23.3 at `/Users/josh/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin/node` |
| npm | 10.9.9; installed beside Node but absent from the default tool-shell PATH |
| Physical device | `xcrun devicectl list devices`: `No devices found.`; `xctrace` also lists no physical iPhone |
| Signing identities | `security find-identity -v -p codesigning`: zero valid identities |
| Simulator | Available iOS 26.3 runtime; no app simulator test performed |

## Completed and verified

- **Fixed — local Git author identity.** Set repository-local `user.name=iamnaym0ri` and `user.email=rora.socials77@gmail.com`, matching the owner's approved identity and existing owner-authored history. Read both values back. No old commits rewritten; no commit made at this checkpoint.
- **Resolved — existing Node toolchain location.** Invoked the installed Node and npm directly and confirmed their versions. No replacement toolchain, shell-profile edit or production-variable change.
- **Verified — Xcode installation.** Active directory, Xcode build, SDK and macOS versions are recorded in the evidence. Native compilation itself remains untested.
- **Prepared — one output package for this task.** Owner-facing reports and evidence remain together under `/Users/josh/Downloads/roraDev/2026-09-28-phase8b-imac-execution/`.

## Actual blockers and pending owner actions

### GitHub key unlock

`git fetch origin` failed with `Permission denied (publickey)`. The repository already selects `/Users/josh/.ssh/rora_imac`; `ssh-add -l` reports no identities. The previous push handoff documents the same passphrase-protected key and the owner's successful time-limited unlock. HTTPS fallback has no available credentials and also failed. No credentials were read, created or exported.

Owner action in Terminal:

```sh
ssh-add -t 2h ~/.ssh/rora_imac
```

Enter the passphrase in Terminal only. Then retry the fetch, resolve both full anchors, review any newer main changes, and create `/Users/josh/Projects/rora-p8b-device-validation` from reviewed current main. Building the stale audit checkout would not satisfy the execution brief.

### Physical phone and signing

Connect and unlock the iPhone, accept the computer-trust prompt, and enable Developer Mode when required. Sign into Xcode → Settings → Accounts and complete owner-controlled verification. Confirm the actual team/membership status. Zero local signing identities does not establish whether paid membership exists.

The reported iPhone 11/iOS 27 remains **owner-supplied and unverified**. No pairing error or OS incompatibility was observed because no device is presently enumerated. Apple's [Xcode system requirements](https://developer.apple.com/xcode/system-requirements/) distinguish SDKs, deployment targets and device support; the local 26.2 SDK alone is not an incompatibility verdict. Apple also documents the account/signing distinction in its [developer-account overview](https://developer.apple.com/help/account/basics/about-your-developer-account/). Both pages were checked September 28. No borrowed-machine OS change is proposed.

These are credential-unlock and physical/account actions the executor cannot perform for the owner, not a request for another general start approval. Independent preparation continued while the questions remained pending.

## Build and journey evidence

| Outcome | Verdict |
| --- | --- |
| Fresh current-main/anchor verification | Pending GitHub unlock |
| Dependency installation/current release plan | Not run; awaiting reviewed source |
| Bundled mobile build, legal/private-plane checks | Not run in this task |
| Swift package resolution/native compilation | Not run in this task |
| Signed artifact/hash/entitlements | None produced |
| Physical install/launch/login/core screen | Not run |
| Authentication, creation, privacy, drafts, media and lifecycle journeys | Not run |
| Push, links, Apple login, recovered Vision | Pending their respective setup and actual device tests; no live acceptance claimed |
| Android parity and distribution | Deferred until first iPhone flows and Android availability; no Android artifact produced |
| Store readiness | Not established |

## Audit mismatches and next execution

The checkout's older `8B NOT STARTED`/all-8A-gated documents are historical, superseded by the new brief. They are not grounds to halt current native work. Current-main documentation will be reviewed after fetch before updating the canonical mobile status/deferred register.

After acquisition, run committed dependency installs and the existing mobile plan/build/sync path using the explicitly approved public origins and `com.rorasocial.app` identity. Keep native Debug/development signing separate from release readiness. Compile while signing is being prepared; fix actual compiler errors, then sign/install and execute the first smoke journey. No trial push controller, remote website substitution, legal activation change or private-data-plane bypass is authorized or needed.

No product source, backend function, migration, production environment, deployed service, account or fixture was changed. The original checkout's source remains intact; only the new report/evidence and repository-local Git author configuration were added at this checkpoint.

Evidence: [initial command receipt](mobile-phase-08b-imac-execution-2026-09-28-evidence/initial-preflight.json). Commands include timestamps, exit codes and sanitized outputs; account secrets are not included. The [fetch retry receipt](mobile-phase-08b-imac-execution-2026-09-28-evidence/fetch.json) preserves the repeated SSH failure; the HTTPS failure is recorded above from direct tool output. Report copies were compared, evidence JSON parsed, canonical/owner evidence copies compared byte-for-byte, and `git diff --check` passed. Only the new report and evidence directory are untracked.

/Users/josh/Projects/rora/docs/reports/mobile-phase-08b-imac-execution-2026-09-28.md
/Users/josh/Downloads/roraDev/2026-09-28-phase8b-imac-execution/phase8b-device-progress-2026-09-28.md
/Users/josh/Downloads/roraDev/2026-09-28-phase8b-imac-execution/evidence
