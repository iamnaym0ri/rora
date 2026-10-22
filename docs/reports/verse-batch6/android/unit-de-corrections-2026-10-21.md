# Unit D review corrections and Unit E secondary journeys

Task `android-address-slice`, execution `android-mviphuc9-tpjh6`. Branch `android/verse-b6`; started at `2d7a55ff5238d9b882c7525a84615b5dcfc258fa`. Product source: dbd2bca882b0076da484282d434424b0ea32f600 (pinned by the documentation child). No server merge this turn. The existing integrated server remains `432aa60801ad3d789c9350e91a1079c8f82616e2`.

This is **client-progress**, as requested by the coordinator, not a replacement slice verdict. No build, install, phone input, production mutation or deployment occurred. The next build depends on one cumulative server freeze reconciliation. Independent review, installation, physical observation and owner acceptance remain separate.

## Exact input and carried evidence

The iMac's #702 reviews `445447c031fa76975965d89659258683d954075d` (product `bd9b9c9e0d2a222de8ab7f28aa38e15823ef69b6`). Fetched review source `4fe165ef3d522e25edd59715eed0dfef80700355` without merging it. Four supplied report/receipt hashes match; see `evidence/unit-de-corrections/review-inputs.json`.

That review closes **I6-C-STUDIO-01 and owner Q12**. It does not clear Unit D: I6-D-INPUT-01, ICON-01, UTILITY-01 and PROFILE-01 are its four acceptance defects. Unchanged Reader and Creator colour proof carries only at its original exact source. No claim of fresh P2 is made here. Historical Android ordinary APK `c51f271f23757b0c25e3b65b07d663b7876365cc8e8c760712ac8161ba050034`, account 30 / 12 drafts / zero actions, remains historical; inspect fresh before next install.

## Implemented corrections (C; isolated proof I)

| Finding | Repair | Boundary |
|---|---|---|
| I6-D-INPUT-01 | Hub Send, attachment, GIF and history controls have explicit 44px boxes and zero inherited em padding. | Hub phone selectors only; all three layouts, two schemes, 100/200% fixture text and shortened viewport. |
| I6-D-ICON-01 | GIF Close SVG consumes the Hub foreground through `stroke: currentColor`. | The shared Main GIF rules remain unchanged. Fixture asserts computed glyph contrast at least 3:1. |
| I6-D-UTILITY-01 | Create/edit room and channel Cancel/Save, profile Save/Cancel/Reset use named icons. | 44px targets. Consequential creation/archive/confirmation actions and Exit Verse retain words. |
| I6-D-PROFILE-01 | Profile portal is hosted inside the existing Verse runtime, receives the existing compact presentation projection, and uses that runtime's visible viewport and safe insets. Existing `useVerseFieldReveal` handles the profile scroller. | No second native inset bridge or iOS edit. Background inertness follows the portal's ancestor siblings. Hardware dismissal first closes a confirmation; pending saves cannot dismiss the profile. Personal canvas remains distinct from Verse profile chrome. |
| F6-D-FORM-A11Y supplement | Four management forms associate labels with input/select ids via React `useId`; create-room checkbox has a 44px row. | No endpoint, capability, payload or saved field changed. Four intentional command-freeze helper deltas. |
| E-LEGACY-01 | Unbound hero/background previews can be repositioned only while a new upload draft exists. Existing images no longer offer an ineffective drag or keyboard edit. | No position-only endpoint or new Studio coordinate; stored media and layout locks retained. |
| E-LEGACY-01 failure handling | Ambiguous upload retains the selected file and changes the next action to a current-state read, without another upload. Held admission stays pending. Failed current-state reads do not claim a successful check. The exact Verse design endpoint opts into local error ownership, preventing a duplicate global service dialog. Phone upload controls now meet the 44px floor after the isolated probe measured 34px. | Local selection survives while the panel remains mounted; this legacy uploader does not gain a durable file journal or new receipt API. |
| E-CREATE-RECOVERY-01, partial | A saved create attempt checks its existing `main_post` receipt. A matching committed receipt supplies only the id for an authorized native work read. The Main projection is never rendered; moderation state is explicitly unknown. | Missing, foreign-key, malformed, denied or unavailable results cannot authorize another create. See unresolved release/replay condition below. |
| E-COVERAGE-01 | Native Showcase discussion and material utility controls use accessible icons; composer and reply utilities remain 44px. Native author fallback and utility glyphs use readable Verse colours. | Shared discussion comment export defaults to the previous worded Main rendering. `.sw-phone` scopes the changed presentation. All three layouts retain their separate navigation/composition. |

Requirements advanced: B6-1.04, .05, .06, .13, .15, .16, .17, .18, .19, .22, .23 and .24. These are implemented or in progress, not independently verified on this source.

## Verification

Final counts and commands are in `evidence/unit-de-corrections/verification.json`; raw final logs and selected screenshots are beside it. The new fixtures run at **414×896**, with **414×508** keyboard-visible bounds, two existing schemes, and 100/200% CSS text. Profile tests additionally inject 47px top and 34px bottom insets. These are **I**, not native keyboard, OS text-size, touch or P2 evidence.

- Hub correction suite: 14/14, plus a final 4/4 management supplement that includes all four room/channel forms. Three layouts × two schemes cover composer boxes and GIF contrast; four profile cases cover every exposed text/numeric Canvas field, inset clearance, dirty guard, Back and inert cleanup; four management cases cover actual field labels and utility targets.
- Showcase: 44 unique cases have passing scoped proof: 37 broad passes + 6 corrective passes (three overlap) + 4 new legacy phone cases. The broad run had two failures and one not run; the delta closes those exact cases. This is not a claim of one all-green full-suite run. Covers Creator's three locked projections; work inputs/statement fields; status-first recovery, denial, stale/held media and operations; six layout/scheme secondary journeys and member/visitor filtering; all nine legacy/V1/V2 Studio combinations, plus held and ambiguous unbound images.
- Node operation boundaries: 11/11. Changed-source lint: zero errors, four inherited warnings. Legal bindings refreshed only for axios.jsx and verseNav.jsx; activation remains false with the four inherited readiness issues. Mandatory isolation: 17 files; operations: 18/18; freeze: 9556/9562. Command freeze remains an intentional **failure**, not a waived pass.
- Main source files are unchanged. `MainCommentsSheet.jsx` still consumes `ShowcaseDiscussionComment` with its default `iconButtons=false`. Native receipt-local errors require a separate explicit flag and exact receipt URL; ordinary Main callers retain their existing global outcome handling. The runtime host prop change is a Verse integration seam only.

The fixture initially assumed member/visitor menus had search and visitors had a resources page, and timed out. Their short role-filtered indexes intentionally omit it; the corrected test checks their actual destinations. Earlier fixture mistakes selected an unopened Canvas or an unselected channel; those failures were not product evidence. Visual/contrast checking found a low-contrast Showcase fallback avatar and discussion glyphs, now covered in the final cases. No failed run is reported as passing.

## One cumulative server reconciliation / unresolved work

1. **B6-E-FREEZE-02 + D form helper delta — server action, build gate.** Reconcile exactly six comparisons against this product: new `showcase:edit-statement`, command count 201, and `viaImportedHelper` gaining `useId` for `sheets.createChatroom`, `sheets.editChatroom`, `sheets.createChannel`, `sheets.editChannel`. The SC-3 command was already implemented in `839f98c2`; this turn's four additions are label-id helpers only. No local baseline regeneration. Re-run mandatory isolation/operations/freeze on the combined source before any build.
2. **E-CREATE-RECOVERY-01 — partial, server/client release integration.** Committed receipt recovery is implemented. Safe same-key/same-payload replay after `operation_not_found` still needs a trustworthy distinction between the old deployed API and the B6 receipt implementation. Current contracts mandate B6-only replay but publish no runtime capability gate. Do not hardcode a moving release hash, infer safety from a missing receipt, or ship a development environment flag. Server/coordinator must resolve this alongside the freeze; client then integrates the agreed trusted release boundary. Until then the immutable attempt remains and no resend occurs. This is a Stage 1 completion limit, not deferred refinement.
3. **P2 / E-COVERAGE-01 — next Android turn.** After the approved reconciliation, build the current commit under `check_go`, inspect fresh preservation/readiness, install in place, and run the full A16 D-fix + E matrix. Include Hub profile and extra forms, Showcase all layouts/two schemes/100–200%, secondary inputs, Studio and return journeys. Prove release artifacts exclude fixture hooks; restore an ordinary artifact and account state. Publish the final slice for the iMac's remaining review. iPhone/profile/keyboard acceptance cannot be inferred from these fixtures.
4. F integration/candidate, exact combined R, release authority, both installation receipts and owner acceptance remain later gates. No new schema or native change was required here.

## Direction, scope and resumption

**VERSE DIRECTION:** D1/D2/D5: configured Hub profile chrome and Showcase secondary colours; D3: profile confirmation/Back isolation; D6: named management utilities and role-filtered destinations; D7: unbound/V1/V2 editing round-trips with locks; D8: 44px targets, readable glyphs and contained fields; D10: Main presentation retained. Evidence C/I only for this delta; paired phone D5 remains due. D4 distinct layout composition carries from the existing three Showcase roots, not a new design decision this turn.

**MAIN UI TOUCHED: none this turn.** Prior owner Q5/Q10/Q12 approvals carry unchanged. **NEW SYSTEM: none.** Existing viewport, presentation, journal and receipt contracts are reused.

**V18 exceptions:** worded Create room/Create channel, Archive, Apply replacement/Add image, Confirm delete, Discard changes/Keep editing and other consequential confirmations retain the decision's meaning; worded Exit Verse stays last in every Menu index. Navigation destinations and Canvas configuration choices keep text labels.

**Skill use:** `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`, local unversioned copy, used for isolated real-browser verification and screenshot review. No new design-kit download or design decision based on another skill this turn.

**CONTEXT FILE:** `docs/batch6/agent-context/android.md` at the publication commit. Fresh sessions read it first, then the Android section of `docs/reports/verse-batch6/index.md` and this report.

C:/rw/main-b4/docs/reports/verse-batch6/android/unit-de-corrections-2026-10-21.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-de-corrections/
C:/rw/main-b4/docs/batch6/agent-context/android.md
