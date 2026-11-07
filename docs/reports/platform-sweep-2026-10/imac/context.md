# iMac PLATFORM-SWEEP context

## 1. RESUME HERE

Phase 3, manifest r4, round 2.2.6. Task imac-review-server, execution
imac-mw6zc1vl-3sprj, input #2190 / 12aecb14-7145-448a-b510-600b413f8cd1.
Fetched exact server/platform-sweep-226 source
1526317c680143f927ac4eec884809cb4b3575bc; reviewed delta from last PASS #2184
on 42eb6073803435c399c5a82dd0dc7f47a39cb5ec. CHANGES REQUIRED: one new P2
PS-SEC-DB-763, indirect role closure missing in migration43 verify and its
read-only catalog receipt. Report server-review-1526317c.md; evidence in
evidence/server-review-1526317c/. Original116 trigger correction accepted on
source and peer proofs; no new forward or product change. All prior passes carry.
Last delivered own handoff #2184, documentation d8adbaf24384c54fed2bd777c0abce0874c722f1.
This checkpoint's parent is that documentation commit. One changes-required
prepared with this checkpoint; check durable execution receipt before retrying
any post. Native2578550d/#2129 passed server#2145; no redo.

## 2. Next step

Server corrects full SET-enabled role enumeration in verify/catalog; checks
operator SET permission; adds indirect/non-inheriting and SET-disabled controls
to disposable PG17 proof; refreshes read-only catalog closure; publishes ONE
new server-source. Delta review then starts at1526317c, carrying accepted
trigger/rollback checks and all prior product passes. No owner step needed for
this correction. No product or forwardSQL change requested.

763 reproduction: exact verify passes baseline and nested-role fixture. A
BYPASSRLS role granted to anon WITH INHERIT FALSE, SET TRUE remains assumable
from authenticator and reads one benign private row; verifier still passes.
Directly granting same role to authenticator makes verifier reject it. Five
assertions on PGlite0.5.11/PostgreSQL18.6 WASM, sequential only; PG17 semantics
confirmed in official documentation. No live exposure claim; full live role
closure UNKNOWN because supplied catalog only queries direct memberships.

Accepted116 portions: unchanged forward6dbad947; verifyf2050d4a, rollbackfe5c5d52.
Peer PG17 proof18/18, old verify/rollback red on matching protect_delete triggers,
new green; grants/RLS in both trigger modes for enumerated roles; empty-only
rollback with object table/bucket row locks, unfinished upload check and local
flag; runtime read. Full peer Security Node32/32 ordered proofs plus DONE, first
28 and final18/11/15. Native PG17 not rerun on Mac. Independent syntax checks
and CI gate11/11. No changed bound files,357 bindings,activationAllowed=false.

Hosted CI152: Baseline42421052037 and Secret42421052046 terminal; five applicable
jobs green, sole frontend red exactly MainShell/FeedSection/verseNav folded
bindings accepted under standing server-only exception. Public Schema configured
skipped; Backend Suites does not trigger role branch. CI is not the blocker.
Combined client/release must still have EVERY required hosted job green.

Android finalclient6e479c01b10db7c0daae4db4b29c202fe7481ef8/#2185 carried42 and
reported all10 required hosted green. Its browser limitations/482/483 remain
peer scope. PS-FUNC-INFRA-484 accepted. Server release72e9a814/#2187 is SUPERSEDED
for43 after ownergrantP0 stopped; nothing applied (#2188). After763 corrected
and reviewed, coordinator routes new combinedR/releaseproposal and freshowner
grant/P0. Owner RailwayCLI login refresh is a later grant prerequisite. No
new install; phones stillR225. Native/source contributions unchanged.

Owner r10 final-doc approval is recorded in peer assembly16d75ba3; do not
reclassify that as missing. Cloudflare console ON/provider credentials remain
external facts; automatedPhotoDNA/NCMEC stayOFF. Release application/livecatalog/
D-066, activation, real NCMEC test and owner phone acceptance unclaimed.
S03 original-memory-buffer/offline-key custody and S10 cause uncertainty carry.

## 3. Other source, open items, binding state and decisions

Native2578550d I01/I02 complete on source and independently passed#2145:
RoraCallDevice/RoraCallPolicy/RoraMediaCaptureDelegate, foreground incoming haptics,
accessory-aware audio, own-origin/mainframe/system capture permissions, usage strings.
No background capability. Source752/753 fixed-unverified.45 host fixtures and
guarded unsigned Xcode26.3/SDK26.2 Debug passed with client4f7304b8; no install.
Native report native-device-226.md/evidence/native226/. Original main outer-scroll,
signing, age/share/quiet-hours behavior carries. Owner tests release devices.

Android#2130 source992c462c260bd11be6af0f95eaddaef9e974eea8 addresses shared754/755
(their478/479; own IDs PS-UX-IOS-754 and PS-FUNC-IOS-755).#2136 client-work
f5ab69d96b0363e3883dd2671e4173d704b094bf adds A03 safe area750, A04 focus473,
A05 glyph check and fixtures. Peer evidence only this turn; final incorporation,
legal binding request, client-source CI and owner physical test remain. No shared
client imported into this managed branch. Build-only composition stays scratch.

Android#2150 contract-request7cffda6c75c3792acab3eeb616260405a31e0e91 incorporated
server5b48 once. Its telemetry sender480 fixture fix and S10 uncertainty recorded;
A07 final gates still pending. Current binding fold accepted above.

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

## 4. Phone / preservation (historical receipt; no access this turn)


Final2026-11-06T20:18:57.653Z: account28, /me200, Main Feed foreground,
zero dialogs, keyboard closed, loaded feed cards. Earlier read timeouts remain
PS466 observations. Owned WDA39154 and forwards39152/39153 stopped. First WDA
automation timeout cleared after owner “pass entered”; no passcode value logged.
No account/network/VoiceOver/text-size change.

Before retry: all13 rows exact against attempt1. After:13 rows,11 full rows exact.
All12 original pre-install value hashes exact; empty Main DM2 draft timestamp
changed; the existing call-intent slot changed from terminal59 to nonterminal60.
No added/removed row; push hashes exact. Working=durable SHA:
`6cd05c41b54cdc8153864ce55d36d16527175f67ab458134b00e904e848d3468`.
Known-ended call60 local receipt preserved for751, no manual clear. Owner-present
untagged message appeared in thread; agent neither sent nor removed it. No new
agent text/image/GIF in retry2.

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
call/social permits as an instruction to test now. No rora-iphone skill needed.
No repeated build/install/create/delete, unknown-operation resend or draft clear.
Never replay0947aa67/20dcb1ce; preserve Photo312/event1917,Video323/event1928 and
closed recovery proof. No main/deploy-branch push, production SQL/env/deploy,
user email, logout/switch/wipe/network change, AppleID/consent/store upload,
parking-content reads, licensed PhotoDNA files/material, or foreign product edits.
No [skip ci] exception for product source heads; review docs use [skip ci].
Skills this turn:none. Ledger delta:none. Five inherited untracked paths preserved.
One handoff then stop; no board polling or subagents.
