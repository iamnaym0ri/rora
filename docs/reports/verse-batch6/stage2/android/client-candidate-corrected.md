# Corrected Command Panel client candidate — 27 October 2026

**CP09-IOS-STATEMENT-01 (P1) is source-fixed, with scoped A16 fixture proof. Independent corrected-candidate review remains pending.** Product `e4666d7c4431f32ec3526dc22dd2951852837e6c`, base/candidate `411d40c7490cbd5a4d65026f194eb1ff655f522c`. The publication commit adds reports and evidence only. This is a development candidate, not combined R2, a production install, owner acceptance or batch completion.

Task `android-address-review`; execution `android-mvqlspcb-2rc2h`; cause #1004 `dff57161-fbb5-4a96-a8bd-f71f0242324c`. Scope follows the coordinator's four-clause correction and directive152. No contract request, native merge, production access or production action.

The previous candidate's statement proof was insufficient: its synthetic entry carried `builder_config`, concealing the real entry shape and the frozen response column. The earlier statement source-fixed claim is superseded by this report. The raw failures remain in the iMac review at `7aa5d50e48dd0e742dd6f6579a4cde192adb5ad5` and this turn's `real-entry-before.txt`. Other candidate findings and exact-source passes carry unchanged.

## Product delta and composition

Only three product files changed since411d40c7:

- `ShowcaseHost.jsx` initializes the editor from `rawPayload.verse.manifest.builderSurface.tagline`. The raw blank value stays distinct from the runtime's description fallback. Its save callback passes the confirmed response row to the existing Verse projection updater before returning to the panel.
- `ShowcaseStatementEditor.jsx` keeps the existing `builder_config` request transport. It accepts the response's `verse.compiled_payload.manifest.builderSurface.tagline`, never the frozen response column or an optimistic copy of the request. Missing canonical confirmation keeps the keyed draft and shows an uncertain notice without a saved receipt. Unchanged Save is disabled and its handler returns before allocating an operation, key or journal write. An uncertain attempt still uses the original key/payload and status-first explicit retry, including when a fresh entry already equals the draft. Unsaved drafts retain precedence.
- `verseNav.applyVerseUpdate` no longer merges the response's frozen `builder_config` after the compiled payload. Design save consumers continue to use the canonical compiled manifest. Request-side `builder_config` transports are unchanged.

The real-entry regression suite replaces the three misleading synthetic statement cases; Resource and About tests remain unchanged. The explicit dev-only CP09 transport now omits builder_config on Showcase entries, keeps the old frozen column on PATCH responses, updates the stored canonical entry and snapshots runtime reads. There is no new production hook.

FINAL backend `5f938b1e404fe4aa74aef1602b747cb0bb70eb19` and shared/contracts are equal. FINAL iOS `95ae9d7773d0976f60ff0b2d3794b7c57fe8d3be` native tree `3c19c1672ae73f92c270ef583e5d9100c39490c8` is equal; #1000 ios-review and #1001 ios-complete carry. Product postdates both final sources. All four supplied #1004 artifact hashes were checked against fetched Git objects. Android native, iOS native, Main and the server freeze are unchanged. Only the bound `verseNav.jsx` frontend legal hash is refreshed; `activationAllowed=false`.

## Row134 corrected proof chain

Codes: C source; I executable isolated test; F in-memory transport; D prior attributed disposable DB proof, not rerun; P2 installed fixture native input/capture. No new D or O acceptance is claimed.

| Link | Evidence and limits |
|---|---|
| Declaration → tier/capability | C existing `showcase:edit-statement`, runtime `canEditWallIdentity`; owner fixture path P2. No authority expansion. |
| Destination → current value | I real compiler entry has no builder_config. P2 panel → editor shows the existing canonical raw statement; Save disabled; zero PATCHes at entry. `statement-real-entry.png/json`. |
| Request → authorization | I/P2 one keyed PATCH `/verses/9700/admin/config`, unchanged `{builder_config:{tagline},idempotencyKey}` transport. C existing canonical-owner backend check and earlier CP07 D attribution carry; no new DB proof. Unchanged Save creates no request/key/journal write (I). |
| Persistence → fresh read | F synthetic transport stores canonical manifest and runtime; P2 independent runtime GET response equals the compiled PATCH value. I full entry replacement without builder_config reopens the edited value and blank. Deployed persistence and release item14 remain UNVERIFIED/pending. |
| Receipt | I/P2 confirmed compiled value updates projection; response's stale builder_config differs and is ignored. Missing compiled confirmation and lost response retain key/draft and publish no saved receipt (I). |
| Back/re-entry | P2 successful save returns to Content and identity; same command reopens the new raw statement with Save disabled. I explicit blank remains blank, stale Design echo cannot override it, unsaved drafts survive refresh, explicit retry reads status before the identical keyed request. |

Canonical IDs: `CP09-IOS-STATEMENT-01`, `LG-S-recipe-02`, `CP07-SHOWCASE-LINKS-01`. Proposed state **source-fixed**, with scoped installed-fixture evidence; independent iPhone correction review pending. No whole-row deployed certification. The numbered row134 and previous candidate supplement now point here rather than carrying the rejected statement claim.

## Verification

| Check | Result |
|---|---|
| Real compiler/entry/response focused tests | 10/10. Initial/no-op, edited text/blank, fallback distinction, Design merge/stale override, server canonical response, uncertain exact-key retry, missing projection and draft preservation. |
| Same tests against411d40c7 | 2 pass / 8 fail. Product/fixture-shape regressions retained, not renamed PASS. |
| Isolation / operations / freeze | 17 files clean /18 of18 /9813 of9813. Freeze unchanged. Ordinary build also runs its required checks. |
| Changed source lint | 0 errors; same three inherited verseNav hook warnings, confirmed by linting the old source. No new lint failure. |
| Legal | Exact committed verseNav binding verified. Same four inherited readiness issues: release prerequisites, terms selection, privacy selection and release evidence. Activation remains false. |
| Fixture and ordinary Vite/Capacitor/Gradle | Both passed on producte4666d7c4 after check_go grants. |
| Evidence validation | `candidate-correction-evidence/receipt.mjs` passes source/tree/input-hash/installed-artifact/preservation/fixture-exclusion assertions without phone operations. |

The original5/5 suite's statement cases were a **fixture deficiency**, not proof of real-entry correctness. No unrelated baseline test was rerun or relabeled. Two harness mistakes are retained in `retained-failures.md`: malformed read-only selector quoting, and trying to open a covered Verse menu after Save had already returned to the panel. They do not replace or erase failed product evidence.

## Android install and preservation

Fixture APK SHA256 `072990b51bce914170a67a5fc6a071db2558d0cd46e054a7cddcc4269271370a`, isolated origin `b6-reader-fixture.local`. Three synthetic captures: existing real-shaped entry, automatic panel return after one edited save, current-value reopen. Native inputs are logged; WebView inspection is read-only. Blank, uncertainty and fresh full-entry replacement are I-only this turn. OS font size stayed1.0; prior authorized OS-size checks carry.

Ordinary APK SHA256 `e15190a594e1db7cc99b8fade4a273b3b4069dde3e01268373f1a55aa0a50825`, installed in place27Oct06:41local. Installed APK hash and signing verified; localhost host and all fixture markers absent. Read-only menu → hardwareBack smoke passes. Account30 at `/profile/mr.jj`, session, push identity, localStorage and journal `64cd6a43e576e320d421847e0418c7072e8a8dd9d3bce55115e7ea76739b1b23` (zero rows) preserved. XSRF cookie is absent in the final read, separately recorded; session/push hashes are unchanged. No real business mutation or account switch. Final keyboard closed, font1.0, lock/forwards null.

## Carries, remaining limits and review request

CP09-IOS-RESOURCE-ENTRY-01, Reader About label and the six-file Studio/Reader Back delta are unchanged. Carry #995 and #996 passes at their exact scope, and #1004 Resource/About source passes. Do not infer a corrected iPhone physical pass from those carries. The iMac's next scheduled physical review covers the corrected statement and still-owed Back delta, with existing Resource/About evidence carried as directed.

All18 P-half rows retain their exact UNVERIFIED reasons in [client-candidate-proof.md](client-candidate-proof.md):8,39,46,47,54,67,68,81,85,98,103,110,111,115,133,135,139,140. No reruns, replacements or promotions. The old124/18 inventory and FT/UP/DB aggregate counts are historical scoped figures; row134's rejected real-entry claim is specifically superseded and its corrected iPhone review remains pending. They do not certify completion. Deployed-write/second-device/release-dependent checks stay at their authorized release boundary; other gaps remain on the owner's review list. TalkBack/VoiceOver and uncoached usability remain unverified. Migration2/4/5, release item14 and E1/E2 remain release prerequisites. Server `SR-ADMINCONFIG-FROZEN-ECHO-01` remains its P3 disposition; this client tolerates that echo.

MAIN UI TOUCHED: **none**. VERSE DIRECTION: D3/D7/D8 advanced only for truthful statement current value, saved result and panel return; accepted scheme, shell, typography and layout remain. Skills-used: Impeccable08d5b470 `harden`, `clarify`, `adapt.native/android` and `craft-floor` changed the decision from optimistic request echo to canonical result and a guarded unchanged action; artifact editor/projection plus3captures; validation10tests and native flow. Required operate/distill/layout/typeset sections and Vercel command063bee94/rules434b7f91 read as text; no hooks/launcher. Android phone skill used for exclusive lock, native inputs and hashed preservation.

Next: one independent corrected-candidate delta review by iMac/server, then the existing assembly/owner release gate. No owner action needed for this source correction; no batch close. CONTEXT FILE: `docs/batch6/agent-context/android.md` at the publication commit named by the relay handoff.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/client-candidate-corrected.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/candidate-correction-evidence/android-install-receipt.json
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp09-final-a16-table.md
