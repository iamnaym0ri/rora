# iMac VERSE-B6S2 context

## 1 RESUME HERE

26 Oct 2026 UTC, **imac-review-server / imac-mvoujsk3-g9zxt**, input #845 `e6fd000a-d976-4763-847b-1f69b9e04293`. Branch **ios/verse-b6-s2**, report parent **9c1a3a583b9c3bed75c7872f0bcb58568ecee76c**; publication commit in relay. **Changes required on d3a9cf4afc92ea7391dbd2df062e7f040c65a0d8**, delta from c8f43b1b551bdd80c6b09b3517fc4e2d2031f33b. Reports/context/index only; five inherited untracked groups preserved. No authored uncommitted after publication. Desk only: no phone/build/install/production/product/migration action.

**CURRENT REVIEW:** SR-EE2-01 -> reviewed (real owner PUT resolve-only, GET/PATCH403, no writes). SR-EE2-04 -> reviewed (held-target repeat changed:false/no writes; replay means report only). Original two delayed report transitions now409 REVISION_CONFLICT with winner preserved. Original four negatives4/4; governance114+grants54, ops23 pass. Exact grant active/revoked/none + owner-only + ordinary503 pass; 501-row incomplete flag passes.

**SR-EE2-02 remains P1 partially fixed:** changed compensation matches status/resolved_by only. Pause a note's history insert, allow a later owner's note to succeed, then fail the first insert:500 compensation erases successful note; history keeps it. Also pause a resolution's history insert, duplicate same actor/status ->200/replayed; fail first ->report open/no history. Both real HTTP/double negatives and independent two-connection disposable PG18.4 probes fail (0/2). Same probes fail on c8f43b1b (inherited, not new regressions). Server must make report/history atomic or equally safe and prevent replay of reversible state; compensation must own exact write/version. Carry original transition passes.
**SR-EE2-03 remains P1 partially fixed:** new exact read swallows PGRST205/42P01 as200 none; new bounded list swallows schema failure ascomplete:true. Real handler/model HTTP probes2FAIL (ordinary08006 ->503 passes). These recovery reads must propagate503/unknown; successful empty read distinct. Legacy authority fallback is separate. No real schema outage claimed.

**SR-C8F-01 -> reviewed inventory correction:** creation explicitly I-only (DB gap), add-ons function-level with real pause/resume fresh read (independent embeddedPG17/17), search-position credit removed, upload/admission gap retained. New admin-config handler/SQL proof13/13 independently onPG18.4 (canonical lane:customize/reset/keyed resend/nonowner/search release/Reader identity). Full HTTP middleware/phone not claimed. Design05/06 server proof subset reviewed.
**CP03-FREEZE-02 -> reviewed:** only embedded.controlSurface.http.viaImportedHelper addsuseCommandOperation; independent9603/9603 on exact0973c1d855dd249f2f4f7393b2f94fee5dd71f02 +d3a9cf4a. No regeneration. Four legalbindings match,activationfalse; SQLfilesunchanged. Pre5Aprinvite expiry caveat restored. Prior analytics/managedasset/authority passes carry.

**TEST LIMITS:** initial combined suite ops import failed because snapshot omitted frontend;168tests passed. Extracted exact frontend, ops-only23/23. Raw failure retained. Preliminarywrongcwd vitestversion failed beforetesting. ExtraHTTP4/8 (4fail:twohistory,two-schema); SQLcurrent/base0/2 retained. Whole2757/2763same6, PG17panel62/resources53 remainserverprovided. AlllocalPGenginesstopped. No P2/installed/owneracceptance claim.
**NEXT:** server batch remainingEE2-02/03 fixes/contracts/proofs; delta-onlyreview. Android successor clientround separately triggersphysicalcheck; no owneraction needed forserverrepair. Do not republish progress without newinput.
Report/E:`docs/reports/verse-batch6/stage2/imac/server-review-d3a9cf4a.md`, sibling`server-review-d3a9cf4a-evidence/`. Source snapshot`.b6-builds/server-review-d3a9cf4a`; freezecomposition`.b6-builds/freeze-review-d3a9cf4a-0973c1d8`. Earlier fullhistory inee289ddc/c8f43b1breports; no rerunofunchangedanalytics.

**PHONE readiness 26Oct03:54UTC:** owner reconnect/passcode completed; WDA16.15ready, nativeforeground/screenshot+AX, WebInspector `/main/feed` complete414x896 allPASS. WDAoff/lockreleased/Feed. No input/install/freshpreservation. Report `stage2/imac/device-reconnect-20261026T0354.md`+JSON. CP02 physicalreview remains pending; freshpreservation/checkgo beforeinstall. #826 report `stage2/imac/cp02-4c74528c-review.md` at0e9d0ced.
**READY unchanged builds:** B=`.b6-builds/cp02-round-4c74528c`, A=`.b6-builds/cp02-round-artifacts`. OrdinaryZIP fb69d3235048d309ce21327577c046abb24fc6e4e65a3c1e19a943e49057c662 (152assets,noCP02); fixtureZIP1d0f8e8697951399ebbeecb2c1117c06077be6fdf5c6498e9a38d30544fe5b05 (98assets,isolatedorigin). Sharedtree11ad77ca0995a7ddcda1a1e2ccd957245b490fde equalsA16#819; nativecb2b/tree3c19c167 equalsclient. Signing/entitlements,58tests passed. Reuse exact builds only if current actionable source unchanged; freshpreservation/checkgo/lock before eachinstall. Finish fixturetouch/NR1/Back/scroll/dirty/pickers/scales/Q13, then leaveordinarylatestinstalled/Feed/WDAoff.
**CP02-IOS-01 P1** browserreproduced: unknownsave→editname→restoreexactname clearsreceipt/enablesSave; identicalsecondPATCH withoutstatusread. Android must retain uncertainoperation separately. Canonical TERM02/RCPT07/UX-RCPT01/UX-STATE01. No phoneproof. #824 serverclientfindings distinct; #827 android e1c87155 is S2-9 preparation, NOT clientround. DESIGN GATE pending; noCP04–07familyUI yet.

**Carried:** SR-CE9-01 log repair and CP04-AUTH-ANALYTICS-01 reviewed; SR-D55-01 reviewed#818; freeze9603, original races2FAIL→2PASS+5extra; execution145/149same4fail and phase8408. PriorSQL/role/managedasset passes carry by exactsource. Migrations1–3unapplied, maxFiles1untilreceipt. O16 spent4retained receipts; E1/E2/S3operator steps remain. No production reads.
**Parity #800:**01b9 shareda650986c acceptedgate23:28Z; CP00-IOS01/02reviewedinstalled,03Q13sourcefixed4c74528c physicalpending. Lastknownphone ordinary69304ea7b064caeb88804095081e86df3090714b7ef0fef3894e049ccf926214/account28/3drafts+3failed/0mutations; onepre-expiredTTLdraft reconciled. 36captures+5edgeBack+Reader100/130/200physicalCSSstress, notOSDynamicType. Not a freshdeviceclaim.

**Standing:** onlyAndroidsharedwriter; MainfrozenexceptQ5/Q10/Q12/Q13. No productionDB/env/deploy/secrets/admin/docs/parking2.md. Disposable-only migrations/operatorrelease. Preservecurrentphoneaccount/drafts; no uninstall/clear/logout/switch/network/realwrites. Preserve nativeouter-scrollhold. No subagents. Onehandoff thenstop.
**Untracked preserved:** `.b6-builds/`; `docs/reports/main-batch5/ios/device-readiness-20261020.md`; `docs/reports/verse-batch6/imac/device-reconnect-20261021T050619Z.md`, `20261022T013205Z.md`, `20261022T031549Z.md`. Neverstagebuilds. No authoreduncommitted after publication.

## 2 READ FIRST

- Current d3a9cf4a report/E above: reviewed authority/held/inventory/freeze; unresolved SR-EE2-02 history atomicity and SR-EE2-03 schema recovery. Prior c8f43b1b analytics/helper passes and ee289 original repros carry. CP02 report/E at0e9d0ced preserves readybuilds; next client-round is separate.
- This context, current dispatch, `/Users/josh/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md` §0–3/directives. Ignore imported MAIN-B4 checkpoint.
- Parity report/E above; `docs/reports/verse-batch6/index.md` iMac section.
- Prior phone review `docs/reports/verse-batch6/stage2/imac/catchup-28178.md` and catchup-28178-evidence at499622c1b7a4e730a6925c089bfb368dc5d3a053/#782. All unchanged9-layout/keyboard/gesture/zoom/sheet proof carries with its boundaries.
- `docs/reports/verse-batch6/imac/native-frame-contract.md`, native-origin-report.md, contracts.md C6-NATIVE-01; preserve SceneDelegate outer-scroll hold.
- `/Users/josh/rora-relay-b6-context/docs/INJECTION-TEMPLATE.md`; `/Users/josh/.codex/skills/rora-iphone/SKILL.md`; `/Users/josh/.local/share/rora-ios-device/README.md`.

## 3 KNOW-HOW

Designkit123/123 at `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/`; manifestSHA d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6. Impeccable08d5b470495d242ca0470f4aeae1956c3a074f83 SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native read as TEXT; no launcher/hooks/install. Read craft-floor before nativeUI edits. Physical CSStextstress != OS DynamicType.

I=/Users/josh/.local/share/rora-ios-device/bin/iphone; W=/Users/josh/.cache/rora-ios-tooling/wi; P=/Users/josh/.cache/rora-ios-tooling/venv/bin/python; Node=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node. CoreDevice2DC98319-C439-5E32-8993-AB992FE43FB9. Every start/input/install/cleanup under `I hold --owner imac-managed --purpose ... -- ...`. Startup defaultcli is wrong; wrap start too. Stop WDA atfinish. Never restart shared daemons. OS passcode/trust prompt = stop; CoreDevice unlocked does NOT prove XCTestauthorized. Read-only DVT screenshot with pmd developer dvt screenshot --userspace can confirm actualprompt without WDA; no native/network setting changes.

Phone helper: currentCP02pathsabove; persistent Inspector bridge (don't run standalonewi concurrently). Every tap uses a fresh screen/hit test and confirms Rora. Native input only; failed ack may still deliver, so inspect before retry. CP00 fixture/header_probe details remain in parity report.

Preservation.js: hash-only account/me/journal/durable/push; copiedWebKitSQLite read-only. Check TTL before reload: already-expired rawdrafts may prune. Never restore expiredrows or relabelstrictfailure. expiry-proof.mjs computes exact recoveryprojection inmemory; finalverify compares6rows+152assets. Ordinary savedprofile may need a fresh Feedtap. Details in parityreport; never socialcontrols.

Fixture origin isolates realjournal, denies externalwrites, stubspush. Native taps are required; DOM routes aren't navigationproof. Live ALLOW_LIVE onlyapprovednavigation. Detailed helpers/limitations: parity report and context at9d04db6f.

Keyboard contract: anchoredsheet staysanchored, activefield/actionfloat; old Reader/Showcase/GIF fieldbottom500<=visual508, Hub447; outer0 in80#782captures. Sourceequalpass carries. No newnative dependency. Finalhand-off source=exactclient; nativefix wouldrequireios-sourcefirst. Onehandoff then stop; no poll/selfloop.

## 4 TURN LOG

-26Oct #845 d3a9 delta changesrequiredEE2-02/03;01/04,inventory,freeze reviewed; deskonly.
-26Oct03:54 owner reconnect/passcode; WDA/AX/InspectorFeed verified; noinput/install; WDAoff.
-26Oct #830 c8f43b1b: analytics/helperreviewed;inventorySR-C8F-01;priorEE2carry. Reports only.
-26Oct #821 ee289ddc: EE2-01..04 reproduced;CE9logfixreviewed. Reports only.
-26Oct #819 CP02:two builds+58tests;blockedXCTest;IOS01uncertainresendbrowserrepro;noinstall.
-26Oct #814 fb33769f:D55reviewed;CE9carried;freeze9603;execution145/149retained.
-26Oct #806 ce9961:held/customrole/purgeproofs;D55carry+CE9logfinding;no phone.
-25Oct #802+#798 36899:sevenreviewed,D55fallbackracesremain;SQLproofs;no phone.
-25Oct23:21 #791a2:parity01b9reviewedinstalled;TTLreconciled;36captures/5Back/3scales;WDAoff.
-25Oct #791a1:CSS/tests/buildsverified;blockedXCTest;noinstall.
-25Oct #788 c00:fourfindings;SQL4/8,HTTP1/3;no phone.
-25Oct #784 d55:fourfindings;164tests+freeze/authority;no phone.
-25Oct #773 28178:ordinaryinstalled;9layouts80captures;IOS01/02+minor03;no productedit.
