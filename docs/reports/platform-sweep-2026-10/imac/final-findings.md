# iMac Phase 1 findings and final cleanup

**Phase 1 evidence is finalized for cross-check.** Publish `ios-findings` under
this dispatch's instruction to finish with named residues. Message 337 is
removed with proof. The tagged Showcase draft and the uncertain staged upload
remain explicitly unresolved under PS-FUNC-IOS-717; the ledger is reconciled,
not fully reversed. No product readiness or owner acceptance is claimed.

Task `imac-audit-continue`, execution `imac-mvt0ugoe-mh3ol`.
Validated audit input #1132: `adf593594b56fe3bc520a3b76041a1d8304462c4`, fetched
from origin; all four supplied artifact hashes match. Starting worktree head
`8a341fb18c99d37b9f480839eb1427aa381cc0f1` preserves the subsequent server reviews.
Branch `ios/platform-sweep`, base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.

## Register and disposition

18 findings: **3 P0 / 8 P1 / 7 P2**. Status totals are **11 open,
6 fixed-unverified, 1 duplicate**. The open subset is 1 P0 / 3 P1 / 7 P2.
The register preserves criterion pins and all prior `supersedes` mappings.

| IDs | Final Phase 1 disposition |
|---|---|
| 700–703 | Open: iPad family, privacy collection categories, trust/pinning, and Apple 4.8. **703 is the open P0.** |
| 704–708 | Open: lifecycle Close glyph, CP search focus, historical light action, intermittent read failures and Health checking. Historical/unverified cases remain labelled. |
| 709–714 | Independently reviewed L1 source fixes, **fixed-unverified live**. 709/710 are the two source-fixed P0s. Final deployment/phone proofs remain required. |
| 715 | Closed by old ID as **not a defect**, excluded from the register: store registration and Validate App occur at seal by owner choice. |
| 716 | Duplicate iPhone evidence for canonical Android 413 Block/Restrict sheet. |
| 717 | Open P1: ambiguous Showcase staging and absent safe cleanup. This turn adds installed proof that no draft-discard control exists. Draft and upload residue retained. |
| 718 | Open P2 for the first failed Unsend observation; its later cleared retry succeeds. **The cleanup obligation is satisfied**, but the initial failure has no established cause or product fix. |

No new finding ID or severity change this turn. Only 717/718 evidence and 718's
title/fix scope change. Android owns shared-client fixes; ordinary fixes await
owner triage. Server findings at `240c52d2cf85d59462956ccfa03bd1d5293dc70a`
passed iMac cross-check #1138; server→android #1124 carries. Android→iMac now
reviews this complete findings set once. The coordinator closes Phase 1.

## Installed cleanup and preservation

The coordinator cleared the cleanup fence and said the owner was at the phone
for XCTest approval. The skill's older stop-on-prompt rule is superseded by
that explicit instruction for this turn. `check_go(ios-build)` returned true
with fresh state; the existing signed WDA runner became ready. No Rora build,
install, passcode entry or settings change occurred.

| Step | Evidence / result |
|---|---|
| Before | 04:31:16.451Z: account 28, `/me` 200, 152/152 assets match client `ccee4b3f49c8df3767257d44e2a45bd81913d373`, ordinary ZIP `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`. Two drafts, three old failed actions, zero mutations. |
| Own DM 337 | Fresh native thread 2 open and GET 200 verified author 28, counterpart 30 and exact tagged text. ONE additional native confirmation. DELETE `/rora/main/messages/337` at 04:33:31.265Z, HTTP 200 at 04:33:32.115Z. Native Back/reopen plus GET 200 at 04:33:50.544Z show no 337 and no tagged own messages in the loaded results. No further retry is needed. |
| Showcase draft | Native entry into existing owner/member Verse 215 and its composer restored the exact tagged title. At 04:34:48.782Z: `stagedMedia=null`, no saved work attempt, Publish disabled, no Discard control. The installed UI offers **Close editor and keep draft**. Source `ShowcaseComposer.jsx:242–245,443–450` at ccee4b3f agrees. Closed through that control. No file reselect, upload, publish or storage erase. |
| After | 04:35:59.815Z: account/entry/push hashes unchanged; all five recovery-row **values** unchanged. Three pre-existing failed rows and the Showcase draft row are byte-identical. Only the already-empty thread-2 draft's timestamp/row hash changed; text 0, files 0. Two drafts / three old failed actions / zero mutations; durable and working journals agree. |
| Device | 23 recorded native taps, two navigation swipes, one native `anShow` search entry and keyboard dismissal. Fresh screen/target checks precede taps. Final native foreground is Rora, Feed shell, BODY focus, zero dialogs; the captured Feed frame was still loading, not a new feed-content pass. WDA and owned 8100/9100 forwards stopped, lock free. |

The journal changed from `891c6e6a…` to
`a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`
because of that empty draft timestamp. No data was erased to force a hash match.
Raw screenshots remain in the private build-evidence folder; public evidence
contains their digests and sanitized target/HTTP metadata, no credentials.

## Ledger reconciliation and residue

| Ledger obligation | Final disposition |
|---|---|
| Own report `7b819c68-2ede-4e19-b566-132a852236f9` on account 30's DM 336 | Restored/resolved_no_action by server portal proof; audit history intentionally retained. No repeat report. |
| Own message 337, reported by Android as `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` | Peer report restored/closed by server, then own message removed this turn with DELETE 200 and reopen proof. Android owns its message 336 cleanup. |
| `draft:showcase:1:215:new` | **Retained residue**, exact tagged row. UI discard is absent; the permitted UI-only cleanup cannot remove it. Android must supply a safe cleanup path in Phase 3. |
| Upload `ca58256e-0edb-4d0f-9c3c-009accc9efe6` | **UNKNOWN server/storage outcome**, no resource ID returned. Original coordinate and generated benign fixture retained. Server/Android reconcile this in the granted Phase 3 work; no relay production cleanup write requested. |
| Empty `draft:message:main:2` | No text/files or pending send. Normal local envelope retained; timestamp refreshed. No direct storage manipulation. |
| Normal navigation/read acknowledgements | Existing-member entry, read, presence and subscription traffic can occur. No artificial reversal of read state, and no claim of zero server activity. |

The residue publication direction is not evidence that the draft or bytes were
deleted. 717 remains open and blocks claiming successful end-to-end publishing
and cleanup. It does not cause another owner-step stop in this evidence turn.

## Consolidated scope and limits

This is the owner's platform-integrity sweep. Detailed dated evidence remains
in the linked reports; unchanged proofs were carried, not repeated.

| Scope | Evidence and remaining boundary |
|---|---|
| A, iOS MASVS | [security-audit.md](security-audit.md), [privacy-storage-audit.md](privacy-storage-audit.md): Keychain, ATS/TLS, URL ownership, WebView, actual package graph/manifests and bounded artifact-secret scan. Prior 35/35 native-boundary and 10/10 recovery fixtures. No distribution IPA scan, device backup extraction or full MASVS certification. |
| Session/lifecycle | Installed account/session preserved; settings/password/deletion walk cancelled at final empty forms. No live signup/logout, account switch or deletion submitted. Actual purge is server 008; R-016 remains under 703. |
| Feed/profile/discovery/settings | [core-flow-audit.md](core-flow-audit.md), [journey-audit.md](journey-audit.md), [consolidation-checkpoint.md](consolidation-checkpoint.md): read/navigation, own editor cancel, permitted search and cleanup. No unreported full mutation coverage claim. |
| DM/realtime/notifications/report/block | Own 337 send persistence, neutral report and foreground badge sample; server portal closure; final unsend proof above. APNs delivery and full F-WA7a closure unverified. F-WA7b is Android 412 peer evidence, not iPhone proof. 716 duplicates Android 413's inaccessible Block/Restrict sheet; no block submitted. |
| Verses/CP | Existing-member 215 entry, runtime and editor observed; 705/707/708 remain open, 706 historical enabled action unverified. FILTER-01 is Android 421 peer evidence. No granular CP/P-half expansion. |
| Media/publishing | One benign-image staging attempt previously failed; 717 records it. Native picker opening/cancel and Inspector file setup are distinguished. Publish/edit/delete, comments/reactions/follows were not certified end to end. No new media action this turn. |
| Accessibility/resilience | Largest standard text sample/restoration and three bounded computed contrast spots carry. VoiceOver owner-deferred. Four isolated lifecycle fixtures carry. Simulator UI offline/poor-network, cold-start timing and long-feed memory remain unmeasured; no phone networking change. |
| C, App Store | [store-drafts.md](store-drafts.md): Apple 1.2/4.8/deletion, privacy mapping, export/age/reviewer/screenshot drafts. Xcode 26.3 / iOS SDK 26.2 development-signed Release archive and local signature/structure checks carry. App Store record, distribution signing and Validate App at seal (owner registers); no upload or record creation. |
| D3 / child safety | Server 031 tracks missing store age signals/consent implementation; no live native enforcement claim. L1 source passes 709–714 carry. Variables, go-live and benign phone proof belong to the final combined release. |

Old-ID mappings remain in findings.json: R-016 and the CP09/CP10 iOS IDs.
R-015/deletion and shared F-WA/FILTER items remain attributed to their canonical
server/Android records, not duplicated as newly verified iOS fixes. Owner
deferrals and seal prerequisites are not defects or missing audit rows.

## Verification and handoff

`evidence/cleanup-final/verify.py` passes preservation, receipt, input-count,
register/schema/pin, syntax, source-guard and legal-activation checks. JSON/JSONL
parse checks and `git diff --check` pass. No historical product suite rerun was
warranted for this report/evidence delta. Labels: **I** installed native action;
**C** source/Inspector/offline assertions; **fixture** local tests carried;
**D** attributed server receipts; **O** owner/coordinator scope. No new **P2**
two-phone proof or owner acceptance.

PS-1.12 is implemented as an assessment. PS-1.13 is implemented as the bounded
integrity assessment with the named failures/residue. PS-1.14 remains in_progress
because Validate App belongs to the seal. PS-1.15 remains in_progress pending
Android's cross-check. These states do not mark product fixes verified.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) and its
README, within this task's cleanup authorization. No product edit, install,
production SQL, deploy/environment change or other-account mutation. The five
inherited untracked entries and three Vercel guards remain; activationAllowed
is false. **MAIN UI TOUCHED: none.**

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/final-findings.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/findings.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/cleanup-final/verification.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
