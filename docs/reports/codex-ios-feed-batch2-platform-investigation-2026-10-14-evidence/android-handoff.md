# Feed Batch 2 — iMac findings for Android / coordinator

Investigated exact installed R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`, frontend `4493a003a99c71e7daee9fca2c9f3501614e26f2`. Shared implementation remains Android-owned. No product files were edited. Use these findings alongside the owner brief and Android's published Batch 2 ledger at `197964b4293293c2ad76adcd14c431fbd80a2cac`; that publication is an opening ledger/partial tap correction, not a complete candidate.

## IR-FB2-01 — reproducible focus loss after Friends profile return

**Confirmed app defect, shared correction requested.** Isolated WebKit: explicitly focus the live Friends trigger → Enter → Close restores that trigger. Repeat → scroll120 → open Friend2 → let profile settle → browser Back restores120 and the live sheet → Close leaves **BODY** focused. A new connected Friends trigger exists and inert count is0. This independently reproduces the exact-R9 iPhone observation from publication `478210cebbca30442d8f49a748cc949c91718daa`, where inspector-driven dismissal also left BODY focused.

Cause: `useModalFocus.js:105` captures only `document.activeElement` and its current ancestors on the returned sheet's new lifetime. `MobileBottomSheet` has no explicit logical return target. After a route round trip, the original Feed trigger is gone; the captured path can be BODY rather than the newly mounted trigger. DOM restoration alone is insufficient.

Suggested shared correction: support an explicit current return-focus ref/resolver and pass the current Friends opener for this route-restored overlay. Resolve after exit/unmount, require a connected visible non-inert target, and guard stale cleanup so it cannot steal focus from a new/nested modal. Preserve existing return-path behavior for ordinary sheets and nested overlays. Retain the supplied desired-outcome regression. Recheck comments/Share/Search/Inbox only if their common focus lifecycle changes.

## IR-FB2-02 — residual scroll below the five-row threshold

**Confirmed.** At390×844, one row: client99/scroll109/actualMax10; five rows: client535/scroll545/actualMax10; six rows: client535/scroll654/actualMax119. Both short-list desired assertions fail; six-row overflow passes.

Cause: `main.css:7526` gives every `.main-friend-row` a10px bottom margin. `FeedSection.jsx:1468` measures first-to-fifth row bounds, which exclude the final trailing margin. The Batch1 override removes list padding but leaves that row margin. Remove the unintended trailing spacing in the phone scope and measure content fit. Preserve accessible overflow when enlarged text, an expanded row or available height requires it; do not hide unreachable content solely because the count is≤5. Preserve the R9 actual-readback/rounding, detached/zero-layout, session, cancellation and user-scroll protections.

## IR-FB2-03 — keyboard padding and detent baseline

**Confirmed in an isolated viewport proxy; native coordinate caution remains.** Mock visual height510/top0 at scale1, layout844 and safe-bottom34: the real hook reports keyboard-open/inset334, the sheet ends at509.984, and the composer ends at475.984. The resulting34.016px gap comes from `feedBatch.css:157` retaining home-indicator padding above the keyboard. Keep normal composer breathing space when the keyboard is open and safe-area padding when it is closed; avoid applying both viewport displacement and a second keyboard/safe-area offset.

The existing iPhone keyboard evidence must be interpreted in its native coordinate frame: R8 measured innerHeight481, visual height481, offsetTop415, sheet bottom481 and composer bottom447, while the screenshot showed the composer above the keyboard. Adding offsetTop again to that client rectangle would misdiagnose visibility. R9's keyboard/native paths are unchanged. Final exact candidate still needs a bounded installed-keyboard check; browser geometry is not that proof.

`MainCommentsSheet.jsx:222` currently supplies no `expandable`, `expanded` or `onExpandedChange`; its422px half-height has no detent attribute. The desired full-detent assertion fails. Nested comments→Escape→Reader→Escape currently preserves parent/opener focus and clears inert state; retain that behavior when introducing detents. Keep keyboard resize/scroll, reduced motion, focus, interrupted gestures and retained Back ownership within the same lifecycle. The composer currently starts at `rows={1}`; the ledger's two-row aim still needs implementation/acceptance review.

## IR-FB2-04 — grip sensitivity and interrupted cleanup

**Result-scroll isolation passes; interrupted style cleanup is incomplete.** Search uses a104×36 hit area in the fixture, separate from the results scroller. Synthetic result movement does not dismiss it. Pointer cancellation resets transform/transition but leaves the inline animation override that `useSheetHandle.js:29` writes and `reset()` does not remove. WebKit serializes the residual shorthand as `auto`, with computed animation name `none`; the desired empty-inline-animation assertion fails.

Search and Inbox already share `useSheetHandle`/`sheetRelease`: >72px travel or >24px with velocity>0.45, with the reversal guard. A deliberate30px slow upward release stays open. This is a measured sensitivity baseline, not a native finger conclusion or a separate Search threshold regression. Keep new sensitivity on the dedicated grip; do not move ownership onto the results/body. Reset gesture-owned inline styles/capture state on cancel/lost capture, disable/unmount and keyboard/detent interruption, without overriding subsequent animation ownership.

## IR-FB2-05 — fonts, persona avatar and hierarchy

**Font assets available; presentation wiring needs correction.** Spectral, Space Grotesk and Cormorant Garamond each load a real bundled FontFace in WebKit (`loaded`, local origin). The previous exact-R9 installed-resource verification includes the bundled font resources; it proves installed bytes, not every rendered face.

`verseTitlePresentation` in `main/utils/verseCardData.js:64` already supports compiled `identity.nativeFontFamily` and recipe fallback classes. Comments currently pass plain title text; Reader preview renders a plain `<strong>`. Route appropriate authoritative title metadata through the existing presentation mechanism instead of adding remote-font loading or inventing an iOS font design. Recipe terminology/centered empty-body treatment remains in the ledger's acceptance scope.

Reader's typed server projection already includes `author.avatar` (`readerRuntimeService.js:900`), and `normalizeSheetComment` preserves it. A fixture supplying a Verse persona avatar renders **zero images** in `ReaderDiscussionEntry` (`ReaderView.jsx:73`), which only renders its author name. Its username/name is11px Sora versus15px Spectral body in Main. Showcase already renders `author.avatar.src` through `ProtectedImage`; its current source is not evidence that every live persona has an avatar. Coordinate absent/redacted/fallback persona fields and media authorization with server. Do not infer a Main identity from a missing native author, nor bypass a null author caused by visibility/account rules.

## IR-FB2-06 — pending presentation and retry/cancel contract

**Focused isolated IME/uncertain-retry proof passes.** A composition Enter caused no POST. After composition, a native comment rendered muted at opacity0.55. A simulated503 led to an unknown saved operation. With a newer draft typed, retry performed status checks first, then sent the exact original text and same paired body `operationId`/`Idempotency-Key`; one acknowledged row appeared, the pending row disappeared, and the newer draft remained.

Presentation remains inconsistent: pending body is16px Sora; acknowledged Reader body is15px Spectral. Pending/unknown rows contain zero inline controls and rely on the separate generic `RecoveryActions` panel. Keep final-recipe row structure/identity stable while adding the requested inline states. This run covers uncertain recovery, not every definite-failure/expiry/access-loss disposition; carry accepted tests and target any changed branches.

**Cancel semantics to preserve:** `useReliableAction().cancel` calls `reliableActions.cancel`, which aborts only an active request. It does not establish noncommit and does not remove an uncertain saved row. `clear` refuses unknown/sending attempts. An inline Cancel label must not turn abort into a deletion/success claim or a new-ID resend. Any server cancellation/tombstone flow must preserve its durable outcome and exact original payload; coordinate that contract with server. No fallback generic/unkeyed send is authorized by access loss, expiry or uncertainty.

## IR-FB2-07 — Reader footer and centered X

**Confirmed at390px.** Footer is92px high; actions and Enter Verse occupy separate rows with18px between them. Action buttons are33px high; Enter Verse41px. The close button is40.375×36 and its SVG center is displaced8.5px horizontally and1.094px vertically. All desired one-row/avatar/center assertions are retained.

Relevant shared rules: `feedBatch.css:119` header sizing, `:124` footer wrapping, `main.css:6941`18px footer gap and `:1106` phone button constraints; global button padding is another cascade input to inspect. Fit one action row with useful hit areas and explicit icon-button box/padding/centering. Check narrow/enlarged text and actual action counts against the complete product brief; do not fit by making controls unusably small. Existing Reader centered80% maximum/internal-scroll and nested overlay evidence carries unless the delta affects it.

## Handoff boundary

Eight focused WebKit desired-outcome baseline tests: **one passes, seven fail**, producing the findings above. One additional isolated native-comment recovery/IME case **passes**. These are baseline findings against R9, not seven regressions introduced by unpublished Batch2 code. No application fix or full Batch2 acceptance is claimed. Harness startup initially lacked `node` on PATH; its failure is preserved and the config now uses the installed absolute Node executable.

No phone access, owner social traffic, account switching, native edit, backend mutation, deployment or website/Aesthetic change occurred in this run. Android retains all shared-file ownership. Please include these corrections/protections in its one complete successor and relay exact C/frontend/root identities. iMac then reviews that exact delta and affected consumers, carrying unaffected evidence; exact combined server handoff precedes any new build/install under existing authority and a fresh safe stopping point. Verse notification/Overview/pagination work remains deferred.
