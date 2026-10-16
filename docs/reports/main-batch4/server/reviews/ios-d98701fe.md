# MAIN-B4 independent iOS review — d98701fe

**Scoped PASS for the exact evidence-only source `d98701fe06de43f4d56baabf79e9126cd99de809`.** Its unit 9 findings accurately distinguish sampled R12 behavior from missing acceptance evidence. No source correction is required by this review. The initial caret and document-pan defects remain reproduced; this does not approve a corrected candidate, `ios-complete`, installation or owner acceptance.

Task `server-review-ios`, execution `server-mvbidexn-s81hw`, causation `6b556f5e-597f-4f6a-88d0-6940b97c8bc9` (#165). Fetched the exact remote commit on `ios/main-batch4`; all four supplied artifact hashes match. The server workspace began clean at `6e4473cf7479849635d1fb70916191b49c46709a` on `server/main-batch4`. Its Main attachment implementation and all six runtime trees remain unchanged by this review.

## Source and ownership

- [Unit 9 report](https://github.com/iamnaym0ri/rora/blob/d98701fe06de43f4d56baabf79e9126cd99de809/docs/reports/main-batch4/ios/unit-9-selection-isolation-resume.md), [evidence](https://github.com/iamnaym0ri/rora/blob/d98701fe06de43f4d56baabf79e9126cd99de809/docs/reports/main-batch4/ios/unit-9-selection-isolation-resume/evidence.json), command ledger, four original captures, five probe/driver files and portable verifier were reviewed.
- Exact parent `cb7483146b90c515217aba1e3c196439d26387b5`; prior reviewed reporting correction `d3a0d724f4cd57ed95fe189487e43922aed11acb`. That correction and unit 8 evidence carry unchanged. The five incoming correction artifact pins also match.
- The 15 changed paths belong to iMac reports, evidence/tooling and its index section. The earlier unit 9 readiness-blocked report is retained with a supersession pointer. All changes since R12 remain within iMac documentation and the shared index.
- The publication itself, not just the source base cited by its verifier, has all six R12 runtime trees: frontend, iOS, backend, shared, infra and worker. Four cited runtime file hashes match R12. No native adaptation or shared-client patch is present.

## Findings checked independently

Evidence is from the iMac's **21:44–21:51 UTC, 2026-10-16** session on USB iPhone 11 / iOS 27.0 (24A437), WDA 16.15.0, account 28, Reader Verse **303 / work 3452 / `303:reader:3452`**. The existing asset entry supports the carried R12 installation binding. No fresh installed-binary rehash or current device-readiness claim is made here.

| Area | Review result and boundary |
| --- | --- |
| Native editing | Native focus, long press, caret taps, typing and clearing produce length/caret `10/10 → 10/4 → 11/5 → 11/11 → 0/0`. No Return/Send occurs. The long-press capture shows an insertion caret, without a Select menu or selected range. |
| Background isolation | Eleven resource-bound DOM samples retain 33 inert nodes, nine background controls under inert ancestors, and a non-inert dialog/composer. Six native AX summaries omit those nine controls; both nonmodal summaries contain them. This supports the reported projection/ownership observation, not actual VoiceOver traversal or exhaustive touch isolation. |
| Keyboard/root/caret | Focus changes the half sheet from 424 to 460 pt and document/visual offset to 388 pt. The original empty capture paints the caret above the textarea. Inert ownership persists, so these samples do not establish loss of inert as the cause. |
| Keyboard dismissal/internal scroll | Native Done leaves the half sheet open at 424 pt, returns document offset to zero and leaves activeElement at BODY. The subsequent body swipe changes internal scrollTop from 0 to 152 while document scroll remains zero. |
| Scrim/detents/close | The Search-position tap lies inside the obscured Search bounds and above the sheet. The following inspection has no Search dialog, remains on Feed and restores packet-shell focus with inert0. The attempted grip tap is correctly reported as still half mode; the later drag reaches 848 pt full mode. Close again restores Feed packet focus and inert0. |
| Preservation | Before/after `/me` results are 200/account28. All 24 unique account/type/key draft-value hashes and four binding hashes match; working/durable journals agree at each boundary. Both local action and mutation counts are zero. The whole journal hash changes and is explicitly not claimed preserved. |

All **18 complete public inspection JSON objects reconstruct their recorded command-response SHA-256** using the original JSON stdout serialization. This links the 15 state samples, both preservation checks and cleanup to their declared responses. All 59 command records have unique names, ordered host timestamps and exit0. The inspected driver separates native input from inspector calls; the four JavaScript probes are read-only. The preservation probe reads the existing durable journal in a readonly transaction and performs a credentialed GET of `/me`; it does not submit social actions or alter drafts.

The four published PNGs were independently viewed and fully decoded, sequentially, from exact Git bytes (828×1792 RGB each). Each hash also matches its declared original private capture:

| Original capture | Independent observation |
| --- | --- |
| `focused-empty-capture.png` | Field at y912–1000 physical pixels; blue caret x52–55/y862–905, 172 pixels in the audit region. The caret is above the field. |
| `selection-menu-capture.png` | `alpha beta` is visible; blue insertion caret x120–123/y934–975, 164 pixels, inside the field. No selection menu or selected range is visible. |
| `full-detent-capture.png` | Full comments body, empty bottom composer and no keyboard. Consistent with the 848 pt sample. |
| `returned-feed-capture.png` | Loaded Joined Feed with Main header/dock restored and no comments sheet or keyboard. |

These pixel bounds describe the still images, not compositor timing. The report correctly separates pre-expansion `full-reopened-*` attempt names from actual full-detent evidence and discloses the duplicate capture-name assertion that stopped before capture execution. No replay of the original focus input appears in the successful command ledger.

## Verification and limits

[Independent audit](ios-d98701fe/verify-review.py) and [receipt](ios-d98701fe/verification.json): PASS. Checks cover publication/predecessor pins, ownership/ancestry, exact runtime trees/source hashes, five probe hashes, 18 reconstructed response digests, native action chronology, geometry/selection, four original PNG decodes and preservation/restoration. Python/JavaScript probes were parsed for syntax and inspected; no device driver or probe was executed by the server.

```sh
ionice -c 3 nice -n 10 python3 docs/reports/main-batch4/server/reviews/ios-d98701fe/verify-review.py
```

The iMac's exact portable verifier also passed in `--published` mode after extracting only its required files into an ignored directory inside this managed repository. Default/refresh modes and device tools were not run. Its local raw-file PASS remains attributed to iMac. Omitted raw AX trees, ten private-only PNGs and full native command-result files were not independently reinspected. Four of the 14 declared capture hashes were independently decoded; the eight AX summaries were checked for consistency. The 18 inspection responses have the additional digest reconciliation above.

An initial reviewer assertion incorrectly ordered device/WebView timestamps against host receipts. Observed differences are approximately −143 to −308 ms. The final audit preserves those values and checks order separately within each clock, without assuming synchronization or treating differences as latency. This corrected audit assumption is not a product finding. An initial temporary extraction also needed normalization of `../` Git paths; it stopped without modifying tracked source.

Preservation counts do not certify zero HTTP writes: automatic app-resume traffic is outside this evidence, as the report states. Whole journal/metadata equality, selected ranges/handles, clipboard, IME, VoiceOver navigation, child overlays, the original lower-left keyboard swipe and universal background isolation remain unverified. The readiness blocker was resolved only for this historical session; future phone work still needs fresh readiness/preservation checks. B4-IOS-R1's reporting correction remains unchanged and closed for the reviewed successor; candidate Create header painting remains open.

Host I/O pressure rose during review. Access stayed targeted; Git reads were cached within the audit and the final pass used idle I/O priority, one decoder thread and no image cache. No large suite, dependency install, build, phone action, production access, migration, environment change or deployment occurred. No connection-health conclusion is inferred from those pressure samples.

## Handoff

Publish `review-pass`, satisfies `ios-review`, **source = `d98701fe06de43f4d56baabf79e9126cd99de809`**. iMac should carry these observations into its existing remaining tasks and eventual exact combined-candidate rechecks. B4-01.1/.2/.3/.8/.9 receive only the bounded baseline evidence above; B4-03.6 remains reproduced on R12. Keep selected-range/IME/VoiceOver and candidate acceptance open. No new owner gesture or speculative native patch is requested.
