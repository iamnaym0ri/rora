# Unit C third checkpoint — B6-C-FREEZE-02

**Blocked before build/install, not a client-slice.** Exact product checkpoint `ac59d5dc9749d25a0f6bdb27c0630ce565bb4f72`, from `85e2c2fe3d4b6e97b93ab43e68d00930e3f9855d`; backend remains exact ad661a16.  The coordinator explicitly directs a stop and server reconciliation if a command change hits the mandatory freeze. Isolation17 and operations18/18 pass; freeze9566/9568 stops on the two intended changes below. No regeneration, bypass, APK build or installation followed. No production or migration action occurred.

## Exact gate request [C/I]

Server owns the freeze. Reconcile only these values against this checkpoint, preserving all other expectations:

1. `[inventory] reader / reader:design`, `payloadShape`: `{"recipe":"string"}` → `{"designControls":["string"],"recipe":"string"}`. The existing owner-only legacy command passes `designControls:["accent"]` to the generic editor. Reader's own provider already documents that accent is its only painted legacy coordinate. This removes misleading no-op selectors, while retaining their values in the stored design profile and preserving the existing server write contract and authority.
2. `[destinations] sheets.designCustomize`, `http.viaImportedHelper`: add `useEffect` to the unchanged sorted helper list. The effect clears the old “Design updated” state after a new local edit. Direct PATCH `/verses/:x/admin/config` and structured-controller helpers remain the same; no endpoint, role or permission change.

The first exploratory gate rejected a recipe-specific conditional in the generic action sheet. That conditional was removed: the editor now consumes the recipe command's declared control subset. The final isolation check passes all17 files. This is not a bypass of the architecture gate.

Exact output: [freeze.txt](evidence/unit-c-close/freeze.txt). Required action: server reviews/reconciles these two entries, publishes its exact source, then Android merges it and reruns the full mandatory check before any build.

## Completed editing evidence [I]

- V1 real Design Studio Apply → automatic document reload passes **3/3**, Ink Archive, Reading Room and Broadsheet. All seven V1 surfaces and eleven editable coordinates remain; no layout control appears or is sent. One runtime, one reload and exact work/topic URL survive. Tests use the real Studio transport with isolated HTTP projections. These are desktop browser checks; no physical/phone certification is inferred.
- Legacy/unbound real editor → PATCH → refetch → reload → reopened editor passes **3/3**, all Reader layouts at384×832. The selected accent persists and paints the runtime token; the selected layout remains. No layout identifier is in the mutation. The generic sheet consumes `designControls` only as a presentation filter, never as authorization.
- The first legacy probe reached saved/reloaded state but timed out trying to reopen Menu behind the restored design sheet. The corrected probe checks that sheet directly. Both logs are retained; no product defect was inferred from that harness mistake.
- Touched JSX/command lint: zero errors, one existing action-sheet export warning. Legal check: exactly the four inherited readiness issues, zero binding mismatches; activationAllowed=false.

The earlier V2 Apply, Creator projection, 27 Reader/Q10 cases and A16 layout journeys remain at their original source and scope. They do not certify this new phone styling delta. Unit B review-pass a4662cfa (#660, reviewer docs d04facd09) and backend review-pass ad661a16 (#662, reviewer docs bd40ce89b) are consumed. No additional backend source was merged.

## Implementation checkpoint; not yet physically verified [C]

- `actionSheetBlock.jsx`: legacy design404/501 no longer claims a locally saved design that was never persisted. New edits clear stale success. An accent-only editor hides irrelevant preset/layout/typography selectors but retains their stored fields. Reset changes the local accent only and requires Apply; it no longer silently resets hidden configuration. Cancel/Reset icons retain accessible labels; the accent text input has an explicit label.
- `Verse.jsx`: Reader Studio and legacy design sheets adopt the established visible-viewport field reveal and the current Verse presentation tokens. Command Panel behavior is unchanged.
- `verse-reader-secondary-phone.css`: scoped Reader tool chrome uses the Verse palette/font; editor geometry uses the visible frame and44px targets. Preview specimens continue to represent their draft, rather than inheriting tool colors. This CSS is a **partial implementation awaiting the full cream/dark100/200% contrast, containment and native NR-1 sweep**. It is not presented as a finished visual fix.
- Tests parameterize the real Apply suite for frozen V1/V2 and add legacy editing cases. No production fixture hook was added.

## Remaining before the Unit C slice

B6-C-FREEZE-02 is the immediate delivery blocker. After server reconciliation: complete and capture Studio/legacy editor and Creator inputs on A16; inspect all chrome states at100/200% in cream/dark and fix any remaining literal-color/target/containment findings. Complete the owner/member/custom-role secondary-operation matrix (discussion, profiles, resources, composition, work lifecycle, saves), including saved/partial/failed/recovered outcomes, identity/media and loading/denial states. V2 phone editing and current Creator physical input coverage remain. Then publish the complete Unit C slice for independent both-phone review. No Unit D/E expansion occurred.

The phone was not accessed in this turn. Last installed ordinary remains product68492bf30, APK8716476c…, with the prior receipt's account30/12drafts/0actions; those are **historical observations**, not a fresh preservation claim. No device lock or temporary forward was acquired. Four unrelated untracked paths remain untouched.

**VERSE DIRECTION:** D6 truthful legacy controls/outcomes and D7 real V1/legacy editing [I]; D2/D5/D8 Studio palette and keyboard implementation [C only, awaiting phone proof]; D10 Main source unchanged. **MAIN UI TOUCHED:** none this turn; approved Q5/Q10 carried. **NEW SYSTEM:** none. V18 exceptions: Custom chooses a text-entry mode; Apply is the consequential design commit; destination/mode labels retain words. No owner acceptance or Stage1 completion claim.

C:\rw\main-b4\docs\reports\verse-batch6\android\unit-c-studio-blocked-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\unit-c-close
C:\rw\main-b4\docs\reports\verse-batch6\ledger.md
