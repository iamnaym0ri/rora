# Corrected candidate c0d3fcfe — independent iPhone review checkpoint

**Retry a2 completed:** [physical delta review](client-review-c0d3fcfe-physical.md) records the scoped REVIEW-PASS, two development installs, exact preservation and remaining limits. The earlier blocked attempt below is retained unchanged as history.

Task `imac-review-client`, execution `imac-mvqmhsln-g9t58`, cause #1006 `3c441b65-aefc-458f-bb6e-76d9f87eee5a`. Exact candidate **c0d3fcfe87218dab71cf06289ac8adc9772bcf5c**, product **e4666d7c4431f32ec3526dc22dd2951852837e6c**, delta from **411d40c7490cbd5a4d65026f194eb1ff655f522c**. Full source fetched from origin into `.b6-builds/client-review-c0d3fcfe`; review documents remain on `ios/verse-b6-s2`. No shared-client or native product edits.

**BLOCKED on iPhone UI Automation authorization. Source and isolated correction review passes; the physical delta is not certified. This is not a client-review pass, installed candidate receipt, or owner acceptance.**

## New source and isolated evidence

C/I: The corrected statement reads `rawPayload.verse.manifest.builderSurface.tagline`. An unchanged Save is disabled and its callback returns before allocating an operation, idempotency key or request. An edited save consumes only `data.verse.compiled_payload.manifest.builderSurface.tagline`; the stale frozen response column cannot override it. The confirmed compiled projection is passed to `applyVerseUpdate`, so a fresh entry and reopened editor show the canonical text, including an explicit blank. Missing compiled confirmation retains the draft and key and shows uncertainty without a success receipt. An unresolved operation retains its key/payload and explicit status-first retry.

The candidate's **10/10 real-compiler/actual-callback tests pass independently** (`statement-tests.txt`). These cover initial value without builder_config, unchanged Save/no write, edited text and blank, fallback distinction, Design update/stale echo, canonical response winning over request, uncertainty/retry, missing confirmation, and restored unsaved drafts. The supplied old-source **2/10 pass, 8/10 fail** record is carried by its verified artifact hash; not rerun or renamed. The earlier iMac's independent **1/5 pass, 4/5 fail** and the old misleading synthetic **5/5** remain in #1004. No DOM, React lifecycle, HTTP, database or touch proof is inferred from these callback tests.

### verseNav removal and every remaining builder_config consumer

C: `applyVerseUpdate` now merges the response's compiled payload without copying the raw frozen column. The complete source inventory is `builder-config-consumers.txt`.

- Creator, Main owner-description, Reader identity, statement and legacy Design/reset references are **request transports**, not reads from the updated client payload. They are unchanged.
- `commandInformation.verseDescription` retains an old-config fallback, but current compiler route features provide the recipe subtitle/description first.
- `commandRegistry.resolveArchetype` and `resolveNavigationSkin` prefer compiled manifest fields; their raw-config reads are fallbacks.
- Legacy Design reads `verseManifest.recipe.designProfile` and refetches after save. Design Studio's runtime host reloads the exact current URL after confirmed Apply and bootstraps the canonical state. Neither uses `applyVerseUpdate`'s former raw-column copy.
- Appearance image/position callbacks use `applyVerseUpdate` for the compiled projection and then re-read `/design/visuals` for their field state.

I: **3/3 additional independent tests** compile Reader, Channel Hub and Showcase, execute the actual `applyVerseUpdate`, `verseDescription`, `resolveArchetype` and `resolveNavigationSkin` callbacks, and inject a deliberately stale builder_config. Each recipe keeps the current description, archetype, navigation and compiled design profile with no raw builder_config in the client projection. See `consumer-projection.test.mjs` and `consumer-projection-tests.txt`.

C: This conclusion does **not** assume a live census that every Verse is canonical. `verseService.js:8413` supplies the runtime projection in the entry response (line8485); canonical errors fail closed and classified legacy/pinned/predefined fallback uses stored compiled payload. `compiler.cjs:1294` embeds the current builderSurface. Both admin-config branches provide a compiled response: the canonical path re-reads after its mutation; the legacy path writes `builder_config` and `compiled_payload` together (`verseService.js:19007`). No production database or configuration was inspected.

### Source identity and legal binding

C: All **six supplied artifact hashes match** the fetched candidate. Exactly three product files changed from411d40c7: `ShowcaseHost.jsx`, `ShowcaseStatementEditor.jsx`, `verseNav.jsx`. `shared/legal/release.json` has exactly one JSON leaf difference: the verseNav binding, independently equal to SHA256 **6b64024ea37594fcf944c257c3ca5d09c77565dfe4ce88ebd252c89ed33e02bb**. `activationAllowed=false` remains. The prior four legal readiness limitations carry; the full historical suite was not repeated.

Native tree **3c19c1672ae73f92c270ef583e5d9100c39490c8** equals FINAL ios95ae9d777; backend and shared/contracts equal FINAL server5f938b1e. Android native and Main are unchanged. The six Studio/Reader Back files equal3c5c32d3 byte for byte. Resource/About corrections equal411d40c7. See `source-verification.json`.

## Carried evidence — no repeated historical testing

- #995/#1001: six-file Studio/Reader Back source pre-review, **7/7** focused tests and earlier fixture build. **Physical gestures were never passed** and stay owed.
- #1004: Resource edit entry resets to0 and restores distinct detail725/list410 anchors; Reader About label follows capability/recipe without expanding authority. Independent source/callback pass carries. Raised-OS physical Resource and About observations remain owed.
- #996 and earlier #950/#962: completed ce76 CP09 and family phone checks, **28/28** and **11/11**, 12-page normal OS **50→67→50**, CSS200 separately, prior native frame/focus/scroll evidence. None certifies the later changed controls.
- #977/#983: corrected final server5f938 review, its attributed disposable proofs and the iMac's independent source/fixture tests. No new D proof, SQL or production access.
- Native completion #1001 and server ios-review #1000 on FINAL95ae9d777 remain valid; no new ios-source is needed.

## Physical boundary and preservation

WDA was started **first**, after reading the context, skill and previous completion state. Exactly one `test-without-building` attempt began **2026-10-27T11:50:35Z**. XCTest itself terminated with **Timed out while enabling automation mode**. Read-only DVT capture `automation-prompt-start.png` shows **Enter iPhone Passcode for XCTest / Enable UI Automation**. No passcode was asked for, entered, or captured; no prompt control was touched. The authorization window ends12:05:35Z. At12:00Z a fresh read-only DVT capture showed the prompt cleared and ordinary Feed visible. Per directive153, work resumed; because the original XCTest process had already exited internally, its runner was started again only after this observed clearance. No restart occurred while the first prompt was visible. The resumed runner again self-terminated after64.546seconds with the same automation timeout. No third start was made. The queued native preservation routine was cancelled before it obtained the device lock; it sent no native input. The completed read-only preservation checkpoint below is the fresh evidence. This recurrence is **CP09-IOS-AUTOMATION-01**, an external device prerequisite, not a product failure.

Fresh read-only preservation while pending: account28, `/rora/main/me`200, underlying `/main/feed`, zero drafts, three failed actions, zero mutations. Journal **2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8**, all row hashes and push hashes equal the previous checkpoint. Durable IndexedDB agrees with localStorage; a private read-only WebKit copy independently confirms exact bytes. No new expiry. The prior three empty-draft TTL expiries remain separately reconciled in #996. Underlying DOM geometry is not a claim that the visible prompt was dismissed.

## Exact candidate artifacts prepared (not installed)

Both full-checkout Vite → Capacitor sync → Xcode Debug builds passed after separate allowed `check_go(ios-build)` calls. Ordinary build required guards pass: isolation17, operations18/18, freeze9813/9813. Codesign verification passes on both app bundles. No existing signing or product native configuration was edited; Capacitor generated six dependency-cache path substitutions in the disposable build checkout only, documented in `generated-build-paths.diff`.

| Artifact | ZIP SHA256 | Assets | State |
|---|---|---:|---|
| Isolated CP09 fixture | `95ec07dca73cf38b8ed699944d9e0be20fbccf443cb8717d8f3d3c878e03a60a` |178|Built, not installed|
| Ordinary candidate | `85f027bc614177c97ebb390ae59adea768a6733cf2e22869f5ca85395f2c989f` |152|Built, not installed; fixture markers absent|

`artifact-checkpoint.json` binds source, hashes, per-asset manifest, signing, origins and the current installed app. The device's installed URL still equals the previous ce76 ordinary receipt, ZIP `96254f12dd6354fb4d138e50a2a5713fa6ae1bd352648cb34d45d7dc9b8b124a`. No fixture was installed, so no restoration install was necessary. The candidate artifacts can be reused for the remaining review if exact inputs remain unchanged, subject to fresh preservation and install `check_go`.

## Final disposition and exact next action

At the end of the authorized **11:50:35→12:05:35Z** window the native capture again shows the XCTest **Enable UI Automation** prompt. **Physical review blocked; no further startup.** No fixture installation, native test input or OS text change occurred. Ordinary ce76 remains in place; restoration is unnecessary. WDA and its owned forwards are stopped and the device holder is released, as recorded in `checkpoint.json`. The system prompt is left untouched; underlying Feed and the intermediate visible Feed capture are distinct from the final visible prompt.

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) says: “If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.” Owner directive153 allowed the one15-minute window and continuing on observed clearance; the original and resumed XCTest processes each terminated internally after roughly one minute. A cleared prompt did not establish working automation. No passcode is requested from the owner or entered by the agent.

**Owner/coordinator action:** resolve the on-device UI Automation prerequisite, leave the iPhone unlocked and idle in Rora, then run:

`relay admin request VERSE-B6S2 2 iphone-observation imac "XCTest UI Automation authorized; iPhone unlocked and idle in Rora for corrected c0d3fcfe candidate physical review."`

The next review reuses these exact artifacts/source passes and completes only the pending statement, six-file Back, raised-normal-text Resource and About checks. If XCTest authorization needs a live runner, the coordinator should arrange that timing with the owner; do not loop startup attempts without that input. No new client code or contract is requested.

## Proposed states and remaining scope

| Finding / canonical IDs | New evidence | Proposed state and remaining limit |
|---|---|---|
| CP09-IOS-STATEMENT-01 P1; LG-S-recipe-02 / CP07-SHOWCASE-LINKS-01, row134 | C/I 10/10 correction tests; consumer proof3/3 | Source-fixed, independently reviewed **at C/I only**; physical initial0PATCH/one edit/fresh reopen still required |
| CP09-IOS-RESOURCE-ENTRY-01; UX-ALL-resources-02/04, LG-ALL-res-02/05 | #1004 exact-source carry | Source-reviewed; raised-normal-OS edit/return pending |
| CP09-ABOUT-ACCESS-LABEL-01; LG-ALL-AUD-02 / UX-ALL-AUD-02 | #1004 exact-source carry | Source-reviewed; phone label pending |
| CP09-A16-STUDIO-BACK-01; LG-ALL-design-04 / UX-ALL-design-02 | #1001 7/7 + exact six-file map | Source-reviewed; clean/dirty/Keep/Discard/opener gestures pending |
| CP09-A16-READER-COMPOSE-BACK-01; LG-R-recipe-01 | Same source carry | Source-reviewed; Cancel/edge/Keep/Discard/panel-search gestures pending |
| CP09-IOS-AUTOMATION-01 | One startup failure and native prompt capture | Owner authorization prerequisite; no product-state promotion |

No newly required client source fix was found. All18 P-half rows retain their exact UNVERIFIED reasons; row134's prior false real-entry assertion remains superseded. Full tier/layout coverage, auditory VoiceOver, synchronized second device and uncoached usability remain unverified. Migration2/4/5, item14, E1/E2 and legal readiness stay release prerequisites. `SR-ADMINCONFIG-FROZEN-ECHO-01` remains the server's P3 disposition. No release or batch closure is claimed.

MAIN UI TOUCHED: **none**. VERSE DIRECTION: D3/D7/D8 advanced at source/isolated level through truthful current values, no-op guard and canonical re-entry; physical changes remain pending.

Skills-used: **Impeccable08d5b470**, text-only `operate`, `harden`, `adapt.native`/`ios`, `layout`, `typeset`, `audit.native` (kit123/123 prior verification carried). Decision: distinguish current canonical raw data from display fallback and refuse to label callback/build evidence as a gesture pass. Artifacts: 13 executable checks and source-map table above. **rora-iphone** native-input/Inspector separation, exclusive `imac-managed` holder and prompt boundary; latest owner#153 overrides the skill's immediate-stop timing with one15-minute window. No launchers, hooks, new dependency or UI edit.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md` at the documentation commit in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/client-review-c0d3fcfe.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/client-review-c0d3fcfe-evidence/
