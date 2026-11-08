# iMac PLATFORM-SWEEP context

## 1. RESUME HERE

Phase3 manifest r4 ROUND2.2.7. Current task imac-review-server, execution
imac-mw7ig5i8-pka2m, causation0157f464-9622-4adb-a07f-ad72bd9ffd20, server-source#2212.
Fetched exact9747276585adbb842cf1686929c8d9f1abced5aa from server/platform-sweep-227;
reviewed delta from releasef8b758bfb2152395ee2bc5f48c903bdf4e7e87b9. CHANGES-REQUIRED
prepared with this docs checkpoint; check the durable relay receipt if retried,
then publish only an owed verdict (do not redo completed tests). Last delivered
handoff#2211 was native ios-sourceba8ca5cab5db41c1da5a667a869930090ed8da57.
Current review reportserver-review-97472765.md; evidence/server-review-97472765/.

ACCEPTED source/fixture delta:117 presence-based staged create routing;120 local
placeholder400;122 fixed generic summaries and enum metadata, owner-only audit
read (owner200, other user403, absentuser401). No new migration/table/grant/call/
shared-client/native product changes. Three changed source bindings match their
bytes;357 bindings, activationAllowed=false. Live catalog evidence is peer read.
No D-066 new-table obligation arose. Prior server pass1d81fa09/#2196 carries.

OPEN REVIEW DEFECTS (server-owned, both supersede122; neither closes122):
- PS-FUNC-API-767 P2: versePostOutcomeLog.js:93 read-before-insert duplicates removed
  entries under concurrency; real module fixture gives2 rows, sequential1.
- PS-FUNC-API-768 P2: moderation/repository.js:92 hooks miss SQL transitions.
  Exact reader_work_file_parent_v1 on isolated PGlite18.6: held -> removed, one
  moderation event, zero owner audit rows. Not a live or native PG17 proof.
- Exact hosted CI incomplete: Baseline42458871987 four required jobs green;
  SecretScan42458872002 two green; Backend Suites absent. Actual evaluateCi=false.
  Server must supply all required hosted jobs on its corrected source. No rerun
  or workflow change made here; old226 binding exception does not waive absence.

Local supplied68 distinct tests pass (initial67+1missing exported workflow;
correct exact-file export then affected suite42/42). Reviewer six Vitest cases
pass incl one explicit duplicate-defect assertion; five SQL assertions reproduce
missing log. Whole4802/4802 is server-supplied, not independently rerun. Export is
.b6-builds/server-review-97472765/source, exact fetched bytes plus reviewer-only
fixtures; no .env, no product edits. No build/phone/prod action this turn.

## 2. Next step

Server: correct767/768 together, preserve accepted117/120 and generic/owner-only
122 behavior, test all touched removal paths and concurrency. Any new migration
requires disposable/runtime/sensitivity/rollback evidence under batch rules.
Publish one corrected server-source with exact hosted gates; review its delta
only. Android: incorporate final accepted server source once alongside227 work.
Coordinator: assembly after independent reviews; no installation before release.

Prior native227 sourceba8ca5cab/#2211 (from native2578550d) remains available:
RoraCallDevice.swift setAudio(true) rejects inactive/background activation after
cleanup; existing CALL_AUDIO_UNAVAILABLE tells JS to disconnect. PS-FUNC-IOS-766
fixed-unverified, no new API. Host exact-method11/11 (old9/11), guarded unsigned
Xcode26.3/SDK26.2 buildPASS, no phone test. Reportnative-device-227.md and
native227/evidence. Server native review remains separate; do not rebuild it.
Shared findings764 suspended WebAudio gain pipeline,765 transient inactivity
invalidating call admission remain Android work under118/video and121/mutedjoin.
They do not establish the owner's complete root cause. Native capture gate
unchanged; no CallKit/PushKit answer path; notification taps/cold URLs forwarded
to shared client. ColdFeed485, posting119 and direct-answer screen are shared.
No native binding change; legal activationfalse. No shared code edit here.

Installed phone historically R2.2.6 f8b758bf, receipt#2204 docs d2d437da155584c592e4d503fc3540d1900bad64,
ZIPsha2561c8895be9b96868a61bc43e2df49f35324225f160927be2d1fd58da6e11755d5,
ordinary Debug1.0.0(1), com.rorasocial.app. Account28 preservation below is historical,
not refreshed this review. Owner walkthrough: iPhone joined muted, video blank on
both/no prompts; owner evidence only. Owner tests installed releases this round.
No call, upload, phone tap, install, production action, env change or user email.
PhotoDNA/NCMEC OFF pending owner provider setup; deletion reviews owner-pending.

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
