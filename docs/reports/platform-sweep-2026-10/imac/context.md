# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE — release 2.2.2 server correction review, 1 November

Phase3 r3 / imac-review-server, execution imac-mvyh0q3w-7tn12 a1.
Input#1707 /957633ef-09db-4039-aeff-a8fb7b37a586. Exact candidate
5872dd539a7e529360b630b3987059211ef3dfc1, server/platform-sweep-22;
ONLY delta from069bd8995123d3222a6ed0e84b91f75031d4a4d7 (#1705).
Fetched candidate and server context45d6f933; all5artifact hashes match.
Read server-review-5872dd53.md and evidence/server-review-5872dd53/.

R1/PS-FUNC-API-728 source correction ACCEPTED: migration26 uses stage PK in
composer_stage_consumers to make consuming parent unique in the insert
transaction. Second parent gets media_upload_already_used; failed first rolls
back and second can consume. RLS/noAPIprivilege, definer/pinned search_path,
lock-first data-preserving rollback accepted. API uses own receipt before409;
same-key replay and unreadable-receipt safety retained. Contract composer-stage.2.
Focused Vitest121/121; exact new SQL proof14/14 localPG18.4 startup adapter;
independent actual JS resolver/exact finalizer probe with26commits1, baseline
without26commits2. Publication/expiry controls pass. Initial probe expected
expiry before consumed guard on an already used stage; retained failure log,
corrected fresh-expired-stage fixture passes. No product issue in that assertion.

Final CI/verdict: REVIEW-PASS. Exact-head all executed jobs green except the
explicitly approved verseNav legal and POST_CREATED freeze exceptions. Backend
run41362967757, baseline41362968034, secret41362968151; full details in evidence.
Public-schema job configured/skipped; assembly still needs EVERY required job green.
Last completed handoff#1705 CRon069bd899, docs19e2bb4c. This correction not
previously reviewed. Owed ONE server-review on5872dd53, new dedup
imac-server-review-5872dd53-r3-v1. Check existing key on retry; never repeat work
if the handoff already exists. Final CI/verdict is now recorded; publish the owed exact-source review-pass.
CONTEXT FILE is this path at the docs commit accompanying that handoff.

## 2. Next step, release boundary and open work

728 proposed fixed-unverified (source/fixture/disposableDB accepted);
065/066 server portions accepted; client/assembly/phone proof still pending.
PS-3.11/3.26 stay in_progress. Accepted#1705 facets carry:065held author content,
noheld rows for others, removed shells, original-byte inspection/L1/decoder/CS1,
prescreen ordering, strict input refusal, staged fingerprints/receipt-first room
replay, Look Into source wiring. Earlier2.2/2.2.1 passes carry. No re-audit.

Migration26sha5a23d17e4a6c366ebccbcda77a5809a0affc49405a4be19f1dc3631785168d58;
rollback688677d8114a8747d699f8160172cc51f61c67c1220d1ab0eaaf3a40850fa088.
Must apply beforeAPI at owner-granted release, catalog/runtime proof there;
rollback API to2.2.1first. Source report§7/contract.migration supersede older
no-migration prose; consolidate in release proposal. No productionSQL here.
Two changed legal bindings exactly match;activationAllowed=false.

Owner#286 EVERYheld post normal/posted to author, no review/Done/scan state;
others see nothing until clear, generic removal only if refused/removed.
#287/#288:066 includes posts AND native room send/replacement, all retry rules.
#290: Look Into pick-stage + reused prescreen physical proof at2.2.2install.
Android incorporation/binding request#1709 arrived as context only, not reviewed
or incorporated in this exact-source task; follow scheduled client chain.

Review scratch.b6-builds/review-5872dd53; candidate files unchanged, deps use
existing cache (Vitest4.1.11/zod4.3.6/Vite8.3.0 versus exact lock CI).
Local test sessions exited; disposablePGclusters stopped/owned dirs removed.
No.envcopied. No build/install/phone/production action/email. Five inherited
untracked entries preserved. Skills:none;GitHubconnectorread-only. MainUI:none.
Managed branch native35b27392 plus iMac docs only. No server/client product copy.

722 resolved#1692/#1695: attempt1 not received/no server write#1632; post3494
created/rendered/removed under2.2.1; never repeat. Distinct uncertain-outcome
Retry issue not disproved by successful post. Preserve legitimate original717
and other recovery rows below. No social action authorized by this review.

## 3. Installed identity and completed evidence

Entire frontend tree equals client9b6e919c8eaa68512aacb5051bcf8b9d3d942e00;
native equals35b27392b4df3f7147fbccf2111988492968991c. Both build/install guards
returned go. No Rora rebuild; one in-place install; all188 ZIP entries equal
App; strict codesign verifies; all154 installed web assets match. Debug1.0.0(1),
iPhone family, Xcode26.3/SDK26.2, normal origin, SIWA+AgeRange entitlements,
15 privacy types including PhoneNumber. No store record/archive/upload.
Installed83C5C09C-7893-42E4-B2CC-F3439421B2A5/App.app, index-haCxVkmb.js.
Managed branch remains native35b27392 plus docs; no server/client files copied.

Saved ZIP:
/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-client-parity-9b6e919c/Rora-9b6e919c.app.zip
SHA25613c01515f2b35364b62dbd3c4d2148f4a00c4d54736152fa99f705c722f40730.
App0beef42e8dde81d48d3e7c24f082ec7080bc438e703cdc81ff14477e39dfab35;
dylib2688a4256f3b1da835d47702d9e449f5052e8669187fbf43d0ee8b57981f7454.

Post3494: account28/persona1/AestheticVerse1/Only me. Fresh432-byte148x148
teal/orange PNGcd6fd4facf24a30c9624170503d5a36e13b31c09d5f779d815528d43752d29b7.
One native Post: host21:40:03.006341 sent,21:40:04.703642 response200,
1.697301seconds. Released/full and148x148 image rendered. Media entry
bb26136f-5c68-42b3-b777-e7f471dbf8c9; objectaa345c0a-8046-4640-bbaf-25c8a207de91.
No separate uploadID exposed. One native Remove: DELETE200 host21:49:51.970089;
canonical404 and list absence device21:50:01.266. File/route setup used
Inspector, not native picker/navigation proof. No recipient-screen or exact
scan-latency claim; clocks labelled separately. Social ledger reversal complete.

R3C-4 paragraph visible in native Settings/Privacy, outer0/width414. Existing
favouriteVerses lowercase-key banner persists; no setting changed. Current
privacy shows three interim sections; upcomingr9 shows applicable backups-interim
and Not in effect. No consent tap. Earlier DM344 pick-stage/send/release/Unsend
and accessibility proofs carry; never repeat. Exact-source #1684 review and
#1666/4f170af9 accepted facets carry; no contract/binding request changed.

## 4. Preservation and what NOT to redo

Final device21:54:47.000Z: /main/feed, account28/me200, BODY, no dialog.
Five remaining FULL ROWS and push hashes exact;1draft/3failedactions/1original
717mutation; no new row. Only authorized722 test draft consumed normally.
Working=durable a834ed0b15328b3c3d6bbbcdce72b7e2d6ff3daccc842cfcadbf436f54bb0757.
Settled read21:55:15.400: no loading or timeout. WDA and both forwards STOPPED.
No account/network/text-size/VoiceOver change, call, Apple ID, consent or email.
Main UI untouched. Skill: rora-iphone.

Private raw captures/logs: .b6-builds/platform-sweep-release221/private;
do not commit. Scoped evidence/screens are in evidence/release221.
Do not rerun install-once.py, publish-once.py, remove-once.py, route-retry
scripts or historical compile-checkpoint.py. Markers bind completed operations.
No direct journal writes. Do not repeat DM344, oldR1/R85 cleanup, original717
upload, failed shares2937/1849/1943. Preserve legitimate empty thread2 draft.
Five inherited untracked entries untouched.

## 5. Other open items and what not to redo

703 OPEN: signed capability present; Apple login and O16 deletion/revocation
need separate owner-present proof. Signed-out screenshots already done; never
log out/switch/delete28or30. O16 only owner-created disposable account on
emulator/isolated browser, owner signs in. No AppleID/consent in this parity.
031/910 bridge signed; earlier consent presentation proved; store enforcement
remains separate. Age/country mocks only.903/904 source/shared proofs carry.
700/701 native/review/installed facets carry; PhoneNumber installedR2.1 manifest
hash2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee.
715 store registration/validation owner-gated.702 accepted platform trust.
721 source accepted atbea6b2a7; release receipt separate.704/719/720 scoped
physical passes carry;716duplicate413.705/706/707/708/718 deferred unless final
smoke reproduces;707single server correlation remains as recorded.
911 iOS27 WKWebView/Safari27 API-presence proof only, LiveKit2.17.2 predicate
true; no call/media/key proof. Calls encrypted in transit and not recorded;
DMs server-readable. CS4/NCMEC interface and first rescan approval separate.
904 optionA mutual consent parent link, exact legal description only.
Toolchain Sequoia15.7.9/Xcode26.3/SDK26.2; NEVER SDK26.4 APIs. First version
needs no significant-change notice; later notices need newer toolchain/cloud.

Review identities: native35b27392 PASS#1600; serverbea6b2a7 PASS#1606;
clientcfb9e32d contract#1579/parity#1580; native2f5ea072 PASS#1442;
server7bff04a5#1539/#1557 and earlier proofs carry. OldR68c9945a never deployed.
Do not repeat R1post3488/337, R85post3491 removals, original717 upload,
failedshares2937/1849/1943 or legitimate emptythread2 draft. Preserve
Photo312/event1917/Video323/event1928; never replay0947aa67/20dcb1ce;
never redeploy79b56524/4d2327da. No main/prod-pin push, productionSQL/env/deploy,
phone uninstall/data-clear/logout/accountswitch/network change/calls/video.
Never open docs/parking* or print secrets. No user email without specific yes.
Retired #1548 live-origin iframe harness altered working journal temporarily;
NEVER reuse it on an owner phone. Durable originals survived; historical report
client-parity-cc2bb412.md contains the proof. Context above supersedes historical
next-step statements in release21-iphone-receipt.md and earlier parity reports.
