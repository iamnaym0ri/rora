# iMac PLATFORM-SWEEP context

## 1. RESUME HERE

Phase 3, PLATFORM-SWEEP r4, round 2.2.7. Task imac-review-server,
execution imac-mw88mykx-phmwl, causation 2de2a864-2020-4c84-90ab-201071763a9e.
Current source #2271: 8358469a9bbcf08f45221cf8a60366a81a1c4657, freshly fetched
from server/platform-sweep-227-r. Exact delta from
4aeb6b01abd412244bbc6005b896d36ccc77afd2: four worker files plus six server
docs/evidence paths; no API, SQL, client, native or binding change.
Last published iMac handoff #2269 was CHANGES-REQUIRED on 4aeb6b01; docs
c85e352bee8489a98332c467ab9ea04a9a606ffe. Current CHANGES-REQUIRED prepared;
review/checks complete in server-review-8358469a.md and evidence/server-review-8358469a/.
On retry read relay receipts and publish only an owed handoff. Do not redo
completed checks. Current docs commit is named in the handoff.

771 is FIXED-UNVERIFIED: source correction independently accepted. Original 21
reviewer cases now all behave as expected: 12 mixed-frame refusals, 6 controls,
3 malformed-error shapes normalized with unchecked markers. All 8 worker CI
proof files pass, including policy 29 and unchecked 21. No Pillow suite run.

770 (P1) remains OPEN, partially corrected. At safety_providers.py:313-317,
an entry with both a valid refusing safeSearchAnnotation and an error still loses
the annotation; Google documents this response shape as valid. Four still-image
adult/violence VERY_LIKELY + RPC3/RPC13 probes release. Lines 309-311 also discard
returned refusals when response count differs (short/extra two-frame controls;
four more releases). Retain observed refusals independently of errors/coverage.
Original 12 failures fixed, eight residual 770 cases reproduced; same finding ID.

New PS-SAFE-WORKER-772 (P2) OPEN: first failure retained at 300/306/310/315 masks
later stronger policy failures. RPC3 then HTTP401/403 releases at attempts 1 and 3
(four defects); each isolated setup error retries then holds. RPC3 then HTTP503
or RPC13 at attempt 1 releases rather than retries (two defects). Mixed transients
at attempt 3 release as intended (two controls). New probe: 24 cases, 14 wrong
outcomes (770: eight; 772: six), 10 expected controls. Its passing exit confirms
defect reproduction, not a product pass. Use all observed failures for policy
precedence; first can remain diagnostic. Both corrections are agent-resolvable.
No owner decision needed. Specialist checks unchanged; no child-safety bypass
claimed. All local tests mock HTTP/decoder, with benign bytes and no real media.

Exact hosted CI: 10/10 green on 8358469a; actual evaluateCi=true, no exception.
Baseline 42516210433, Secret 42516210335, Backend 42516210571 all success.
Whole suite 4825/4825 in 310 files; Security 33 disposable-PG17 proof groups;
worker 8/8; Frontend and Legal green. Nonrequired schema job skipped. Own
hosted-ci.json, ci-gate.json and filtered logs bind the evidence. Actual legal
guard 357/357; release.json unchanged, activationAllowed=false, four existing
pre-activation issues. No migration changed.

Call-island 126 files byte-identical to 4aeb6b01: accepted #2269 source and peer
browser evidence (18 cases at 360/384/414px plus one refit) carry. No browser
rerun/build this turn. Previous #2260 backend and #2215 native passes carry.
MAIN UI TOUCHED: none in this delta; prior approved island 126 carries. No new
complete-client review or owner acceptance is inferred.

## 2. Next step

Server corrects residual 770 and 772 together, keeps accepted 771, adds same-entry
annotation/error, malformed-count and mixed-failure/order controls, then publishes
one new exact source with all 10 required hosted jobs green. Independent review,
then coordinator re-assembly. Source 8358469a is not accepted for release yet.
No waiver from passing current CI. No board polling or phone action.

Server #2271 flags unchanged SupplementaryVideoFrames answer-loss behavior for
coordinator triage; outside this correction, not independently reviewed or fixed.
Proposal must use sfw-2026-11-08.2; active policy pin/holds remain UNKNOWN until
owner-authorized reads. No policy UPDATE, hold release, migration apply, deploy,
variable or user email is authorized here. PhotoDNA/NCMEC OFF pending owner setup.

Assembly 54b3f2682b84de02ed75f6e173a28b24e105e8c8 contains Android 5a061584 and
native 766 by exact path from ba8ca5cab5db41c1da5a667a869930090ed8da57 (server
PASS #2215); #2260 covers backend 4204a891. Cumulative client 485-494/496 peer
evidence carries; this task covers only final worker corrections. 492 acknowledges
Posted and dismissable errors; 495 retention/Restore backlog. PS-FEAT-CALL-PUSH
backlog; 490 in-app Answer only. Owner tests real OS permission/video/audio.

Migration 46/47 sensitive apply/verify/runtime reads stay in owner release grant.
47 forward: 9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6;
verify: 03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38;
rollback: 17e9b1b078c2798bb80ca9949b2e5abeb6fcfbff3aa501325f239457e50ddea6.
Use 46 verify 9a900d6f, not 95fcdf47. Prior 117/120/487/123/490/767-769/124
passes carry; 767-769 fixed-unverified until release. Provider/store/deletion facts
remain separate.

Historical iPhone R2.2.6 f8b758bf receipt #2204, docs
d2d437da155584c592e4d503fc3540d1900bad64; ZIP sha256
1c8895be9b96868a61bc43e2df49f35324225f160927be2d1fd58da6e11755d5;
Debug 1.0.0(1), com.rorasocial.app, account 28. No fresh preservation read/install
or owner acceptance claimed. Native 766 guarded unsigned Xcode26.3/SDK26.2 build
proof carries. Phone/preservation details below are historical. No automation started.

Own branch ios/platform-sweep; five inherited untracked paths preserved. Exact
scoped archive .b6-builds/server-review-8358469a/source contains no .env. Writes
only own reports/register/evidence; no product, production, build, live SQL, email
or social action. Skills used: none. No phone install before ios-release.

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
