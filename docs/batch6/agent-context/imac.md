# iMac VERSE-B6S2 context

## 1 RESUME HERE

26 Oct 2026 UTC, **imac-review-server / imac-mvoigbq4-mjjsg**, input #814 `adb79baa-6804-4e53-9e6b-4dc10d6c3f07`. Branch **ios/verse-b6-s2**, report checkpoint parent **9d04db6f71fb64767d866d47b3426b1825d99971**; pushed report commit in relay. **changes-required for fb33769f644258913637b24703deca2ccea73210**, delta from ce9961cdcfc1e4e55339491ed49ff795db66fdcc. **Turn-7 delta reviewed; sole carried blocker SR-CE9-01.** No product/phone/build/production work; inherited groups retained.

**SR-D55-01 → reviewed:** removed unsafe clear helper. Missing atomic RPC + any holders needing clearing returns503 ROLE_REMOVAL_UNAVAILABLE BEFORE all writes; inactive/mixed removal covered. Original late-RPC timeout/reassignment tests basece9961 FAIL2/2 (values lost), successor PASS2/2 (RPC never called). Extra5/5 inject after actual holder query, left/banned holders, mixed removal/relabel; no writes. Governance65/65. Migrated SQL path and proof carry unchanged. #2 must precede API in contract/ledger/proposal; unheld-removal/assignment residual leaves undefined id (no capability) without#2; migration prevents it.

**CP03-FREEZE-01 → reviewed for client86a9781b093edfebb9a758d49e1b199518bbae94:** exactly3 viaImportedHelper inventories, requestbefore/proposed exact, no other frozenfile changed. Independent9603/9603. completed/failed still exported; commandResult equal to0e53/01b9/liveR; no admin/iOS imports atserver/client/iosheads. No regeneration here.

**Assertions:** original execution/phase8 on86a=144/149,407/408; revised=145/149,408/408, also onold0e53. Four executionfails remain: APPROVE/DENY arm, attention auto-dismiss,H09x2. Obsolete spelling/raw-list rendering classified with evidence. Receipt/outcome12/12: exact callback rejects missingmessage/listuse via in-memorymutations; runtime typed503,uncoded5xx,202,role_removed,partial,normalizeridentity checked. Source/browsercontract evidence, not device proof. O16 count corrected5→4 everywhere, matches4retainedreceipts; clarificationclosed, no new access.

**OPEN SR-CE9-01 P1:** CP04/09, LG-ALL-members-11 / LG-C-recipe-04. GET /verses/join/:token lookup error logs credential in relative route: verseService.js19537→logError5563 req.originalUrl; logPrivacy doesn't scrub it. #813 realhandler/model/logger negative1FAIL carries bysourceequality, no rerun or tokenprinting. Baseline defect, not introducedfb33769f. Server next meaningfulsource: safe route template/omitpath, test preview/accept/tokenrevoke errors, preserve contracts. No owner action. Invitehash/list passes not logproof.

**Evidence:**7inputhashes+changedverseModellegalbinding match, activationfalse; depsmanifest equality/reuse,noinstall. Suppliedwhole2687/2693 same6fails; prior4legalissues andSQL31/31 carry. No broad reruns. **Report:** `docs/reports/verse-batch6/stage2/imac/server-review-fb33769f.md`; E=`server-review-fb33769f-evidence/`, READMEreproduction. Extraction `.b6-builds/server-review-fb33769f`, oldclient `.b6-builds/fb33769f-old-client`.

**Carried:** #813 author-safe heldmedia, customrole resources/packs, S2-DEL02manifest, S2-DEL01migration3 reviewed isolated; all#1-3 NOTapplied. #3 e2fd9245 sensitive deletion/note-textpolicy; nofullpurge/backfill. Pendingpurgeeffect inferred/ownerrelease decision. maxFiles1untilreceipt,APIrollbackcannotundoerasure. Previous7D55/C00repairpasses+W2SQL47 androleSQL12/suppliedPG17concurrency15 carry. O16spent; S3readpath/E1/E2operator stillunresolved. Android#8128bd9a424 is CP04contractprep, notclientround; #814unblocks86abuild but no validatedroundyet. No-input continue=oneinformationalstop.

**Parity gate PASSED coordinator23:28Z.** Next client round is CP02/prototype+CP03; DESIGN GATE still precedes families. CP00-IOS01/02 reviewed/installed at01b9;03 nonblocking Q13 authorized optional sheet handle label, not in01b9. Phone untouched this turn, remains ordinary01b9 ZIP **69304ea7b064caeb88804095081e86df3090714b7ef0fef3894e049ccf926214**, sharedtree **a650986c00481e2139aeb19cb8bde14dcfa8f472**, native **3c19c1672ae73f92c270ef583e5d9100c39490c8**, com.rorasocial.app1.0.0(1), prior152/152assets/Feed/WDAoff. Fresh preservation required next install.

**Phone preservation #800:** account28/me200; raw4drafts+3failed included1draft expired BEFORE baseline. Normalreload pruned it; strictfailure retained, exact unchanged recoveryStore.retainAccount reconciled all6remainingrows (3drafts+3failed),0mutations,durable/pushpreserved. Journal eaa5cfb7a44a336be376c9f0e20ee00ae96a9cd707c7409aaf6c708c43747070. Never restoreexpiredrow. `parity-01b9-review.md`/E:36captures,5edgeBack,Reader100/130/200actual28/36.4/56. A16#791samesharedtree/account30supplied. No OS text/VoiceOver certificate.

**Standing:** Main frozen exceptQ5/Q10/Q12/Q13. Single shared writerAndroid. No productionDB evenreads, env/deploy, secrets/admin token, docs/parking2.md. O16 exception spent. Migrations disposable only/operator release. Phones current-account preservation, no owneractiveuse/uninstall/clear/logout/switch/networkchange; no real social/moderation/report/invite/upload/role/save actions. Native outer-scroll hold preserved. No subagents.

**Working tree:** five inherited untracked groups retained: `.b6-builds/`; docs/reports/main-batch5/ios/device-readiness-20261020.md; docs/reports/verse-batch6/imac/device-reconnect-20261021T050619Z.md,20261022T013205Z.md,20261022T031549Z.md. No authored uncommitted files after report commit. Never stage private builds/captures.

## 2 READ FIRST

- This context, current dispatch, `/Users/josh/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md` §0–3/directives. Ignore imported MAIN-B4 checkpoint.
- Parity report/E above; `docs/reports/verse-batch6/index.md` iMac section.
- Latest fb33769f report/E: SR-D55-01 reviewed, SR-CE9-01 open. ce9961/36899 reports carry prior fixes and SQL evidence.
- Prior phone review `docs/reports/verse-batch6/stage2/imac/catchup-28178.md` and catchup-28178-evidence at499622c1b7a4e730a6925c089bfb368dc5d3a053/#782. All unchanged9-layout/keyboard/gesture/zoom/sheet proof carries with its boundaries.
- Server reports `docs/reports/verse-batch6/stage2/imac/server-review-c00ed655.md`/evidence ate827 and server-review-d55c902b.md/evidence at79fe3a89630eed3710c2a4470942b6fb03f9fd3c. Historical failures retained; dispositions superseded by36899 review above.
- Client exact01b9: android/cp00-parity-successor.md +cp00-parity-evidence under stage2; command-panel-register.md coordinator-owned. #7950e53d65d is docs/tests preparation only, not a new client-round. No product change here.
- R9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc live unchanged. Stage1 release atios/verse-b6@86284074e9a07d90282d0a860daa0a3e966d8648; docs/reports/verse-batch6/imac/release-9a2ca7cc.md. Prior finalclient1557ccdd/#740, ios79221d41/#742, server0381fde8/#737, nativepass#736.
- `docs/reports/verse-batch6/imac/native-frame-contract.md`, native-origin-report.md, contracts.md C6-NATIVE-01; preserve SceneDelegate outer-scroll hold.
- `/Users/josh/rora-relay-b6-context/docs/INJECTION-TEMPLATE.md`; `/Users/josh/.codex/skills/rora-iphone/SKILL.md`; `/Users/josh/.local/share/rora-ios-device/README.md`.

## 3 KNOW-HOW

Designkit123/123 at `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/`; manifestSHA d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6. Impeccable08d5b470495d242ca0470f4aeae1956c3a074f83 SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native read as TEXT; no launcher/hooks/install. Read craft-floor before nativeUI edits. Physical CSStextstress != OS DynamicType.

I=/Users/josh/.local/share/rora-ios-device/bin/iphone; W=/Users/josh/.cache/rora-ios-tooling/wi; P=/Users/josh/.cache/rora-ios-tooling/venv/bin/python; Node=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node. CoreDevice2DC98319-C439-5E32-8993-AB992FE43FB9. Every start/input/install/cleanup under `I hold --owner imac-managed --purpose ... -- ...`. Startup defaultcli is wrong; wrap start too. Stop WDA atfinish. Never restart shared daemons. OS passcode/trust prompt = stop; CoreDevice unlocked does NOT prove XCTestauthorized. Read-only DVT screenshot with pmd developer dvt screenshot --userspace can confirm actualprompt without WDA; no native/network setting changes.

Current B=.b6-builds/cp00-parity-01b9, A=.b6-builds/cp00-parity-artifacts. Native currenttree equalsinput; only generated Package.swift six dependency paths differ. Reuse verified artifacts when exact unchanged; no repeatedbuild. Current A/phone helper usespersistent Inspectorbridge; don't standalonewi concurrently. Each tap freshly screenshots/hit-tests and confirms activeApp/Rora. label() selects visible noninert buttons; desktop duplicates exist. Scripts use native tap, not DOMclick/focus. Inspect state before retry: failed ack may still deliver gesture.

CP00 fixture controls are native100/130/200+Next; expiredclockoverlay canobstruct. header_probe.py recordsactualedgeTap; DOMgeometryisn'ttouchproof. PublicE/phone fixtureonly; ordinarycapturesprivate. Prior parity report has details.

Preservation.js: hash-only account/me/journal/durable/push; copiedWebKitSQLite read-only. Check TTL before reload: already-expired rawdrafts may prune. Never restore expiredrows or relabelstrictfailure. expiry-proof.mjs computes exact recoveryprojection inmemory; finalverify compares6rows+152assets. Ordinary savedprofile may need a fresh Feedtap. Details in parityreport; never socialcontrols.

Fixture origin isolates realjournal, denies externalwrites, stubspush. Native taps are required; DOM routes aren't navigationproof. Live ALLOW_LIVE onlyapprovednavigation. Detailed helpers/limitations: parity report and context at9d04db6f.

Keyboard contract: anchoredsheet staysanchored, activefield/actionfloat; old Reader/Showcase/GIF fieldbottom500<=visual508, Hub447; outer0 in80#782captures. Sourceequalpass carries. No newnative dependency. Finalhand-off source=exactclient; nativefix wouldrequireios-sourcefirst. Onehandoff then stop; no poll/selfloop.

## 4 TURN LOG

-26OctUTC r2 serverreview#814: fb33769f deltaPASS; changesrequired carriedSR-CE9-01. SR-D55-01 reviewed(originalraces2FAIL→2PASS,5extraPASS),governance65,freeze9603,receipt12; execution145/149FAIL retained,phase8408. O16countfixed.

-26OctUTC r2 serverreview#806:ce9961changesrequired,SR-D55-01carried+SR-CE9-01invitefailurelog.73focusedPASS,13extraPASS(afterstoragefixture),log1FAIL,PGlitepurge10PASS. Reportonly.


-25Oct r2 serverreview#802(+798):36899 changesrequired SR-D55-01 fallback2races;7otherfindingsreviewed.108tests;W2PGlite47;roleSQL12;O16sanitized/read-onlyartifactreview. No phone/production.

-25Oct23:21 r2 adapt#791 retrya2: 01b9 scopedround-parityPASS,36fixturecaptures/5edgeBackreturns/3Reader scales+adjacent. Ordinary69304ea7 installed152assets, account28/3drafts+3failed; one expiredrow exactsource-reconciled, strictfailure retained. WDAoff/Feed; no productedit.
-25Oct23:07 directowner reconnect: WDAready/state4/nativeFeedcapture, authorizationcleared; noinstall/tap/freshpreservation.
-25Oct r2 adapt#791 a1: 3CSS/11tests/2builds/signing/isolationPASS; BLOCKED actualXCTestprompt beforeinstall; buildsretained.
-25Oct r2 serverreview#788: c00delta39/39PASS; independentSQL4/8+HTTP1/3, sixfails→SR-C00-01..04; no phone/production.
-25Oct r2 serverreview#784: d55source164/164+freeze9603+authority51PASS; independent1/7→SR-D55-01..04; no phone.
-25Oct r2 adapt#773: client28178 ordinaryda7f9d43 installed;9layouts/80captures; changesrequiredCP00-IOS01/02,minor03. No productedit.
