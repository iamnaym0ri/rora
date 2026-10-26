# CP-05 recovery and CP-04 iPhone corrections — 26 Oct 2026

Task `android-incorporate-server`, execution `android-mvpqcfgx-ooid8`, causation `e8a00d64-284a-478e-b6c1-ecddec3a88c6` (#913). Worktree `C:/rw/main-b4`, branch `android/verse-b6-s2`. Base client `6992502cb33135aa6688c98e70d382483ca026fe`; fetched and merged exact server `e0854ff535a69717833ab50153142b5e11b187fe` (S2-22 at961b472f), merge `674ef5429c919b11e0a88195a100238cb0e5b185`. Seven supplied artifact hashes and backend/shared-contract trees verified in `cp05-installed-evidence/inputs.json`.

Product commits `67587ac9245b874163374a51bf96e5a454b8837f` and `627177e56cac0b7cc59c55b2c32f09b510191e19`; final shared-client tree `007c9b8bffb9237e9a809cab44b56443f2fd7499`. Publication adds reports, evidence and context. Contracts are **source dependencies, not deployed**. Migration #5 remains server-authored, disposable-proven and unapplied, for the release grant.

## Implemented

**CP05-RECOVERY-CLIENT-01 / C6-S2-RES-OPS:**

- Text/link/file additions record the full submitted body and explicit UUID before the first request. Both JSON and multipart use the journal UUID as `Idempotency-Key`. File bytes stay only in the live operation's File reference.
- Recovery calls `GET /verses/:id/resources/operations/:key`. `committed` displays the saved item/review state; `committed_removed` displays removal; `not_found` offers an explicit same-key/same-body retry. That retry performs a new read immediately before sending. Unknown/denied/unavailable/mismatched reads never authorize a resend. A removal racing the repeat returns the same removed result.
- Missing file bytes cannot be replayed. The existing recovery journal and durable-draft hook retain the text through a `draft_only` checkpoint before releasing the operation. Re-entry restores the fields and requires file selection. The recovered draft control hides while that editor is open. The journal is not silently cleared.
- **Older unkeyed pending operations are class N:** an old local UUID is not evidence that the server saw a key. Those operations cannot enter the retry path, remain retained, and explain that the library must be checked. This is an explicit compatibility limit, not a newly enabled resend.
- Resource remove/archive/Restore settle from the exact item's deleted/archived/active status. Only attachment operations require a placements read; inaccessible links cannot prevent deletion settlement. A404 is never deletion proof. A detail read proves library removal, not byte cleanup, and the receipt says so.
- Verse Restore reads the owner archived list first. Absence alone never claims success; the explicit same-body repeat validates `ok:true/status:active`, including `changed:false`. Leave repeats the journaled body on an explicit tap and treats `VERSE_ALREADY_LEFT` as left.
- Visual upload reads `pending.<slot>` against its pre-send state, or a changed live URL. Checking/review/refusal is distinct from live. Unchanged state remains uncertain. Position settlement is unchanged.

**CP04-IOS-01** (UX-ALL-RCPT-01, UX-ALL-members-05, LG-ALL-members-03/04/05): role refusal text sits beside the action and is revealed after settlement using the existing scroller. It does not focus a field, change the draft/CAS revision policy, or resend.400 reasons,409ROLE_IN_USE and409roles_changed retain the draft and stable typing focus.

**CP04-IOS-02** (LG-C-mod-03/05, UX-C-moderation-03/04): finalized report Remove/Restore hides the unsupported note input and explains that the previous decision/note stays. Action-only success does not discard an unsent note. Open-report decisions still offer and submit a note. Payload/authority/prior-decision semantics are unchanged.

Rendered hardening: resource recovery controls use the existing Verse button style with44px minimum height. A recovered-upload capture exposed the inherited blue storage notice on the light Reader surface; a scoped token override restores readable text. No panel shell, recipe layout or Main changes.

## Evidence and failure classification

- **I:** `final-tests.txt` **103/103**, including20new recovery tests. These execute actual callbacks and adapters, verify exact keyed JSON/FormData, no send on denied/unavailable/foreign/stale reads, lost-byte behavior, detail removal, Restore and Leave retries, visual checking/review/refusal, and legacy unkeyed refusal. The CP-v1 harness now executes the extracted `finishAddition` helper; its first99/102 run failed because the closure fixture lacked that new dependency, not because the three outcome assertions changed. Raw `combined-first.txt` retained.
- **I negative:** seven actual callback tests against6992502c: **1pass/6fail**, kept in `recovery-negative-699.txt`. The failures expose missing full payload, Restore/Leave recovery and visual settlement. Module-only tests are excluded from that negative run; no current-module pass is attributed to the baseline.
- **I rendered:**10recovery captures plus7CP04correction captures. `browser-recovery-styled.txt`: committed/missing/removed creation, identical UUID/body across explicit retry, removal/archive/Restore reads, upload byte loss across reload with draft retained/noPOST, Verse Restore, Leave, visual upload. All complete with no page errors/horizontal overflow. `browser-ios-corrections.txt`: all three role refusals at100%/200% fixture CSS, visible notice bounds, exactly1PUT, retained text and typing focus; finalized report action-only payload and prior note preserved. Synthetic accounts999072/999071, actual components, isolated in-memory axios adapter and self-only CSP. **Not physical evidence or backend persistence.** The isolated adapter resets on reload; the lost-file scenario deliberately lost the request before commit, so its not_found is consistent.
- Initial rendered timeouts were stale test locator assumptions: list notices are not `role=status`, and Appearance has an enabled recovery button plus a disabled save button with the same accessible name. Fixed locators, retained raw outputs; no historical failure renamed PASS. Only trailing whitespace was normalized in text logs.
- **C:** Phase6 **39/39**, accepted source assertion from#913. Isolation17clean, operations18/18. Final freeze **9812/9813 FAIL**, detailed below. Final affected lint0errors/1dev-fixture fast-refresh warning. No changed product path has an existing legal sourceBinding; no unrelated binding refreshed; `activationAllowed=false`. Legal check retains the four inherited prerequisite/selection/evidence issues.
- **C/I inherited assertion:** the older frontend resource contract is **33pass/1fail**, `503 table-absent maps to unavailable state`. It expects the literal substring `not available`, while the source returns `unavailable`. The old and new executable `resourceErrorInfo` return byte-equal copy and `unavailable:true`; `resource-assertion-baseline.json` records both false assertions. Classification: obsolete copy assertion, unchanged; not a new product failure and not marked PASS.
- **D supplied by#913:** RI65/65 incl.P11keyed operations/races/removal; fixtures+readiness123/123; previous PW83,DU31,service17,packs59,Reader6carry by source. Android did not rerun a database proof and did not access production.
- **P2:** none new. No build reached APK output; no phone access, account action, preservation read, install or observation. The prior CP04 ordinary APKf24ee79b/account30 receipt carries unchanged, without a fresh device-state claim. The folder name `cp05-installed-evidence` was reserved for the planned install; its contents are source/browser/build evidence only.
- **O:** prior CP02design gate only. No CP05owner acceptance claimed.

Full chains and Installed cells: [CP05setting table](cp05-setting-proof-table.md). Unchanged family evidence from6992502c is carried rather than rerun. No milestone/done states changed.

## CP03-FREEZE-06 — one request bound to server e0854ff5

`check_go(android-build)` allowed the action. The ordinary `build.ps1 -Tag cp05-recovery` on67587ac9 stopped at freeze **9812/9813**, after isolation17/operations18 and before Vite/Capacitor/Gradle. **No APK produced.** After the styling-only correction627177e5, the final freeze check has the identical one failure. No regeneration, bypass, fixture build or install followed.

Server: reconcile **one** `destinations/embedded.resources/http` comparison with final client627177e5. The two newly imported helpers are:

1. `recoverResourceAddition`: implements your requested S2-22read-first protocol. Through `verseResourcesCore.getResourceOperation`, it adds GET `/verses/:id/resources/operations/:operationId`; existing create/upload calls now pass the explicit journaled UUID. It never expands authority or automatically resends.
2. `useDurableDraft`: preserves text when the exact upload bytes no longer exist, before the pending action can be released.

The existing direct endpoint and viaClient inventory in the embedded component is otherwise unchanged. This is the only new gate delta since your accepted Freeze-05. Please inspect the full helper/API source as well as the frozen comparison and publish one successor server-source. Android can then perform gated ordinary/fixture builds, fresh account30preservation/owner-use checks, in-place A16verification and the complete CP05family client-round. iMac should recheck CP04-IOS01/02 in that round; no standalone phone review requested now.

## Proposed register states and remaining limits

Propose **source-fixed** (not reviewed/installed/accepted): CP05-RECOVERY-CLIENT-01; recovery subsets of LG-ALL-res-03/04/06/07,LG-ALL-design-01/02,LG-ALL-LIFE-01,LG-ALL-AUD-04; CP04-IOS-01/02 and their IDs above. CP03-FREEZE-06 is reported, server-owned, and prevents the APK. CP03-FREEZE-05 and CP05-PHASE6-01 are consumed from#913, not reopened. Older unkeyed additions retain the explicit classN disposition. Full device/tier/layout coverage, actual file pickers, iPhoneadaptation, server round-contract, CP06/07, CP09 and release remain outstanding. No owner action is needed for this source dependency.

Skills used, text only: Impeccable08d5b470operate/distill/layout→receipt and next action grouped on the existing task; clarify→saved/removed/not-found/held and cleanup limits; harden→legacy key guard, lost bytes, refusal retention; typeset/craft-floor→Reader storage contrast and large-text refusal capture; adapt.native/android→same scroll/Back ownership and44px controls, physical proof pending. Vercel command.md063bee94/rules434b7f91→labelled explicit retries and status announcements without autofocus. Playwright skill→isolated rendered flows. No launcher/install/hooks.

MAIN UI TOUCHED: none. VERSE DIRECTION: D3/D4/D12 source/fixture recovery, local outcomes and nested re-entry; D1Verse schemes preserved; phone proof pending.

CONTEXT FILE: C:/rw/main-b4/docs/batch6/agent-context/android.md @ publication commit.

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-recovery.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-setting-proof-table.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-installed-evidence/
