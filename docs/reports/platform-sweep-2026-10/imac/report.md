# PLATFORM-SWEEP — iMac report

Latest turn: **imac-review-server**, execution `imac-mvss00jx-qqddh`, first full
pipeline-L1 / D2-L5 review of `9f0b33fa3bdeb645648eb8bb3354293f14487d54` from
`76f721a63c5261de555501afd6469f12a494b2bb`. **Changes required.** Detailed findings,
acceptance matrix and migration review: [server-review-9f0b33fa.md](server-review-9f0b33fa.md).

New server-owned implementation findings in this role's register:709/710 P0
(original bytes; durable match recovery),711/712/713 P1 (ambiguous storage result;
alerts; audited reporting metadata). Server043/044 carried by reference, not
duplicated. Local29/29 focused tests and11/11 plain-node contracts pass. Additional
mocked reproductions prove709–712. Docker unavailable: author's20/20 disposable
receipt reviewed, not independently rerun. PS-U.04 remains in_progress. No phone,
product code, build/install/deploy, migration or production action. MAIN UI
TOUCHED:none. Skills used:none. SWEEP-SOCIAL ledger delta0, cleanup0.

Current register: **14 open =3 P0,5 P1,6 P2**. No issue marked fixed/accepted.
Prior iPhone audit outcome and evidence below carry unchanged. The App Store
Connect app-record/team fact is now supplied in the dispatch; validation is the
next relevant store audit task, not part of this server review.

## Prior iPhone audit checkpoint

28–29 October 2026 UTC. Task `imac-audit-continue`, execution
`imac-mvsqpuu2-uyj39`, retry a2; input ios-audit #1056. **Progress, not final
findings.** No product fixes, installs, uploads, production changes or acceptance.

## Current outcome

Owner #1061 resolved the UI Automation prerequisite from blocked #1060. Fresh
preservation succeeded. Native Settings/password/deletion walks and a scoped
largest-standard-text check completed. Text size restored; VoiceOver off and
**coverage deferred by the owner's direct instruction**. Current owner Showcase
preview failed, including one explicit Retry; Command Panel rechecks remain
incomplete. Details, safe screenshots, limitations: `flow-audit.md`.

| Finding | Proposed state | Evidence/result |
|---|---|---|
| PS-STORE-IOS-700 P1 | open, carried | iPad targeted contrary to launch scope. |
| PS-PRIV-IOS-701 P1 | open, carried | Built manifests lack dedicated messages category. |
| PS-SEC-IOS-702 P2 | open, carried | Platform TLS without identity pinning; no demonstrated interception. |
| PS-STORE-IOS-703 P0 | open, carried; R-016 open | Apple unavailable, Google/Discord available; owner chooses compliant path. |
| PS-UX-IOS-704 P2 | open, new | Deletion Close SVG width0 at default/largest standard text; Cancel still works. |
| PS-UX-IOS-705 P2 | open, carried CP09-IOS-SEARCH-FOCUS-01 | Historical focus loss; source delta reviewed, current phone recheck not reached. |
| PS-UX-IOS-706 P2 | open, carried CP09-IOS-LIGHT-ACTION-01 | Historical White Cube action polarity; stylesheet unchanged, current enabled editor not reached. |
| PS-UX-IOS-707 P2 | open, carried CP10-IOS-READ-FAIL-01 | Historical Hub failures plus current Showcase preview timeout/retry failure; root cause unknown. |
| PS-UX-IOS-708 P2 | open, carried CP10-IOS-HEALTH-STATE-01 | Historical Health state mismatch; commissioning explanation/current state unresolved. |

At that checkpoint: **9 open =1 P0,2 P1,6 P2**. PS-1.12/.13/.14 remain in_progress.
No old ID is closed here. CP10-IOS-RESOURCE-SMOKE-01 is a coverage gap, not a
product finding. All18 CP partial rows remain partial. Other older IDs still
need final reconciliation. This is not a completed whole-platform flow pass.

## Source and artifact identity

Sweep base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.
Prior checkpoint `b2b50ca31a74b148a667616c24a8218257e277fe` (#1060);
prior completed ios-audit `5c51eb559247547c6df98b14211b9925c562cdde` (#1056).
Installed client `ccee4b3f49c8df3767257d44e2a45bd81913d373` freshly matched
**152/152** web assets to ordinary ZIP
`527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
Native tree equals sweep base; shared tree is newer. Native executable identity
carries the prior install receipt; no new extraction/build/install this turn.

Existing audit archive evidence carries: Xcode26.3/iOS26.2 Release compile,
local app/extension validation and strict/deep signature checks passed. Main
SHA256 `4dc547540a7f64609ef3ed9680e7c83a1362148f869084d8ee4dc201dd7561e9`;
archive manifest `b014e16cb9b03fb2cb0f5ef35c097591ee08e6640bc9ad024782334c6e62b86e`.
**Development-signed**, not distribution exported, App Store Connect validated,
uploaded, installed, combined R or seal-ready. No debug/preview dylibs.

## Verification and evidence boundaries

- **C/source and artifacts, carried:** Keychain, ATS, links, OAuth boundaries,
  WKWebView, SDK graph, actual privacy manifests, imports and signing inventoried
  in security-audit.md. Three bundled manifests; direct/transitive packages checked.
- **Fixture, carried:** 35/35 native-boundary/link/protected-media tests;153 audited
  snapshot files matched. Seven bounded secret-pattern families found0 matches
  in186 Debug/182 Release files. Not a universal absence-of-secrets claim.
- **C/source, this chunk:** ten cited files match ccee4b3f; exact c0d3fcfe→ccee4b3f
  CP delta inspected. No fixed state inferred solely from source.
- **I/installed, this chunk:** native Settings and empty password/deletion form
  entry/cancellation; internal scrolling at largest standard text; zero-width
  close glyph; failed owner preview and one read retry. Fresh screen before
  input. Inspector geometry is labelled separately from native gesture evidence.
- **Owner disposition:** VoiceOver deferred, not certified. Off confirmed.
  No P2/both-phone claim, independent server review or full accessibility pass.

Before the existing WDA test-without-building startup, check_go(ios-build)
returned true with the retry state receipt. No Rora build/install occurred.
Validation of JSON, source-match receipts, final preservation and staged diff
is recorded in evidence/flows-retry/verification.json.

## Store dependencies

Deletion now has installed reachability/cancel evidence. Completion still fails
per **server PS-DEL-API-008 P0 / SR-PURGE-COPYREVIEW-01**, source
`490ff2e1be35de2e6a2378bb9e31acd8f14b9576`: requests3/4 purging at copy-review
gate, no completed purges. **Server PS-SAFE-API-011 P1 / R-015** supersedes
“no text filter” with partial filtering and unverified per-surface coverage.
These are attributed server findings, not iMac database reads or crosscheck verdicts.
Store drafts were reconciled accordingly. No duplicate server findings created.

App Store Connect record access for com.rorasocial.app: **UNKNOWN (owner
supplies)**. Coordinator obtains that fact when scheduling validation. Existing
Xcode sessions were not changed. Export, age-rating, reviewer-account and
screenshot worksheets remain in store-drafts.md; they are not submitted forms.

## Preservation and scope

I before23:49:04Z / after00:11:57Z: account28, **0 drafts /3 failed actions /
0 mutations**; every row, journal, durable copy, push hashes and entry unchanged.
Final `/main/feed`, BODY,0 dialogs, full896 viewport. Journal
`2d1bd4a73f3e24b840f18dd4a73b6adcc507e5f94bfca283e086c244b20541f8`.
WDA/forwards stopped; exclusive lock free. Receipts in evidence/flows-retry/.

SWEEP-SOCIAL delta0, cleanup owed0. No CP/account mutation or test content.
Text slider50→100→50; Larger Accessibility Sizes off; VoiceOver off confirmed.
Optional VoiceOver system notification first-use prompt was declined (initial
prompt consumed); no permission granted or Rora notification setting changed.
Do not describe every OS preference as unchanged. No phone network change.

MAIN UI TOUCHED:**none**. Only this role's report directory changed. Product,
legal bindings and activation flag untouched; Vercel guards retained. Five
inherited untracked entries preserved. Private raw UI stays under .b6-builds/.
No parking contents or secret values opened/published. No production writes.

## Next work

Fresh preservation before continuing remaining flows and CP entry/read diagnosis.
Whole-platform social tests still need the strict account/Verse/ledger fence.
Complete remaining security/runtime/privacy-label mapping, simulator resilience,
store evidence, old-ID reconciliation, final cleanup and crosschecks. VoiceOver
stays owner-deferred. No fix work before fix-plan. Urgent server work #1058 was
progress only; review requires a validated server-source task.

Skill used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), README
read; batch SWEEP-SOCIAL overrides older social restrictions. Fresh-session
entry is context.md at this commit. Earlier lock/automation blocker captures
remain historical evidence and do not describe the current phone state.
