# Final Unit D corrections and Unit E — Android

Date: 21–22 October 2026. Task android-continue; execution android-mvirehd2-66aml. Branch android/verse-b6, C:/rw/main-b4. This report accompanies a docs/evidence publication above product `446e324bd4deb6f2bdfd99f6392bb4dfb05dcc49`. It is not the combined-R release or owner acceptance.

## Source and changes (C)

Approved server `8a35c21636cc57000b6c6449eec06c7c839ed00c` (#709) was fetched and merged at `f9997fb56`. The six command-freeze comparisons are reconciled: isolation17, operations18 and freeze9603/9603 pass. No backend file was edited locally. Current production remains the owner's release responsibility.

`61babf960ce827d590801838a022c6d7edec8a4a` completes E-CREATE-RECOVERY-01 under C6-OP.1. A saved Showcase create first reads its existing operation receipt. Only a typed missing receipt permits a fresh, uncached runtime read. Only literal `runtime.operations.keyedCreateReplay === true` permits a resend of the exact durable key and payload, after rechecking the account, mounted editor and durable flush. Absent/false/malformed/failed runtime signals remain read-only recovery; foreign or malformed receipts never reach replay. The canonical native work supplies the result, never the Main receipt projection. Reader retains its conservative read-only recovery. This is safe against the pinned baseline API, which does not advertise the new capability.

The four #702 D fixes from `dbd2bca882b0076da484282d434424b0ea32f600` are carried unchanged: I6-D-INPUT-01 composer containment at200%; I6-D-ICON-01 GIF glyph contrast; I6-D-UTILITY-01 icon-only room/channel controls; I6-D-PROFILE-01 profile palette, safe areas, existing viewport, focus and Back isolation. Actual A16 inspection exposed one additional consequence: F6-D-STATUS-01, the Porcelain profile's translucent backdrop dimmed the status area while native icons remained dark. `112d405526a2ae0ebc02e531799927f0c3a31973` uses the Verse panel colour behind the phone profile safe areas. Desktop backdrop behaviour is unchanged. Four isolated cases and four native captures cover both palettes at100/200%.

A second isolated/physical finding, F6-E-DEVICE-01, showed the native attachment chooser retaining Main's black surface inside a pale Verse. `a9e5dc264a62e95700ff1a14bea9088b53a8b088` dresses that existing body portal from its phone Verse caller's painted ancestor. It retains the existing native chooser, focus and Back ownership. The Verse Cancel is an accessible icon; Main and desktop keep their existing colours and Cancel wording. Two failing baseline palette cases become two passing cases; a third case explicitly checks unchanged Main. Two node cases prove the runtime boundary. No new portal, inset or scroll system was added.

F6-E-RESOURCE-01 was reproduced on the A16 in the final owner-form sweep: a five-row text-note body at200% extended9.46px below the474px visible viewport. `446e324bd4deb6f2bdfd99f6392bb4dfb05dcc49` adds one phone-only max-height rule to that body input, based on the existing visible-height token; the textarea retains its own text scrolling. Two palette regressions preserve a2200-character value and prove containment. Its failed native image/geometry remain `F6-E-RESOURCE-01-before.*`; final resource captures use the repaired exact build.

The complete E implementation already in this lineage preserves three separate homes (homeRail, promenade, cabinet), configured fonts/schemes, work/discussion/material journeys, owner statement/work operations and capability-filtered Menu tasks. Studio V1/V2 and unbound image controls remain separate supported contracts. Legacy ambiguous upload recovery reads current state without another upload; held is pending. Locks and Creator choices are retained. No new creator option, resource store, authorization relaxation or schema change was introduced.

## Verification and its limits

- I: operation tests13/13. Actual UI replay cases prove `create → missing receipt → fresh runtime → exact create` only for explicit true; absent/error never resend. Held status is preserved.
- I: Showcase broad run63/65 passed, with two Promenade test-precondition failures retained. The original test assumed a vertical catalogue; Promenade has a horizontal exhibition. Final delta9/9 covers all six layout/palette returns plus three fresh-runtime cases. Promenade now requires positive vertical and >100px horizontal motion and proves both restored; other layouts retain >100px vertical motion. These establish68 unique scoped passing cases, not one all-green68-case run. Prior D14/14 plus4/4 all-management supplement and prior E44-case proof carry where source-equal.
- I: final profile colour/field suite4/4, chooser3/3 browser and2/2 boundary cases; resource body2/2; changed-source lint0 errors; mandatory gate17/18/9603. Legal activation remains false, with exactly the four inherited readiness issues. No new bound source file changed after the prior axios.jsx/verseNav.jsx binding refresh.
- C: Main source, iOS and Android native files unchanged this turn. Main discussion rendering remains opt-in: `ShowcaseDiscussionComment` defaults to the previous Main presentation. No unapproved Main renderer change. Q5/Q10/Q12 remain the previously approved changes, carried without new edits.
- Android physical component: see the completed matrix and machine verification below. Each capture carries the installed source/APK. It uses native fresh-located taps, real Samsung IME and hardware Back. Read-only inspection verifies geometry/state; it is not touch proof by itself. Text scaling is fixture CSS16/32px at zoom1, not a claim about changed Android OS font settings.
- P2: independent iPhone and paired exact-source review is still the iMac's task. O: no owner acceptance claimed. D: no production deployment, migration or configuration action occurred.

## Physical matrix and preservation

Completed on the Galaxy A16 (Android16/WebView155.0.8059.43),384×832 CSS at zoom1, real Samsung keyboard:358px inset /474px visible. The final [verification](evidence/unit-de-final/verification.json) has804 passing recorded assertions, zero failed:294 keyboard observations (D100/E194),297 native IME-dismissal checks,165 explicit retained-input checks,30 exact Main returns,6 gallery returns,5 native media-byte checks,4 chooser appearance checks and3 final preservation/artifact/cleanup checks. These are assertions across scoped cases, not804 independent journeys. There are486 screenshots. [Review map](evidence/unit-de-final/review-map.md) selects useful entry points.

| Android coverage | Cases and evidence |
|---|---|
| Four D corrections | All three Hub layouts × Foundry/Porcelain at100/200%; composer and GIF input/contrast; all four room/channel forms and every supported profile identity/bio/music/canvas field on Switchboard in both schemes. Dirty guard, modal isolation, hardware Back and Main return retained. |
| D status-area supplement | D-final-color-* covers both palettes100/200 on112d; profile chrome and system-safe-area colour agree. |
| E homes and primary journey | homeRail, promenade, cabinet × White Cube/Moss Atelier100/200; gallery/work/discussion/reply/management/return. Each uses its own composition and configured identity. |
| E secondary/owner inputs | Full work editor on homeRail both schemes; shared editor representative title/process on the other layouts. Statement, comment edit/reply, Menu search, material note sheets, every exposed task page, resource Link/Text/File forms and applicable text inputs100/200 in both schemes. Native immediate Back retains each final tested field. |
| Studio and legacy | V2 on all six layout/palette combinations; V1 and unbound on homeRail in both schemes; preview/edit/colour input and held-image states100/200. All9 layout/generation round-trips remain covered in I. |
| Roles and public entry | Member/visitor Menu100/200 hides owner tasks and keeps Exit Verse. Signed-out public wall/work100/200 exposes no private discussion or owner controls. Both Share actions show Link copied; no recipient, external send or real account action. |
| Media | Packaged synthetic landscape1600×900, portrait900×1400, square and unavailable states pass through the real native credentialed fetch/blob loader. No public product URL substitution. |
| Chooser and final resource delta | Both configured chooser palettes100/200, accessible icon Cancel and native Back to editor; resource-body100/200 on final446e, with the original9.46px failure retained separately. |

Fresh final ordinary readback at01:46:38Z22October: account30,12drafts,0actions, identical complete journal hash and all12 row-value hashes; local storage unchanged. Session (`connect.sid`) and push-install cookie hashes match before. The disk cookie snapshot lacks the earlier `XSRF-TOKEN` after restart; no expiry/deletion cause is inferred, and no logout or account switch occurred. This scoped difference is explicit in [preservation.json](evidence/unit-de-final/preservation.json). The same legitimate Profile route remains. The final installed APK was pulled and hashes exactly toca47fc0e…; all152 packaged public assets and ordinary configuration are recorded. Final launcher, keyboard off, lock released, no adb forwards. No diagnostics or fixture hooks are in the installed ordinary artifact.

The fixture has29 variants:11 Reader carried,6 Hub,12 Showcase; five synthetic media assets. Exact data is `evidence/unit-de-final/fixture-data.json.gz`. It uses a separate `b6-reader-fixture.local` origin, denies external network traffic, stubs native notifications and never submits to production. Browser tests, rather than live accounts, prove successful writes, denied access, held media, ambiguous responses and persistence. The phone adapter refuses mutation requests except synthetic presence/read/view acknowledgements.

APK identities:

| Purpose | Source | SHA256 |
| --- | --- | --- |
| Initial ordinary build (not final restore) |61babf960ce827d590801838a022c6d7edec8a4a|ecb629d56cba4102b9f0a5dc519c47f3c1d882259b5a1ed4eeb40277e71368a4|
| Initial fixture; D keyboard/frame evidence |c1c0390257cb247ef3433fe02f9320f23784bddc, product equal61bab|956dd8212bceddf3191b458e9e781728d77f1fdebde157dd734df8739dd9fba1|
| Intermediate fixture; D colour supplement + early E |112d405526a2ae0ebc02e531799927f0c3a31973|7d257f7bffa91684a707f16805e0544bf30894f7b59608588b19b82ad6e8d1f9|
| Intermediate ordinary build |112d405526a2ae0ebc02e531799927f0c3a31973|3585aa34d1dc815588b1de7c56e3b59f518274937d0ef32c3c5ba6dfaf27aaf2|
| Media fixture; remaining E matrix |fef1ac78d892396a41c318e311586b89a177fbb6, product112d4055|3975497cce26b4d6db93be6d82175d73645ac01b42afebc7f013d30b2c3ded34|
| Final chooser/resource fixture |157166a77a93549642dc7d6e9447f4f23538e6f9, producta9e5dc26|3eff12a2c1502ba3c797b67797d2371d429758039bdb503670197c320b562eeb|
| Intermediate ordinary chooser build |a9e5dc264a62e95700ff1a14bea9088b53a8b088|23600cf1ce4e05ddfcb1d807eccf8ce3545d81c973e389071726c3f273261254|
| Final resource fixture |446e324bd4deb6f2bdfd99f6392bb4dfb05dcc49|f1d675889d1b13123251866f20b983ec0a7dd8bc0de799e05100d4418980daf4|
| Final ordinary development build |446e324bd4deb6f2bdfd99f6392bb4dfb05dcc49|ca47fc0e348ec0611e183ba8a380adbda176c4434683f654253a8ae425fb6967|

All are com.rorasocial.app1.0.0/code2, established signer2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556. Check_go allowed each build/install. The ordinary final APK contains152 public assets and no fixture markers; config keeps localhost Capacitor, approved API and Android site origin. These development artifacts are not combined-R delivery artifacts.

## Harness corrections carried openly

The first Advanced details lookup failed because the native DOM exposes CSS-uppercase innerText; it was corrected without a product edit. An apparent statement-editor NR-1 failure came from a second centre tap hitting Android's native text insertion handle, not requesting the keyboard. Read-only event instrumentation recorded no DOM pointer/focus event before Back. Five repeated fresh corner taps followed immediately by Back retained the editor and text. The harness now also asserts that each intended field remains mounted after Back. The failed capture is retained as historical harness evidence, not a passing NR-1 case.

The initial installed E fixture blocked synthetic API-origin image fetches, so those early visual captures have placeholders. Fixture-only `fef1ac78d892396a41c318e311586b89a177fbb6` maps exactly its packaged synthetic-art inventory through the unchanged native fetch/blob loader. It never contacts the API. Its APK is `3975497cce26b4d6db93be6d82175d73645ac01b42afebc7f013d30b2c3ded34`; product trees equal112d4055. The media supplement proves1600×900 landscape and900×1400 portrait bytes, both palettes, unavailable state and new exact Main returns; remaining layouts use this fixture. `source-equality.json` binds the evidence. The later chooser-only product delta is bound separately by `chooser-source-equality.json`: recipe, Studio, Main and native trees remain equal; the chooser has its own final-source checks.

The last resource fixture correction (`157166a77`, product-equal a9e5dc) replaces a stale permission projection: the original fixture supplied `viewerCanManage` alone, while the current resource API supplies `canManage` and `canCreate`. The app correctly withheld creation in that old fixture. All12 corrected role variants match the current service contract; owner creation forms are observed on the corrected fixture. Earlier interrupted task scripts and the original compressed fixture data remain in the evidence. No product permission was changed.

## Named limits for review

- **C6-NATIVE-01 / NR-1:** this is the Android component only. The iMac must review the exact final source on iPhone, including every applicable input, and reconcile both phones. This blocks paired acceptance, not slice publication.
- **C6-OP.1 / SC-OP deployment:** missing/false/failed fresh runtime leaves read-only recovery until the applicable API advertises keyed replay. The owner's backend release grant and combined-R installation remain separate gates.
- **L13 legacy image positioning:** repositioning is available only while an upload draft exists. Stored images cannot promise a position-only save without that API. Binary selection is not serialized as a durable file; interrupted upload recovery reads status and never blindly resubmits. It may require reselection for a new intentional upload.
- **Fixture scope:** native writes, denial and ambiguous success are proved in isolated browser regressions; no real owner mutation or media selection was performed. Phone V1/unbound surfaces are sampled on homeRail in both palettes; all three layouts × three contract generations have isolated round-trip proof. CSS100/200% is not OS setting or screen-reader proof. Owner acceptance remains absent.
- **Unit F and release:** Main integration consolidation, final candidate/reviews, combined R, production receipts and independent release installs remain. No B6-1.26 closure.

## Direction and handoff

Requirements advanced: B6-1.03/.04/.05/.06/.13/.15/.16/.17/.18/.19/.22/.23/.24. Implemented and Android observed are separate from independent review, final release installation and owner acceptance. B6-1.26 remains open for combined-R delivery. Unit F integration reconciliation and exact final candidate still follow this recipe slice.

VERSE DIRECTION: D1/D2/D5 configured arrival and whole-surface palette/font continuity; D3 native Back and exact Main-origin return; D4 three distinct Showcase compositions; D6 filtered Menu/tasks and worded Exit Verse; D7 versioned Studio/Creator contract proof; D8 actual keyboard/large-text/target checks; D10 Main freeze. Evidence is the scoped I/C and Android native matrix above, not a claim of paired acceptance.

V18 word exceptions: Exit Verse is the explicit owner exception; visibility choices, tabs and named navigation destinations retain labels; ambiguous media/resource-type selection (Add profile picture/Add banner; Link/Text/File), advanced field disclosure and consequential confirmations retain words where an icon would not identify the action. Utility navigation, editor close/save, room/channel edit/delete, discussion actions and Share have named icons and44px targets. No new icon semantics.

MAIN UI TOUCHED: none this turn. Prior approved Q5/Q10/Q12 carried. NEW SYSTEM: none. Skill use: rora-android-phone for exclusive lock, fresh target acquisition and preservation; existing pinned design decisions carried, no new design-kit decision claimed.

CONTEXT FILE: docs/batch6/agent-context/android.md in this publication. Fresh sessions read it, then this report, index Android section, ledger and exact evidence README. Raw failed browser/script attempts are retained and explicitly distinguished from product defects. No full Stage1 completion or owner acceptance is claimed.
