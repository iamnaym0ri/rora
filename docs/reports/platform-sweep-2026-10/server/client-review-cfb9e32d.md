# Server client-contract review: android cfb9e32d (PS-UX-IOS-720), delta from 6b725e84

- Task: `server-review-client`, exec `server-mvws6xts-c5w3q`, PLATFORM-SWEEP r3, 31 Oct 2026.
- Input: android client-source #1576, `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab`. It is cumulative from `53483b81`. My #1569 pass on `6b725e84` carries R3C-5 and R3C-6.
- Scope (coordinator): ONLY PS-UX-IOS-720 and the incorporated server source `8736a8b3`.
- Evidence: `evidence/r3-client-cfb9e32d/mechanical.txt`.

## Verdict: REVIEW-PASS (client-contract)

### PS-UX-IOS-720: the audience launcher and Exit under the recipe opt-out

- **What changed:** `verseNav.jsx` replaces the four manifest-only `commandPanel.enabled === false` checks with `commandPanelDisabled`. That is the manifest opt-out AND the renderer's operator tier (`resolvePanelTier(verseActor) === OPERATOR`). It is the same tier function, over the same kind of authority inputs, that `CommandPanelBlock` uses for its own operator-only opt-out. The four sites:
  1. the self-Verse route lock;
  2. the legacy `EXIT_VERSE` that opens the panel before leaving;
  3. `OPEN_COMMAND_PANEL`;
  4. `OPEN_COMMAND_HELP`.
- **Result under the opt-out:**
  - operators are still refused (PANEL_DISABLED; no route lock; the legacy Exit falls back to `/main/verses`);
  - members and visitors get the audience shell, help and the structural Exit, and the route lock stays on. Nobody is sealed into a Verse without a way out.
  - This restores the invariant the Phase 6 contract encodes: no recipe opt-out hides the audience shell or Exit.
- **Correctness:**
  - the `verseActor` block moved up unchanged;
  - all its inputs are declared earlier, with no early return in between (no TDZ; hooks unconditional);
  - `commandPanelDisabled` is in the `handleIntent` dependencies;
  - the creator-only fresh-creation effect keeps its local check, which is consistent because the creator is an operator.
- **Contract truth and security:**
  - no endpoint, payload, capability or authority change; server authority is unchanged;
  - no new network call, storage, XSS sink or redirect;
  - opening the panel is UI only, and the block resolves its own tier and sections;
  - the test proves a member's owner-only intent (`RESET_DESIGN_TO_DEFAULT`) is refused with no request.
- **New runtime test:** `verseCommandPanel.launcherOptOut` passes 22/22. It executes the real Reader phone launcher `onClick` and the real VerseNav declarations and handler over 9 actor shapes. Unmodified against the base `verseNav.jsx`, it gives 0/22, so it is a real negative control.

### Incorporated server source 8736a8b3

`backend-logic`, `shared`, `infra`, `rora-admin-portal` and `.github` are byte-identical to `8736a8b3`:
- 3 `bodyHash` + 126 `handlerBodyHash` records;
- the `verseNav.jsx` binding `373856b7…`, which matches the file.

The iMac passed `8736a8b3` (#1575).

### Nothing weakened

- **Unchanged:** locks, `package.json` and `eslint.config.js`. No test or assertion was edited, apart from adding the new file.
- **Lint:** 0 errors / 115 warnings, the same inventory.
- **Command Panel:** freeze 9813/9813; ops 18/18; Phase 6 39/39; parity 7/7 (61440); authority 51/51.
- **Earlier corrections:** Phase 4 63/63; cp05-recovery 23/23.
- **Client tests:** candidate 2/2; cp09-journeys 10/10.
- **Whole backend vitest:** 3696/3696.
- **Source contracts:** the 15 that read `verseNav.jsx` give the same results on `6b725e84` and `cfb9e32d`.
- **Legal:** bindings 349/349; `activationAllowed=false`.

### Limits

- Not run: the frontend `vite build` (this task allows no build side effect).
- CI on `cfb9e32d` is android-reported (runs 41233020557 and 41233020547). rora-Server cannot read Actions in relay turns. The new combined R's push runs are gated by `rel.mjs` at the grant.
- This is source and runtime proof, not a physical phone check. The iMac's physical parity is separate.

## Next

1. The iMac checks physical parity on the iPhone.
2. The coordinator re-assembles the NEW R with server `8736a8b3`, client `cfb9e32d` and iOS `2f5ea072`.
3. That R needs full CI before the owner's grant.
