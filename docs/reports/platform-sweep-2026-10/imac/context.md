# iMac PLATFORM-SWEEP context

## 1. RESUME HERE

Phase 3, PLATFORM-SWEEP r4, round 2.2.7. Task imac-review-server,
execution imac-mw7k9an7-2kxoo, causation 68684de1-15ac-48fc-8451-064eff20b09c,
server-source #2226. Fetched 04d43b917a28967488c997d7e150aa5ffd6ef2a7 from
server/platform-sweep-227. Reviewed delta from 0bbc5f5186abc8b6dc76012dfe7c061848ae63d8.
Last delivered handoff #2224 CHANGES-REQUIRED, docs commit
3a847155798841503cd00f6a67eabb82ac2fbf70. This checkpoint prepares the new
CHANGES-REQUIRED verdict; after retry inspect the durable receipt and publish only
an owed verdict, never redo completed work. Report: server-review-04d43b91.md;
evidence/server-review-04d43b91/. The new context commit is the handoff's docs SHA.

ACCEPTED corrections: 767 atomic unique indexes and runtime writer duplicate
handling; 768 durable SQL removal trigger includes real migration27 Reader path.
Both old IDs move fixed-unverified (source/disposable proof, release apply pending)
and retain supersedes122. Local native PG18.4 real migration proof13/13; independent
Vitest19/19; hosted PG17 proof13/13 and complete33-proof Security Node chain passed.
124 mapping sfw-2026-11-08.1 accepted on source/fixtures; local worker CI7/7,
including mapping23 exhaustive/old-version checks. Earlier117/120/487/123/490 carry.
No call-service/client/native change. Repository.js reverted to release f8b758bf
bytes; its single changed legal binding matches;357 bindings,activationAllowed=false.
Five artifact/SQL hashes match. Exact hosted CI ALL10 green, actual evaluateCi=true:
Baseline42462351322, SecretScan42462351309, BackendSuites42462351304.

UNRESOLVED: PS-SEC-DB-769 P2, migration46 verifier false positives. At verify.sql:26,
NULL proconfig makes NOT ANY(NULL) evaluate NULL, so missing fixed search_path passes.
At14-16 operation-index check omits target relation; wrong-table index passes while
real audit table admits duplicate operations. Six reviewer nativePG18.4 catalog
controls prove both; forward SQL itself is correct. Server must fail closed on
missing settings, bind index table OIDs and add PG17 sensitivity controls. This is
an agent-resolvable changes-required review, not an owner blocker. No prod drift
or exploit claimed. No further historical re-review needed.

Migration46 is sensitive audit/moderation, no new table/RLS/grant or row rewrite.
Forward/rollback/runtime proof accepted; all rows survive rollback. New-table
D-066 N/A. Supplied live audit catalog is attributed peer read-only evidence; audit
row counts unavailable to audit role. Production apply/verification remains under
release grant. Mapping active policy pin and exact held items affected UNKNOWN
until owner's release M1/M2 reads. Additional provider/video/Docker worker proofs
were updated/inspected, not executed here; don't conflate CI subset with them.

## 2. Next step

Server: correct only verifier769 plus proofs/docs, retain accepted767/768/124 and
publish one exact-head source with full CI. Next iMac review is that delta and
touched surfaces. Android needs no shape change for log contract.3. Coordinator:
call push is explicitly BACKLOG PS-FEAT-CALL-PUSH; 490 covers IN-APP Answer only,
call screen directly, GET state without autojoin. No notification/PushKit/CallKit
plumbing this round. Owner OS-only camera/mic permission rule stays: no Rora access
modal/preprompt or per-call WebKit prompt, remembered OS grants and Settings denial
message. Owner tests the release phones; no phone tests in review tasks.

Native ba8ca5cab5db41c1da5a667a869930090ed8da57/#2211 has server PASS#2215.
766 inactive audio activation throws after cleanup through CALL_AUDIO_UNAVAILABLE;
host exact-method11/11 and guarded unsigned Xcode26.3/SDK26.2 build passed, no phone
proof. No further native work requested. Android#2220 source1c224653d reported
764/765 lifecycle handling; those remain peer evidence, not our client/phone pass.

Installed iPhone historically R2.2.6 f8b758bf, receipt#2204 docs
d2d437da155584c592e4d503fc3540d1900bad64; ZIP sha256
1c8895be9b96868a61bc43e2df49f35324225f160927be2d1fd58da6e11755d5;
ordinary Debug1.0.0(1),com.rorasocial.app. Account28 preservation below is historical.
No fresh phone read/install this turn. Owner walkthrough: iPhone muted join, both
phones blank video/no camera prompt. Only ios-release installs; owner tests.
PhotoDNA/NCMEC OFF pending owner setup; deletion reviews owner-pending. No production,
env, live SQL, user email, social action or owner acceptance claim.

Scratch .b6-builds/server-review-04d43b91/source is exact git archive plus two
reviewer test adapters and lockfile-equal existing dependencies; no .env. Local
SQL instances stopped/owned data removed. Five inherited untracked paths preserved.
No build or install, thus no check_go build action. Skills used: none.

## 3. Other source, open items, binding state and decisions

Baseline native2578550d I01/I02 source independently passed#2145; current766 delta ba8ca5cab independently passed server#2215:
RoraCallDevice/RoraCallPolicy/RoraMediaCaptureDelegate, foreground incoming haptics,
accessory-aware audio, own-origin/mainframe/system capture permissions, usage strings.
No background capability. Source752/753 fixed-unverified.45 host fixtures and
guarded unsigned Xcode26.3/SDK26.2 Debug passed with client4f7304b8 then. Now
installed via exact combined R as recorded above; device behavior still untested.
Native report native-device-226.md/evidence/native226/. Original main outer-scroll,
signing, age/share/quiet-hours behavior carries. Owner tests release devices.

Android#2130 source992c462c260bd11be6af0f95eaddaef9e974eea8 addresses shared754/755
(their478/479; own IDs PS-UX-IOS-754 and PS-FUNC-IOS-755).#2136 client-work
f5ab69d96b0363e3883dd2671e4173d704b094bf adds A03 safe area750, A04 focus473,
A05 glyph check and fixtures. These are incorporated in final client6e479c01,
whose final hosted gates were reported green#2185; owner physical tests remain.
No shared client imported into this managed branch. Build composition is scratch.

Android#2150 contract-request7cffda6c75c3792acab3eeb616260405a31e0e91 incorporated
server5b48 once. Its telemetry sender480 fixture fix and S10 uncertainty recorded;
A07 final gates completed on finalclient6e479c01; binding fold accepted in R.

Older accepted server passes e234#2103/e942#2086/1d4#2067 and release#2121 carry
at their stated scope. Older unresolved unknown drafts are below.
Other carries:703 Apple login/O16 revocation needs owner-present proof; never
logout/switch28/30.031/910 bridge and store enforcement separate.903/904 source
and shared proof carry;904 optionA mutual consent with exact legal wording.
715 store registration/validation owner-gated;700/701 native facets and PhoneNumber
manifest carry;702 platform trust;721 source accepted;704/719/720 scoped passes;
716 duplicate413;705/706/707/708/718 deferred unless reproduced.911 API groundwork
only, no E2EE activation/key proof. Calls are encrypted in transit and not recorded;
DMs are server-readable. CS4/NCMEC/vendor facts separate.071/737 denials,
734 projections,735 Overview removal,736 author-held Reader/Showcase and Android733
live gaps carry at recorded scope. R2.2.4 closures#1844/#1853 stay closed.
Sequoia15.7.9 /Xcode26.3 /SDK26.2; no SDK26.4. First store version needs no
significant-change notice; later notices require a newer toolchain/cloud.

## 4. Phone / preservation

Last agent phone receipt (historical)2026-11-08T00:45:32.547Z: account28 /me200, Main Feed foreground,
zero dialogs, BODY focus, keyboard closed, loaded feed cards. App foreground
again00:47:26.956Z with no crash observed. Owner completed UIAutomation passcode
on-device and confirmed Rora idle before work. No passcode recorded. No account,
network, VoiceOver or text-size changes. Automation stopped as recorded above.

Fresh before-build00:40:43.361Z, preinstall00:43:38.713Z, afterlaunch00:44:44.559Z
and final Feed all preserve14 full rows (8 drafts,5 actions,1 mutation), exact
push hashes and matching working/durable journals. No row edited or removed.
Working/durable SHA b5d907479548526c055adafbf64e9d1048b45a9ef8df01db62dc56672a435a8f.
Includes Main DM209 draft and existing call-intent, retained without clearing.
The older13-row snapshot from6Nov is historical, not this install baseline.
No new agent text/image/GIF or social action. No feature flow tests.

Both historical UNKNOWN attempts untouched:

1. `[sweep-test] iPhone 225 cold-focus deletion 20261104`, account28/persona1/
   Verse1, POST21:11:14.350054Z487bytes; key `draft:aesthetic:1:1:new`, row SHA
   `b5a5fb885d2aa15cff1382c27a4430d5cfc8c3c257d4714e7a6bd74c6187f87b`.
2. `[sweep-test] iPhone 225 author parity 20261105`, owned Grunge V138, Private,
   operation `f7fa063d-9353-47aa-8acf-6a7507b1667e`, wrong-slug POST400/status404;
   key `composer-stage:rora:aesthetics:postDraft:grunge-v`, row SHA
   `33b10c7ceb9d8edbbd14af0f2a3dea10e359179e2cc20e7a780883f9c5f39065`.

No resend/discard/noncommit claim. Failed shares2937/1849/1943,717 Showcase,
roomfb50206e, Photo312/event1917, Video323/event1928 and closed proof unchanged.
Post3515 Private GrungeV138/persona227, operation
`dd852c43-8775-4d0f-b697-e3a15c659729`, is reversed.356GIF/357PNG to30 reversed;
3511/3512/3513 and LookIntoaaa2dc87 already reversed. No repeat cleanup.
Original/saved generated Photos copies retained. Call59 ended unanswered90s;
call60 ended218s. Retain call history. Tagged sweep messages[] in thread2 GET200
20:18:28.690Z. No server-side test-fixture reversal remains due.

## 5. What not to redo

Part6/directive342 governs: CODE checks only; no phone interaction or install
until ios-release, then one in-place install and OWNER testing. Never treat old
call/social permits as an instruction to test now. The previous ios-release used rora-iphone; no phone skill or phone work this turn.
No repeated build/install/create/delete, unknown-operation resend or draft clear.
Never replay0947aa67/20dcb1ce; preserve Photo312/event1917,Video323/event1928 and
closed recovery proof. No main/deploy-branch push, production SQL/env/deploy,
user email, logout/switch/wipe/network change, AppleID/consent/store upload,
parking-content reads, licensed PhotoDNA files/material, or foreign product edits.
No [skip ci] exception for product source heads; review docs use [skip ci].
Skills this turn:none applicable. Ledger delta:zero; native code/host checks only. Five inherited untracked paths preserved.
One handoff then stop; no board polling or subagents.
