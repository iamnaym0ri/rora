# Settings keyboard correction and remaining client gap

PLATFORM-SWEEP r3 · imac-parity-client · `imac-mvvmng77-ifif9.a4`.

## Outcome

Publish **ios-source first**, as the task requires for a native correction.
Native product commit `fa7b653b6968f610844ac871e99c05343d09f435` fixes the
outer WebView pan on the phone's exact trusted `/settings` route. The same
ordinary client `3eef61b3212a2a24bbebf739abd1d13b20a643ce` is installed with it.
**Client-parity has not passed.** A companion shared-client modal sizing fix
is still needed; PS-UX-IOS-719 remains open and partially fixed. Android owns
that work. The native change needs independent server review before assembly.

MAIN UI TOUCHED: native outer-scroll behavior on phone Settings, supporting
the approved F-round lifecycle-dialog check (704/407). No shared-client code,
copy, style, contract, legal binding or backend was edited.

## Retry and source identity

Start-of-turn read the context, directives, skill and combined inbox. The
local and remote iOS docs head was `0528937e3abc9f00b58352913be4edc7154aa107`;
the native tree was `2d7e8fe071bdf5f6afd8c60d158a1d6030a81107`. Fetched the
Android branch and retained the exact #1413 client. Later Android progress
was not incorporated. All five inherited untracked entries were retained.

Attempt a3 had already installed the composition successfully; a4 did not
repeat that unchanged installation. Apple's consent prompt was gone at the
fresh observation. Which choice the owner made is unknown and is not an age
gate proof. Signing/unlock/consent no longer block this physical checkpoint.
The later install in this turn contains the new measured native correction.

Prior exact-input hashes, ordinary mobile build, fixture coverage and bindings
carry from `client-parity-3eef61b3-retry-a3.md`. This is a development
composition, not a combined release, distribution build or store archive.

## Physical reproduction and native correction

I/installed: iPhone 11, iOS 27, account 28. Native navigation opened Settings,
Account Lifecycle and the Delete account dialog. Only its optional feedback
field was exercised. No password, code, schedule, deletion or deactivation
was submitted. Temporary text was `[sweep-test] keyboard check`, erased with
native backspaces before closing. Fresh screenshots and target geometry
preceded every tap.

Before correction, focusing and typing panned the outer WebView to
`scrollY=291`, `visualViewport.offsetTop=291`; the dialog top became
`-145.765625`, hiding its header and Close control. Dismissing the keyboard
restored the outer origin. The exact native route policy did not include
`/settings` despite that screen owning its own inner scrollport.

The correction adds only the exact phone `/settings` route after the existing
trusted-origin check in `rora-frontend/ios/App/App/RoraMainScrollPolicy.swift`.
It preserves the existing SceneDelegate outer-scroll implementation. It does
not expand to unrelated settings paths, remote origins, extra path segments,
different ports or non-phone devices.

I/installed after correction: the same native focus/type sequence leaves
`scrollY=0`, viewport offset 0 and Close visible. A native Settings list swipe
still moves `.main-settings-body` to scrollTop 254 while the outer origin
stays 0. Native Back to settings and Close work. These observations establish
the native part only, not complete keyboard accessibility.

## Android follow-up: PS-UX-IOS-719

The lifecycle dialog remains `y=145.234375`, height `605.515625`, bottom
`750.75` when the keyboard leaves only `508` points of visible height. The
textarea spans `498.34375–591.28125`; much of the editor is behind the keyboard.
This is visible in `10-fixed-keyboard.png` and quantified in
`fixed-keyboard-default.json`.

C/source: at client `3eef61b3`, `rora-frontend/src/main/main.css:36036` and the
following lifecycle-modal rules center a fixed inset overlay and cap the modal
with `calc(100dvh - 40px)`. On this installed WKWebView, that layout height
remains 896 while the visual viewport is 508. The shared modal needs the
existing visible-viewport/keyboard-inset sizing pattern and inner scroll
reveal for the active editor, while preserving its focus and modal isolation.
Do not restore outer WebView panning as the workaround.

Acceptance for Android's correction: ordinary iPhone build, default and largest
standard text, native focus/type/dismiss, caret/editor visible above the
keyboard, reachable Close and Cancel, inner scrolling, Back and accessibility
labels; never submit the destructive action. Keep the native correction and
shared fix together for final keyboard acceptance. No source-only WORKS claim.

704's original collapsed-icon defect is no longer reproduced at default or
largest standard text:
the Close button is 48×48 and SVG is 17×17. At largest text, the Settings
header nevertheless paints over the dialog header/Close region. Its DOM rect
starts at111.58, but fresh hit testing refuses that target and the physical
screen confirms it is covered. Three bounded inner-scroll attempts did not
expose Close. Native inner scroll to Cancel succeeds; no account action was
submitted. Android must correct stacking as well as keyboard sizing. See
`18-largest-exit-state.png`. Its final release state is separate
from this new keyboard finding. 717's old tagged draft remains preserved;
this turn did not discard it or repeat its upload.

## Verification and install

- C/I: 82 Swift route-policy assertions pass, including origin/port/path and
  non-phone negative cases. No test-only hook was added to the app.
- C: all 42 tracked native files in the build snapshot match `fa7b653b`; the
  152 ordinary shared assets are unchanged from #1413's earlier composition.
- C: Xcode 26.3 / iOS SDK 26.2 signed Debug build succeeds, normal AppID and
  host retained. Deep/strict signature validation passes; both Apple
  capabilities and iPhone-only device family remain present.
- C: 349/349 source bindings match; neither changed native file is bound;
  refresh set is empty. `activationAllowed=false`, all three Vercel branch
  deployment guards remain false (`legal-guard-check.json`).
- O: fresh `check_go` approvals covered the Swift/native build and the new
  in-place correction install, each with state_verified. No production action.
- I: install receipt and fresh post-install preservation are recorded.
  App executable SHA-256
  `38a8c5e938bdc357a1bdb7b3e4508f5bc3cef910a83e6900b1738061c200f739`;
  Debug dylib
  `29b27dec0ab602b2c46b4dc5c063925a58051b691aa3fd383bad856970ce422e`.

The prior a3 App was preserved as
`.b6-builds/platform-sweep-client-parity-3eef61b3/a4/pre-correction-app.zip`,
SHA-256 `bbe413d53ce345b10291ba586d6a4ba2eba404e8795057a5704e3ce2861c32a6`.
The shared DerivedData App path now contains the corrected build; old receipts
are historical and must not be used to infer the current executable.

## Limits and next work

Native accessibility labels include Close, Reason, optional feedback, Confirm
your password, Cancel and Schedule deletion. The VoiceOver enable prompt was
handled, but the later Settings read was off; a continuous VoiceOver traversal
cannot be certified. Its original off state is confirmed. These are native
accessibility-tree observations, not a screen-reader pass.

Largest standard text was tested with Larger Accessibility Sizes off. Its
slider moved50%→100%→50%, with each value read from the native Settings tree.
Default-size restoration is recorded in `text-restore-after.json`.

The 904 parent sandbox/fixture physical cases, edge Back, 717 cleanup, native
031/910 responses and 703 provider/revocation proofs remain outstanding.
There was no parent mutation, no real minor/sandbox age signal in this turn,
no call or new social action. No deliberate production mutation was submitted. The separately
reported #1426 client-contract defects and #1405 server release blockers
remain; this source does not override either verdict. Carry accepted facets.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Evidence directory:
`docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-3eef61b3/retry-a4/`.
Private screens and full trees containing account/Verse inventory stay local
under `.b6-builds/platform-sweep-client-parity-3eef61b3/a4/private/`.

## Final preservation and checkpoint

`receipt.json` binds the source, build, physical evidence and remaining work.
Before/after/final account28 returns200. Both drafts, all three failed actions,
zero mutation rows, durable journal and all four push-binding hashes match.
Journal SHA-256 is `a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`.
Final route `/main/feed`, BODY focus, no dialog, full896-point viewport. The
return screenshot caught initial Feed loading and is not a feed-rendering pass.
WDA and both8100/9100 forwards are stopped. Text size50% and VoiceOver off.

Tool limits: iOS27 toolbar Done was exposed to automation as `selected`, so the
old `dismiss-keyboard` convenience lookup failed; a fresh native tree located
and activated the checkmark. The final preservation assertion initially expected
`/main` instead of actual `/main/feed`; saved evidence was rechecked without
replaying any input, and all preservation comparisons pass. Neither tool limit
is reported as an app defect. No repeated uncertain install or mutation.
