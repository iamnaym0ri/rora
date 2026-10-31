# iPhone core-flow checkpoint — DM, reporting and Command Panel

PLATFORM-SWEEP r1, Phase1. Task `imac-audit-continue`, execution
`imac-mvssxn36-us1b0`, input ios-audit #1078 at
`ded0da40522cda2e727c16699b5e4fe142a4b308`; start HEAD
`4a569933bdc5d715ea7d8a6a82cf19210e5f41ab` includes the completed L1 review #1080.
Sweep base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.
Observed29 October2026 UTC. Progress only; no fixes or final Phase1 verdict.
Criteria: batch r1 with29 October Workstream B scope amendment; WCAG2.2 AA
where applicable and Apple HIG/App Review criteria pinned28 October2026.

## Scope and evidence

The owner's new scope replaces the earlier per-setting/P-half checklist with
core-system integrity and the reported CP09/CP10, F-WA7a/b and FILTER-01 defects.
No row-by-row CP audit remains due. VoiceOver stays owner-deferred. This chunk
connects native message navigation, persistent send, moderation reporting,
unread state and owner Verse entry/Command Panel reads.

I/installed: account28, iPhone11, ordinary client
`ccee4b3f49c8df3767257d44e2a45bd81913d373`; fresh152/152 local web asset hashes
match ZIP `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
No Rora build/install. check_go(ios-build) allowed starting the existing WDA
runner.29 native taps used fresh screenshots, live target/hit-test reads and
foreground checks under the exclusive phone lock. Inspector geometry/state
is read-only supplemental evidence, not touch input. C/source:12 reviewed
files match ccee4b3f exactly (`source-matches.json`). No product source edited.
Raw screenshots/events remain private; public receipts contain hashes and
scoped IDs/counts. `network.jsonl` is passive observation of normal app requests:
API route/method/status and the one report receipt, no headers or credentials.
Live requests below originate from the installed app/account, not production SQL.

## DM and moderation result

| Check | Result | Limit |
|---|---|---|
| Existing owner conversation | Native Messages → thread2; API counterpart30. Initial badge1. | Other accounts' threads not opened. |
| Report target | Account30 message336 already begins `[sweep-test]`; native message actions opened its report form. | Never reported other content or an account. |
| Neutral report | One native submission, reason `spam`, tagged details. POST201 at00:53:27Z; report `7b819c68-2ede-4e19-b566-132a852236f9`, status open, autoActioned=false; UI “Report sent”. | Server must perform and record the portal pass/closure. No report retry. |
| Own test content | Native text send once; POST201, ID337, sender28/thread2; subsequent GET200 returns the exact tagged text with0 attachments. Composer emptied, no pending/failed visible send. | Kept for account30's neutral report. Not cleaned up yet. |
| Back and read badge | Native Back returned conversation list. At00:56:07Z thread2 unread0/latest337; nav label “Messages” without badge. | Earlier read acknowledgement of336 is normal thread-entry activity, not reversible test content. |
| New incoming badge | At00:57:35Z, while on Verse Hub, thread2 latest338/sender30/unread1; native nav label “Messages, 1 unread”. | Supports foreground unread update. No background APNs receipt or exact transport attribution;338 not opened/read here. |

F-WA7a was **not reproduced in this sample**, but is not closed by a single
asynchronous observation. F-WA7b shared-Verse back navigation remains due.
Push/realtime cross-phone delivery of337 needs Android's observation. This is
not L1 release verification: reviewed9f0b33fa remains rejected/unreleased.

Thread history loaded existing shared-post cards with “Couldn't load this post”
and a global connection-timeout dialog. Only Close was used; no Retry/share or
existing attachment controls were activated. This is an additional read symptom,
not proof of the endpoint/status/root cause. No call/video control was touched.
No member outside28/30 was contacted. Only generated test text was sent.

The first send helper checked equality before native typing had fully settled;
it stopped before Send. A subsequent read confirmed the exact draft, then the
resume helper sent it once without retyping. Missing selectors in earlier
navigation helpers also stopped before input. These are harness limits, not
product failures. Historical live-action scripts in this folder must not be
replayed; receipts are the continuation boundary.

## Owner Verse and reported Command Panel defects

Owned search `anShow` returned215. Native Preview now loaded successfully:
`GET /verses/preview/anshow`200 at00:59:21Z, no timeout/error on the settled page.
Native member **Enter** reached `/verse/anshow/feed`; runtime, recipeState,
settings and works reads returned200. The normal `verseNav.jsx:772` entry path
also POSTed `/verses/enter/215` twice, both200. These are the app's existing
entry/refetch calls; no Join, request, membership or CP-setting control was used.
The earlier failed preview and retry remain evidence of intermittent behavior.
Existing works were neither opened, edited nor deleted.

| Finding / old ID | Current result and proposed state |
|---|---|
| PS-UX-IOS-705 / CP09-IOS-SEARCH-FOCUS-01 | **Reproduced, open.** From Members, native search `statement` → Edit wall statement → close unchanged editor restores query. Re-tap search then native9 Backspaces empties it; focus moves to H2 and keyboard closes instead of remaining in search. `cp-search-cleared.json`, screenshot hash and source match. No post-clear typing was sent to the unfocused page. |
| PS-UX-IOS-706 / CP09-IOS-LIGHT-ACTION-01 | **Open, exact White Cube/enabled-state case still unverified.** Current empty editor's disabled Save has rgb22,22,22 glyph on rgb227,224,214 button,20×20 SVG. This sample differs from the historical dark-button case. No theme change or statement text/save occurred. |
| PS-UX-IOS-707 / CP10-IOS-READ-FAIL-01 | **Open, current Showcase path recovered.** Preview/runtime reached; members/roles GET200, settled screen2 members and no Retry. The immediate post-navigation snapshot showed0 while loading; it is not a zero-member or persistent-error finding. Historical Hub211 failures not rechecked; no cause established. |
| PS-UX-IOS-708 / CP10-IOS-HEALTH-STATE-01 | **Open, observed again.** Showcase215 Health still displays “checking”. Server/operator must reconcile commissioning versus expected “current”; this is not a false healthy claim. |

Member rows belong to28/30. No row action, role/invite mutation, setting save,
health commissioning or retry write was performed. Search text was cleared;
the statement was empty and closed unchanged. Native Exit Verse returned the
last Main preview; native Feed then returned `/main/feed`.

## Store validation prerequisite

Owner supplied that the App Store Connect app record exists and Xcode's Apple
ID belongs to the same team. Those facts are no longer UNKNOWN. Read-only local
checks confirm Xcode26.3(17C529). Existing development-signed archive and local
codesign/compile evidence carry from `security-audit.md`; no rebuild warranted.

The automation process returns `AXIsProcessTrusted()=false`; System Events
process lookup timed out(-1712), while direct Xcode name lookup succeeded.
**Validate App was not invoked, no distribution certificate/profile was selected,
and no upload occurred.** This is an automation-access prerequisite, not an
App Store rejection or signing diagnosis. `archive-validation-limit.json`.

Owner step: open
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-audit/Rora-audit-ccee4b3f.xcarchive`
in Xcode Organizer, choose **Validate App**, use authorized automatic signing
if needed, record the validation result/certificate/profile, never Upload; then
`admin retry imac imac-mvssxn36-us1b0`. Agent validation can instead resume once
macOS Accessibility access is available; no access grant was attempted here.
PS-1.14 remains in_progress. Other console facts remain UNKNOWN(owner supplies).

## Preservation, cleanup and next checkpoint

`preservation-receipt.json`: account28 unchanged, all3 pre-existing failed rows
byte/hash exact; push hashes and entry asset exact;0 pending mutations. The
ordinary send left **one empty thread2 draft envelope**,0 text/0 files, matching
the durable journal. This is an explained journal delta, not a claim of identical
whole storage or lost owner work. Final Feed, BODY focus,0 dialogs,896 viewport;
WDA/owned forwards stopped, lock free. No network/OS setting/account changes.
No VoiceOver attempt; prior restored text-size/VoiceOver states carry.

Social cleanup remains open: server closes report7b819c68…, Android reports337,
then iMac reverses337 after the portal pass and verifies removal. Preserve336
for Android to clean up. Do not re-report or resend on retry. `social-ledger.md`.
No final ios-findings while these obligations remain.

PS-1.13 andPS-1.14 remain in_progress; findings705–708 receive evidence, status
open. Register total unchanged14 (3P0/5P1/6P2). Remaining broad checkpoints:
post/media persistence and connected actions on permitted test content;
profile/discovery and report/block integration; F-WA7b/FILTER-01 as applicable;
remaining security/privacy/runtime and simulator resilience evidence; final
store validation, inherited-ID reconcile, ledger cleanup and crosschecks.
No menu-by-menu or per-setting expansion. MAIN UI TOUCHED:none.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) and its
README; SWEEP-SOCIAL supersedes their older no-social fence for this batch.
No subagents. Product/legal/guards unchanged. Five inherited untracked entries
preserved. Context: `context.md` at this report's commit.
