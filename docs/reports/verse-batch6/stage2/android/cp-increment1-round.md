# Command Panel increment 1 — reviewable client round

26 October UTC / 25 October laptop. VERSE-B6S2 r2, `android-incorporate-server`, execution `android-mvoigcpp-2bm8c`, input #814.

The CP-02 connected prototype and CP-03 foundation are ready for iMac adaptation and server contract/label review. The coordinator's critique is incorporated. The ordinary build is installed on the A16; physical mutation checks used only the isolated prototype. **The design gate is still pending.** No CP-04–07 page family is implemented by this round, and no owner acceptance is claimed.

## Exact composition and review boundary

- Android starting commit: `8bd9a424ff0b170b5a0f19c75c0e51a44c230605`; earlier increment-one product: `86a9781b093edfebb9a758d49e1b199518bbae94`.
- Consumed server: `fb33769f644258913637b24703deca2ccea73210` (#814), merged as `549871a78`. All seven supplied artifact hashes match. Four exact new fixture files are pinned in `tests/fixtures/verse-cp-s2-8/provenance.json`; historical 27 c00ed655 fixtures retain their original provenance. These are **source contracts, not deployed contracts**.
- Product and ordinary APK source: `3fdf8f52c8d57b1ac1ac8389818982e87aaf1bfd`. Later commits change only the fixture harness and documentation. Final isolated native fixture source: `2b39ee7e0` (full SHA in receipt). No Android-native product change this turn. Backend/shared contracts equal fb33769f exactly; the freeze was consumed without regeneration.
- Final report/context commit is the full pushed source in the relay handoff. The client tree and both APK source hashes are recorded in `cp-increment1-round-evidence/android-install-receipt.json`.
- iMac should review increment-one product from its last accepted `01b9bddb`, carrying CP00-IOS-01/02 unchanged. Server should review the client-only delta from `86a9781b`, carrying its #814 freeze and earlier contract verdicts. No broad historical re-review requested.

## Critique disposition

| Critique | Change and evidence |
|---|---|
| P1-1 controls | Verse-scoped `CommandChoice` reuses MobileBottomSheet, with labeled 44px trigger, selected state, focus return and native Back. Token checkboxes, textarea caret/focus/selection. Browser picker captures and A16 `a16-choice.png`; native Back retained Edit resource and returned focus to the trigger. |
| P1-2 failures | Removed left-stripe alerts. Refused changes remain visibly marked **Not saved**, alongside the saved value; no receipt claims success. The draft remains available to correct/discard. A16 refusal and dirty-Back captures. |
| P1-3 authority | Denied/moderator role prototype is read-only, with the reason before the values and no Save/request. Browser denied cases in three schemes. This is prototype exposure, not a new server authority rule. |
| P1-4 completion | Filled primary treatment; role/resource Save disabled until dirty, disabled again after confirmed save. Report resolution ends in a finished state and removes the decision form. Reports can resolve with an optional empty note; a note is not made mandatory merely to create a dirty state. |
| P1-5 receipts/recovery | Role/resource/report receipts name their change; receipts are polite live regions. Typed unavailability offers Try again; uncertain response preserves input and disables Save without retrying automatically. The 503 ROLE_REMOVAL_UNAVAILABLE says “Removing a role that members hold isn’t available yet. Nothing was changed.” Every partiallyApplied retains a message. |
| P1-6 vocabulary | Human role labels replace identifiers; technical Health uses “checks”, explaining check-in versus feature check. |
| P1-7 freshness | Overview names the newest-check date. Health preserves monitoring.reason, lastCheckInBefore and newestAt; stale/outage fixtures cannot imply recent verified health. |
| P1-8 recipes | Reader References, Channel Hub Resources, Showcase Studio materials, and recipe-specific Overview introductions. Existing map keeps O15's Readership / Activity / Audience for its later Insights pages; no Insights page was added here. |
| P2-9–13 | Quieter group headings; Review report heading and content/current consequence; useful About visibility; plausible synthetic names, one owner, black default avatar, ordinary file title and labeled audience; rename explanation, holder count and permission descriptions. |

The accepted panel bar and layout shells remain unchanged. Prototype review controls are harness chrome, not product UI. The native harness's status-bar icons inherit the existing light native style; their contrast over the harness controls is not a product-shell verdict.

Increment-one contract follow-ups are also consumed: a failed `pendingMine` read remains null/unavailable and exposes retry while the shared shelf stays available; partial held-state readings do not invent Awaiting review. Health displays the last-known monitoring boundary without turning it into a successful check. `C6-S2-WORK-HELD` remains queued for CP-05/increment 3; it is not implemented here.

## Verification and raw failures

| Evidence | Result and practical limit |
|---|---|
| C/source input | Seven validated hashes, four new fixture byte comparisons; no changed file has an outstanding existing legal binding. `activationAllowed=false`. |
| I/focused commands | **58/58**: previous 56 plus definite role-removal unavailable and held-upload read failure. Includes Main Q13 default-label equality. |
| I/freeze and declarations | **9603/9603**, declarations **18/18**. CP03-FREEZE-01 accepted by #814 and consumed. No local freeze edits. |
| I/execution | **145/149** on current code: same four inherited failures: APPROVE/DENY shared arm, attention auto-dismiss, H09 Deny survives, H09 local refusal. They remain product/source-assertion investigation items, not new passes. Windows direct ESM invocation initially aborted before assertions; existing URL loader was used. |
| I/Phase 8 | **407/408** locally: Windows cannot execute the grep-based partial-message assertion correctly (first grep unavailable; then Git grep loses the escaped parenthesis). Both raw attempts retained. A separate Node source assertion checks every partial call and both response lists; it does not relabel the suite 408/408. Server #814's Linux 408/408 is carried only for its exact earlier source. |
| C/lint | Changed product files have no errors or warnings. Test entry retains two Fast Refresh export warnings. |
| I/browser | Five connected journeys, three schemes, **64 captures**, no runtime errors/external requests. Includes normal/dense/empty/long/130%/200%/denied/unavailable/unknown/pending-read-failure/outage. Captures resolve under this worktree. Before evidence remains in `cp-increment1-evidence`; new captures are in `cp-increment1-round-evidence`. |
| P2/installed fixture | Native role entry without keyboard, tap/type, swipe to Save, save, nested Back and re-entry; picker native Back/focus; narrowing refusal and unsaved Back/discard; report resolution and return; stale Health. Three requests total, all `/__cp02/*`, in memory; zero blocked external requests. This is not database persistence proof. |
| C/P2 ordinary artifact | Gated ordinary build passed. 152 packaged web assets exactly match the built directory; signing unchanged, bundle guard clean; CP02 marker/routes absent; installed APK hash exact. |

The 130%/200% renders are browser fixture scale variants, not a claim that the owner's phone text settings were changed or certified. iPhone touch/keyboard/Back remains iMac work. The full CP-09 fresh server read and persistence chain remains outstanding for each page family.

### Harness failures retained

The first isolated APK copied an older CP00 fixture from `dist-mobile`: Vite had written CP02 into `dist`. The installed-origin read detected the missing CP02 marker before any test action. It did not touch the ordinary origin or account. The fixture build now explicitly writes `dist-mobile` and refuses a missing marker before Capacitor sync. A subsequent native harness iteration enabled the existing native keyboard flag; another added viewport-fit and safe-area padding after the initial A16 capture showed overlapping harness controls. These are fixture-only repairs. Raw build logs and early captures remain, and none are counted as the final physical proof. The final fixture APK is the only fixture source in the receipt.

## Android receipt

- Ordinary `C:/rw/verse-s2-out/s2-cp-inc1.apk`: SHA256 **770578d2f2a258984bb8a2e297a1fd8f8d604c6fd496361639dc951958e5f142**, source 3fdf8f52c, 25,116,494 bytes. This is what remains installed.
- Final fixture `C:/rw/verse-s2-out/s2-cp-inc1-fixture.apk`: SHA256 **383238e16e77b6aa1d3fd0b335e6e8e960c061c9ee2837a43748828d6faa151b**, source 2b39ee7e0; separate `https://b6-reader-fixture.local` origin. Never a release artifact.
- Every build/install had `check_go=true`. Lock holder was `android-managed VERSE-B6S2 android-mvoigcpp-2bm8c`; released at 00:40:18Z, no forward, keyboard off.
- Fresh ordinary preservation: account **30**, zero drafts / zero pending actions at both boundaries; journal **64cd6a43e576e320d421847e0418c7072e8a8dd9d3bce55115e7ea76739b1b23** unchanged; localStorage and session/push-cookie hashes unchanged. Only the XSRF cookie rotated at ordinary startup. No logout, account switch, uninstall, data clearing or network change. Returned to `/profile/mr.jj`, same surface as found, no alert/dialog. Private ordinary screenshots stay local; committed screenshots are synthetic fixture content only.
- Certificate SHA256 **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556**. Physical mutation proof never used the real account.

## Register proposals, gates and next action

CP-02/03/09 remain **in_progress**. Propose retaining scoped **source-fixed** for LG-ALL-TERM-02, LG-ALL-RCPT-07, UX-ALL-RCPT-01, LG-ALL-res-01/04/08 and LG-C-recipe-03; record the ordinary install and the specific fixture observations beside those states, without claiming their whole end-to-end requirement is installed/verified. UX-ALL-STATE-01 and LG-ALL-DIAG-02 remain in progress with the new state/freshness evidence. LG-ALL-AUD-03, LG-ALL-SETUP-01m and LG-ALL-SVC-01 retain their limited mechanism repairs; family completion remains outstanding. CP00-IOS-03/Q13 is source-fixed and packaged; its explicit label observation on iPhone is still requested. Canonical register is coordinator-owned.

Next: iMac adapts this increment and publishes round-parity with native touch/keyboard/scroll evidence; server publishes round-contract for labels/result handling and consumes the separate CP04-CONTRACT-01 request (#812) on its next authorized turn. Coordinator reviews the changed renders, then arranges the one owner prototype review. **Do not implement page-family UI until DESIGN GATE PASSED.** No release candidate or CP-10 promotion.

Server SR-D55-01 now has the #814 refusal fix in source, independent review pending. SR-CE9-01 invite logging remains the server's review finding. Production, migrations 1–3, W-2 enablement, O16 facts and the release grant remain outside this turn; merging their source does not apply them. WORK-HELD remains increment 3; W-3 deferred. No new owner action is needed for this handoff.

**VERSE DIRECTION:** D3/D4 nested Back and D12 accessible 44px controls advanced with installed fixture evidence; per-recipe schemes preserved. **MAIN UI TOUCHED:** owner Q13 25 Oct, prop only/no visual change, carried from increment-one product; no additional Main edit this delta.

**Skills used:** Impeccable08d5b470 operate/distill/clarify/layout/typeset/harden/adapt.native/android plus craft-floor before edits: changed ambiguous metadata into current values, refusal/unknown states and a read-only denied view; artifacts above, validated by58 focused tests,64 captures and native actions. Vercel063bee94/rules434b7f91 command.md: persistent labels, aria-live result and focus-return sheet. Android-phone skill: exclusive lock, freshly located native input, origin isolation and hashed preservation. Playwright skill: isolated browser journeys. Text-only kit; no launchers/hooks.

CONTEXT FILE: `docs/batch6/agent-context/android.md` @ the full source commit in the handoff.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-increment1-round.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp-increment1-round-evidence/
C:/rw/main-b4/docs/reports/verse-batch6/stage2/command-panel-experience.md
