# MAIN-B4 iPhone unit 2 — Create Verse keyboard

2026-10-16, 08:42–08:50 UTC. `imac-continue-after-source`, execution `imac-mvapx9dw-4v4c8`, input #65 / `52f1c6cc-463c-40e5-8bef-b641e46797da`. Fetched exact `315e8c8f64e66c78535bf6b3c80bd3cc8eb502ad` from origin and verified all three supplied artifact hashes. Worktree started clean on `ios/main-batch4`.

**Native Create focus pans the underlying document, exposes Verse Hub behind the keyboard accessory, and misclassifies the keyboard as closed for the lower description field.** The measured creator/header bounds compensate for that pan, but painted header visibility is inconsistent: the delayed multiline capture lacks the title and Back control. An additional connected defect prevents ordinary form scrolling when a swipe begins over the empty visual preview. These are installed-R12 baseline findings for Android; no app runtime correction is claimed.

**Reporting correction, 2026-10-16:** B4-IOS-R1 in [server review a2ee86a4](https://github.com/iamnaym0ri/rora/blob/a2ee86a498e3c7b47bbf8854397dcb4a28626d37/docs/reports/main-batch4/server/reviews/ios-c7f8c008.md) is accepted. The original report incorrectly described the delayed capture as header-visible and confined missing-header samples to immediate frames. The corrected interpretation below uses the same original captures and command ledger. No new device observation occurred; [correction receipt](review-corrections/b4-ios-r1.md).

## Device and preservation

Used the owner-authorized `rora-iphone` skill and WebDriverAgent16.15.0 on the same USB iPhone11, iOS27.0 (24A437), 414×896 points. All navigation, focus, swipes, typing, backspaces and keyboard dismissal used native XCTest input under `iphone hold --owner imac-managed`. JavaScript only read geometry, field lengths, selection offsets and recovery metadata. No inspector-driven input or scrolling was used.

The app was foregrounded and unlocked at entry. Current script `index-CJbl8o7d.js` matches the installed R12 receipt chain carried in [unit1](unit-1-native.md); this turn did not rehash the native binary or reinstall. The source remains R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`.

Fresh before/after authenticated `/rora/main/me` reads returned200/account28. Both recovery stores contained24 draft/reply records and zero action/mutation/unknown records. All24 values, the **entire recovery-journal hash**, and all inspected push identity/binding hashes stayed equal. Durable storage matched working storage before and after.

Create opened with empty name/address/description and no selected images. Only the empty description received temporary text: `zz` on two lines (5 characters), then five lines (14 characters). Fourteen native backspaces cleared it; snapshots confirmed all three text fields empty before dismissal. No Assemble, upload, privacy, outreach-mode, send, save, social or account-switch action was taken. The normal Create form uses component state for these fields; the durable recovery inspection supplements rather than substitutes for the explicit empty-form checks.

Native Back closed Create **with its keyboard open**, then native Feed navigation returned `/main/feed`. Final viewport896, document scrollY0/offsetTop0, no Create node/dialog/inert residue, no editable focus. Device lock released (`holder:null`). No persistent inspector listeners or collector were installed, and no build, installation, production or other-checkout change occurred.

## Native sequence and measured results

| Case | Observation |
| --- | --- |
| Open Verses → Create; initial name autofocus | Native Create tap opens the keyboard. Document/html scrollTop61, innerHeight835, visual height508/offsetTop61. Existing hidden-overflow Main root is still present. Creator rect y0–508 and header y48–112. Native image shows Verse Hub content below508 behind the keyboard accessory. |
| Native Done, then tap address | Keyboard closure returns document0. Address focus produces document214/innerHeight682/visual offset214, while measured creator/header DOM bounds remain in place. These bounds alone do not establish painted visibility. Name and address remain empty. |
| Scroll lower form with keyboard closed | After two center swipes, `.vg-body` is at733. Another center swipe starting on the empty image preview leaves733 unchanged. A margin swipe at x10 advances only `.vg-body` to1348; document remains0. |
| Native tap lower description | Document scrollY284 (visual offset283.5), innerHeight613, visual height508. `data-keyboard-open` is **absent**, despite the visible software keyboard. Body clientHeight362, retaining34 points of bottom safe-area padding. Textarea y412.625–662.625; only its top portion lies within the body ending474. Initial caret is visible. |
| Type two/five temporary lines | Length/selection0→5→14. Native editing scrolls `.vg-body`1348→1353→1432, while document remains about283. The delayed capture shows the fifth-line caret above the body's lower clip, but no Create title or Back control. Full textarea is not visible; this bounded test does not establish an invisible-caret failure or a complete minimal-reveal guarantee. |
| Clear, close keyboard, reopen description | All fields return to length0. Done returns document0 and body1348. Reopening reproduces document284, visual508, false keyboard flag and body1348. |
| Later user scroll | Native margin swipe (10,440)→(10,300),450ms moves body1348→1471, without changing the existing document offset. A later read remains1471, so this bounded user scroll was not undone by an automatic reveal loop. |
| Native Back while keyboard open | Create unmounts, viewport returns896/document0, then Feed navigation works. Recovery data remains byte-identical. |

The physical keyboard/accessory is visible in the native captures and accessibility tree. Header painting must be assessed separately from layout and accessibility bounds:

| Original evidence, UTC command-receipt time | Painted header / chronology |
| --- | --- |
| `create-first-focus.png`, 08:44:00.877315 | Create title and Back control are painted. |
| `create-description-typed.png`, 08:46:45.337391 | Two-line description and caret are painted; Create title and Back control are absent. |
| `extend-description-probe`, 08:47:20.955990 | Last multiline typing command completes. Only a screenshot and read-only geometry inspection occur before the delayed capture below. |
| `create-description-multiline-settled.png`, 08:48:07.438722 | Fifth-line caret is painted; **Create title and Back control are absent**, with form content in the top region. The capture receipt is 46.482732 seconds after the last typing receipt, so this cannot be dismissed as only an immediate post-input sample. The historical filename is retained. |
| `create-description-multiline-ax`, 08:48:09.746003 | AX reports Back/title with expected frames and `isVisible=1`. These AX values and compensating DOM bounds do not establish painted visibility in the PNG. |
| `create-user-scroll.png`, 08:49:24.115068 | Create title and Back control are painted again **after further input**: clearing text, closing/reopening the keyboard and the user swipe at 08:49:15.829236. This is a different state, not a no-input repaint of the multiline state. |

These samples establish inconsistent header painting across the recorded states, with an unresolved cause. Command-receipt times are not compositor timestamps, and the intervening interval was not continuously recorded; neither continuous absence for 46.48 seconds nor a universal missing/displaced header is claimed. The underlying document movement and accessory-region exposure remain independently supported. **Candidate header painting stays open for native recheck alongside the root/keyboard correction.**

## Source findings for Android

References are against exact R12; shared files were read, not edited.

1. **Incorrect keyboard state:** `pages/VerseGenerateFlow.jsx:154–176` separately publishes `--vg-visible-top`/height and tests `window.innerHeight - viewport.height > 120`. At lower-field focus,613−508=105, so it clears the flag even though the keyboard covers388 points of the stable896-point layout viewport. `verse-generate.css:1303–1306` removes bottom safe-area padding only when that flag exists; the measured body loses34 usable points in this failure state. Reuse a reliable keyboard/viewport contract with the corrected Main containment, while retaining Create's own layout and inner scrolling.
2. **Position compensation is not root containment:** `.vc-root.vg-root` (`verse-generate.css:1275–1288`) uses visual offsetTop and height; the creator portals into `.main-shell-root` (`VerseGenerateFlow.jsx:474–476`). The compensating overlay keeps the measured header bounds at y48 while html/Main still pans; the delayed PNG nevertheless lacks the painted title/Back. Its backdrop ends at the same508-point visible height, exposing the underlying Hub in the native accessory region. This is consistent with unit1's measured root/coverage problem. The header-paint cause remains unproven. No global native scroll-disable workaround or cosmetic strip is proposed.
3. **Empty preview swallows form swipes:** `verse-generate.css:565–575,598–608` applies `touch-action:none` to both preview containers regardless of whether an image is selected. `DraggableVisual` (`VerseGenerateFlow.jsx:775–814`) only installs drag handlers when `visual` exists. The tested empty preview has nothing to reposition, yet the unconditional touch policy blocks normal scrolling over its large phone footprint. Limit drag interception to the actual editable visual state and preserve ordinary vertical form scrolling when empty; selected-image repositioning needs its own regression check.
4. **Reveal and typography baseline:** `.vg-body` is the intended overflow-auto form container (`verse-generate.css:70–77`), with overscroll auto in the measured state. No dedicated input-reveal handler appears in `VerseGenerateFlow`; the first field uses `autoFocus` and later focus relies on native behavior. Keep caret/selection and later user scroll when adding explicit minimal inner reveal. Measured phone sizes: intro “Describe your Verse…”14px, description label15px, actual input/textarea16px, long placeholder12px. Publish the actual target of the requested slight reduction and recheck viewport scale (all samples here scale1); do not confuse the intro, label, placeholder and entered text.

No native adaptation is justified yet by this unit alone. Shared root/focus/viewport changes are pending and need a native recheck before deciding whether a scoped WKWebView change remains necessary. Capacitor bounce/inset evidence from unit1 carries unchanged.

## Requirement disposition

| IDs | Current evidence; status |
| --- | --- |
| B4-12.1 | Underlying root pan and background exposure reproduced. DOM/AX header bounds compensate, but title/Back are absent in the delayed multiline PNG. Shared correction and native candidate header-paint recheck remain open. |
| B4-12.2 | Intended inner scrolling works through the margin; document also pans on focus and empty visual preview blocks center swipes. Open. |
| B4-12.3 | Initial/lower/multiline carets visible in sampled native captures; later user scroll retained. Textarea partly clipped, incorrect keyboard flag reduces available body. Complete reveal/selection/IME behavior unverified. |
| B4-12.4 | Four relevant font sizes measured; requested reduction not implemented by iMac. Android owns the change. |
| B4-12.5 | Native first focus, address, lower multiline, close/reopen and navigation cleanup recorded on R12. New-candidate and Android regression evidence still required. |
| B4-01.5/01.10, B4-03.6 | Adds a second consumer of the root-pan failure and bounded caret observations; no global containment or initial-frame caret closure. |

This is a new consumable `ios-source`, not `ios-complete`. Remaining native units: iPhone Share/Search, Messages/history gestures, attachment picker, Look Into/preview and relevant avatar observations; then exact candidate review and any necessary native adaptation. Final combined-R build/install and owner acceptance remain separate gates.

## Evidence and verification

- [Derived measurements, preservation assertions and capture hashes](unit-2-create/evidence.json); [native/inspection command ledger](unit-2-create/actions.jsonl).
- Unmodified native captures: [first focus, header visible and gap](unit-2-create/captures/create-first-focus.png), [two-line caret, title/Back absent](unit-2-create/captures/create-description-typed.png), [delayed five-line caret, title/Back absent](unit-2-create/captures/create-description-multiline-settled.png), [cleared field, header visible after further input and user scroll](unit-2-create/captures/create-user-scroll.png).
- [Read-only Create probe](unit-2-create/create-snapshot.js), [local evidence verifier](unit-2-create/verify-evidence.py), reused [preservation probe](unit-1-native/preservation.js) and [native command driver](unit-1-native/drive.py). Raw UI/storage receipts remain ignored locally; no draft text or credentials are published.
- Verifier PASS:57 receipts with matching hashes,16 geometry samples,24 preserved draft values, four capture hashes. Python/JavaScript syntax checks and `git diff --check` pass. Frontend/native/backend runtime trees are unchanged from input315e8c8f.
- Recorder improvement: reports can select an iMac-owned capture directory, and duplicate result names now fail before overwriting. One screenshot/inspection name collision was rejected in this run; the driver exited and released its lock, then resumed under a new lock with a unique inspection name. No capture was overwritten, no app state was reset, and all executed command receipts succeeded. This tooling interruption is explicitly distinct from product behavior.
