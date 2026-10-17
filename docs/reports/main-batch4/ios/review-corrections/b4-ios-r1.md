# MAIN-B4 B4-IOS-R1 — Create header evidence corrected

**The reporting defect is corrected; the product's header-paint defect remains open.** Reinspection of the four original Create PNGs confirms the server finding: DOM/AX bounds compensate for root movement, but the delayed multiline image does not paint the Create title or Back control. The earlier claim that the settled header was visible was incorrect.

## Input and scope

- Task `imac-address-ios-review`, execution `imac-mvb4vz2q-e9pjs`, causation `1d1732bf-b271-48ed-9375-53dce7c06217` (#137).
- Reviewed iOS source: `c7f8c0083a92f913e429f1255f753ab01fb68b4d`.
- Fetched exact review publication `a2ee86a498e3c7b47bbf8854397dcb4a28626d37` from origin and verified all five supplied artifact hashes. [Server finding](https://github.com/iamnaym0ri/rora/blob/a2ee86a498e3c7b47bbf8854397dcb4a28626d37/docs/reports/main-batch4/server/reviews/ios-c7f8c008.md).
- Started clean at `7aadf923896521ce29d0410f23893ed5f82bd4ea` on `ios/main-batch4`; preserved the separate unit9 device-readiness checkpoint.
- Scope is the carried B4-IOS-R1 correction only. Unit8 caret findings and limitations are unchanged. No native/shared/backend code, phone commands, build, installation, environment or production action occurred.

## Corrected account of the existing captures

The [first-focus PNG](../unit-2-create/captures/create-first-focus.png) paints the title and Back control. Both the [two-line PNG](../unit-2-create/captures/create-description-typed.png) and [delayed five-line PNG](../unit-2-create/captures/create-description-multiline-settled.png) omit them; form content occupies the top region. The five-line caret remains visible.

The command ledger records the last multiline typing receipt at **08:47:20.955990 UTC** and the delayed PNG receipt at **08:48:07.438722 UTC**, an interval of **46.482732 seconds**. Only a screenshot and read-only geometry inspection intervene. This is evidence of absence in a delayed sample, not continuous recording of absence for the whole interval. Receipt timestamps also do not identify compositor times.

The subsequent native AX snapshot at 08:48:09.746003 reports Back/title frames and `isVisible=1`. Those values do not override the actual PNG. The historical `settledNativeHeaderAndKeyboard` field remains unchanged, with an explicit interpretation explaining that it contains AX data, not a painted-visibility assertion.

The [later user-scroll PNG](../unit-2-create/captures/create-user-scroll.png) paints the header again, after clearing the temporary text, closing/reopening the keyboard and the user swipe at 08:49:15.829236. It does not establish spontaneous repaint of the same multiline state without input. The underlying cause remains unproven.

## Changes and verification

- Corrected the [unit2 report](../unit-2-create.md), including its summary, chronology, source interpretation, B4-12.1 disposition and image captions, plus the [iMac index](../../index.md). The report explicitly records the original error and this correction.
- Corrected the [evidence](../unit-2-create/evidence.json) limitation and added capture captions and a `headerPaintReview` chronology. Updated its [local packager/verifier](../unit-2-create/verify-evidence.py) so regeneration retains the correction and checks existing images byte-for-byte before using them.
- Preserved all four original PNG bytes/names, all 57 command records, all 16 geometry summaries, original AX records, preservation/cleanup summaries and the other established findings. The raw capture chronology was not changed.
- Local unit2 audit: **57 receipts, 16 samples, 24 historical draft values and four published capture hashes PASS**. This rehashes existing local material; it is not a fresh phone preservation check.
- [Portable correction verifier](b4-ios-r1/verify-correction.py), [results](b4-ios-r1/verification.json): five exact review pins, original PNG hashes/dimensions, chronology, unchanged observations and all unit8 tracked bytes match. Six runtime trees remain R12; the helper parses without device execution. The verifier checks provenance and preservation of the evidence, not whether an automated detector can recognize a painted header. The visual conclusion comes from reinspection of the original images.
- `git diff --check` passes. No runtime suite was restarted for this reporting-only correction.

## Remaining status and handoff

B4-IOS-R1 is **addressed for independent re-review**, not self-approved. B4-12.1 still requires the corrected candidate to keep the outer shell static and paint its header through first/lower/multiline focus, keyboard close/reopen and subsequent inner scrolling. DOM or AX bounds alone cannot close that acceptance. No speculative WKWebView patch or new gesture is requested by this correction.

Unit8's supported half-mode caret reproduction remains intact, including its timing, selection, preservation and cause limits. Unit9's separate readiness blocker remains unresolved; this offline task did not touch the phone or establish a fresh replacement boundary. No `ios-complete`, deployment, installed acceptance or owner acceptance is declared. Android should consume the corrected interpretation in B4-12.1/.5, and server should re-review the exact successor publication.
