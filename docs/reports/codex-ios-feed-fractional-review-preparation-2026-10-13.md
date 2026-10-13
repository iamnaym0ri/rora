# Friends fractional restoration — iMac review preparation

Run 10, 2026-10-13. **AND-R8-FRIENDS-01 independently reproduces on exact R8 source. Android's corrected successor is not yet published at the checked shared-branch head; implementation review remains pending.** Android retains shared implementation ownership. No phone access, build, installation, application edit or owner checklist occurred in this run.

## Records and installed state

- Installed R: `aa0044689e4a893eb059b29e0f032c54745fc98a`; complete C: `3e4fb601cef7b55cd6be137a24e5f5ecf870a325`.
- Android publication: `743e48c52430c3917ff20e3184b1e2e36dfdccf4`. Its report explicitly separates installation/preflight PASS from the open Friends defect. Account30 and six current draft records were preserved according to Android's receipt.
- iPhone publication: `9b55b6a709235a7b1ba3b8216a759ff4691cb42c`. Installation/preflight PASS, account28 and four current boundary draft rows preserved.
- The coordinator has received both exact-R8 receipts. This supersedes Run 9's then-pending Android-receipt status. Server owns their independent reconciliation; no repeat device verification or rollout is implied here.
- Observed `android/feed-repair-batch1` head: `e50722e5b4c70a17269528a7f4e393774b767d8c`. Comparison from accepted C contains installation/publication documentation only, with no application-source correction. Android's platform receipt lives on `android/phase8b-device-testing`; its source identity is distinct from later documentation commits.

Both installed apps remain R8 while the owner explores. No replacement is scheduled by this report.

## Focused independent reproduction

Read Android's exact report, native mismatch capture, regression source and failing output at publication743e48c5. The physical finding saved `10.311111450195312px`; the returned connected list had `clientHeight=208`, `scrollHeight=218`, `scrollTop=0`, and current session ownership. Integer dimensions report a10px range despite the accepted fractional target.

Inspected exact-R8 `friendsScrollRestore.js` and its single Feed consumer. The pre-assignment condition `scrollHeight - clientHeight < target` rejects this case before assignment. Independently ran Android's regression against `/Users/josh/Projects/rora-ios-feed1-r8`, changing only its Windows import URL. The desired restoration assertion remains unchanged and fails as expected: `restored:false`, `actual:0`, exit1. This is local deterministic evidence of the R8 defect, not a device recheck or a fix. Original Android evidence and iMac output are adjacent.

## Successor review boundary

When Android supplies exact corrected C, verify its actual source/tree and review the delta from accepted C. Keep the review focused on:

1. Fractional target versus rounded layout range: a feasible position gets an assignment attempt, and completion depends on the actual resulting position. Exercise accepted fractional writes, browser clamping/quantization and rejected writes; a nonzero target must not silently become successful zero restoration.
2. Genuinely insufficient range remains pending; detached and zero-sized nodes do not consume the target. Replacement during assignment cannot mark the replacement restored.
3. Session invalidation, dismissal and user scrolling cancel pending work as before. A successful restoration's subsequent layout callback must not overwrite a user's new position.
4. The actual Feed lifecycle: profile Back, live portal/ref resolution, size measurement/ResizeObserver callbacks, focus/isolation and cleanup. Use targeted WebKit checks of affected consumers; expand only if Android's delta changes shared modal infrastructure.

Carry accepted IR-FB1-01/02/03, prior IR04 detached-host/lifecycle evidence and scoped backend review. The fractional case remains a separate open defect. Run 8's ambiguous additional session-probe limitation and Run 9's installed-device probe limits remain explicit; no historical matrix is restarted or reclassified.

Verse activity belongs to its originating Verse, including Main entry. Native notification delivery, same-event Overview aggregation, access/preferences and existing pagination gaps remain deferred/unverified. No notification contract, fallback, page size, recovery identity or production deployment changes are introduced.

**Disposition:** regression preserved; exact successor review pending Android publication. Owner walkthrough continues uninterrupted. This run is published as documentation on `ios/feed-batch1-review`; its adjacent publication receipt records the exact commit/tree. The owner copy and evidence live under `/Users/josh/Downloads/roraDev/rora-main refinement`.
