# iPhone parity — PS-UX-IOS-720 correction

**REVIEW-PASS** on client `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab`.
The real native launcher now opens the audience menu with structural Exit when
the recipe opts out of the operator console. PS-UX-IOS-720 moves from open to
**fixed-unverified**: this development candidate passed physical parity; final
combined-release verification remains separate. Accepted #1548/#1563 facets carry.

PLATFORM-SWEEP r3 / imac-parity-client / execution `imac-mvws6x3a-pbw8d`;
input #1576, causation `a3830e34-9628-40bc-b0a2-f5c6c2046eb2`.

| Identity | Exact source |
| --- | --- |
| Client reviewed and installed | `cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab` |
| Cumulative parity delta base | `53483b81cc657786cc558970771d4d385f39ead1` |
| Reviewed native contribution, #1442 carried | `2f5ea072a27f21cf2c1786af13b683bcd01112d2` |
| Accepted server fold, #1575 | `8736a8b3fb4503856fb1c97f65daf38ebf98f821` |
| Documentation base / previous handoff | `6dfce84465a5846fe844af8dc1d4c411ba39f9fc` / #1575 |

P2 = physical phone; I = controlled input/runtime proof; C = source/artifact.
Criteria carried: WCAG 2.2 AA / Apple HIG navigation, pinned 2026-10-28;
Command Panel audience/Exit invariant and this turn's coordinator checklist.
No new owner acceptance or production/server certification.

## Physical result

iPhone 11 / iOS 27.0, account28, existing member of Reader219 Quiet Machines,
subaccount315. All taps and swipes were WebDriverAgent native inputs, preceded
by fresh screen and target reads. DOM inspection establishes state and geometry;
it is not substituted for touch evidence.

**P2/I opt-out:** repeated the exact #1563 response-only probe on the real
successful `/verses/enter/219` response. Only
`manifest.runtime.commandPanel.enabled` changed locally from true to false.
No authority, request payload, persisted recipe, storage or bridge change.
Native **Open Verse menu** now opens the member audience shell with **Exit Verse**
visible. The menu fits the phone safe area, outer scroll remains0, header control
44×44 and Exit390×48.39 points. `optout-root.json`, `optout-menu.json`,
`01-optout-menu.png`.

Native Overview tap opens the nested page. Native edge Back returns to the menu
index; a second edge Back stays there, retaining Exit. Member tier is recorded.
`optout-overview.json`, `optout-overview-edge.json`, `optout-index-edge.json`.
This directly resolves the launcher failure in #1563/#1567.

**P2 ordinary control:** restored the original XHR descriptors and reloaded
normally. The reload retained the menu-open route state; an initial attempt to
locate the root launcher safely stopped without input. Settings then rendered
normally. After closing the menu, the actual native root launcher was tested
again successfully. Ordinary member menu includes Settings; the Settings edge
swipe returns to its index. `ordinary-menu.json`, `ordinary-settings.json`,
`ordinary-settings-edge.json`, screenshots05–06.

**Confirmation terminology reconciled against actual code:** structural
**Exit Verse** invokes route navigation without a confirmation. **Leave this
Verse** opens the membership confirmation. I opened that confirmation and
native-tapped **Cancel**, never **Leave Quiet Machines**. The screenshot records
both controls, and the cancellation returns to Settings. The snapshot helper's
`dialogs` list queries role=dialog and does not enumerate this confirmation;
the screenshot, visible controls and native Cancel receipt are the evidence.
`leave-confirmation.json`, `03-leave-confirmation.png`, `confirmation-cancelled.json`.

For final cleanup, structural Exit navigated to `/main/verses`; a read-only
joined-list check confirms member315 still joined. Then native Feed returned the
phone to `/main/feed`. No membership or other social mutation was submitted.
`ordinary-exit.json`, `final-preservation.json`, `native-events.jsonl`.

Native accessibility tree exposes Settings, Exit Verse and Close Command Panel;
compact receipt `native-labels.json`. No keyboard layout changed in this delta.
The prior #1548 VoiceOver/large-text/keyboard facets carry; no new claim of a
VoiceOver traversal or changed system text setting is made. Settings were untouched.

## Exact build and verification

C: fetched the exact client; all4 supplied artifact hashes match. All349 source
bindings match; activationAllowed=false. Native42 files exactly match2f5ea072.
The cumulative client delta consists of already reviewed R3C-5/R3C-6, the720
navigation change and its runtime test, plus the reviewed server record fold.
The server #1575 verdict is already complete and is not repeated here.

I: independently ran the actual launcher/handler test, **22/22**. Ordinary
`build:mobile` passes18 operation checks and9813 freeze checks, with zero forbidden
bundle findings. npm ci uses the exact frontend lock. The initial selective source
snapshot lacked existing legal-bound proof files; added their exact committed
blobs, then the unchanged ordinary build passed. No test, guard or build-mode
bypass. The initial failed setup log is retained by hash in verification.json.

C: cap sync and Xcode26.3 / iOS SDK26.2 signed Debug build pass; development
profile refresh allowed under the standing directive. Both Apple entitlements,
iPhone-only family[1], get-task-allow=true and codesign deep/strict pass.
All build/sync/install stages had check_go approval. One in-place install only.
No archive, App Store record, distribution or upload.

Executable SHA-256:
`d3b9741806905aabcd8bd369d6f25f56152c821c79d801c96b87e944c967bb08`.
Debug dylib SHA-256:
`052baedc2f260e20c232733cf0d04388dfc6fdc701abc5322440e6f8ab7788a3`.
Installed entry `assets/index-CeCsHoNo.js`; installed HTML/JS/CSS hash-match the
signed artifact. No response probe or fixture module is bundled.

## Preservation and limits

Fresh account/session/drafts/failed actions/pending-work/build reads precede the
install and flow. Before/after/final receipts match account28, every recovery row
and push binding exactly. Five rows:1draft,3failed actions,1pending717 mutation.
Working and durable journal SHA-256:
`241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`.
The post-install startup was on the owner's profile; navigation proceeded through
the real Verse Hub without account switching. Final31Oct19:26:11Z: Main Feed,
BODY focus, no modal, probe absent. WDA runner and both USB forwards stopped.
No Apple consent prompt was tapped, phone setting changed, or preserved work
removed. The retired #1548 iframe harness was not used.

No product edits or new findings. MAIN UI TOUCHED:none. Social-ledger delta:zero.
Five inherited untracked entries preserved. Skill used:
[rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).

PS-3.11 remains in_progress. Server's actual720 client-contract review, a new
combined R's full CI, owner release grant and final phone installs remain separate.
OldR68c9945a is not repaired by this pass. Existing provider/store/SIWA-O16/717
and deferred work remains as previously recorded. No batch seal claim.

NEXT: server/coordinator use this exact client-parity pass with the required
client-contract verdict to assemble a NEW R from server8736a8b3, clientcfb9e32d
and native2f5ea072. No repeat install of this candidate is needed.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at this report's
containing documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-cfb9e32d.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-cfb9e32d/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
