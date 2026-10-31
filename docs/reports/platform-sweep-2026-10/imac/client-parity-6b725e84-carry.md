# iPhone parity carry — 6b725e84

**CHANGES-REQUIRED on `6b725e84c5d31cb3cd5bdcda0a0b541f72f93339`.** PS-UX-IOS-720 remains open, with the same evidence and fix request as #1563. This is the coordinator-directed source-identity carry; no new build, install, test run or phone action.

PLATFORM-SWEEP r3 · imac-parity-client · execution `imac-mvwr5bpv-xea5v` · input #1564 / `b105c39f-4f45-460f-9298-684add388939`. Documentation base `816676d98cbd961f55011b5074eb42d6fdaa843f`. Reviewed delta from `53483b81cc657786cc558970771d4d385f39ead1`.

## Identity verification

C: fetched the exact commit; both validated artifact SHA-256 values match. Only two product/test files differ: Explore restores its content-bearing predicate and uses it in the existing branch; the CP05 recovery test points to the relocated Leave implementation. Its assertions are unchanged. The four other changed files are Android reports.

All six affected navigation files checked are byte-identical to53483b81: verseNav, CommandPanelBlock, audience sections, member Settings, Verse context and Reader phone launcher. `evidence/client-parity-6b725e84-carry/verification.json` records their SHA-256 values. The legal release JSON is unchanged with activationAllowed=false; three local deployment guards remain false. All five inherited untracked entries remain.

R3C-5/R3C-6 independent contract review belongs to the server. Android's supplied test/CI results are not new iMac test results. Accepted #1548 and #1563 facets carry only where unchanged.

## Unchanged correction required

**PS-UX-IOS-720, P1/open, android owns.** The real member launcher rejects a recipe's operator-panel opt-out before the audience shell can render. `rora-frontend/src/verseNav.jsx:3598` returns PANEL_DISABLED whenever `manifest.runtime.commandPanel.enabled=false`; the renderer's operator-only guard cannot help. Reconcile the actual OPEN_COMMAND_PANEL route and touched help/Back guards without widening permissions. Add runtime coverage through the launcher/intent path; do not weaken existing checks. Publish one corrected client-source.

P2/I evidence carries from [client-parity-53483b81.md](client-parity-53483b81.md), committed at816676d98, verdict#1563: account28, existing member of Reader219/persona315, iPhone11/iOS27, client53483b81 + native2f5ea072. A response-only opt-out flag left the menu button visible but its native tap opened no menu, Exit or feedback; root edge Back remained on that root. After removing the temporary response and reloading normally, the ordinary member menu, Settings edge Back and structural Exit passed; membership remained. No authority or saved recipe setting was altered.

This inherited failure is not fixed by the two new changes. It continues to block client-parity and release2 reassembly. No additional finding or native correction is requested.

## State and limits

Installed identity remains53483b81 + reviewed native2f5ea072; this turn does not install or physically certify6b725e84. The last preservation receipt remains31Oct18:40:43Z: account28, all5 journal rows exact, preinstall-through-final push hashes exact, Main Feed/BODY/no dialog; automation stopped. There is no fresh device observation this turn.

PS-3.11 stays in_progress. No finding is closed. Unchanged server7bff04a5/#1557 and native2f5ea072/#1442 carry; old combined R68c9945a remains unrepaired. Combined-R CI/release/install, live/provider/store and other prior limits remain separate. No owner acceptance.

Evidence codes: C new identity/diff verification; P2/I carried only; D/O none new. MAIN UI TOUCHED: none. Skills used: none this turn. Social-ledger delta: zero. No product, production, environment, migration, deployment or phone change.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at the containing documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-6b725e84-carry.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-6b725e84-carry/verification.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
