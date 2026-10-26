# iMac VERSE-B6S2 context

## 1 RESUME HERE

26 Oct 2026 UTC, **imac-review-server / imac-mvohs456-ctrx9**, input #806 `8e6d8f6f-e1b2-4529-b2a0-fe3912ae7fb9`. Branch **ios/verse-b6-s2**, report-only checkpoint parent **f79455053d33ca92a5176eb94e139cfc402e6f13**; pushed report commit in relay. **changes-required / server-review for ce9961cdcfc1e4e55339491ed49ff795db66fdcc**, delta from36899ac82be656929034b1633b3201b1f01f3ea4. No product/phone/build/production work. Inherited groups retained.

**Remaining SR-D55-01 P1:** pre-migration role fallback still byte-equal to#805; it loses timeout/reassignment committed after fresh read, returns200/completed. Carry prior2failures; not rerun. Require atomic/conflict-checked fallback OR typed refusal BEFORE governance write when RPC absent. Proposal §2 says API works without#2; incorrect. Migrated SQL path stays reviewed.

**NEW SR-CE9-01 P1 (baseline):** CP04/09, LG-ALL-members-11 / LG-C-recipe-04. A failed GET /verses/join/:token logs credential in relative `route`: verseService.js:19537→logError:5563 req.originalUrl; actual logger logPrivacy doesn't scrub it. Isolated real handler/model/logger probe fails1/1; raw log never printed, syntheticcredential only. Source same at36899; newly reproduced baseline, not ce9961 regression. Server repair safe route template/omit path, cover preview/accept/token-revoke failures. No owner action. Invite hash-store/list subset passes do NOT prove logs.

**Reviewed ce9961 subsets:** LG-S-work-held-01 author-safe states (memberauthor distinct from Verseowner, no childsafety/internalfields, heldbytes404, failureunknown); ResourceCore customrole writes/packs+archived refusals; S2-DEL-02 manifestguard; S2-DEL-01 migration#3; Main card/lifecycle invalidation seam. InvitesI1-I5/memberM1-M4/resourceP7 source/PG17 receipts reviewed, not rerun. CP04/05/07/08/09/10 inprogress, not fullrow closure.

**Evidence:**9inputhashes+2legalbindings match, activationfalse; kit123/123. Focusedsuites73/73. Independent13author/role cases pass after one missing storage-double fixture correction: original12/13FAIL retained, correctedrole7/7;6authorpasses carry. Lognegative1FAIL. D1-D4 adaptedPGlite0.5.11/PG18.6WASM10/10; originalassertions unchanged, no concurrency/fullpurge certificate. SuppliedPG17resources47/47,panel31/31,purge10/10 inspected. Full2685/2691 supplied,6inheritedfails carry;4legalissues. No broad reruns.

**Migration#3:**sha e2fd9245064ce7e200031b2dfcefd51608fdfc60674b52542ca8f717608ddd9d, rollback043f8a55. One exact-token functionpatch; normalidempotence/no-token drift/grants/scrub/exactrollback proved. SENSITIVEaccountdeletion, note-text policy ownerconfirmation, NOT applied. No backfill or fullpurge execution. S2-DEL-02 pendingpurge consequence inferred, ownerdecision atrelease. #1sha4c0c76cf/#2ef15dec2 priorpasses carry/unapplied;maxFiles1untillivereceipt. APIrollbackcannotrestoreerasure.

**Report:** `docs/reports/verse-batch6/stage2/imac/server-review-ce9961cd.md`; E=`server-review-ce9961cd-evidence/` same dir; README reproduces probes. Extraction `.b6-builds/server-review-ce9961cd`, existingdeps reused equality/noinstall; `.b6-builds/c00-sql-probe` existingPGlite. Server next meaningfulsource repairs2findings and proposal. Android#80786a9781b is freeze contractrequest, NOT clientround; wait for validatedround. No-input continue: informational then stop.

**Carried:** #805 reviewed7SR-D55/SR-C00repairs+W2actualadmissionSQL47,roleSQL12sequential+suppliedPG17concurrency15. O16spent;4retainedreadOnlyJSONreceiptsfor5claimedsessions (one missing), sanitized; Railwaystartup/S3cause supplied/unresolved,E1/E2operator. No new access. Old reports retain originalfailures/dispositions.

**Parity gate PASSED coordinator23:28Z.** Next client round is CP02/prototype+CP03; DESIGN GATE still precedes families. CP00-IOS01/02 reviewed/installed at01b9;03 nonblocking Q13 authorized optional sheet handle label, not in01b9. Phone untouched this turn, remains ordinary01b9 ZIP **69304ea7b064caeb88804095081e86df3090714b7ef0fef3894e049ccf926214**, sharedtree **a650986c00481e2139aeb19cb8bde14dcfa8f472**, native **3c19c1672ae73f92c270ef583e5d9100c39490c8**, com.rorasocial.app1.0.0(1), prior152/152assets/Feed/WDAoff. Fresh preservation required next install.

**Phone preservation #800:** account28/me200; raw4drafts+3failed included1draft expired BEFORE baseline. Normalreload pruned it; strictfailure retained, exact unchanged recoveryStore.retainAccount reconciled all6remainingrows (3drafts+3failed),0mutations,durable/pushpreserved. Journal eaa5cfb7a44a336be376c9f0e20ee00ae96a9cd707c7409aaf6c708c43747070. Never restoreexpiredrow. `parity-01b9-review.md`/E:36captures,5edgeBack,Reader100/130/200actual28/36.4/56. A16#791samesharedtree/account30supplied. No OS text/VoiceOver certificate.

**Standing:** Main frozen exceptQ5/Q10/Q12/Q13. Single shared writerAndroid. No productionDB evenreads, env/deploy, secrets/admin token, docs/parking2.md. O16 exception spent. Migrations disposable only/operator release. Phones current-account preservation, no owneractiveuse/uninstall/clear/logout/switch/networkchange; no real social/moderation/report/invite/upload/role/save actions. Native outer-scroll hold preserved. No subagents.

**Working tree:** five inherited untracked groups retained: `.b6-builds/`; docs/reports/main-batch5/ios/device-readiness-20261020.md; docs/reports/verse-batch6/imac/device-reconnect-20261021T050619Z.md,20261022T013205Z.md,20261022T031549Z.md. No authored uncommitted files after report commit. Never stage private builds/captures.

## 2 READ FIRST

- This context, current dispatch, `/Users/josh/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md` §0–3/directives. Ignore imported MAIN-B4 checkpoint.
- Parity report/E above; `docs/reports/verse-batch6/index.md` iMac section.
- Latest ce9961 report/E above takes precedence; SR-D55-01 and SR-CE9-01 open. Prior36899 report carries seven repairs and O16/W2 evidence.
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

Preservation.js reads/me/account/journal rowhashes/durable/push without printing contents. verify-storage-copy.py reads copied WebKit sqlite mode=ro. Before install inspect rawrows AND TTL eligibility: already-expired rawdraft rows can persist until reload. Never restore them or rename strictfailure PASS. Current expiry-proof.mjs executes exact recoveryStore only in memory; public report hashes/counts only. verify-final-reconciled.py compares all6 remaining rows tobefore and expectedsourceprojection, then all152assets. Ordinary may launch savedprofile; use a fresh native Feed tap, then wait for normal loading to settle via readonlyinspection. Never tap socialcontrols.

Native Mainsearch helper search_enter(name) avoids longjoinedlist for fixtures. Attempted syntheticroute shortcuts mayreturnMain; notnavigationproof. Fixturelocal origin protects realjournal; transport deniesexternalwrites and stubsnativepush. NativeFileInput syntheticchange alone rejected without capturedsessiongeneration; earlierpreviewsetup notuploadsuccessproof. Live phone.ALLOW_LIVE=True onlyapprovednavigation, neverfixturescale/fileinjection onordinary.

Keyboard contract: anchoredsheet staysanchored, activefield/actionfloat; old Reader/Showcase/GIF fieldbottom500<=visual508, Hub447; outer0 in80#782captures. Sourceequalpass carries. No newnative dependency. Finalhand-off source=exactclient; nativefix wouldrequireios-sourcefirst. Onehandoff then stop; no poll/selfloop.

## 4 TURN LOG

-26OctUTC r2 serverreview#806:ce9961changesrequired,SR-D55-01carried+SR-CE9-01invitefailurelog.73focusedPASS,13extraPASS(afterstoragefixture),log1FAIL,PGlitepurge10PASS. Reportonly.


-25Oct r2 serverreview#802(+798):36899 changesrequired SR-D55-01 fallback2races;7otherfindingsreviewed.108tests;W2PGlite47;roleSQL12;O16sanitized/read-onlyartifactreview. No phone/production.

-25Oct23:21 r2 adapt#791 retrya2: 01b9 scopedround-parityPASS,36fixturecaptures/5edgeBackreturns/3Reader scales+adjacent. Ordinary69304ea7 installed152assets, account28/3drafts+3failed; one expiredrow exactsource-reconciled, strictfailure retained. WDAoff/Feed; no productedit.
-25Oct23:07 directowner reconnect: WDAready/state4/nativeFeedcapture, authorizationcleared; noinstall/tap/freshpreservation.
-25Oct r2 adapt#791 a1: 3CSS/11tests/2builds/signing/isolationPASS; BLOCKED actualXCTestprompt beforeinstall; buildsretained.
-25Oct r2 serverreview#788: c00delta39/39PASS; independentSQL4/8+HTTP1/3, sixfails→SR-C00-01..04; no phone/production.
-25Oct r2 serverreview#784: d55source164/164+freeze9603+authority51PASS; independent1/7→SR-D55-01..04; no phone.
-25Oct r2 adapt#773: client28178 ordinaryda7f9d43 installed;9layouts/80captures; changesrequiredCP00-IOS01/02,minor03. No productedit.
