# iMac PLATFORM-SWEEP context

## 1. RESUME HERE

Phase 3, PLATFORM-SWEEP r4, round 2.2.7. Task imac-review-server,
execution imac-mw883ncy-48i58, causation 86690c24-e7d8-4769-b2c0-81edd60476a2.
Current source #2267: 4aeb6b01abd412244bbc6005b896d36ccc77afd2, freshly fetched
from server/platform-sweep-227-r. Review base is assembled release-source
54b3f2682b84de02ed75f6e173a28b24e105e8c8. Delta is worker product2785748f,
island product4e4d2c90, docs4aeb6b01. No production action in these sources.
Last published iMac handoff #2260 passed4204a891; docs
f3801cd58973f1aac8aebe5a8d6461b1abb61933. Current CHANGES-REQUIRED is prepared:
770 and771 are actionable worker gaps. Review/checks complete as described in
server-review-4aeb6b01.md and evidence/server-review-4aeb6b01/. On retry check
relay receipts and publish only an owed verdict; do not redo completed checks.
Current docs commit is named in the handoff.

770 (P1, open): safety_providers.py:299-304 raises on any frame error, discarding
returned annotations; changed catch:339-344 marks the whole image unanswered;
new media_assessment.py:200 makes it pass. Real adapter/assessment with benign
mock HTTP/decoder:12 cases return adult/violence VERY_LIKELY plus another-frame
error and RELEASE. Both entry orders in one response, or earlier successful
batch; RPC3 permanent/RPC13 transient. Four certain+clean/missing controls refuse;
two earlier .1 controls hold. This is a general suitability refusal bypass, not
a demonstrated known-content/child-safety bypass.
771 (P2, open): parser:301/302 accepts malformed error/code types; error string
or list -> AttributeError, code=[] -> TypeError. No typed visionUnanswered result;
new policy cannot publish unchecked. Three reproduced shapes. Parser predates
this delta; touched-surface gap. Both linked to server125; no owner decision needed.

Supplied worker CI subset8/8 passes (policy29, unchecked15); it misses these cases.
Reviewer probe is in own evidence, with21 outcomes (12 defects,6 controls,3 parser
exceptions). No actual images/network/provider/DB/phone. Pillow not installed;
Pillow suites not run. Actual legal guard357/357; only worker entry refreshed,
other356/non-binding fields unchanged; activationAllowed=false and4 existing
pre-activation issues. No migration/API/native change.

Island126 accepted on source and supplied peer Chromium evidence:18 cases at
360/384/414,30-char usernames,voice/video plus1 refit,0 external requests. Ref
fits type+dots, resets before measure, observes width/font readiness and cleans
up. Poll/ring/swipe/Answer/auth behavior unchanged. Owner allowed small type;
no new floor imposed. Neither island file bound. Old two-line fixture retirement
is Android's. Local check_go(client-build-check) denied: only ios-build/install
allowed by this review task. No browser rerun or alternate build used. No physical
phone claim. MAIN UI TOUCHED: reviewed incoming call island, owner8Nov approved.

Final exact-head hosted CI10/10 green, no exception; actual evaluateCi=true.
Baseline42514958741, Secret42514958554, Backend42514958556 all success.
Whole4825/4825 in310 files; Security33 PG17 proofs andciGate11/11. Frontend
freeze9813/9813, Vite/bundle green,0 lint errors (137warnings). Nonrequired schema
job skipped. Evidence hosted-ci.json/ci-gate.json and filtered logs. Despite
this, independent770/771 boundary reproductions require correction.

## 2. Next step

Server corrects770 and771 together, adds mixed-frame/order/batch and malformed
error regression tests, and publishes one new exact source. Carry accepted126
and historical #2260/#2215 results; review only corrective delta next. Corrected
source and final assembly must each have all10 hosted jobs green, no exception.
Coordinator re-assembly follows the corrected review. No deployment/grant/policy
write inferred from this review; no board polling or phone install beforeios-release.

Assembly54b3f268 contains Android5a061584 plus native766 by exact path from
ba8ca5cab5db41c1da5a667a869930090ed8da57 (server PASS#2215); prior review #2260
covers backend4204a891. Cumulative client485-494/496 evidence is peer-reported;
this dispatch reviewed ONLY final additions, not a new complete client verdict.
492 scope remains acknowledged Posted/dismissable error; later outcomes use
existing surfaces,495 retention/Restore extension deferred. Call push backlog
PS-FEAT-CALL-PUSH;490 in-app Answer only. Owner tests OS-only camera/mic/video/audio.

Migration46/47 sensitive apply/verify/runtime read stays in owner release grant:
47 forward9ce11d0d473ccead0306766a3f074aa5e36904476290ea9da7fcd9db210a88b6;
verify03eb24ebeee9378229ee139d8ab33dc4176f060a21740efd51c4d1946d27ff38;
rollback17e9b1b078c2798bb80ca9949b2e5abeb6fcfbff3aa501325f239457e50ddea6.
Use46 verify9a900d6f, not95fcdf47. Prior117/120/487/123/490 and767/768/769/124
passes carry;767-769 remain fixed-unverified until release. Proposal must update
worker mapping tosfw-2026-11-08.2; active policy pin/held counts remain UNKNOWN
until owner-granted reads. No policy UPDATE or hold release by this agent.
PhotoDNA/NCMEC OFF pending owner setup; provider/store/deletion facts separate.

Historical iPhone R2.2.6 f8b758bf receipt#2204 docs
 d2d437da155584c592e4d503fc3540d1900bad64; ZIPsha256
1c8895be9b96868a61bc43e2df49f35324225f160927be2d1fd58da6e11755d5,
Debug1.0.0(1),com.rorasocial.app. Account28 and preservation below historical;
no fresh read/install this turn. Owner observed muted iPhone join/both blank video.
Native766 guarded unsignedXcode26.3/SDK26.2 source/build proof carries, no physical
claim. Owner acceptance not claimed. Five inherited untracked paths preserved.
Scratch .b6-builds/server-review-4aeb6b01/source is exact scoped archive, no .env.
Writes are own reports/register/evidence. No product edits, production, env,
liveSQL,email,social action. Skills used:none.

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
