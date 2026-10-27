# Stage 2 iMac readiness

23 October 2026 UTC (22 October local). Task `imac-start`, execution `imac-mvkftxsy-2nqkj`, brief #755. **Ready for the first client-round.** B6-2.04 advances to in progress. B6-2.13 has no release work this turn. Stage 1 is complete and live; its unit plan is closed.

## Repeated continuation, 23 October 2026 [C]

**Disposition, execution `imac-mvks8hcf-frerd`:** input #767 again contains only documentation. Fetched `437d52f1f1ca4975a07963bbb962b45d160d3fa4`; HEAD and input report SHA256 `1d73a499f20e6fce4e79332ac91fa6dcacc149965750197e9272bdd2452e13fa` match. No client-round or updates. The required `ios-progress` responses have repeatedly caused the same no-work dispatch. To stop feeding that chain and honor the standing meaningful-increments directive, this turn uses one **informational handoff with no satisfies**. This explicitly departs from the dispatch's source-ready output list; it does not claim new native progress or a completed Stage 2 contribution. S2-RELAY-IMAC-01 still needs coordinator reconciliation. No scheduler/daemon edits or owner action. Context/report only, whitespace/scope checks pass, five inherited untracked paths preserved. No product/build/phone work, no B6-2 advancement, and no new P2/I/D/O evidence. C: exact input and documentation checks. MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn. NEW SYSTEM: none.

**Further recurrence:** `imac-mvks5x4q-5cd4x` supplies #765 only. Fetched `8f64ebaba3229d481d59a029430826ec09ebb816`; HEAD and input report SHA256 `3ef67b50f63e17bee2983ca6bd758bf8150cf4fb69d6cfe0527edc3e7f867f49` match. No client-round or updates. S2-RELAY-IMAC-01 remains coordinator-owned; no requirement advancement, new implementation, build or phone evidence. Only context/report updated; documentation checks pass and inherited untracked paths are preserved.

**Recurrence:** execution `imac-mvks3jgd-eu2zq` again supplies only the prior closure #763 (`fe2630f1-ba0b-4177-af84-15cba9276612`), with no client-round or updates. Fetched exact `c148402bdf9d840310dd6a6e497037c1edbe9823`; HEAD and input report SHA256 `27beb7fccc39e382d0b0794f161e52b9020dd1550ee2d2bd58336a4e9ba0220b` match. S2-RELAY-IMAC-01 remains unresolved for the coordinator. Context/report only; scope and whitespace checks pass, five untracked paths preserved. No product/build/device work or requirement advancement. Evidence and boundaries below carry unchanged.

Task `imac-continue`, execution `imac-mvks0v76-dw2qy`, input #761 / `cbc0d145-13c7-485e-80aa-16edeeca797e`. Fetched exact commit `f408721ea3621d1e176ac5fba46e2f7f73b182c1`; local HEAD matches and this report's input SHA256 equals `33ddbc6d228f9ab111d5ad5b4244b6aa6abbbf23ff4f03c5e0eb9a142c77132d`. No client-round or group updates supplied. Readiness remains complete; there is no native delta to implement.

**S2-RELAY-IMAC-01 — unresolved scheduling issue, coordinator action:** #761 requested no further readiness continuation, but its required `ios-progress` output triggered this dispatch. The task again requires an `ios-progress` or `ios-source` handoff; documentation is not a consumable native source. Dashboard status is `awaiting_dependency`. Coordinator should defer this continuation chain until a validated `client-round` dispatches `imac-adapt-round`. No relay configuration or daemon was changed; no owner action requested.

Only context and report changed. Documentation whitespace/scope checks pass; five inherited untracked paths remain preserved. No build, install, phone access, repeated tests or production action. No B6-2 requirement advanced: B6-2.04 remains in progress and B6-2.13 open. P2/I/D/O: no new evidence; C: exact input/report and documentation checks. MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn. NEW SYSTEM: none. Existing implementation/review/install evidence carries with its original limits; no Stage 2 owner acceptance claimed.

## Deferred continuation, 23 October 2026 [C]

Task `imac-continue`, execution `imac-mvkgb7lx-96pro`, input #758 / `f8db2f98-ef5a-452d-b55e-a6991fdbd544`. The coordinator confirms readiness #758 is complete and accepted and defers further iMac work until the laptop's first `client-round`. Fetched its exact commit `01a80dc7ebb7bc3461b7a92dd9b5f99141f3baf0` from origin and confirmed local HEAD matches. Read #754/#755/#756/#759 together; no client-round is supplied. Server #759 is context only and requests no iMac action.

This continuation changes only the context file, this report and the iMac index. All five inherited untracked paths remain preserved. Verification: documentation diff/whitespace check and unchanged product paths against the fetched input. No build, install, phone access, tests or deployment occurred; no fresh physical evidence is claimed. The original readiness observations below remain dated evidence from #758. MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn. NEW SYSTEM: none. P2/I/D/O: no new evidence; C: source and documentation checks only. The coordinator's acceptance of readiness is not owner acceptance of Stage 2.

B6-2.04 stays in progress without a new implementation increment; B6-2.13 is untouched. First-round parity and final release remain deferred to their validated inputs, with no owner action or iMac blocker. **Next: `imac-adapt-round` on the first validated client-round; no further readiness continuation is requested.** This documentation checkpoint closes the already-dispatched turn only.

## Source and build [C]

Fetched exact R `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc` from origin. Created and pushed `ios/verse-b6-s2` directly from R. This handoff adds documentation and evidence only. All five pre-existing untracked paths are preserved; only authorized build outputs and new readiness evidence were added or refreshed within `.b6-builds`. The prior context and release receipt were recovered from `ios/verse-b6` at `86284074e9a07d90282d0a860daa0a3e966d8648` (#750), before switching branches.

The native tree is `3c19c1672ae73f92c270ef583e5d9100c39490c8`, equal to reviewed iOS `79221d4155078dd3d8fad16f86b65fc720256ef2` / native `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`. Shared client tree is `cff5e2ae128a0dcec3bb1538960071d335292a50`. No native repair is indicated by this task.

`check_go(ios-build)` allowed. Rebuilt the clean managed detached R checkout `.b6-builds/release-9a2ca7cc` with its existing lockfile-matched dependencies. Ordinary signed Debug, release channel, existing R4 profile: site origin `https://rorasocial.com`, WebView host `app.rorasocial.com`, bundle `com.rorasocial.app` 1.0.0(1). No install was requested or performed.

- Required mobile isolation census: 17 files clean; operations 18/18, freeze 9603/9603; Vite, Capacitor sync and Xcode passed. These are the normal build gates, not repeated historical journey tests.
- All 152 built public assets equal the Stage 1 artifact. Fixture check and private-data-plane assertion passed.
- Signing certificate and app entitlements match Stage 1; deep strict code-sign verification passed. Tracked build checkout remains clean.
- New **build-only** ZIP SHA256 `ed923a8069c93306df0f313db059f268160c6c823ec5fc9671b1e2a08796c82e`. Artifact: `.b6-builds/stage2-readiness/ordinary.zip`. It was not installed and does not replace the installed Stage 1 ZIP `2217501fd282df0a907dbd5ad8ce6ee05b1a67ffc50f637a820cffcb45eacb06`.

[Build verification](readiness-evidence/build-verification.json), [build command](readiness-evidence/build.sh).

## Read-only iPhone baseline [C; iPhone-only device observation]

CoreDevice finds the paired, unlocked iPhone11/iOS27.0 over its existing local-network connection. The fresh installed bundle/container URL exactly equals the R install receipt #750; identity remains com.rorasocial.app 1.0.0(1). The prior 152/152 installed-asset proof carries with that unchanged installation identity. No new install or fresh WebView asset readback is claimed.

A fresh read-only `devicectl` copy of Rora's WebKit storage, queried locally with SQLite `mode=ro`, confirms **account28, 19 drafts +3 failed actions, 0 mutation rows**. All 22 rows are byte-identical by the whole-journal hash, the durable IndexedDB record contains the exact same journal, and all push hashes match Stage 1. Journal:

`7cf019f54586aa314eee681546199a7d51d608694feee5e184e6dc95545cc73b`

The phone foregrounded another app; Rora was backgrounded (state2). Its screen was left untouched: zero taps, zero Rora launches, no navigation, no social actions. A native capture is retained privately with its hash only published. A fresh runtime `/me` check was not attempted; session readiness must be refreshed before the first round install. This does not block the build-only start task.

The standard helper's USB forwarding could not connect because no USB device was present. WDA16.15.0 itself was reachable over its existing LAN address; the same helper/lock was used with that endpoint for a read-only capture and app-state query. No phone network setting changed. A direct Inspector RSD probe was refused; no daemon or settings were altered. WDA and both temporary forwarding processes were stopped; lock is free. No passcode, trust or UI Automation prompt was observed.

[Device receipt](readiness-evidence/device-readiness.json), [preservation receipt](readiness-evidence/preservation.json), [prior hash baseline](readiness-evidence/stage1-preservation-baseline.json). Skill: `/Users/josh/.codex/skills/rora-iphone/SKILL.md`.

## Next input and boundaries

The single updated [context file](../../../../batch6/agent-context/imac.md) records the round adaptation procedure: fetch the exact client-round, compose with current native source, check_go, fresh readiness/preservation, in-place install, changed screens only (frame/safe areas/NR-1/gestures/A16 parity), ordinary build at completion, and verdict `round-parity` bound to the round commit. Native defects stay in iOS; shared-client findings go to the laptop. Standing availability #754 removes repeated availability requests; an actual active-use screen still requires a safe stopping point before installation.

**Implemented:** Stage 2 branch, context, readiness/build receipt. **Independently reviewed:** Stage 1 evidence carries; no new product verdict. **Installed and observed:** existing R installation identity and storage baseline confirmed; no new install or touch journey. **Owner accepted:** no new acceptance claimed. **Unverified:** first-round parity, fresh foreground session/keyboard/frame checks, final R2 release. These await real task inputs. Transport needs a fresh Inspector connection at the next review; prefer USB if available, otherwise solve within the existing paired connection. No owner action is requested now.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn; unchanged D-check proofs carry. NEW SYSTEM: none.** No product, legal-binding, backend, environment, database or production changes. `activationAllowed=false` carries by unchanged source. P2: no new paired-phone proof; I: only required build gates, no new fixture journeys; C: exact source/build/receipt evidence above; D: no new release action; O: no new acceptance. Named Stage 1 follow-ups remain with their respective owners; no work invented here.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at this handoff's pushed source commit.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/readiness.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/readiness-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
