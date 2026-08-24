# Command Panel terminal, Setup, and service-outlet report

Date: 2026-08-23

## Outcome

The Command Panel now completes the highlighted matching terminal choice on Tab, preserves that exact selection for Enter, deep-links channel commands to the Messages route without losing the selected channel, keeps Setup checklist entry points inside the panel, and asks for explicit in-panel consent before attaching an owner-managed service.

The service-outlet audit also found and corrected one user-facing contract mismatch: detaching a service clears its access and reading position, but does **not** delete results it already produced. Those results belong to the Verse and are preserved by the database contract.

No production backend service, route signature, Supabase table, or request/response contract was changed in this pass.

## Fixed

### Terminal completion and channel navigation

- Added a pure `terminalCompletionText` resolver beside the existing terminal parser.
- Tab completes the currently highlighted row, falling back to the first match.
- Completion understands all three terminal namespaces:
  - commands become their full command label;
  - `@` suggestions become the selected member handle;
  - `#` suggestions become the selected live channel slug.
- A leading `/` is preserved for slash-style command input.
- Tab only completes; it never executes or navigates.
- The completed suggestion's stable identity is retained so Enter executes the selected dynamic row even when duplicate channel names could otherwise be ambiguous.
- The input now exposes `aria-autocomplete="list"`, and the footer documents `Tab complete`.
- Browser proof covers `#que` → Tab → `#questions` → Enter → `/messages`, including persistence of channel id `2012` after the panel closes.

### Setup destinations

- The runtime “Continue setup” command now opens the panel's embedded Setup section.
- Hearth and Open Hours “Open setup checklist” commands now use the same embedded Setup destination.
- Channel Hub already emitted its stable embedded Setup command; the freeze audit now confirms that **zero** command rows emit the legacy `OPEN_OWNER_SETUP` destination.
- Historical Channel Hub invite tasks continue to resolve through `comms:invite`, which opens the embedded Members invite control rather than the retired invite sheet.
- Browser proof checks both the live Setup command and historical Copy invite task, with exactly one Command Panel overlay and no invite action sheet.
- Task rows still fail closed when no real command exists. The panel does not manufacture a deep link from an unimplemented scaffold intent.

### Service attachment consent

- Added a separate `CONSENT_ACTION.SERVICE_ATTACH` without widening the compiler's destructive-action vocabulary.
- Attach now uses the existing Command Panel-native confirmation host; no browser-native or external overlay is used.
- The prompt names every data class the declaration requests and explains that the Verse supplies the data and may pause or detach the service.
- Attach remains a green/write action. Pause and Detach remain red/destructive actions.
- Declining leaves the panel open and performs no request.
- Accepting posts the existing attach request, reloads the existing service read, and renders the active binding in the same panel.

### Detach contract copy

- Replaced the incorrect claim that detach deletes service results.
- Current copy accurately states that detach:
  - removes the service's read access;
  - clears its reading position/cursors;
  - preserves results already produced for the Verse.
- Updated the confirmation contract so this statement cannot drift back from the SQL/service contract.

## Service/hydrant audit

The existing architecture satisfies the requested Verse-controlled pipeline:

1. A service cannot attach itself. Only the owner-facing management route may attach an owner-managed declaration.
2. A service has no HTTP tap and receives no Verse credential. Platform code invokes it in-process through the outlet.
3. The runner supplies a numeric Verse scope to the hydrant. The service is not given recipe identity and cannot branch on which recipe produced the data.
4. The declaration requests known data classes. Attach grants only declared classes, refuses a missing required class, and refuses a class the service never declared.
5. Pull authorization is checked for the binding and for each class. A service cannot ask differently to expand its grant.
6. Data is pulled from the Verse boundary; it is never pushed by the Verse into a service-owned endpoint.
7. Acknowledgement is the only cursor mover and cannot advance beyond the batch served.
8. Pause immediately refuses subsequent pulls while retaining cursors and existing results.
9. Detach immediately refuses subsequent pulls, clears cursors, and preserves Verse-owned results.
10. Re-attachment starts from a fresh reading position.

Owner-managed services therefore remain stoppable by the Verse. Platform-managed safety services are intentionally not owner-attachable or owner-detachable; the backend refuses those transitions by declaration mode rather than trusting UI state.

## Verification

- `commandPanelPhase8.contract.mjs`: **408/408 passed**
- `confirmationBoundary.contract.mjs`: **28/28 passed**
- `commandPanelExecution.contract.mjs`: **149/149 passed**
- Command Panel Phase 2 operations contract: **18/18 passed**
- Command inventory freeze: **9267/9267 passed**
- Command Panel Phase 6 contract: **39/39 passed**
- Verse authority parity: **61,440 paired assertions passed**
- Verse authority contract: **51/51 passed**
- Service binding/hydrant contract: **34/34 passed**
- Service outlet PostgreSQL proof: **16/16 passed**
- Content/moderation service contract: **37/37 passed**
- Content events PostgreSQL proof: **15/15 passed**
- Interpretation layer/hydrant contract: **36/36 passed**
- Focused Playwright routes: **2/2 passed**
  - Tab completion plus channel deep-link/state persistence
  - in-panel service attachment consent plus successful reload
- Targeted ESLint: **0 errors** in changed production source files
- Production Vite build: **passed**

## Audit mismatches

### Fixed

- Service detach UI copy contradicted both the SQL lifecycle impact (`resultsPreserved: true`) and the interpretation-layer contract. The UI and confirmation tests now match the storage contract.
- The legacy Phase 0 execution audit still inspected retired action sheets and compared the async confirmation API to synchronous booleans. It now follows the current in-panel member, declared moderation, and analytics surfaces and passes 149/149.

### Partially fixed

- None in the requested Channel Hub terminal, Setup, and service-attachment paths.

### Deferred

- The current service outlet deliberately supports in-process platform services, not arbitrary third-party network callbacks or service-held Verse credentials. Supporting remote services would require a separate authenticated adapter and threat model; this pass did not weaken the existing pull-only boundary to simulate one.
- The build still reports its pre-existing large-chunk advisory. It does not fail the build and is unrelated to these paths.

