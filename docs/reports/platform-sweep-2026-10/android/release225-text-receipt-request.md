# 2.2.5 call correction incorporated; text-only post receipt requested

Task `android-incorporate-server`, execution `android-mw322zsc-e3mvp`, causation #2020 `f2955de2-f5d5-4fb1-af01-87d2d4a4d79d`. Base `14f49ff31dd1123aa9f12b24a291c2bbf46b6d8e`; exact server `a6e9cceba7fad9784e489aa97193cf8bfaa54f28` incorporated once at merge `9092a4445997d15437fd3d5dac39bd054da50bb1`. This report's containing commit is the intermediate handoff source on `android/platform-sweep`.

## Incorporated

Fetched the exact source and docs checkpoint `16e93db74c018617f2d271275f9034e71b9dc10f`; verified all seven supplied artifact hashes. Read the grouped inbox once. The coordinator explicitly authorized this incorporation; the last observed iMac message was review-start #2022, so no independent pass is inferred.

The source delta from 9b58627c corrects PS-SEC-API-743 (canonical existing-call authority before keyed replay/conflict) and PS-FUNC-API-744 (durable pending webhook processing/retry). No endpoint or successful response shape changes require client edits. The existing client's frozen operation identities, canonical status/exit recovery, current-authority history cards and exact conversation return remain unchanged. No client/native source, package lock, workflow or guard changes occurred in this turn. MAIN UI TOUCHED: none in this delta; the approved W18 UI and prior 722/742 client work carry.

Server-owned migration39 and its rollback are incorporated as source only. Server evidence reports disposable-PG application/rollback/reapply and runtime-identity checks; Android neither authored nor applied a migration. Production application remains part of the owner's release grant, after migration38 and before the corresponding API deployment. This is not a release or deployed fix claim.

## Exact remaining request: PS-FUNC-IOS-722

`text-post-receipt-contract-request.json` is the sole actionable server request. It narrows the earlier #2012 dependency to generic Aesthetic/Verse text-only create, excluding the now-incorporated call contract.

`composerStages.js:postText` already flushes a UUID and exact target/body before the first transport, supplies `Idempotency-Key`, and persists acknowledged publication before return. Unknown outcomes remain fenced across remounts and changed editor input; no second POST, replacement identity or separate-send escape is permitted. `inspectFrozen` can only inspect a locally saved receipt for text, because the generic server status contract is missing. Reader's separate operation path and nonempty media-stage receipts do not fill that gap.

The requested server contract must atomically bind one operation to one canonical post, provide current-authority scoped status, reconcile a lost response to that same post, preserve terminal evidence and make late/concurrent/restarted requests unable to duplicate creation. Exact endpoint/fields/error/retention/replay shapes and disposable-DB proofs are requested. Current text, privacy, persona, minor and moderation checks remain in force. The author projection stays normal under #286, without scan/progress state. This does not request a new post feature or a media/Reader redesign.

PS-FUNC-WEB-461 supersedes PS-FUNC-IOS-722 and stays OPEN/partial. PS-UX-WEB-462 supersedes PS-UX-IOS-742 and stays OPEN/partial: progress removal is carried, but final author recovery/timing and targeted parity await the receipt. The server implements the contract; Android's next incorporation consumes it and publishes the final client-source with full exact-head CI.

## Verification and bindings

Fresh SOURCE/FIXTURE: 25/25 focused Node tests covering actual call-start callbacks, durable intent, exact-session exit and text-only freeze/unknown/remount behavior. `npm run build` with intact prebuild/legal/postbuild guards passes: 17 clean isolation files, 18 operation checks, 9813 freeze checks; 94 text assets / 9,657,489 bytes / zero forbidden private-plane findings. Build approval: relay `check_go(android-build)` returned go=true. No browser or phone flow was repeated in this turn. The log retains the inherited Vite dependency-scan shutdown diagnostic (request outdated after the internal renderer closes), also present in the prior 14f49 build log; npm exits 0 and public documents/assets/postbuild are emitted. This is a carried tooling diagnostic, not a silent claim of a warning-free build.

357/357 legal source hashes match; all 24 cumulative requested client hashes match. `activationAllowed=false`. No binding refresh is necessary for this merge. The cumulative request records this checkpoint, with future receipt-consumer changes still pending. BOUND FILES FINAL: yes for this merge; the later receipt implementation may need a new exact hash fold. All three Vercel deployment guards remain false.

Prior 14f49ff3's 10/10 hosted green result (#2019) applies to that prior head only. Server a6e9cceba's reported 8/10 result and server-only freeze/legal failures are not waived here. This intermediate head pushes with `[skip ci]` per the coordinator; no final client-source is claimed. Both final combined client and release heads must pass every required hosted job.

## Dependency triage

The unchanged frontend lock reproduces 3 high / 9 moderate package entries, all development-only; production-only audit returns zero. The ten distinct advisory roots and dependency paths, actual dev surfaces, upstream links and limitations are recorded in `release225-npm-audit-triage.md` and raw JSON evidence. New PS-SEC-WEB-466 records the open development-toolchain remediation as proposed P2. This is triage, not remediation or an exploit test; no upgrades were made and no additional server work is requested. Coordinator disposition remains separate from the 722 request.

## Preservation and unresolved work

A16 untouched; no fresh preservation claim or reinstall. The owner-approved preview APK and account30's six drafts remain carried evidence. iMac account28/persona1/Verse1 uncertain text create at `2026-11-04T21:11:14.350054Z`, caption `[sweep-test] iPhone 225 cold-focus deletion 20261104`, stays UNKNOWN. Its ten original rows and saved new draft must remain intact; server read-only reconciliation precedes any further create or cleanup. This request does not authorize a retry or cleanup.

No social actions, real calls, capture, production write, deploy, environment change, user email or phone operation. All 18 inherited untracked entries preserved. Skills used: none; repository tools, Node fixtures and upstream advisory browsing sufficed.

Remaining: server receipt source, client integration and any resulting binding fold, all-green final client CI, targeted independent/physical parity, provider proof and owner-granted release/migrations/installs. Older open register IDs carry; no issue is marked done. ONE changes-required contract-request to server, then stop.
