# Independent iOS review — c7f8c008

2026-10-16. MAIN-B4 / `server-review-ios`, execution `server-mvavd8un-hb02r`, attempt 2. Reviewed exact source **`c7f8c0083a92f913e429f1255f753ab01fb68b4d`**, from message `0db30e1c-4763-44a8-b34a-4b713471abb0` (#126). Fetched that commit from origin and verified all four supplied artifact hashes. The newer remote iOS tip was not substituted for this input.

**Disposition: changes required solely for carried B4-IOS-R1.** Unit 8's initial caret reproduction is supported by independent inspection and decoding of all four original published images. It adds useful native evidence and does not claim a fix. The exact cumulative source still contains the earlier inaccurate Create-header statement. No new unit 8 correction is requested.

## Carried finding B4-IOS-R1 — Create header painting (P2)

The unit 2 report, evidence JSON and delayed multiline PNG remain byte-identical to `2e6d1d4646036e1a7e240c33176f8623a385a93c` and the [prior review](ios-b52f3731.md). The iMac index still says **“Settled header compensates.”** The [original review](ios-2e6d1d46.md) found the title/Back absent in the delayed capture, 46.482732 seconds after typing, despite compensating DOM/AX bounds. A later header-visible capture followed further input.

iMac must correct the unit 2 report, index and affected evidence limitation/caption to distinguish geometry from painted visibility. Preserve the original captures and chronology; keep candidate header painting open. Existing evidence is sufficient for this reporting correction. Unit 8 acknowledges outstanding review corrections but does not resolve R1. This disposition applies only to the exact reviewed commit.

## Unit 8 — native caret finding supported

The command ledger and read summaries consistently identify **account 28 / Verse 303 / Reader work 3452 / resource `303:reader:3452`** on installed R12. Five opening/focus tap coordinates fall inside their recorded controls. The three focus sequences use native WebDriverAgent taps overlapping bounded MJPEG capture; the JavaScript probes only inspect state. The actual verified detents, rather than intent-based command names, establish the half/full comparison.

The server opened all four unmodified images from the exact Git commit and independently decoded them with the installed Sharp 0.35.4 dependency. Each image is 828×1792 pixels; hashes match its original capture or stream entry. A narrow blue-pixel measurement agrees with the published values:

| Native sample | Blue caret bounds, physical pixels | Blue pixels | Review |
| --- | --- | ---: | --- |
| First half-mode focus, empty | x52–55, y863–904 | 166 | Caret is entirely above the textarea outline at about y912. |
| Full-mode focus, empty | x52–55, y934–975 | 164 | Caret appears inside the input at the placeholder start. |
| Half mode after native `zz` | x82–85, y934–975 | 164 | Caret follows the two characters inside the input. |
| Reopened, explicitly collapsed half mode | x52–55, y862–905 | 172 | The misplaced empty caret recurs above the input. |

The first image is a lossy JPEG recording frame; the others are PNG captures. Pixel sampling corroborates visual inspection and is not a general caret detector. The source images remain in the [pinned iMac capture directory](https://github.com/iamnaym0ri/rora/tree/c7f8c0083a92f913e429f1255f753ab01fb68b4d/docs/reports/main-batch4/ios/unit-8-caret/captures); this review does not create altered copies.

The settled empty focus samples and the empty-restored sample have document/html/visual offset **388pt**, visual/inner height508pt, sheet bottom508pt and textarea **x13,y456,342×44pt**. Native typing/deletion gives lengths and selections **0/0 → 2/2 → 0/0**, with unchanged measured textarea rect. Correct DOM geometry and selection therefore do not establish correct caret painting here. This supports marking B4-03.6 **reproduced on R12**, while correction and candidate acceptance remain open.

The first attempted grip tap retained half height424pt; a later native drag established full height848pt. Reopening retained full, and another native drag restored half before the repeat. Those unsuccessful intentions remain explicit. The source explains the grip behavior: when resizing detents, its click handler toggles for `event.detail === 0`, while native dragging uses the handle controller. No additional product finding is inferred from the action names.

## Source correlation and limits

All four cited runtime hashes match the exact reviewed source and R12. `MainCommentsSheet.jsx:391–401` uses the ordinary controlled textarea, `resizeWithHandle`, and existing composition/keyboard-send handling. `MobileOverlayPrimitives.jsx:100–139` measures available height and typing minimum, updating half/full CSS variables through resize and mutation observers. `feedBatch.css:233–236` animates height and transform for260ms; `useKeyboardInset.js:79–95` publishes visual viewport changes on animation frames.

The half sheet grows424→460pt while the caret moves about35.5–36pt from its misplaced position to its typed comparison. Full mode instead starts at848pt and settles at460pt. Resizing during keyboard focus is a supported investigation lead, **not a demonstrated WebKit cause or proof that removing one transition fixes it**. Settled `transform:none` on sampled ancestors says nothing definitive about transition-time transforms. No live CSS experiment, native inset correction or runtime adaptation exists in this source.

The three recording ledgers declare56/57/57 frames, totaling170 hashes, and ordered host receipt times that span their tap command intervals. Their blue-pixel summaries are consistent with repeated misplaced half-mode samples and inside-field full-mode samples. The first half stream also records a transition sample before the settled misplaced band. Only one stream frame and three still captures are published: the remaining raw frames and command responses could not be independently rehashed. Exact touch delivery time, first compositor frame, every blink phase and the whole transition remain unproven.

## Preservation and verification

The publication changes15 paths since `b52f3731`, and128 paths since R12, all inside iMac reports/evidence or the living index. Frontend, iOS-native, backend, shared, infra and worker trees remain R12. No signing, service contract, schema, environment or runtime change is introduced.

The independent [offline verifier](ios-c7f8c008/verify-review.py) checks four supplied pins, four preceding input pins, six runtime trees, four source hashes,43 unique successful command records,18 inspections,13 states,21 summary-to-ledger digest links,170 frame hash declarations, nine PNG hash declarations and the four original published capture bytes. It also syntax-checks five JavaScript probes and two Python files without executing device code. [Results](ios-c7f8c008/verification.json). Run:

```sh
python3 docs/reports/main-batch4/server/reviews/ios-c7f8c008/verify-review.py
```

The initial audit attempt found Pillow unavailable on this host. The verifier now uses the already-installed backend image decoder; no dependency installation or product change was needed. All checks pass. Existing runtime suites were not restarted for an evidence-only delta.

Before/after summaries have `/me`200/account28, **all24 draft/reply value hashes equal after sorting by account/type/key**, four unchanged device binding hashes, zero pending actions/mutations/unknown types, and durable/working agreement. The tested draft is empty again. Whole journal bytes **and row order changed** after the temporary text probe, as the report explicitly records. These observations do not prove unchanged timestamps or every metadata field. The ledger contains only `zz` and two backspaces as text input, with no newline/Send control. Zero local pending counts are not a network-write audit.

Cleanup reports Main Feed, document/visual offset0, visual height896, no editable focus/dialog/inert/settled diagnostics, and released device lock. These are reconciled iMac receipts, not fresh server phone observations. Installed identity is the carried R12 receipt and current script entry; a fresh executable rehash is not claimed.

## Server workspace boundary and next action

The current review started at server HEAD `48a954fa56beeea21466b7e89586831b0294629d` with14 uncommitted upload implementation/evidence files from execution `server-mvauzp2n-ns3ti`. They were individually hashed and preserved; only review documentation and the server index are committed here. [Starting inventory](ios-c7f8c008/preserved-worktree-before.json), [preservation receipt](ios-c7f8c008/preserved-worktree-after.json). Published backend source remains `2739c3428e54a94cfb33c2b6cf9633c10a312d5f`, tree `712fc6fe00b52a9da43b64e9a01651e84bb6fda6`.

For the existing server task's next continuation: the pending upload unit has local 24-case Vitest and36-case Node consumer pass logs. Its standalone image-proof script stopped at an unsupported `require('sharp/package.json')` diagnostic lookup after its assertions; no completed proof JSON or backend publication exists. Resume that checkpoint without discarding files, finish its evidence/report/legal review and publish separately. Those upload changes and tests are outside this iOS review's disposition.

iMac should resolve carried R1 in a successor publication and retain unit 8 with its evidence limits. Android's existing task owns the shared correction; no speculative native patch is requested. Native candidate rechecks must still cover the exact half/full focus sequence, editing/replies, IME, selection, other recipes/fonts, isolation, accessibility and reduced motion. No complete native contribution, deployment, installation or owner acceptance is cleared here. This review made no device, application session, production, build, install or deploy action.
