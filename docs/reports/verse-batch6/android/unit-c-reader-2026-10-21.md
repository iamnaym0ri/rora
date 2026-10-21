# Unit C first progress — Reader homes, task destinations and Q10

The shared client is implemented at **106f865e7eff49d7319978dfdf5dffe606ac7715**, but this turn is **blocked on the mandatory server-owned Command Panel freeze** before an A16 install. This is a progress checkpoint, not a Unit C slice, paired physical pass, or owner acceptance. No production action occurred.

## Source and dependency

- Starting slice: `a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2` (its iPhone colour observation remains pending with iMac).
- Exact server `c9963f5161304e60a89c52dc2b8de4c6da66cfdc`, including `d36df7d9` and `3ea20bb2`, merged at `cc8921f0f415b650fad5ea1c33b8b2bad5c44a2a`. Set12 report hash matched the supplied artifact. Server owns the imported backend/shared changes and their release proposal; nothing deployed or migrated here.
- Main implementation `78682df1a74e0f4931e6d7fa94f9a9fad4a8b5af`; final work/home boundary corrections and fixture checks `106f865e7eff49d7319978dfdf5dffe606ac7715`.
- Source tree `071dbe65157983c6d8d21079f8541c56056db570`; frontend `c7b0007d17e00ab2b6053bcf208ee283c08618f8`. Full backend/native/shared/admin trees are in the [receipt](evidence/unit-c-reader/verification.json). Android and iOS native trees are unchanged.

## Implemented [C]

**B6-1.09/.10, D1/D3/D4/D5.** Reading Room opens on rooms and topics, with a shelf below each topic, plus All works, Saved, References and Curator. Broadsheet has a compact official title, lead work, Begin reading icon, Also in this edition, then its catalogue. No masthead or bottom tab bar. The two compositions use the existing Reader runtime, creation-time locked layout, design projection, work rows, discussion, composer and overlays. Desktop/tablet and creator draft previews keep their existing renderers. Title/body/palette tokens remain those of the Verse, including Paper/Ink. The explicit failed-index surface is retained instead of presenting a failed load as an empty topic index.

**B6-1.06/.16/.17/.24, D3/D6/D8.** Both roots use the already proven scroll/keyboard/overlay primitives. Work navigation records list context by Verse, persona and layout. The existing hardware Back layers and Main-origin exit are reused; this is source and browser evidence only for the new roots. Featured-work selection now reaches the work list from either new home. The Add Reference command was broken: reopening an already mounted Command Panel retained its old search, while settling could close its destination. It now selects Resources/create inside the current panel through the existing `onPanelNavigate` callback. No API, creation authority or resource contract is relaxed. The fixture now supplies the server's actual `viewer.canCreate` alongside `canManage` for an owner.

**I6-C-CMD-01.** Failed telemetry reads use a plain local explanation, with permission/rate-limit distinctions and an accessible retry icon. Raw transport/engineering messages are not rendered. The generic task-handoff message is plain language. Eight dedicated Reader task destinations are exercised, plus new work in the layout journeys: identity, curator edit/view, references, Add Reference, featured-work selection, setup and analytics are covered by task cases.

**B6-1.19/.22/.23, owner Q10 21 Oct.** The three definite 400 refusal codes (`invalid_media_bytes`, `unsupported_media_type`, `file_too_large`, excluding whole-request size failures) show **“this file can't be used”** in Main messages, profile media and group avatars. Failed message rows retain their content/journal identity and no longer offer same-file retry, including recovery after restart. Profile/group forms clear refused local selections while preserving the existing profile/group data. A group created with a refused avatar reports the refusal and hands off its created thread once, rather than retrying group creation. Transient failures and whole-body limits retain their previous distinct policies.

## Verification [I/C]

- **23 unique browser cases have passing evidence across focused runs:** first 15/16 exposed Add Reference; the corrected Add Reference passes; final six Q10/home-boundary cases pass; the group-create partial outcome passes. The initial Q10 test harness was corrected to use the same versioned Router module as `NativeFileInput`, and the profile assertion was scoped to its dialog. These harness errors are retained in the debug log, not represented as product passes. Cream/dark and isolated 200% layout containment are browser evidence, not physical evidence.
- **22/22 Node upload-policy/refusal cases pass.** Unknown/transient and whole-body-size outcomes remain distinct; no blind retry is added.
- Existing failed-send persistence suite: **17/21 on both current and a4662cfa MessagesSection source**, the same four inherited source-regex failures. Comparison uses current runtime dependencies with the old component source; it is a source-assertion negative control, not an entire historical-tree test run.
- ESLint: zero errors, ten inherited warnings across touched modules; final new-root lint also passes. `git diff --check` passes. Prepared device scripts parse successfully but were **not run**.
- Legal: only the verseNav frontend binding refreshed. `activationAllowed=false`; four inherited readiness issues, zero source-binding mismatches. No new native/dependency/signing/deploy-guard changes.

## Exact build blocker and next action

`check_go(android-build)` allowed the build. The required `test:command-panel-phase2` then stopped it: isolation **17**, operations **18/18**, freeze **9559/9568**. No bypass was used. The attempted source was `78682df1`; its `READER_RUNTIME_ACTION` handler is byte-identical in final `106f865e`.

**Server action:** inspect the Add Reference in-panel navigation repair against this exact client, then reconcile the nine intended freeze entries: the `READER_RUNTIME_ACTION` body hash and the eight `reader:*` handler-body hashes listed in [verification.json](evidence/unit-c-reader/verification.json). All change from `e77ceb17a960d789` to `4ab9f5d8fdc5f65d`. Publish the exact reconciled server source. No other freeze difference was reported. Android must then merge it, rerun the mandatory gate, build/install in place, and run the prepared new-layout/NR-1 captures before publishing a Unit C slice.

An earlier pre-repair fixture compiled in this turn but was never installed; it is not a candidate or physical proof. The final repaired client has no APK yet.

## Android preservation and physical boundary

Fresh ordinary-app checks at 10:29:16 and 10:30:00 UTC: account **30**, **12 drafts, 0 actions**, identical journal hash `3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304`, exact retained rows, local/durable values, scripts and extracted cookies. Cookie database file bytes changed during ordinary WebView access, while extracted cookie values/count/metadata stayed identical; the receipt records that difference rather than claiming byte equality.

**No install took place, and no new Unit C P2 observation is claimed.** The ordinary app remains the previous installed build. Phone returned to launcher; keyboard, device lock and forwards clear. No account switch, storage clear, system-scale change or real social action occurred.

The twelve PNGs explicitly requested from the interrupted earlier turn are committed with hashes. They are historical Unit B material, not Unit C proof. The two exploratory `unit-b-ready/daylight-keyboard.png` and `daylight-menu.png` remain unselected; the earlier report's `*-correct.png` images remain its acceptance evidence.

## Remaining limits and resume

- **Build blocker B6-C-FREEZE-01** above prevents this turn's required A16 install. New-root NR-1, native Back and physical 100/200% composition checks remain pending on both phones. Prepared capture/scale scripts under this evidence folder are continuation material, not receipts.
- Unit B colour-only iPhone observation is still pending with iMac; all unaffected earlier passes carry by inspected scope. No new iPhone claim or owner acceptance.
- Unit C remains in progress: consolidate the full secondary/task matrix, the remaining legacy Resource utility controls (V18/quiet refresh), creator/Design Studio legacy/V1/V2 round-trips, physical quality and independent review before its slice. This checkpoint does not claim every Command Panel operation or every layout has passed.
- Channel grants/history UI stays Unit D; Showcase stays Unit E. No recipe expansion or lock changes.

**VERSE DIRECTION:** D1/D3/D4/D5/D6/D8 advanced by the implementation and isolated tests above; D10 preserved except the explicit Q10 approval. **MAIN UI TOUCHED:** “owner Q10 21 Oct” only in this delta; “owner Q5 21 Oct” carried unchanged. **NEW SYSTEM:** none. V18 word exceptions: destination rows, type/mode choices and consequential publication/destructive confirmations; Exit Verse is the standing owner exception.

Skill record: Android phone skill used for exclusive access, fresh preservation and cleanup; Playwright skill for isolated browser verification. No new design-kit decision is claimed: composition follows the iMac's approved Q1–Q3 direction.

C:\rw\main-b4\docs\reports\verse-batch6\android\unit-c-reader-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\unit-c-reader
