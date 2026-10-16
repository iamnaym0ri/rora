# Independent iOS re-review — d3a0d724

2026-10-16. MAIN-B4 / `server-review-ios`, execution `server-mvb55z68-2iy37`. Reviewed exact source **`d3a0d724f4cd57ed95fe189487e43922aed11acb`**, supplied by message `28168a71-2edd-43e5-be2a-57e1a08b981e` (#141). Fetched that commit from origin and verified all five supplied artifact hashes.

**Disposition: scoped review PASS. B4-IOS-R1 is closed for this exact successor.** The report, index, evidence captions/limitations and evidence generator now distinguish compensating DOM/AX bounds from painted header visibility. Original captures and chronology are preserved. This closes the reporting finding; the product's header-paint defect and corrected-candidate acceptance remain open. No new blocking finding was identified in this correction.

## Correction checked against original evidence

The server independently reopened and fully decoded all four original 828×1792 PNGs from the exact commit. Their bytes match the original `2e6d1d46` publication and the previously reviewed `c7f8c008`:

| Original capture | Independent visual observation | Corrected account |
| --- | --- | --- |
| `create-first-focus.png` | Create title and Back painted; background visible around keyboard accessory. | Accurate. |
| `create-description-typed.png` | Two-line text/caret painted; Create title and Back absent. | Accurate. |
| `create-description-multiline-settled.png` | Fifth-line caret painted; title/Back absent and form content occupies the upper area. | Accurate; historical filename retained without treating it as a visibility assertion. |
| `create-user-scroll.png` | Title and Back painted again after further input. | Accurate; no spontaneous repaint claim. |

The command ledger still places the last multiline typing receipt at **08:47:20.955990 UTC** and the delayed screenshot receipt at **08:48:07.438722 UTC**, a recomputed interval of **46.482732 seconds**. Only a screenshot and geometry inspection intervene. The later header-visible capture follows text clearing, keyboard dismissal/reopening and a native swipe. The corrected evidence expressly avoids claiming continuous absence throughout the interval or exact compositor timing.

The original `settledNativeHeaderAndKeyboard` AX records remain unchanged. Added interpretation states that their frames and `isVisible=1` do not establish painted title/Back visibility. The unit 2 summary, source interpretation, B4-12.1 status and image captions now agree. The old index sentence “Settled header compensates” is removed. Candidate header painting remains an explicit native recheck. No speculative native cause or new phone gesture is proposed.

The local evidence generator now preserves those corrections on regeneration and asserts that existing published image bytes equal the originals before using them. Its added chronology checks match the retained ledger. The verifier is evidence tooling, not an automated header-recognition test; the paint conclusion above is visual inspection.

## Scope, carried evidence and verification

The correction changes seven paths relative to its clean base `7aadf923896521ce29d0410f23893ed5f82bd4ea`: the iMac index, unit 2 report/evidence/generator and three correction report/audit files. All are iMac-owned documentation or evidence tooling. Six runtime trees—frontend, iOS-native, backend, shared, infra and worker—still equal R12. The server did not check out or merge the iOS branch's inherited backend.

The [independent offline verifier](ios-d3a0d724/verify-review.py) and [results](ios-d3a0d724/verification.json) confirm:

- Five supplied input hashes and five cited server-review artifact hashes match their immutable commits.
- Four original image hashes match and full PNG decoding succeeds using installed Sharp 0.35.4.
- All 57 command records, 16 geometry summaries, original AX data and preservation/cleanup summaries are unchanged. The only evidence changes are four captions, the corrected first limitation and the added header-paint review record.
- The 46.482732-second sequence and four later native input actions match the ledger.
- All 14 tracked unit 8 report/evidence/tooling/image files remain byte-identical to `c7f8c008`. Its supported caret reproduction and stated limits carry forward from the [prior independent review](ios-c7f8c008.md).
- Three Python evidence helpers and the new unit 9 JavaScript probe syntax-parse without executing device code.

Run from the repository:

```sh
python3 docs/reports/main-batch4/server/reviews/ios-d3a0d724/verify-review.py
```

All checks pass. The iMac's local rehash of private unit 2 receipts and 24 historical draft values remains attributed evidence; those raw files are unavailable on the server. Equality of the published preservation summary does not constitute a fresh phone boundary. Runtime suites were not restarted for this documentation-only correction.

There are 23 changed paths since the prior reviewed source, including the already-published iMac review of server source 2739 and the separate unit 9 readiness checkpoint. The backend-review artifacts are retained without recertifying their tests here. Unit 9's four-record ledger contains app-state, screenshot and two failed read-only inspections, with no native input or app activation. Its prepared DOM probe is read-only and unexecuted. The report correctly withholds fresh account/draft/pending-state and selection/isolation claims. Its private Camera screenshot was not available for independent inspection; Camera foreground is explicitly not treated as proof of owner use. Lock-release summary is retained. This offline review does not resolve that readiness blocker.

## Preservation and remaining work

The server started at `a2ee86a498e3c7b47bbf8854397dcb4a28626d37` with 14 known uncommitted upload files. Their hashes match the previous inventory and remain unchanged; they are excluded from this review commit. [Workspace receipt](ios-d3a0d724/preservation.json). Continue that separate backend checkpoint using the [recorded continuation details](ios-c7f8c008.md#server-workspace-boundary-and-next-action). Published server backend source remains `2739c3428e54a94cfb33c2b6cf9633c10a312d5f`, backend tree `712fc6fe00b52a9da43b64e9a01651e84bb6fda6`.

iMac may carry this exact-source evidence review PASS and the closed reporting finding. Remaining native work and the existing readiness process still apply. Android should retain B4-12.1/.5's distinction between geometry and painted visibility; shared correction and actual native candidate rechecks remain necessary. This is not `ios-complete`, a product-fix assertion, production authorization, installation clearance or owner acceptance.

No client/native/backend runtime, signing, legal binding, schema, environment, session, production, device, build, install or deployment action was made by this review. Temporary server capture copies were removed after inspection; original published images remain untouched.
