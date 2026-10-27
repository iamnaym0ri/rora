# CP-05 iPhone delta review — 755fc050

26 October 2026. **CHANGES REQUIRED on client755fc050: CP05-IOS-01 (P2) and CP05-IOS-02 (P3), to ride in increment 4 per coordinator directive.** The ordinary build is now installed in place, all152 installed assets match, account28/session and all six draft/failed-action rows are preserved, and the phone is on Feed with automation stopped. CP05-IOS-OWNER-USE-01 is resolved for this restoration. CP04-IOS-01/02 corrections pass the scoped native recheck. This is a review of the exact client round, not release approval, all-setting certification or owner acceptance. No product/native/shared-client files changed by iMac.

Task `imac-adapt-round`, execution `imac-mvpt8g8i-ahw1r`, owner retries a2/a3/a4; current validated rebind #932 / `a80d52b4-97b4-4bdb-874d-1d68ce0db4d2` (same client as #927). Packages CP-03/04/05/09 and B6-2.04. The previous attempt's XCTest prerequisite (#930) is resolved; during a4 the owner confirmed “passcode entered” and native readiness succeeded. Its earlier prompt, failure and no-install receipt remain in git/evidence; they are not renamed passes. Completed fixture checks were carried into a4 without repetition.

## Exact composition and proof levels

- Client **755fc0508d7913c6d3e18ad94a4e54aab6281685**, delta from **3c2f91942895f242e59778b71b66d96ba0c0dd0d**, final product54f37cf7. Shared tree **e3f87d826bcf133fe7b98a287a37cdc6cf80a64d** matches Android's supplied tree.
- Native tree **3c19c1672ae73f92c270ef583e5d9100c39490c8** equals current `ios/verse-b6-s2`; no native patch needed. Backend/contracts equal **ca65adb0097007a05613f67f26c7d18d42aa09a6**, S2-23. The prior server review carries; no backend/production read or migration was performed here. Migration #5 remains unapplied and release-gated.
- Six supplied artifact hashes and design kit **123/123** match. Independent source review covers the21 changed shared files and affected resource, draft, position, lifecycle and result consumers. Source equality carries unchanged CP04/native passes at their original scope.
- **P2/P (installed):** real iPhone11 touch, typing, internal scroll, keyboard dismissal and screenshots, using actual product components on the isolated fixture origin. **I/F:** synthetic in-memory adapter/setup and executable tests. **C/S:** source/composition/build/asset checks. **D:** attributed prior disposable-DB evidence, not rerun in this turn. **O:** no new owner acceptance.
- Fixture account999072 (CP05),999071 (CP04), origin `capacitor://b6-reader-fixture.local`. Setup query navigation and injected data are not native navigation or backend persistence proof. Native inputs and fresh target/hit checks are logged in `native-events.jsonl`.

All evidence names below are in [cp05-755fc050-evidence](cp05-755fc050-evidence/). The [53-row setting table](../android/cp05-setting-proof-table.md) retains every original Android cell and adds scoped iOS results/gaps. No source trace is called WORKS.

## Findings for Android, bundled into increment 4

### CP05-IOS-01 — P2, pagination lost on quiet refresh

Canonical rows **LG-ALL-res-01, UX-ALL-resources-01/02**; proposed **reproduced**, not fixed. On this installed fixture, native Load more expanded the active library beyond50 rows. Opening id61 (“Beyond fifty”) issued its detail/links reads. A quiet refresh then issued another first-page GET with no cursor while detail remained open. Back returned to only50 rows; id61 and its prior list position were lost.

Source: `rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx:254` (`loadResources`), line272 replaces the loaded range when no cursor is supplied; line298 refreshes when not creating/editing/busy but ignores an open detail. `closePage` at line390 restores a pixel offset into an already shortened list. Expected: refresh must preserve the loaded range/anchor or safely refresh it without losing the detail return target.

Evidence: `resource-beyond-fifty-detail.{png,json}`, `resource-page2-visible-back.{png,json}`, `resource-page2-refresh-loss-receipts.json`; original failed assertions in `physical-resources.txt` and `physical-resources-resume.txt`. Search for “buried” independently found item62, so search past50 works; that does not repair the page-retention failure. Android should fix and prove refresh while a later-page detail is open, then Back, in the next family round.

### CP05-IOS-02 — P3, saved-upload receipt leaks into a new draft

Canonical **UX-ALL-RCPT-01 / UX-ALL-resources-03**, proposed **reproduced**, batch with increment4. After status confirms a held upload with its File no longer held, “Open saved upload” correctly keeps the text durably and opens the existing item. Back → “Continue saved resource draft” opens an editable upload form with no File. That form still says **“Remove it here if you no longer want it”**, referring to the previous item's detail, but provides no remove control there.

Evidence: `stored-no-file-open.{png,json}`, `stored-no-file-draft.{png,json}`, `stored-no-file-open-receipts.json`. Source `commandPanelResourcesSection.jsx:490`, draft continuation at1069 and unconditional operation notice at1079. Clear or scope the previous receipt when starting/continuing another task. The original upload is still held; this is misleading task context, not a new upload, lost draft or false backend success.

## Native results

**CP04-IOS-01:** Reader400 and Showcase ROLE_IN_USE409 at100%; Hub revision409 at200% CSS text stress. The refusal is automatically revealed beside Save, one PUT only, draft/revision retained. No explicit focus transfer by the new notice effect; continued native typing stays INPUT. Field bottoms307pt normal and384.19pt at200% are above keyboard top508pt. Evidence `role-*-settled/continued-typing-*`, `revision-conflict-*`, receipts and `physical-cp04-host-corrected.txt`. The fixture's debug-bar overflow correction and raw failure are disclosed below.

**CP04-IOS-02:** finalized Remove and Restore have no unsupported note textarea; confirmation explains that the previous decision/note stays. Each native confirm sends only `resolution_action`; previous synthetic note remains. Report detail/queue Back, including native edge Back in the CP04 fixture, works. Evidence `final-remove-*`, `final-restore-*`, `final-report-edge-back.*`. Propose both CP04 findings **reviewed / installed (fixture scope)**, not owner-accepted or full CP04 proof closure.

**Resources:** list→detail→editor and create; search beyond50; native title edit, exact fixture read and clean Back;200% Hub text creation with title/body and submit reachable above keyboard using the internal scroller, outer WebView scroll0. Native attach/detach, Archive/Restore/Remove confirmations and receipts retain distinct consequences. Fresh synthetic reads and changed-scope notifications recorded. Evidence `resource-*`, `physical-resources-final.txt`; paging defect above stays open.

**S2-23 recovery:** both initial stored/held503 codes, not_queued→queued, repeated admission failure, decided and withdrawn were exercised. Every retry is explicit and status-first; the same UUID/body/File object and SHA256 are retained. Repeated503 keeps the operation. Decided/withdrawn do not requeue. No-File status→Open saved upload settles only after durable text, reads the existing item, and the final54f37cf7 handler's draft reopens with its original text. Partial and unknown placement have different receipts.403 settlement keeps text across fixture reload before releasing the operation;404 remains unconfirmed and does not resend. Evidence `physical-recovery.txt`, `native-recovery-summary.json`, `admission-*`, `stored-no-file-*`, `partial-read-*`, `placement-unknown-*`, `refused-*`, `missing-access-*`. Propose CP05-RESOPS-CLIENT-01..04 **reviewed / installed for these paths**. These do not certify real server persistence or media release.

**Appearance/add-ons/lifecycle/packs:** pending/refused image states are distinct from live images. Hero position changed through native slider, dirty Back showed the Verse sheet, Keep editing retained the change, Save was followed by a fresh read and clean Back. The supplied Moderation add-on section supports native consent/attach/pause/resume. Danger zone Archive cancel issues no POST; confirm/Restore re-read the archived list, and Back/re-entry works. Leave already-left has an accurate receipt and explicit Return. Incompatible packs are withheld; compatible preview/import refreshes the shelf and returns through nested Back. Evidence `physical-family.txt`, `appearance-*`, `addon-*`, `verse-*`, `leave-*`, `pack-*`. Remaining specific paths are in the table rather than inferred from these passes.

## Proof gaps and fixture limits — CP05-IOS-PROOF-01

This finding stays **reported / unverified**, with Android to supply missing host paths in its next substantive fixture increment and coordinator to schedule CP09 coverage. It is not an owner blocker.

- CP05's supplied fixture omits the real `useSwipeBack` hook; native edge Back is a no-op there. CP04's fixture includes the hook and its changed report path passes. Visible Back works in CP05. No claim that full-app CP05 edge Back is either passed or broken. Full recipe entry/exit, Showcase “Add a material” and Reader “Add a reference” intent destinations are source/test reviewed, but their wall/provider→panel chain is not mounted by this fixture. Add-ons are mounted only for Moderation; every section and all custom tiers are not physically certified.
- The debug bar overlaps the OS status area and its200% text expanded beyond its allocated44pt, putting the bottom14pt outside the screen. Raw `raw-fixture-overflow-revision-conflict-settled-200.*` is retained. Fixing only that fixture bar's height/overflow through Inspector made its allocated host geometry correct; no product CSS changed. Large-text role/resource checks then passed. This is **CSS text stress on physical iOS**, not OS Dynamic Type or blanket full-shell safe-area certification. Confirmation targets in this incomplete fixture measure26.5pt high; do not advance the global44pt target audit from these captures.
- The PNG File was provisioned as synthetic setup, including NativeFileInput's generation capture; the iOS file picker was not exercised. Subsequent Upload/Check/Retry are native. Additional decided/withdrawn/no-File responses use the published S2-23 packet through the existing in-memory adapter, with explicit fixture setup receipts. No real upload or held-media release occurred.
- Partial/unknown settlement packets name a static resource missing from the fixture's list data. The precise result is observed, followed by unavailable detail; this is not a successful fresh-item-read proof. Ordinary backend/DB correctness remains attributed to serverca65.
- Link/file external opening, all native filter selectors, every image slot upload, Design Studio legacy/V1/V2, Reader favourites/notes editor paths, old unkeyed recovery, lost resource mutation/visual paths and full9-layout/tier population are not newly physically certified. Exact-source carry applies where unchanged; source/fixture coverage is separate. Existing CP04-IOS-PROOF-01 remains scoped and open.

## Validation and preservation

Independent focused Node tests: **119/119** (`cp-v1`, `cp04-family`, `cp05-family`, `cp05-recovery`, `cp05-s2-23`); affected durable-draft consumer tests **3/3**. Ordinary build operations **18/18**, freeze **9813/9813**, isolation **17**, private-data bundle guard **0 findings**; both Xcode builds succeeded. Evidence `focused-tests.txt`, `draft-consumer-tests.txt`, `ordinary-build-checks.txt`. Published Android tests remain attributed, not counted as reruns.

Raw failures are retained: initial over-strict role notice margin assertion; fixture200% debug-bar overflow; CP05 edge hook omission; true page-retention failure; one malformed Inspector selector evaluation after search. The search was freshly inspected and the action was not replayed. Fixture asset verification has the known extensionless AASA SPA fallback (106/107, every executable asset matches). Initial bundle-host metadata assertion used the generic Capacitor config rather than SceneDelegate's `RoraWebViewHost`; corrected before install. No baseline failure is renamed PASS.

Final build/install details are in **`ios-install-receipt.json`**: ordinary ZIP **5888683640539917183880857304250ea64b0724458db2785cf5dc2b42bf150c** installed during a4; fixture ZIP **3399567e8ee18dc3cabcd4e6b78b8a285733e3c4c1fbff8c70af1ab43b9f6030** supplied the earlier physical review. Signing entitlement SHA256 **1c64f49fad4e0126a1d006d2a98019434d3640a9d7e615c5e817008a71adb6e0** was freshly checked. Historical `ios-install-checkpoint.json` retains the a3 blocked state; the final receipt supersedes that state. No uninstall, data clearing, logout/account switch, network setting, real social/business write or production change.

## Historical retry-a3 owner-use boundary — CP05-IOS-OWNER-USE-01

At retry start both remote refs matched the known state: iOS fefb6443 and Android755fc050. No second handoff existed for this execution beyond #930 (the original passcode blocker) and #931/#940 runner starts. Fresh native screenshot and devicectl confirmed the existing fixture installation from a2, with no ordinary-install receipt. No build or installation was repeated.

The subsequent foreground guard observed **another app active and Rora backgrounded (state2)** while preparing the ordinary restoration. The check stopped before input, `check_go`, activation or install. This is evidence of owner use, not a product failure. The fixture remains installed; do not claim the phone was returned to Feed. WDA and its two owned USB forwards were stopped under `imac-managed`; lock is null. The active-app identity is in the receipt; its screenshot stays private outside git.

**Historical requested owner action, now resolved for a4:** return the iPhone to Rora, leave it unlocked and idle for the in-place ordinary build restoration, then run:

`relay admin request VERSE-B6S2 2 iphone-observation imac "iPhone idle on Rora; safe to restore ordinary CP-05 build in place."`

The a4 retry completed that missing restoration, as recorded below. No further owner action is required for this round's handoff.

Server #937 independently passed this round's contract check. Carry its P3 CP05-RESOPS-CLIENT-05 and CP05-TABLE-02 into increment4; the five original Android attribution cells remain untouched here. CP05-IOS-PROOF-01 names the additional device gaps. Source511c70a0 is deferred to the coordinator-approved final cumulative server review; it was not reviewed by this task.

## Retry-a4 ordinary restoration and final smoke

Fresh remote inspection found iOSdb05cf1e4 and Android4fc70d951 (a paused checkpoint, not a new client-round). The exact validated755fc050 was fetched again. Board messages through946 and the actual device showed no ordinary install or final round verdict. The device's app URL still matched a2's fixture installation. A fresh read-only WebKit copy proved the real-origin account28 journal, all six rows, durable record and push hashes unchanged before restoration. The owner confirmed passcode entry; fresh native capture/state4 showed Rora foreground without an OS prompt or owner use. See `retry-a4-preflight.json` and `preservation-real-origin-a4-before-ordinary.json`.

Both `check_go(ios-build)` and `check_go(ios-install)` allowed the action with verified retry state. No rebuild occurred: all186 app files matched the unchanged ZIP, all152 packaged assets matched the manifest, signature verification passed, and the native source tree equalled the current iOS tree. A repeated foreground guard immediately preceded the one in-place install. `ordinary-install.json` and `retry-a4-installed-app.json` agree on the new ordinary.app URL.

The ordinary app restored the owner's remembered profile route. One freshly located native Feed tap returned to Main; no business/social control was used. `/me` returned200/account28, every draft/failed-action row matched byte-derived hashes, and the durable journal and push hashes matched pre-install values. All152 installed assets matched through Web Inspector; fixture globals were absent. `preservation-a4-ordinary.json`, `ordinary-installed-assets.json` and `ios-install-receipt.json` hold the sanitized evidence. The initial Feed loading state settled to populated Joined Feed in the final native capture; keyboard and dialogs were closed. One work image displayed its unavailable fallback; no media action or cause diagnosis was attempted outside the CP05 delta. Private live screenshots remain outside git.

WDA30833 and owned forwards30831/30832 were stopped; locknull and no active runner/forwards were independently checked. The phone remained on Feed. Kit123/123 was reverified as text-only input. Product/fixture tests were not repeated.

The a4 documentation check also found that the previous table generator omitted the separator before the iOS column. The report helper and rendered table now have12 columns; all583 original Android cells remain exact, with53 distinct iOS cells. `proof-table-integrity-a4.json` verifies actual column counts and exact-source cell equality. The prior prefix-only check is retained as historical evidence and is not claimed to have caught this formatting defect.

## Proposed register state and handoff

- CP04-IOS-01/02: propose reviewed / installed (fixture scope) for the corrections above. CP05-IOS-AUTH-01 and CP05-IOS-OWNER-USE-01: resolved device prerequisites. No new native source.
- CP05-RESOPS-CLIENT-01..04: reviewed and installed only for named fixture paths. Per-setting canonical LG/UX rows advance only the links in the iOS column; no whole-row installed/owner-accepted shortcut.
- CP05-IOS-01/02: reproduced, Android owns fixes in increment4. CP05-IOS-PROOF-01 and prior CP04 proof gap remain open; CP09 assembles and closes missing links. No release, M24/M28 or milestone completion asserted by iMac.
- Implemented: supplied client. Independently reviewed: source, focused tests and scoped physical paths. Installed/observed: fixture review plus ordinary755fc050 in-place restore, exact assets and read-only launch/Feed smoke. Owner accepted: none. Unverified: explicit table/gaps above.

MAIN UI TOUCHED: **none**. VERSE DIRECTION: D1/D3/D4/D12 scoped scheme, nested Back, NR-1/internal scroll and confirmations advanced; full-shell/edge/44pt coverage remains explicitly limited.

Skills-used: Impeccable **08d5b470**, `operate`, `adapt.native`/`ios`, `layout`, `typeset`, `harden`, `audit.native` plus SKILL, text only,123/123 manifest verified. These changed validation to retained-focus errors, native keyboard/internal scroll,200% text and truthful uncertain/partial states; artifacts are paired screenshots/geometry, native events and the53-row proof table. The rora-iphone skill governs exclusive `imac-managed` locking, fresh target checks, prompt stop and final automation cleanup. No launcher/hooks or native UI edit.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the report publication commit named by the relay.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp05-755fc050-review.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/cp05-755fc050-evidence/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/android/cp05-setting-proof-table.md
