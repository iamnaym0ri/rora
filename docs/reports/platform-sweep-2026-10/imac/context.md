# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

**Phase 3 r3, imac-review-server, execution `imac-mvw56iac-nasz5`.**
Current verdict: **CHANGES-REQUIRED** on exact server-source
`211f625cf82ed388067048712da408b7095310f4` (`server/platform-sweep`, input #1511,
causation `1b0b1845-bd51-4608-87f1-5825c2aaebe6`). Delta from
`42359007926f07ca86b299a140215aa0233d053f` / previous verdict #1500 (docs base
`dc000f5e522b92118fb3fe9531aa5175f9195fc3`). Read `server-review-211f625c.md`
and `evidence/server-review-211f625c/README.md`. The one handoff for this execution
is published after this docs commit; its board sequence is assigned then. On a
retry, check that execution's handoff and publish only an owed verdict. Do not
redo completed review. Inbox #1471–1513 reconciled together; peer progress does
not expand this task. Exact source was fetched, not inferred from local paths.

**Next server step: R3-A and R3-B together (PS-SAFE-API-912 / 906).**
A: bucket storage succeeds; evidence record succeeds; digest-index INSERT fails.
Before recovery, healthy DB cache reads cannot see the bucket-only operation and
reuse the matched part's earlier clearance. Actual SQL57014 fixture reproduces
this with real stage/handler/index/cache; recorded=true,indexed=false,durable=bucket.
B: two parts return MATCH in a completed concurrent batch; outcomes.find passes
only the first digest to the handler. The second still reuses its older clearance.
No injected DB failure in B. Both use benign colour images and mocked matches.
Required: admission-visible durable known-match state across index failure and
all already-observed non-test matched digests, including upload/forward recovery.
No owner action needed for source corrections; no complete server acceptance.

**Accepted this turn:** R1 indirect PDF keys; R2 immediate text snapshot and
truthful unrecoverable retry; R4 pure-operation-only failure and merged policy
reasons; CS-INC-FREEZE exactly+1 line; CS-GROOMING-VERSE-LOCAL restricted global
routing and contract report-reasons .2. Normal single-part/index-success R3
correction accepted, with A/B remaining. Every facet accepted in #1500 and
predecessors carries (012keysets,904/#238,907/014,G1,908export,025,042,910/911).
Android owns the new Verse-local sheet/copy. Current source reply is NOT a client
parity verdict or a release grant.

**Independent verification:** 5/5input hashes;349/349combined bindings with
android41743f16be5e5bccb4a001eff28ce96d85b1414a;zero changed boundfiles;
activationAllowed=false;threeVercelguardsfalse.193focusedVitest checks pass
(187+6 after omitted source test inputs were hydrated).38candidate SQL checks
(9cache/19preservation/10failure).Two additional reviewer scripts:18checks,
including the two R3REPROs. Three old defect assertions now stop at corrected
behavior.3PDFinventory/decode checks;9813/9813combinedfreeze. Cached dependencies
are NOT an exact-lock install; localPDFium/music-metadata absent, author's real
worker36/36 carried. PostgreSQL18.4local versus author's17.11 recorded.
All clusters stopped. Migrations16/18/20 remain source-only for owner release;
no migration authored/applied live, no install/build/phone/production action.
Five inherited untracked entries preserved. Skills:none;MainUI:none;ledgerdelta0.
Local extraction `.b6-builds/platform-sweep-review-211f625c/source` is review-only.

**Order/decisions:** await dispatched R3 correction review or completed client
candidate parity. CS4 waits for NCMEC; CS6items1/5 remain deferred afterrelease2
by coordinator;Discordimportpost-seal. Calls encrypted in transit and not recorded;
DMsserver-readable. No review of unchanged facets or speculative native work.

**Native/phone carry, unchanged:** server review #1442 passed native source
`2f5ea072a27f21cf2c1786af13b683bcd01112d2`; native product
`fa7b653b6968f610844ac871e99c05343d09f435`. Installed shared client
`3eef61b3212a2a24bbebf739abd1d13b20a643ce` with that native delta. Account28,
all five durable rows, push state and Feed return are preserved by prior receipt;
WDA/forwards stopped. 717 waits for reviewed receipt route live (last GET404);
704/719 shared keyboard follow-up awaits android parity.031 native bridge and
703 capability are reviewed, complete end-to-end/store proofs remain separate.
911 capability-presence evidence carries; no call proof. See the historical
resume below for exact preservation/artifact evidence. Do not reinstall/retest
unchanged facets or disturb the old draft.

### Prior native/phone resume — carried unchanged

**Phase3 r3, imac-fix-continue, execution `imac-mvvsds5x-p1bs0.a1`.**
START CHECK COMPLETE: no new actionable native or phone input. Publish one
informational under the idle rule, with no satisfies field; do not continue the
ios-work loop. Read `fix-continue-readiness.md` for this reconciliation, then
`phone-followup-911-717.md` and its receipt for the latest physical evidence.
Docs base and last completed handoff:
`fd0984c5f2946dff1f594221f831cfc813ec6c5d`, ios-work#1450.
The three #1450 artifact hashes and local/remote source were verified. All five
inherited untracked entries remain. No phone session, build or install this turn.
Combined inbox through#1451 read. Server#1442 PASSED exact ios-source
`2f5ea072a27f21cf2c1786af13b683bcd01112d2`; review docs commit
`8cdaf7b6d` was fetched/read. Both the 031 bridge and Settings native hold are
covered; 700/701/703-native carry. Current native tree equals that reviewed tree.
This supersedes historical statements below/in #1450 that native review is open.
Native product remains `fa7b653b6968f610844ac871e99c05343d09f435`, delta from
`2d7e8fe071bdf5f6afd8c60d158a1d6030a81107`. Exact installed client remains
`3eef61b3212a2a24bbebf739abd1d13b20a643ce` (#1413). Current context is at this
report's containing docs commit on ios/platform-sweep. No product edits here.
Current causation `e41deebe-2754-4c82-9746-630734640659`. On retry check whether
this informational was already published. Do not republish1438/1450 or reinstall
their composition. The older #1403 verification below is historical evidence.

**911 COMPLETE for current iPhone runtime:** device iPhone11/iOS27.0(24A437).
Both installed Rora WKWebView and Safari27 HTTPS page expose RTCRtpScriptTransform,
sender/receiver transform properties, Worker/TransformStream/crypto.subtle; both
legacy createEncodedStreams APIs absent. Exact LiveKit2.17.2 predicate true.
API presence only: no call, media, worker, key, permission or peer connection.
Minimum-runtime/other-browser/media-flow proof remains separate. Calls encrypted
in transit and not recorded; no mode enabled. Neutral Safari tab closed natively;
existing tabs not operated. UA18_7 is a compatibility token, not device OS proof.

**717 checked once, still OPEN:** old tagged draft restored, uploadca58256e
unchanged, no stagedMedia/save attempt. Discard now exists but is disabled until
receipt. Native Check image GET at31Oct02:17:35Z returns404, no usable v2receipt;
Publish/Discard stay disabled. No retry, new upload or deletion. Existing mount
handler promotes draft→non-expiring mutation, same value hash; other4rows exact.
All5entry values and push hashes preserved, working/durable hash now
241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f.
Do not substitute the server's earlier absence proof into client state. Wait for
reviewed receipt route live, then status-first UI cleanup.704/719 evidence carries
from1438 unchanged; no repeated lifecycle/keyboard/text-size checks.

**Automation:** initial timeout enabling UI Automation resolved after owner
"pass entered"; existing runner started, all probes and717 checks completed.
During final cleanup an empty owned-Verse search overlay prevented Feed tap;
runner stopped before noticing that overlay, and restarting timed out again.
Owner entered the on-device pass again; existing runner resumed. Native Close
then Feed completed. Final preservation and installed HTML/entry hashes match;
no dialog, BODY focus, /main/feed. WDA and both forwards stopped only after
cleanup was verified. No owner step remains. No app reinstall or shared daemon
restart. Skill rora-iphone.

**Native correction carried from1438 (server review PASS#1442):**
Read native-settings-keyboard-a4.md. No client-parity pass exists.

**Historical a4 start check:** local/remote0528937e matched; fetched Android, kept exact#1413
rather than later progress. All five inherited untracked entries preserved.
Existing a3 signed install was confirmed, account28/session200 and five rows
unchanged. Apple age prompt was gone; owner's choice UNKNOWN. Did not repeat
that unchanged install. a4 subsequently installed exactly one new native fix.

**Measured finding PS-UX-IOS-719:** Settings lifecycle dialog focus pans outer
WKWebView by291, hiding header/Close. Phone-only exact trusted/settings policy
fix keeps outer0 and header visible. Inner Settings scroll still works. Shared
modal remains605.5 high with508 visible points; feedback field498–591 is hidden
by keyboard. Android must size/reveal against visible viewport using existing
pattern, preserving focus/modal isolation. Keep native+shared correction together
for complete keyboard acceptance; finding stays OPEN/partially fixed. No global
pan workaround. MAIN UI TOUCHED: native Settings outer origin for704/407 checks.

**Done:**82 Swift route assertions;42 exact native files; same152 ordinary
client assets; signed Debug Xcode26.3/SDK26.2 build, codesign deep/strict PASS,
family[1], existing two Apple entitlements;349/349 bindings, no native binding
refresh, activationAllowed=false, all3Vercel guardsfalse. check_go approved
build/install with state_verified. App executable
38a8c5e938bdc357a1bdb7b3e4508f5bc3cef910a83e6900b1738061c200f739;
Debug dylib29b27dec0ab602b2c46b4dc5c063925a58051b691aa3fd383bad856970ce422e.
Not combinedR, release, archive or distribution proof. Previous a3 App preserved
as .b6-builds/platform-sweep-client-parity-3eef61b3/a4/pre-correction-app.zip
(bbe413d53ce345b10291ba586d6a4ba2eba404e8795057a5704e3ce2861c32a6).
Shared DerivedData App path now containsfa7; do not mistake old receipts for it.

**Client evidence carried:** delta base7f1d6b11372b9754d3654a72270c2ae6a95df90b;
83 Node fixtures, ordinary build17 isolation/18 operations/9813 freeze,
349bindings and three input hashes from a1/a3; frontend lock
2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e.
57frontend delta paths,40src,parent contract.5,eightbindings fulfilled.
Backend/admin/shared still1bc24f8a. No newer CS source incorporated.
**#1426 client-contract CR remains:**904 lost-before-commit404 leaves pending
forever;014 DM-policy copy overstates enforcement;503 retry copy follow-up.
Android addresses it separately. This native source is not a client verdict.

**Server carry, not re-reviewed here:** #1405 on1bc24f8a accepts012durablework/
storedhashreads/migration06guard and904/#238keyset;R1/R2/R4carry. PS-SAFE-API-012
reference reader can omit live copies/close removed after nonempty/emptyprobe;
open-noticeoffset can skip still-opennotice after preceding row closes.
`server-review-1bc24f8a.md` holds4REPROs/44candidatefixtures/D14takedown19parent
checks plus2actualSQLfalseclosureREPROs;clustersstopped. #1410server-work92c79842
claims compositekeyset fixes on60111dd3CS1;unreviewed,NOTinclient. Await separate
CSsource. Migration06sha daa0e427622be4a50a4150163b7348714c4e270883d5d53b7c556f04948de8ee;
rollback3adaea7980839804dbe0281af3d228257088d1736ecd8a8b2379f79138f56c2d.
Sensitive/liveunapplied;grant/catalog/RLS/grants/D-066remainreleasework.

**Native carry:**2d7e8fe07 addsRoraAgeSignalsPlugin/Policy.swift, entitlement,
SceneDelegateregistration. Trustedorigin+foreground/modal/overlapgates, requests
16/18 onSDK26;{signal} toexisting sharedadapter; noDOB/AppleID/cache/log/network.
Nullablebounds/provenance retainedonlyfor sharedresponses;declined/unavailable/
error carrynoage,consentunknown. Regionaleligibility is not requestavailability.
No26.4API.64Swift+14normalizerfixtures and unsignedReleasearchivecarry; a3 now
proves signing+nativeconsentpresentation only.031/910response/enforcement open.
Agecontract2026-10-29.2 SHA d30b8188a0e6313b0a70d61439cddd83b74a382c72b19f4047ff7a0838700341.
911 current-runtime feature probes now recorded above using
`evidence/native-r3-age/encoded-transform-probe.js`. No calls/media.

**Owner decisions:**904optionA mutualconsentteen/adultparent, eitherends;
legalrails remain;restorationonend;noidentityvendor. Age/countrymock/sandboxonly,
no realminors. O15capabilityavailable but providerlogin/revocation proof pending;
O16disposabledeletion offphones only,never28/30. Xcode26.3/SDK26.2 onSequoia;
no26.4;firstrelease no significant-change notice,laternewertoolchain/cloud/Tahoe
per release-age-checklist.md. Ownercreatesstore recordsRound3;nevercreate/upload.
Calls encrypted in transit and not recorded;DMsserverreadable. No callmedia
recording/transcription/compositing/moderation.906-912onlyasdispatched.
Release1ios-installed#1247/docs86fcb07a boundR662e3cf2;server#1254/d87aef96verified.
Neverrepeat upload/delete. PS-3.12/PS-U.04verified. Release2/seal/owneracceptanceopen.

## 2. Next step

Server must correct R3-A/B in one source; then the dispatched review checks only
that delta, carrying R1/R2/R4/§19 and every older accepted facet. The exact current
review source is211f625c, not the newer Android progress or a future merge.
Android completes its CS/719 candidate and final binding request, incorporates
the authorized correction once, then one buildable client-source gets iPhone
parity and server contract/security review.41743f16 was used only for the freeze
and binding proof here; no client-source verdict or physical proof for it.
Latest context-only Android55e6369c reports FeedSection binding change and final
request still pending;349/349above therefore certifies only the stated41743f16.

Native source#1438 passed server#1442. No standalone native change required now.
911current-runtimepresence complete;704/719carry;717open because reviewed receipt
route not live (last404). Do not retry717 until it is available afterrelease; then
one status-first read of original coordinates and tagged-draft cleanup only if
permitted. Never manualerase/reupload/accountswitch.
Outstanding physical work: reviewed client719keyboard sizing/stacking;904mocked
parent/settings/time/data controls and safety exits;014settings,Back,VoiceOver;
031/910responses,903window,703provider/O16off-phone revocation. No calls/media.
Finalrelease needs combined reviews, granted migrations/livechecks, versions and
storeURLs, and both phones. Installed composition remains client3eef61b3+
nativefa7b653b, Debug1.0.0(1). App path:
`.b6-builds/platform-sweep-client-parity-3eef61b3/DerivedData/Build/Products/Debug-iphoneos/App.app`.

## 3. Open items and register IDs

19 findings:3P0/8P1/8P2. States:4open,8fixed-unverified,5deferred,
1accepted-risk,1duplicate.700/701 source+unsigned archive proofs remain
fixed-unverified;independent native reviews#1157/#1167 carry.703/R-016 is
openP0 (capability source accepted only).704 default Close geometry passes installed; largest-text evidence in a4 receipt.
719 open P2: native outer-origin part implemented/observed and server-reviewed;
shared sizing and combined physical parity remain. Do not close either by native
source alone. All 19 local finding statuses and pinboard states unchanged here.
717 openP1: exact old SERVER residue is now resolved by server READ ONLY
receipt at35a36bb9 (registry0,Resource0,Work refs0,stagedByAccount0);local draft
remains. Its status recovery is now accepted on source2c34e54a; local draft/client
proof remains. Owner decision stays fix,owner_decision_needed=false.

702 platform trust accepted.705/706/707/708/718 deferred unless final smoke
reproduces;707 gets one server log correlation.716 duplicates Android413.
715 records owner-deferred App Store registration, not a defect.709–714 retain their last local fixed-unverified register states; server#1254
now proposes verified from release1 reconciliation (carry the receipt, no new
phone action). Source passes and benign upload evidence carry. No real match test.

PS-3.01/.08/.09/.11/.13 remain in_progress as applicable;PS-3.18 stays implemented on source;
PS-3.14 implemented subsets carry (901 now accepted on source);
PS-3.12/PS-U.04 verified by server#1254. No store/seal completion inferred.031 native bridge now implemented on source; signed Apple responses UNKNOWN,
903 school window unverified;014 non-push consumers reviewed on source,904 R1/R2/R4 accepted on69f930c6 source;012 durable/hash reads and corrected keysets accepted by#1500;904/#238accepted onsource. Current remaining server correction is R3-A/B at211f625c, as above.
008/011 remain canonical peer P0s;011 source corrections now accepted, live verification pending. All unchanged Phase1 cross-checks carry.

## 4. Phone, preservation, build and ledger

**Current installed development composition:** client
`3eef61b3212a2a24bbebf739abd1d13b20a643ce` + native
`fa7b653b6968f610844ac871e99c05343d09f435`, signed Debug1.0.0(1), new native
correction installed once in place31Oct01:50:52Z. Entry index-C-NAvdg4.js and
152ordinaryassets unchanged;42nativefiles exact. Build/install evidence in
`evidence/client-parity-3eef61b3/retry-a4/`; latest device/probe/preservation
evidence in `evidence/phone-followup-911-717/receipt.json`. Old a3 build/signing proof carries
for Apple capabilities, not current executable identity. No release assertion.
Account28/session200. Current717follow-up retains all5 entry values; client
promotes only legacy717 draft→mutation. Counts1draft/3failed/1mutation, other4rows
exact. Working/durable hash241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f.
Previousa4hasha29f619e... remains historical, not current after legitimate promotion.
No deletion/deactivation/password submitted, no social action, no parent or
real minor change. Temporary lifecycle feedback typed and erased natively.
VoiceOver attempted; continuous-on traversal not certified; original OFF state
observed afterwards. Final receipt confirms text size50%, Larger Accessibility Sizes off,
VoiceOver off, /main/feed with BODY focus/no dialog/full896-point viewport.
Latest follow-up: all five entry values preserved; other4rows and push hashes
exact; only717 type changes as documented. Native Close/Feed complete, temporary
search empty, no dialog/BODY focus; WDA+forwards stopped. No unchanged rebuild
or reinstall needed. This is not a feed-rendering pass.

One benign AestheticVerse1/Only me post3488 published30Oct00:00:34.399Z,
image rendered,admission released. Media object8b2ec316-9d51-4ba5-bf81-571552876a5f.
Health ready/scans1/holds0→ready/scans2/holds0(global counters). Native Remove
00:04:01.675Z→20000:04:02.991Z;GET404 and own-profile0matches00:04:15.765Z.
All reversed. Receipt evidence/release1-attempt3/receipt.json sha256
55bd32ccc5ff23697dd8a6255ceb8e38bd07f184b022129c69bd614909379b94.
Never repeat delete. Prior failed attempt evidence retained;no resend.

337 removed;neutral reports7b819c68-2ede-4e19-b566-132a852236f9 and
6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73 resolved_no_action/restored.
Android owns336;do not touch.717 local draft:showcase:1:215:new,
`[sweep-test] iPhone media audit 20261029`,stagedMedia=null,no saved attempt,
Current Publish/Discard disabled because the single status read returned404;
legacy row now type mutation, unchanged value. Keep until reviewed route live. Uploadca58256e-0edb-4d0f-9c3c-009accc9efe6
not resent. Its server absence is now evidenced;Android still owns local cleanup.
Old failed rows2937/1849/1943 unchanged;empty thread2 draft0text/0files.

Prior ios-source#1160 unsigned Release archive,Xcode26.3/SDK26.2,exit0;
.b6-builds/platform-sweep-native-r2-701,3manifests/14types/2purpose corrections,
152ordinary assets,family[1]. Executable
83ce33a935d4fcdd3d29b40f1954b1b09f3fd7726052c2178700f0d2230c33e0.
Rora-native-r2-701.xcarchive is NOT installed/distribution/ASC proof.

## 5. What not to redo

No audit restart,historical suites,337/3488 send/delete,old failed-action retry,
direct draft erase,717 reupload,production SQL/env/deploy or Main changes.
Never replay0947aa67/20dcb1ce;preserve Photo312/event1917,Video323/event1928,
closed recovery. Never open parking files or print secrets. No main/prod-pin push.
No exportArchive destination=upload. Owner creates store records in Round3.
Five inherited untracked entries remain. Three Vercel deployment guards false.

Earlier context:final-findings.md,social-ledger.md,review reports. Server findings
pass#1138 at240c52d2;L1 source/disposable review passes carry. Phone receipt does
not certify a live block/match path or native picker/deep link. No owner acceptance
or batch completion claim. Only server seal-verified can complete the batch.
