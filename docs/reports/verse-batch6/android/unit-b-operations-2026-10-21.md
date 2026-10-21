# Unit B: Reader operations and command handoff

21 October 2026 UTC / 20 October Central. Task `android-incorporate-ios`, execution `android-mvhekj4v-sgmff`. **Client progress, not a slice or a release.** Ink Archive home composition remains held for the owner's Reader checkpoint.

## Source and inputs

Implementation source: **SOURCE_PENDING** (receipt will pin the executable source and trees). Parent `6e5a0d72c0545706600f7ccc3fa2bee2c1d61bf4`; branch `android/verse-b6`, base `dec33f2181d378b97cae4d62e7281a672d27692d`. Existing `output/` and `.playwright-cli/` scratch preserved and excluded.

Fetched and consumed, without merging their product trees:

- iMac `7ada720554bd217165782d52288ec754eae5fd40`: I6-PHONE-01–08, Unit A phone report and previous boards. Work-start/list-return/Focus findings map to the prior frame repairs; they still require physical observation of this client. iMac owns the outer-WebView pan repair.
- Server set 2 `9ef733b73dc00ec153b0e642eaaa6c3506fe0516` and set 3 `c0e456cd47c85d0069b63ed6ba9fe89369024d91`: C6-SETUP, C6-CMD.R L1–L5/L8/L9, C6-OP.1, C6-ID.F2/F4, SH-1 and C6-OPS. Their backend repairs are not deployed; the local backend remains the base tree. New behavior is exercised only in isolated fixtures.

Moved: **B6-1.02/.03/.04/.05/.06/.07/.11/.16/.17/.19/.22/.23/.24**, all still in progress. Implementation, independent review, installation, physical observation and owner acceptance remain separate.

## Repairs [C, I]

- **Command → editor handoff:** the old 160ms retained closing modal left the new editor inert, causing early typed text to disappear, then restored focus to the launcher. Ink's phone command page now releases immediately and does not steal a new interaction's focus. A failing identity/composer fixture reproduced this before the correction. Main and desktop behavior retain their existing paths.
- **L1/L2/L9 setup:** archive setup reads `runtime.setup`; the panel overlays `setup_progress.commandId` on historical compiled tasks and uses the server projection as Reader completion authority. `reader:feature-work` reaches the existing archive list. `reader:view-setup` opens the panel's setup page directly, so home suppression cannot hide its destination. Creator/configuration locks remain intact.
- **L3/F4 share:** uses `runtime.share.archiveUrl`, never WebView localhost. Cancel does nothing. Successful share/copy is followed by the owner-only completion upsert and a runtime reread. Completion failure is reported separately from successful sharing. An older backend without the canonical link yields an explicit unavailable result. Per-account persistence of home-checklist dismissal remains open.
- **L4/L8 identity:** saves `reader: { displayName, description }`, preserves explicit empty description all the way through the Reader renderer, and reconciles config/notes independently. Confirmed parts update the runtime; failed parts remain in the editor. The same unresolved config payload retains its key. A successful config is not resent when only notes need retry. No single success covers partial failure.
- **L5 curator:** profile and favourites settle independently. A completed profile updates its projection even when favourites fail. A confirmed avatar finalization clears the staging reference, preventing later discard from treating that confirmed avatar as a draft. Ambiguous avatar-finalization behavior still needs the server's isolated proof; this does not close the entire media lifecycle finding.
- **Dirty state:** archive identity and curator Cancel/Back ask before discarding changed fields, retaining committed halves. Stacked Reader confirmation dialogs isolate the editor and only the active layer handles Escape.
- **C6-OP.1 create:** a fresh UUID and exact create metadata are durably preserved before POST. In-flight submission remains fenced. A returned post id is preserved before its follow-up read. Ambiguous outcomes keep the original request across reload/navigation and disable editing that request. Another click performs only a read; it never resends. Definitive pre-commit rejections permit correction. A failed status read never discards the original operation. **B6-OPS-01 below remains a serious recovery limitation.**
- **SH-1 discussion:** native Reader read-only capability hides creation/reply/edit affordances while retaining readable threads and the existing allowed Delete. A typed `comment_muted` refusal disables further writes and keeps the draft. Main callers retain their own `mainSurface=true` path. Existing native-edit read-before-retry recovery is carried, not replaced.
- **C6-OPS access loss:** definitive runtime 401/403/404 clears retained runtime/work/resource projections and wins over concurrent successful list reads. Local drafts and pending publication evidence remain. Ink no longer announces loading after that definitive failure.

`emitVerseEnter` is unchanged. No automatic create retry was introduced. Forms and discussion continue using the existing keyboard inset contract; no second native bridge or viewport inset was added.

## Verification and build gate

- **I:** 14 browser scenarios cover the existing frame/position/Focus/menu/D5/V1/unbound cases plus partial identity save, command-to-editor typing, dirty guard, uncertain create/reload/no resend, muted discussion, 320px/28px large-text simulation, canonical sharing/cancel, old-manifest setup dispatch, curator partial save and definitive denial. The final affected cases were rerun after corrections; see the receipt for exact run outcomes. Browser dimensions are not phone evidence.
- **I:** 12 Node checks pass: scroll restoration/Main origin, comment capability, continuation/access denial, status-first retry/cancellation. ESLint passes for changed JS/JSX. `git diff --check` passes.
- **C:** legal integrity reports only the four inherited readiness failures. No changed path is a bound legal source; `shared/legal/release.json` stays untouched and `activationAllowed=false`.
- `check_go(android-build)` returned **go=true**. `npm run build:mobile` stopped at the mandatory server-owned freeze, before Vite/APK assembly. Final focused freeze: **9516/9527**, eleven differences across three intentional changes: new `reader:feature-work`; `reader:view-setup` now an embedded setup destination; carried EXIT_VERSE body hash `00e6b195c6899b75` → `916f17fd37f68b53`. The frozen inventory and its annotations must be reviewed/reconciled by server against this exact client. No bypass, regeneration in server territory, APK, sync or install occurred.
- **Not independently reviewed, not installed, not P2 accepted, not owner accepted.** No full-build success is claimed.

## A16 Aesthetic study [physical Android only; P2 incomplete]

Native touch sequence, 01:09:35–01:10:21 UTC: Main `/main/verses` Joined → freshly located Aesthetic Enter → `/verse/aesthetics` → freshly located `Exit Aesthetic verse` → `/main/verses` → native HOME. No post/media/social controls were activated. Device Samsung SM-A166U, Android 16, 1080×2340, CSS 384×832, density 450. Exclusive lock held for the sequence, released afterward; no adb forward remained.

The change of place is visible: Main's Hub is replaced by Aesthetic's own top identity/type hierarchy, coral accent, navigation destinations and immediate visual collection. Its own bottom navigation and clear top exit belong to that space. The transferable principles are a whole-screen identity, a primary activity visible on arrival, controls suited to that activity, and a discoverable exit. **No Aesthetic palette, assets, labels or sparkles were copied into Reader.** This baseline sample does not certify every Aesthetic journey or this new client.

Fresh APK pull: `398947a5c55152d5ec8be237fe41629940cb0503f9632c52bc2e2c9cb7d1d909`; signer SHA256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`; version1.0.0/code2, lastUpdate2026-10-20 14:45:42. This equals the recorded executable `7e5e51fa99dde20e50f9a0d1945720ea3e38c9da` artifact.

Before/after account30: **12 drafts, 0 actions**, exact journal SHA256 `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304` unchanged. No logout/account switch/storage clear/network change/install. Phone returned to launcher. Screenshot kept locally rather than published with members' images: `C:\rw\main-b4\output\b6-aesthetic-baseline.png`, SHA256 `62fe920f70d4c2884cc2aa5ac8d9e063ea34ee141d285b4c9befabd4c300b271`.

## Main and direction boundary

**MAIN UI TOUCHED: none.** No Main file changed this turn. `MainCommentsSheet`, `LookIntoWorkDiscussion`, `VerseEngagementHost`, `ProfileVerseLibrary` all pass `mainSurface=true`, preserving their controller behavior. `ReaderDiscussionEntry` gains an optional `canEdit=true` prop; all Main callers keep the previous default. Native Reader passes its server capability. The renderer markup/styles used in Main are otherwise unchanged. Existing source comparisons and scoped integration tests are not a full Main physical regression review.

**VERSE DIRECTION:** D3/D6 advanced by actual setup destinations and uninterrupted editor handoff (C/I); D1/D5 by distinct identity/description preservation and carried two-configuration fixtures (C/I); D8 by typing, dirty/partial outcomes, read-only controls and large text (I); D9 by the Android Aesthetic study (physical baseline, paired iMac study supplied separately); D10 by Main call-site/diff tracing (C). D2/D5 entire-surface themes, D4 nine distinct compositions, D7 Studio round-trips and final D8 parity remain unaccepted.

**NEW SYSTEM: none.** Repairs to existing Reader runtime, command providers, recovery draft and shared discussion controller only.

Skill record: local `rora-android-phone` skill (no version declared), native target inspection and exclusive device ownership for the Aesthetic study; outcome and exact preservation above. Existing Playwright skill used for isolated real-runtime tests. No new design-kit decision or vendor installation this turn; previous pinned Impeccable record carries unchanged.

## Remaining dependencies and serious limits

| ID | Requirement / reason / consequence / next action |
|---|---|
| B6-FRAME-01 | .03/.04/.05/.16/.17: server must reconcile the exact three freeze deltas above. Until then the mandatory Android build fails, so no dev install or new physical slice evidence is possible. |
| B6-OPS-01 | .11/.23: the current authorized Reader work-list projection omits `metadata.readerIntake.key`; a title match or absence in a 48-row page is not a receipt. Unknown creates without a returned id remain preserved and paused, blocking a new create on that draft. Server must specify/prove safe status identification or deployment-bound explicit same-key replay before this can meet the Stage 1 recovery bar. Never auto-retry. |
| B6-FRAME-02/.08 | .04–.07/.22/.24: Android still runs the base, not this source. Both-phone work-start/list/Main return, hardware Back, IME/composer, Focus and large text remain. The Aesthetic study is not substitute Ink evidence. |
| B6-FRAME-03 | .16/.17: remaining panel/task pages, comprehensive dirty-state tracking, legacy controls and serious-operation ledger still need completion. Reports/Restricted and Channel/Showcase work stay in their later units. Home setup dismissal remains session-local. |
| B6-FRAME-04 | .08: Ink home composition waits for the owner's Reader answers; no expansion to other layouts before the slice review. |
| B6-FRAME-05 | .19/.23: F2 is answered by set3: navigation-seeded name/font and neutral cold title are client-only; no new earliest-title endpoint is required. Whole-surface loading/error identity remains unfinished. |
| B6-FRAME-06/.07 | .11/.18: complete recovery/media lifecycle and legacy/V1/V2 creator/Studio round-trips remain. Rendering compatibility alone does not close them. |

Resume at [Android index](../index.md#android), then [ledger](../ledger.md). Consume the exact server freeze/contract response; complete the held home and phone proof before publishing `client-slice`. No owner question or production action is requested by this checkpoint.

C:\rw\main-b4\docs\reports\verse-batch6\android\unit-b-operations-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\unit-b-operations
C:\rw\main-b4\docs\reports\verse-batch6\ledger.md
C:\rw\main-b4\docs\reports\verse-batch6\index.md
