# iMac VERSE-B6S2 context

## 1 RESUME HERE

25Oct2026 **r2 imac-review-server**, execution `imac-mvoeyh45-cbm5p`, input #788 `16f9eafd-6dbd-4987-a9ca-b834caa76134`. Branch **ios/verse-b6-s2**, docs-only report commit (parent79fe3a89630eed3710c2a4470942b6fb03f9fd3c; exact HEAD in relay). Reviewed fetched server **c00ed65547704e1667e40c4a3dece763d81294a5** as delta from **d55c902b4a9d8b5db5827dee58c0af9032573c28**. **changes-required server-review**, one handoff. No product edits, phone action/build/install/deploy/production access.

**New findings:** SR-C00-01 P2 W-2 singleton nonzero stage selects v1 and fails R4B04; 02 P2 receipt CHECK accepts empty/duplicate arrays and NULL legacy first id (not API auth bypass); 03 P2 LG-ALL-DIAG-02 retained check outside selected window becomes “never checked”; 04 P2 LG-ALL-res-04 held-query failure returns HTTP200/pendingMine[] identical to no uploads. Server batches fixes/contracts/fixtures. W-2 real cumulative admission/supersession triggers absent from supplied PG25 harness: disposable full-chain proof before enablement, not a proven leak. maxFiles stays1; live receipt still release prerequisite.

EvidenceS=`docs/reports/verse-batch6/stage2/imac/server-review-c00ed655-evidence`; report=`.../imac/server-review-c00ed655.md`. Exact-source39/39 PASS. Independent SQL4/8 (4fail), HTTP/health1/3 (2fail): raw retained, four findings. Seven dispatch hashes/three legal bindings match; activationAllowed=false;36files/no client/native/admin/package delta. Forward migration7386eb32 / rollback9d314a2d written, not applied to production. Independent SQL used PGlite0.5.11/PostgreSQL18.6 WASM in memory, exact SQL with only pgcrypto declaration omitted; NOT serverDockerPG17. Supplied PG25/25 and fullvitest2655/2661(sixinheritedfails) not independently rerun. Checkout `.b6-builds/server-review-c00ed655`; isolated tool `.b6-builds/c00-sql-probe`; probes under own docs, no backend edits. All5 inherited dirtygroups retained.

**Prior still OPEN, not retested:** SR-D55-01 P1 stale role-clear metadata erases concurrent timeout;02 P1 capped holder query misses1001st allowing unconfirmed delete/id reuse;03 P2 actorless/resource_created authored activity;04 P2 kick missing member_not_active reason. Prior report `server-review-d55c902b.md` and evidence at79fe3a89, relay#787 `657fb24c-7dc5-4c13-ac16-804f6bf9da88`. Server fixes next. EmptyRPC robustness probe remains unproved production behavior. Prior164/164,freeze9603,authority51 scoped passes carry unchanged; no new pass on these defects.

**Next:** android CP-00 successor to#782 is separate pending input; adapt only changed headers/consumers andhandlelabels. Earlierphysicalpassescarry. CP00-IOS-01 Back36x44(noexpansion),02 Readerworkheader79→143→415px at100/130/200%CSS,03minorPromenadeSections handle“discussion”. RelatedUX-ALL-shared-01/UX-S-recipe-01; coordinatorassignsregisterplacement. **ParitygateNOTpassed.** No bulkCPimplementation. No owneractionneeded. No-inputcontinue=idleinformationalonly, neverselfloop.

**Phone unchanged from#782:** ordinaryclient28178d0ad6d9c6d3d4bc1fa037dd62d1b5c34359+nativesourcef5ab428d58abaa08c1f09503ed2759e235772f55(tree3c19c1672ae73f92c270ef583e5d9100c39490c8). Sharedtreec44635123a56cf5c59729234e508e27a90c11e6f equalsA16product23ca4254. OrdinaryZIPda7f9d43d41470775a94426897ea57072df4683d26715219303e0cf6c32bb449;com.rorasocial.app1.0.0(1),iPhone11iOS27.1,152assetsverified,fixtureabsent. Final22:06UTCFeed/bodyfocus/no dialogs/keyboard/outer0. Account28,/me200,4drafts+3failed(all7rows),0mutations,journal/durable/pushunchanged; journaled578bc8205ea87c87294b02aa4f3729fb81dfb8354b6c37282a944b8e60b1d2. **WDA/forwardsstopped,holderreleased.** This is retained receipt, nofreshphoneclaimthisreview.

PhoneE=`docs/reports/verse-batch6/stage2/imac/catchup-28178-evidence` (below E stillmeansphoneE), priorreportcatchup-28178.md@499622. PrivateA=`.b6-builds/cp00-catchup-artifacts`; B=`.b6-builds/cp00-catchup-28178` (onlygeneratedPackage.swift6localpaths, nativeproductunchanged). FixtureZIP1faef80e replacedordinary. DoNOTreinstalltoreadcontext. Historical19draftsSTALE(15expired7dayTTL); preservefresh4+3,norestoreexpiredrows.

**Standing:** brief r2/directives110–118, sharedclientonlyandroid/nativeimac/serverbackendcontractsfreeze. MainfrozenexceptQ5/Q10/Q12. No productionDB(evenreads),env/deploy; migrationsdisposableonlyhere,operatoratrelease. Neverread docs/parking2.md, neversecrets/admin token. activationAllowed=false. Phonesfreshpreservation/safe stoppingpoint/currentaccount; neveruninstall/clear/logout/switch/networkchange; norealsocial/moderation/report/invite/upload/role/saveactions. Mutationprooffixture/disposableonly.

**Untrackedpreserve5groups:** `.b6-builds/`; docs/reports/main-batch5/ios/device-readiness-20261020.md; docs/reports/verse-batch6/imac/device-reconnect-20261021T050619Z.md,20261022T013205Z.md,20261022T031549Z.md. No otherauthoreduncommittedworkafterreportcommit. Neverstageprivatecapture/build/cache.

## 2 READ FIRST

- Current review/report/S above; exact c00ed655: cp-r2-turn3.md, migrations-stage2.md, contracts.md and fixtures. Prior d55c902b review at79fe3a89 remains open.
- Thiscontext, currentdispatch, `/Users/josh/.local/state/rora-relay/briefs/VERSE-B6S2-r2.md` §0–§3/directives. IgnoreimportedMAIN-B4checkpoint.
- Currentcatchupreportand E above; currentiMacindex `docs/reports/verse-batch6/index.md`.
- Exact28178: `docs/reports/verse-batch6/stage2/android-realtime-log.md`, command-panel-investigation-ui-ux.md, command-panel-investigation-logic.md, command-panel-register.md, cp-plan-external-2026-10-25.md. Canonicalregistercoordinatorowned; proposestatesonly.
- Readinessf5ab428d: `docs/reports/verse-batch6/stage2/imac/readiness-r2.md`, readiness-r2-evidence. Prior19draftbaselineisSTALE:15expiredpast7dayTTL,7remainingrowsexact. Preservefreshcurrent4+3,do notrestoreexpiredrows.
- R **9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc**. Stage1receipt ios/verse-b6@86284074e9a07d90282d0a860daa0a3e966d8648, `docs/reports/verse-batch6/imac/release-9a2ca7cc.md`. OldinstalledZIP2217501f supersededbycurrentda7f9d43. Priorclient1557ccdd/#740 sevenNR1classespassed; ios79221d41/#742;backend0381fde8/#737;nativepass#736. Carryunchangedsourceevidence.
- `docs/reports/verse-batch6/imac/native-frame-contract.md`, native-origin-report.md, contracts.md C6-NATIVE-01. PreserveSceneDelegateouter-scrollhold.
- `/Users/josh/rora-relay-b6-context/docs/INJECTION-TEMPLATE.md`; `/Users/josh/.codex/skills/rora-iphone/SKILL.md`, toolingREADME.

## 3 KNOW-HOW

Designkit verified123/123 at `/Users/josh/rora-verse-design/kit-2026-10-18/rora-verse-claude-design-kit/`; SHA256SUMS.txt **d68a789dbf4e4d387b238ea3f902a6562c8c37740bb5097e1eb0c0702d44a3a6**. Impeccable08d5b470495d242ca0470f4aeae1956c3a074f83 SKILL/operate/adapt.native/ios/layout/typeset/harden/audit.native readasTEXT; nolauncher/hooks/install. Readcraft-floorbeforenativeUIedits. Skillschangedproofboundaryandhit/textstressmeasurements; preserveRoraidentityandMaincontract. PhysicalCSStextstress isNOTOSDynamicType. NoOStextsettingorVoiceOverproofthisturn.

Eachround: fetchexactremote40hex, inspectdelta/affectedconsumers, composereviewednativeinmanagedisolatedcheckout; check_goios-build beforebuild, ios-install beforeinstall. Hash/sign/fixtureabsence. Nativeinputunderownholder; source/fixture/disposable/installeddistinct. Nativefix→ios-source; sharedfix→findingsandroidneveredit src. Reviewsource=exactclient. Finalordinarymustremaininstalled; finalpreservation/shortsmoke/stopWDA; onehandoffafterpinboard/contextcommitpush. Neverpollboard/waitfornextinput.

I=/Users/josh/.local/share/rora-ios-device/bin/iphone; W=/Users/josh/.cache/rora-ios-tooling/wi; P=/Users/josh/.cache/rora-ios-tooling/venv/bin/python. Node=/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node. CoreDevice2DC98319-C439-5E32-8993-AB992FE43FB9. `I hold --owner imac-managed --purpose ... -- P E/phone/act.py '...'`. WDAstartwhenneeded; stopfinish. Neverrestartshareddaemons. StopatOSpasscode/trustprompt, requestoneownerstepifindispensable.

E/phone/phone.py persistentInspectorbridge; don'tstandalonewi concurrently. Eachnative tapfreshscreenshot/hit/currentforeground; label() nowselectsVISIBLE/noninertbuttons, desktopduplicatesexist. tap() directvisiblehitoverridesancestor-scrollbounds (sheetfooteroutsidep). Twelveattemptmax; inspectfailure, don'tblindlyreplay. swipe_area freshgeometry/screen. One nativegestureackfailedyetfreshscreenprovedscrollmoved; treatackfailureasrawfailure, inspectstatebeforenextaction.

NativeMainsearch entry via search_enter(name) avoids hugejoinedlist. RecipeentrythroughnativeUI: attemptedhistory/locationfixture shortcutsreturnMain and are NOTnavigationproof. Fixtureclockbutton can obstruct indexscroll; menu()/panel_exit() removesitviaitsnativeAdvancebuttonfirst. Atypicalcollapsedfooter mayneedselectorcorrecting; do notinterpretbadselectorasproductdefect. Native Broadsheet select usesiOSmenu; screenshot/sourcefresh then `I tap-element --label 'Essays (18)'`.

FixtureISOoriginprotectsordinarylocal/durablestorage; denyallnetwork/writefixtures. NativeFileInput deliveryrequirescapturedsessiongeneration: syntheticchangealonecorrectlyignored. ForpreviewONLY, onefixtureinputclickdefaultprevented, nativeAttachcapturedgeneration, syntheticbundledFiletheninjected; uploadfixture503truthful, globalserviceNoticeclosednatively, thumbnailcapturedandremoved. Notfilepick/uploadsuccessproof. Ordinaryartifacthasnohook. NeveruseinspectorDOMclick/focusasphysicalproof.

Keyboardcontract: useAnchoredSheetKeyboard intentionallyleavessheetanchoredwhilekeyboardcoversit; onlyactivefield/actionfloat. Reader/Showcase/GIFfieldbottom500 withinvisual508;Hub447. Outer0 inall80captures. Zoom.py W3Ctwo-fingerpinch/nativedoubletap,3.5×pan−254/reset/2.5×,viewportscale1.

Preservation.js realoriginreads/me200/account/journalhash/rows/durable/push, rawoutputsPRIVATE. verify-storage-copy.py copiesWebKitreadonlythenSQLite mode=ro/hashpublication. verify-final.py all152assets+preservation. Finalappmayarriveonprofile; retainfailedsafeFeedassertion, nativetapFeedthenfreshreceipt. devicectlappsfilterreturnedRora+WDA: selectexactbundleIdentifier inJSON; keysversion/bundleVersion. Liveinputphone.ALLOW_LIVE=True onlyforapprovednavigation; log/screenshotprivate. DoNOTusefixtureenter/scale/fileinjectiononordinary. OrdinaryreleasebuildnotR2releaseauthorization.

## 4 TURN LOG

-25Oct2026 r2 serverreview#788 imac-mvoeyh45-cbm5p: c00 delta fromd55;39/39 PASS; independentSQL4/8 + HTTP/health1/3, sixfailures→SR-C00-01..04. Sevenhashes/threebindings match; migration/realhold proof limited. Phone untouched; noowneraction.

-25Oct2026 r2 serverreview#784 imac-mvoe46zp-prge0: d55c902b bundlefromR,164focused/9603freeze/51authorityPASS; independent1/7(6fails),changes-requiredSR-D55-01..04;6artifacthashes/6legalbindings/noSQLconfirmed. Phoneuntouched; noowneraction.

-25Oct2026 r2 adapt#773 imac-mvoc7l6s-pwcq5: client28178+nativetree3c19; ordinaryda7f9d43installed/152assets/account28/4+3exact/Feed/off.9layouts,80fixturecaptures,16node+18operations+9603freezePASS. Changes-requiredCP00-IOS01/02,minor03;androidsuccessorthenonlydelta. No native/sharedproductedit; noowneraction.
-25Oct2026 r2 start imac-mvoc6gio-4k282: readinessf5ab, kit123/123; Xcode/Ridentity/account28/4+3exact; noinstall/touch/productchange;WDAoff. Scheduled#773next.
-23Oct r1 no-inputcontinue: be45f2bb informationalendedself-loop; IDLEexplicit.
-22Oct Stage1release priorbranch86284074: R9a2ca7cc/ZIP2217501f/152assets/then19+3exact/Feed/off/#750;Stage1closed/live.
