# iMac Phase 1 findings cross-check

**Review-pass on `d093fd9f8a28faf7b696fd75aeba4947238a5a80`**, `ios/platform-sweep`, input #1140 (`79bb67ba-324a-4c0e-9a93-1eb2734e693b`). This is the first whole-set cross-check: all 18 records, their supporting reports, scope dispositions and ledger were read. No contested finding or missing disposition requires a report revision. Product fixes, successful end-to-end publishing and full ledger reversal are not certified by this verdict.

Task `android-crosscheck-ios`, execution `android-mvt26nsz-rq9zo`. Reviewer branch `android/platform-sweep`, starting at `a8356cc83f2b9f0304041c89b846e3ff40b5a390`. Fetched the exact iMac source from origin. Review evidence is [verification.json](evidence/crosscheck-ios-d093fd9f/verification.json); its [offline verifier](evidence/crosscheck-ios-d093fd9f/verify.py) reads pinned Git blobs and makes no device, production, build or database calls.

The ledger is **reconciled with explicit residue**, as #1140 states. DM337 cleanup and both report closures are supported. The Showcase draft and uncertain upload remain open under 717. The dispatched instruction carries these into Phase 3 and requests no further cleanup before fix-plan. This pass accepts that truthful disposition; it is not evidence of deletion of the draft or stored bytes, an acceptance of product risk, or authority to close Phase 1 unconditionally. The coordinator retains the phase gate and the residue in triage.

## Evidence and findings

All six supplied artifact hashes match. The register has 18 unique records with the required keys and criterion pins: **3 P0 / 8 P1 / 7 P2**, **11 open / 6 fixed-unverified / 1 duplicate**. Only 703 is open P0; 709 and 710 are source-fixed P0s awaiting the final release. None is marked owner-accepted. Severity is assessed against the batch's criteria and stated evidence limits, not inferred from a missing test alone.

| Finding | Evidence reviewed and verdict |
|---|---|
| PS-STORE-IOS-700, P1/open | Four target/configuration declarations at `project.pbxproj:472,495,520,545` and archive receipt retain iPad. Supported as mismatch with owner iPhone-only scope, explicitly not an Apple ban on iPad. iMac owns the fix. |
| PS-PRIV-IOS-701, P1/open | Independently parsed the root source plist and matched its hash/data to the archive receipt. Three bundled manifests contain nine categories, omitting Messages, Contacts, CustomerSupport and OtherDiagnosticData. Pinned client/server traces show persistent DM, social graph and account-bound support diagnostics. Supported as bundled-declaration reconciliation, without claiming submitted App Privacy answers exist. |
| PS-SEC-IOS-702, P2/open | Native notification/binding URLSession paths use platform trust, with no custom pin evaluator in the audited source. MASVS-NETWORK-2 pin is appropriate. P2 and owner choice are proportionate; absence of pinning is not presented as a demonstrated TLS bypass or exposure. |
| PS-STORE-IOS-703, P0/open | Installed provider GET200 says Google/Discord available and Apple unavailable; source gates agree. Apple 4.8 equivalent-login condition applies to the evidenced general social app. R-016 is retained. Operator/provider and Android visibility work are correctly separated; no live sign-in/logout or final compliant configuration claimed. |
| PS-UX-IOS-704, P2/open | Default and largest-text receipts show zero-width, 17px-high close SVG. Viewed the default screenshot: blank outlined control, reachable Cancel and disabled deletion submission. Source padding/flex trace supports the diagnosis. P2 reflects a redundant affordance failure; Main freeze requires owner disposition. |
| PS-UX-IOS-705, P2/open | Current installed query/editor/return/clear receipt ends at H2, zero query, searchFocused=false. `CommandTaskPage.jsx:21` still focuses the heading on shown-title changes. Historical CP09-IOS-SEARCH-FOCUS-01 is under supersedes. Android owns this focus path. |
| PS-UX-IOS-706, P2/open | Historical enabled White Cube dark glyph evidence and unchanged stylesheet support carrying CP09-IOS-LIGHT-ACTION-01. The current disabled light-button sample is explicitly a different state and does not close it. No current ratio or reproduction overclaim. |
| PS-UX-IOS-707, P2/open | Historical Hub read failures and current Showcase timeout/retry captures are distinct from later successful preview/runtime/member GETs. CP10-IOS-READ-FAIL-01 retained. No invented HTTP status, backend cause or permanent recovery claim. Android/server diagnosis remains open. |
| PS-UX-IOS-708, P2/open | Current Health receipt contains checking; historical release report expected current. CP10-IOS-HEALTH-STATE-01 retained as verification mismatch. Report correctly leaves commissioning/configuration versus product cause unresolved. |
| PS-SAFE-API-709, P0/fixed-unverified | Original mocked proof scans/preserves re-encoded bytes rather than originals; Part 3 admission/preservation criterion supports P0. Later review and focused fixtures establish source correction, not live installation. |
| PS-SAFE-API-710, P0/fixed-unverified | Mocked record failure leaves ciphertext without durable case/hold and overstates completed steps. Subsequent SQL/handler recovery evidence supports source fix. Failure of the required child-safety path supports the original P0. |
| PS-SAFE-API-711, P1/fixed-unverified | Original upload-response-loss fixture loses an object locator; reviewed stable identity/status recovery covers it. No fresh production-loss claim. |
| PS-SAFE-API-712, P1/fixed-unverified | Missing alert route, failed delivery and readiness failures have specific mocked counterexamples. Reviewed outbox/recovery and release prerequisite evidence support source fix; actual delivery remains a release check. |
| PS-SAFE-API-713, P1/fixed-unverified | Original privileged export omits runbook metadata. Reviewed restricted export/role/audit changes and contracts support the source disposition. No real evidence export or reporting submission by this reviewer. |
| PS-SAFE-API-714, P1/fixed-unverified | Real disposable SQL counterexample establishes NULL/empty-envelope bypass. Later 28-check proof and 39 malformed-envelope regression support correction. All eight migration/rollback hashes match reviewed656d99b1. PostgreSQL18.4 independent iMac execution versus server-attributed17 is explicit. Encryption is not asserted from a SQL CHECK alone. |
| PS-UX-IOS-716, P1/duplicate | iPhone block dialog top924.09 exceeds viewport896; final controls are farther below. Source provider/portal/CSS ancestry matches Android413. Duplicate mapping is correct; Inspector Escape is explicitly cleanup, not native dismissal or successful blocking. |
| PS-FUNC-IOS-717, P1/open | One media POST is cancelled without response; work read shows no tagged work, while draft retains upload coordinate but no resource receipt/attempt. `ShowcaseComposer.jsx:118–130,168–194,244–246,443–448` and runtime staging/discard paths support missing status recovery/discard. Native reopen confirms retained draft and disabled Publish. P1 core-publishing/recovery finding is supported without diagnosing a server fault or asserting zero stored bytes. Android/server own the fix/reconciliation. |
| PS-FUNC-IOS-718, P2/open | First Unsend did not remove the message, but no DELETE receipt was captured then. Later cleared native attempt and reopen prove cleanup. P2 retains an unresolved intermittent symptom; it does not claim a permanent unsend defect, product fix or remaining removal obligation. |

709–714 assess **pipeline-L1 / D2-L5 with D2-L4**. Their original urgency, independent source reviews and remaining deployment boundary are kept separate. Reviewed source/fixture evidence was read and hash-checked, not relabelled as this laptop running PostgreSQL or the phone release. No unchanged historical suite was rerun.

Official primary references were checked during this review: [Apple login services](https://developer.apple.com/app-store/review/guidelines/#login-services), [Apple data categories and disclosure rules](https://developer.apple.com/app-store/app-privacy-details/), and [OWASP MASVS network controls](https://mas.owasp.org/MASVS/08-MASVS-NETWORK/). They support the mappings above. Retrieved pages are not an archived 28 October snapshot; the findings retain the batch's 2026-10-28 / MASVS v2.1.0 pins. No new legal interpretation is used to expand scope.

## Required coverage and old IDs

No §6 subject is silently omitted. The following explicit limitations are not passes and must remain visible in the scorecard. The owner's integrity-sweep scope does not require a new menu-by-menu or per-setting pass.

| Scope | Disposition checked |
|---|---|
| A: iOS storage, ATS/certificates, links, WKWebView | Source/native-boundary evidence in security-audit.md and privacy-storage-audit.md; scoped Keychain, cookies, OAuth verifier/state and recovery storage. Backup extraction, hostile certificate runtime tests and whole-MASVS certification not claimed. |
| A: actual SDK/API manifests and artifact scan | Package graph, transitive filesystem, archive manifest aggregate and bounded secret-pattern scan recorded. Development Release archive is distinguished from distribution IPA. DispatchTime question remains an inference pending precise policy/validation evidence. |
| B: session, auth/lifecycle, feed, profiles, discovery/settings | Installed preservation/navigation and cancellation walks; immediate logout/code-send controls deliberately not activated. Signup/account switch/destructive submissions are not claimed. Profile persistence is not inferred from opening an editor. |
| B: DM/realtime/push, report/block | Send337 persistence, reciprocal foreground unread sample, report/portal lifecycle and cleanup supported. Background APNs and complete F-WA7a verification remain unverified. F-WA7b has canonical Android412 evidence, not fabricated iPhone proof. Block failure716 remains canonical413. |
| B: Verse/CP and media | Existing-member entry, CP and draft lifecycle sampled. Publishing failure717 prevents publish/edit/delete completion; comments/reactions/follows not certified. Reported CP defects retained. No per-setting/P-half expansion; FILTER-01 attributed to Android421. |
| B: accessibility and resilience | Largest standard text restored; three bounded computed contrast spots independently recompute to15.780,8.196,16.257. VoiceOver deferred by owner. Four lifecycle fixtures are logic tests; simulator UI offline/poor-network, cold-start timing and long-feed memory remain explicitly unmeasured. They are evidence limits, not invented product defects or claims of completion. |
| C: App Store | 1.2/4.8/deletion dispositions, privacy/export/age/reviewer/screenshot drafts and Xcode26.3/iOS26.2 development archive recorded. Registration, distribution signing and Validate App remain owner seal steps. 715 was withdrawn as not-a-defect by old ID; no acceptance of Xcode's create-record offer. |
| D3 / child safety | Missing age/consent integration attributed to server031; no native enforcement claimed. L1 source fixes remain unreleased, variables and benign upload proofs at final release. |

Fetched canonical server findings `240c52d2cf85d59462956ccfa03bd1d5293dc70a` confirm R-015 under PS-SAFE-API-011/P0, SR-PURGE-COPYREVIEW-01 and R-003 under PS-DEL-API-008/P0, and PS-AGE-API-031/P1. iMac does not duplicate these as new findings or close them. R-016 and the four CP09/CP10 defect IDs are all under supersedes in its register. CP10-IOS-RESOURCE-SMOKE-01 remains a named coverage gap in the historical flow report, within the owner's reduced CP scope. F-WA7a/b and FILTER-01 retain Android canonical records. No carried iMac defect ID was silently lost.

## Ledger and preservation verdict

Independent offline assertions support:

- One final DELETE337 sent and HTTP200 received, following an exact author28/counterpart30/thread2 check. Native Back/reopen plus GET200 has no337 and zero own tagged messages **in the loaded results**. No further337 cleanup is needed.
- Both neutral reports were restored before resolved_no_action. The iMac's attributed server-ledger hash matches exact7e7875fb. Moderation/audit history is intentionally retained; no appeal was exercised.
- Initial three failed action rows are identical to the final rows. All five final-pass values remain unchanged; only the empty thread2 draft timestamp/row hash changes. Account28, entry/push hashes, two drafts/three failed actions/zero mutations and working/durable journal agreement match the stated receipts.
- 152 installed asset comparisons, 23 native taps/two swipes, final Feed shell/BODY/zero dialogs and stopped automation/free lock are supported by saved receipts. The final Feed capture was loading. These are reviewed iMac observations, not new Android phone observations.
- The tagged `draft:showcase:1:215:new` remains byte-identical. Installed controls offer keep-draft and disabled Publish, no discard. Upload `ca58256e-0edb-4d0f-9c3c-009accc9efe6` has **UNKNOWN server/storage outcome**. Both remain717 residue; no claim of full reversal, server cleanup or discarded bytes.

Private raw cleanup screenshots and the native archive were not transferred to this laptop. Review uses committed sanitized receipts/hashes and the available lifecycle screenshot; it does not independently recertify physical gestures or the archive executable. This limit does not contradict any finding's proof label.

## Verification and next action

`python docs/reports/platform-sweep-2026-10/android/evidence/crosscheck-ios-d093fd9f/verify.py`: **74 assertions pass**, including six input hashes, schema/counts/pins, old-ID mapping, native manifest/source agreement, 11 client source hashes, eight reviewed migration hashes, source-fixed status, cleanup/preservation, contrast arithmetic, unchanged iMac product trees, deployment guards and activationAllowed=false. `git diff --check` passes. No build/install/deploy; check_go side-effect gate was not needed. No production read/write, device access, source implementation, legal edit, social mutation or new product finding.

PS-1.15 moves to **verified for the three findings cross-checks**, carrying server→android #1124 on a8356cc8 and iMac→server #1138 on240c52d2. The coordinator owns phase closure, merged register and owner triage; remaining product/coverage/residue states are not promoted. Next iMac action: carry the pass and the explicit717/718 dispositions; no broad audit restart or additional cleanup before fix-plan. Shared-client fixes await that plan. Skills used: **none**; direct Git/source/evidence review and offline assertions. **MAIN UI TOUCHED: none.** The 12 inherited untracked entries are preserved.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this review's containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/crosscheck-ios-d093fd9f.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/crosscheck-ios-d093fd9f/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
