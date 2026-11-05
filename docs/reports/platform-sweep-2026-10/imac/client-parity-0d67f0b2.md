# Corrected client 0d67f0b2 — targeted iPhone parity blocked

PLATFORM-SWEEP r3 / imac-parity-client / imac-mw3etyaz-y43yh.a1.
Source **0d67f0b2410219f02902ca128037e7b74542ea96**, Android #2068;
review base **8c98051d0a7a0ff542072ba0e45e53c285f914c7**, iMac #2060.
Android evidence commit **82e081eca61f0c4e5431186a3b8b995462178292**.
Server **1d4f0f5a5901819772188768c8caf825f8f3a996**, accepted in iMac #2067.
Native **d2c298e715dafa0a30bcee6260f50e8eefd36601**. Exact Android ref fetched.

## Owner retry, attempt 2 — still blocked

Execution **imac-mw3etyaz-y43yh.a2** confirmed delivery of #2070 and read all four
new group updates together. The exact source was fetched again. The later Android
remote head06561a67 is documentation only; no corrected-source change was inferred.
Local/remote iOS head was eeaec4374, with the same five inherited untracked paths.

One existing WDA start at **2026-11-05T18:50Z** again failed with the same enabling-
automation timeout. CoreDevice independently reports `passcodeRequired=false`,
`unlockedSinceBoot=true`, and Rora installed as1.0.0(1). These facts do not establish
foreground app, asset identity or account preservation. No screen was available;
a read-only Inspector attempt exited2 without a preservation result. No prompt or
lock screen is claimed to have been observed.

Following the coordinator's explicit timeout stop rule, device work stopped.
The owned initializer wait and forwards72476/72477 were stopped; final status has
no WDA runner or forwards. **Zero product builds, installs, native inputs or social
actions in either attempt.** No guarded build/install was reached. Both unknowns
remain untouched, and no fresh app-data or installed-source identity is claimed.
No corrected0d build or install has started; retry must verify state first.

The owner prerequisite below remains necessary: re-toggle Enable UI Automation,
handle authorization locally, unlock and leave Rora awake at Main Feed, then
**admin retry imac imac-mw3etyaz-y43yh**. Source/hash/CI evidence from attempt1
carries; it was not rerun. The targeted phone verdict remains incomplete.
Attempt2 evidence: `evidence/client-parity-0d67f0b2/attempt2/automation-stop.json`.

## Stop and owner action

The single existing WebDriverAgent runner start at **2026-11-05T10:37:07Z**
failed to initialize. Xcode reported:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

The coordinator explicitly requires a clean stop on this timeout so the owner
can re-toggle automation. No screenshot or foreground observation was available;
no lock screen or prompt is claimed to have been observed. Fresh account28,
drafts, pending actions and installed asset preservation could not be established.
Therefore **zero product builds, installs, flow inputs or social actions** occurred.
No check_go was called because no product build/install step was reached.

The runner was invoked with `test-without-building`, using the existing tooling
artifact. The failed initialization wait was ended; this attempt's two USB
forwards were stopped. Final tooling status has no runner and no forwards.
No shared daemon, app server, checkout or interactive session was restarted.

**Owner action:** re-toggle Settings > Developer > Enable UI Automation, handle
any required authorization locally, unlock the phone and leave Rora awake at
Main Feed; then **admin retry imac imac-mw3etyaz-y43yh**. Never send the passcode
in text. This review task cannot finish without that physical prerequisite.

## Completed source checks

- Independently verified **7/7** supplied artifact SHA256 values against the
  fetched Android documentation commit and **357/357** source bindings against
  exact 0d67f0b2 Git blobs. `activationAllowed=false` and all three deploy guards
  remain false.
- Backend, shared, infra and embed-worker trees exactly match reviewed server
  1d4f0f5a. The iOS tree exactly matches reviewed native d2c298e7. Client source
  and Android trees exactly match the e47ce614 correction request.
- Fresh GitHub job reads confirm success for all **ten required job IDs** in
  the verified exact-head receipt: runs 42010583339, 42010583382 and 42010583277.
  The configured non-required Public Schema Exposure Gate is skipped. No CI
  rerun, exception or product build was requested here.
- Inspected the fourteen-file client source delta: canonical provider ID/type
  wins layout props at renderer, composer and touched readers; Aesthetic profile
  and expanded profile subscribe to scoped own-post rows and handle removal.
  This preliminary source inspection is not an installed/live acceptance.

Android's 115 Node and 37 real-component Chromium cases and exact-old-client
negative remain attributed peer fixture evidence. They were not rerun. The
ordinary build result is also peer evidence. No client-parity verdict is claimed.
No new product defect was established in this blocked attempt.

## Outstanding parity and preservation

PS-FUNC-IOS-746 / Android468, PS-UX-IOS-742 / Android462, and successful live
PS-FUNC-IOS-745 legacy-200 behavior remain unverified on the corrected phone build.
The scheduled proof is one new Private text-only post in account28's own Grunge V,
numeric ID138: canonical accepted request, immediate normal posted display in
composer return and profile/expanded list, exactly one POST, quiet reconciliation,
internal swipe, then cold direct-link deletion closing the view as its reversal.
Other half-sheet, Save/zoom, island and real-call proofs remain post-release.

Both retained unknowns are untouched: #2009's 4 Nov unkeyed create/draft and
5 Nov operation `f7fa063d-9353-47aa-8acf-6a7507b1667e`. Neither was read anew,
resent, discarded or cleaned. Separate read-only server reconciliation at release
remains required. PS466 remains separate.

Historical last phone evidence remains #2060: one completed install of old
8c98051d/native d2, 154 matching assets, account28 Main Feed, twelve recovery rows
with working/durable SHA256
`61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6`.
This is carried evidence, not a fresh read. Do not reinstall old8c. A retry must
inspect actual installed state, current app data and this execution's board
messages before any mutation; then only the missing guarded corrected build and
install may proceed. No corrected build or install has started in this attempt.

MAIN UI TOUCHED: none. PS-3.11/PS-3.26 remain in_progress; no finding closure.
Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), with
the current task's SWEEP-SOCIAL authorization overriding the older general
no-social-actions rule; no social action was reached. No product edits,
production read/write, deploy, environment change, user email or store action.
Five inherited untracked paths are preserved.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing
docs commit cited in the handoff. Evidence: `evidence/client-parity-0d67f0b2/`.
