# iPhone flow evidence — continuation retry a2

Historical checkpoint. Current continuation: `core-flow-audit.md`. Owner29 Oct
scope removes per-setting/P-half work; App Store Connect record/team facts are
now supplied. Later successful215 entry does not erase these earlier failures.

PLATFORM-SWEEP r1, Phase 1. Task `imac-audit-continue`, execution
`imac-mvsqpuu2-uyj39`. Observations 28–29 October 2026 UTC. Progress only.
Criteria: WCAG 2.2 AA where applicable, Apple HIG and App Review Guidelines pinned
28 October 2026, and the batch's Part 2 §6 B/C. No broad conformance claim.

## Boundary and method

Owner #1061 approved UI Automation and left Rora idle at Main Feed, resolving
the prerequisite recorded at blocked #1060 / b2b50ca3. Before input, local and
remote `ios/platform-sweep` were both
`b2b50ca31a74b148a667616c24a8218257e277fe`; no earlier install needed repeating.
The five inherited untracked entries were preserved. `check_go(ios-build)`
allowed starting the existing WDA runner with test-without-building and the
retry state receipt. No Rora build or installation occurred.

**I / installed:** iPhone11, account28, ordinary client
`ccee4b3f49c8df3767257d44e2a45bd81913d373`; fresh local hashes matched all 152
web assets in ZIP `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
The prior native executable install receipt carries; no new executable extraction.
Native inputs are WDA XCTest taps, keyboard input and drags under the exclusive
device lock, with fresh screen/localization before input. Web Inspector reads
establish geometry/state, not touch proof. No DOM click/focus writes were used.
Raw UI captures stay private; published records contain IDs, counts and hashes.

**C / source:** ten cited snapshot files match git at ccee4b3f. Reviewed the exact
CP delta from c0d3fcfe rather than repeating its earlier whole review. Receipts,
screenshots and input log are under `evidence/flows-retry/`.

## Settings and account lifecycle

| Check | Installed observation | Limit / evidence |
|---|---|---|
| Sessions & Password | Native navigation reached Change password, then the empty form; Cancel returned safely. | No password entered or update submitted. `04`–`07` JSON records. |
| Logout / inactive 2FA | Controls not activated. | C: `SettingsPage.jsx:613` logs out immediately; `SettingsSessionSection.jsx:160` sends a code when enabling. Neither offers the assumed safe intermediate step. |
| Account deletion | Native Settings row-area scroll reached Account Lifecycle and the final “Schedule account deletion?” dialog. Fields empty, Schedule deletion disabled; Cancel returned. | I: `09-deletion-modal.json`; `14-deletion-default.png/json`. No lifecycle submission, no end-to-end purge claim. |
| Modal isolation | Dialog present, four inert containers; document scroll0. | Inspector evidence, not a VoiceOver navigation certificate. |
| Settings scrolling | A native swipe over rows reached Lifecycle on this iPhone. | Android PS-UX-ANDROID-403 remains Android-attributed; this sample did not reproduce that scroll trap. |

**PS-UX-IOS-704, new P2:** the deletion dialog's close control is a blank outlined
ring. Its X SVG measures **0 × 17** at both default and largest standard text.
Default button is 40.375 × 34 with 9.6px/19.2px padding; enlarged button is
53.8125 × 34. The accessible name remains Close; visible Cancel works. This is
a visible affordance defect, not loss of the only cancellation route.

C: `rora-frontend/src/index.css:111` supplies generic button padding;
`src/main/main.css:36066` sets the close control's dimensions/flex layout without
resetting that padding; `src/main/settings/components/SettingsDangerZone.jsx:220`
renders the 17px icon. Installed geometry is consistent with the SVG shrinking
to zero. The measured foreground color is white at 75% opacity, so an earlier
contrast suspicion is not the diagnosis. No CSS change was tested in the app.
Android owns any future shared-client fix, subject to triage and Main UI freeze.

## Largest standard text and VoiceOver disposition

Native Settings → Larger Text: baseline slider50%, Larger Accessibility Sizes
off. Raised to100%, the largest standard setting, without enabling the extra
accessibility range. Rora root text became21.6px (`text-size-adjust:135%`).
Settings labels remained readable and native row scrolling reached Lifecycle.
The deletion dialog scrolled internally: scrollHeight864/clientHeight758;
native swipe moved scrollTop84, bringing Cancel into reach, and cancellation
succeeded. Document scroll stayed0. This is a scoped Settings/lifecycle check,
not a whole-app large-text pass or WCAG 200% resize proof.

Restored **100→50%**, extra accessibility sizes still off; app returned to16px,
text adjustment `auto`. Proof: `text-raise-after`, `text-restore-after`,
`11-deletion-largest`, `12-deletion-largest-scrolled`, `14-deletion-default`.

VoiceOver first-use setup did not produce a stable enabled state for a traversal.
The installed WDA VoiceOver-control endpoint also reported unsupported runtime;
no upgrade/build was attempted. The owner then explicitly directed:
“if voiceover causes too much effort then defer, its not a concern”.
**VoiceOver coverage is deferred by the owner, not passed.** Final native
VoiceOver switch value0 is in `voiceover-deferred-after.json/png`. Do not keep
retrying it in subsequent chunks without new direction.

During first-use setup, the optional **VoiceOver system notification** permission
prompt was declined with Don't Allow. This consumed that initial prompt; do not
describe every OS preference as unchanged. No permission was granted and no
Rora notification preference was changed. Text size and VoiceOver itself are
restored to their observed starting states. Native OS trees are published as
visible-control projections with hashes; full originals remain private.

## Verse entry and Command Panel carry-forward

Native joined search for the owner Showcase had no result; closing it cleared
the query. The Owned tab showed the owner samples, with Preview controls.
Read-only own-account projections returned47 joined-list records and36 owned
records, including Showcase215 as active/invite_only; the Hub's joined subset
had11 and excluded owned entries. Source `src/main/sections/VersesSection.jsx`
uses the Hub joined subset for card membership (`:1044`, owned branch `:2249`).
This explains the observed Preview presentation; it is not an authorization
diagnosis. Two attempts to locate an Enter control refused input when absent.
An initial inspection used the wrong projection key (`verseId`); corrected
`verse_id` inspection is in `owner-projection-structure.json`. No membership changed.

Native owner-card details → Preview reached `/main/anshow/preview`. It ended
with “Can't reach Rora / The connection timed out” and “Could not load this
verse preview.” Closed the global modal, then used **one** page Retry after
checking its GET-only `VersePreviewPage.jsx:246` handler. At
2026-10-29T00:10:42.871Z the preview still displayed the failure. Screenshots
`19-preview-settled.png`, `20-preview-retry.png`; no network setting changed,
no outage induced. Completed resource timings contain no preview entry; this
does **not** establish an HTTP status, server fault or common cause with CP10.

The owner sample's Command Panel was not reached. These carried P2 findings
remain open, with the old ID retained, and no new pass:

| Sweep ID / older ID | Delta and disposition |
|---|---|
| PS-UX-IOS-705 / CP09-IOS-SEARCH-FOCUS-01 | Historical installed-fixture clear-search focus loss at c0d3fcfe. `CommandTaskPage.jsx` changed titles/context, but still focuses the heading on mount; panel source changed navigation. That is not proof of a fix or current reproduction. Recheck remains due. |
| PS-UX-IOS-706 / CP09-IOS-LIGHT-ACTION-01 | Historical installed-fixture dark Save glyph on White Cube. `verse-showcase.css` is byte-identical c0d3fcfe→ccee4b3f. No current enabled-action proof or closure. |
| PS-UX-IOS-707 / CP10-IOS-READ-FAIL-01 | Historical Hub211 entry/Health/member read failures remain unresolved. Current Showcase215 preview failure adds a separate observed read symptom; common root cause is unknown. Preserve both repros; do not call the CP Health/member retest complete. |
| PS-UX-IOS-708 / CP10-IOS-HEALTH-STATE-01 | Historical Reader213/Showcase215 “checking” versus expected “current” remains an unresolved verification mismatch. Not reached this turn; may be commissioning rather than a defect. |

Historical sources: `docs/reports/verse-batch6/stage2/imac/`
`client-review-c0d3fcfe-physical.md:49–50` and
`release-f02d252d-installed.md:68–74`, as carried at sweep base1023f9a1.
CP10-IOS-RESOURCE-SMOKE-01 stays a **coverage gap**, not a fabricated defect.
The18 partial CP rows (8,39,46,47,54,67,68,81,85,98,103,110,111,115,133,135,139,140)
retain Android's table at b6ef9e66, `android/command-panel-reconcile.md` under
the sweep report directory. Setting134's earlier corrected statement proof
carries separately. No aggregate or per-setting promotion from this turn.

## Store dependency reconciliation

Deletion is reachable up to confirmation on iPhone; actual completion remains
**P0 PS-DEL-API-008 / SR-PURGE-COPYREVIEW-01**, attributed to server source
`490ff2e1be35de2e6a2378bb9e31acd8f14b9576`. Server records requests3/4 purging,
copy-review gate failure and zero completed purges. This is not an independent
iMac database read or server crosscheck verdict.

R-015 is no longer accurately described as “no text filter”: server
**PS-SAFE-API-011 P1** at the same commit records a partial live baseline filter
and incomplete per-surface coverage. Carry its exact state in Apple1.2, without
inventing a second finding or calling full filtering verified. App Store Connect
validation/app-record access remains **UNKNOWN (owner supplies)**. Existing
development-signed archive/local validation evidence carries unchanged.

## Final preservation and next work

Before23:49:04Z and after00:11:57Z: account28; **0 drafts,3 failed actions,
0 mutations**. Journal, each row, durable copy, push metadata and entry asset
match. Journal SHA256:
`2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8`.
Final `/main/feed`, BODY focus,0 dialogs, full896 viewport. WDA and forwards
stopped; lock free. Evidence: `preservation-receipt.json`, `device-stop.json`.

Social ledger delta0; no content, report, DM, follow, reaction, CP setting or
account mutation. No cleanup owed. Search text was local navigation input only.
No Rora build/install, product edits, upload, production/environment change.
MAIN UI TOUCHED: **none**. Skill: rora-iphone.

Next chunk: fresh preservation, resolve the current entry/read path using
read-only evidence, then CP and remaining whole-platform flows under SWEEP-SOCIAL.
Remaining gaps include post/media/comment/reaction/follow/DM/report/block,
notifications, profile, creation/join walk, simulator resilience, and remaining
security/privacy/store evidence. VoiceOver stays owner-deferred. No full Phase1
or crosscheck completion, fix implementation or owner acceptance is claimed.
