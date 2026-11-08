# iMac PLATFORM-SWEEP context

## 1. RESUME HERE

Phase 3, manifest r4, ROUND 2.2.7. Task imac-fix-release, execution
imac-mw7hotve-0b5sd, release-findings#2207, causation
e6e24385-ca1c-4c3d-99ec-51a8a76bcf37. Exact R fetched from remote:
f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9 (server/platform-sweep-226-r).
Native baseline2578550de1b7d0d23561d3fc1eb63a6fcbf629f6; client6e479c01.
Last delivered handoff#2204 was ios-installed on R; docs/install receipt commit
d2d437da155584c592e4d503fc3540d1900bad64 (this checkpoint's parent).

CURRENT CONTRIBUTION: one native file changed, RoraCallDevice.swift. PS-FUNC-IOS-766
fixed on source: inactive/background audio activation throws after cleanup;
existing CALL_AUDIO_UNAVAILABLE bridge mapping tells JS to disconnect. No new API.
Before edit46/46 native files matched2578550d and R. Exact setAudio-body host
fixture9/11 before (two expected refusal failures),11/11 after; unsigned Debug
Xcode26.3/SDK26.2 build PASS with exact R public assets/dependencies and native
patch. Evidence/native227/build-result.json and build-inputs.json. No phone
interaction/install/test or shared/backend product edits. New source handoff is
prepared with this checkpoint; if retried, check its durable relay receipt before
posting. Report native-device-227.md, register764/765/766.

Shared findings for Android:764 input-gain processor accepts suspended WebAudio;
765 appStateChange(false) invalidates capture/admission on transient inactivity.
Eight isolated JS fixture cases reproduce these boundaries plus controls. Native
766 does not prove the owner's silent-call root cause;118 remains open. Native
capture gate unchanged; actual video prompt/local+remote tracks UNKNOWN pending
owner testing. Cold Feed485, posting island119, direct-answer UI belong to shared.
Native forwards notification taps/cold URLs; no CallKit/PushKit or answer action.

## 2. Next step

Server: review ONLY native766 delta from2578550d; prior native passes carry.
Android: resolve764/765 with118 and its video,485,119,direct-answer items; request
specific native prompt-lifetime contract if needed, preserve privacy/departure
guards. Coordinator: assemble the next combined R from reviewed final sources.
No install until ios-release; owner tests both phones. No claimed end-to-end fix
or owner acceptance. No need to rerun this build or fixtures without changes.

Bindings: changed RoraCallDevice.swift has no sourceBinding in R; zero refresh
required, activationAllowed=false. No contract or legal edits. Source/fixtures
are distinct from owner physical proof. The prior server review baseline1d81fa09
PASS#2196 and native2578550d serverPASS#2145 carry at their original scope.

Installed phone remains release2.2.6 R f8b758bf as of our last install receipt.
App ZIP SHA2561c8895be9b96868a61bc43e2df49f35324225f160927be2d1fd58da6e11755d5,
ordinary signed Debug1.0.0(1), com.rorasocial.app. Report ios-release-f8b758bf.md.
Initial launch was Profile, then one Feed tap;485 now addresses that observation.
No feature tests were done then or now. The owner's subsequent walkthrough found
silent iPhone join, blank video both phones/no prompt; those are owner evidence.
The14-row preservation receipt below is historical, not a fresh phone read.

Deploy verification#2201 is peer evidence, not a production action here. R live,
43–45 applied; two purged deletions still require owner review. PhotoDNA and NCMEC
remainOFF pending owner provider setup. No env, deploy, SQL or user email.

## 3. Other source, open items, binding state and decisions

Baseline native2578550d I01/I02 source independently passed#2145; current766 delta above requires review:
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
