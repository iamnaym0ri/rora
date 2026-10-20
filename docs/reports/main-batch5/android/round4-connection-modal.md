# MAIN-B5 round 4 — connection modal

Task `android-start`, execution `android-mvgu1rzp-ln2t0`, 2026-10-20.
Owner kickoff #547 (`5c14cbd6-fe9a-4f70-b310-3d1fbfdcab0b`);
standing phone terms #548. No owner acceptance is claimed.

## Baseline and scope

Fetched origin, fast-forward merged exact `648d22c10ccc2b8fc73959def4f2a0720d1ddb83`
into `android/main-batch5` and pushed before editing. All five application
trees equal R `1805fe28588588fc8b744c73ba0c0ca0f8d701da`, including the entire
backend. [Tree proof](round4-evidence/baseline-trees.json) also covers native
trees, Vercel configuration, association files and private portal distribution.
Root `vercel.json` is absent in both commits; the actual configuration is
`rora-frontend/vercel.json`.

Pre-existing untracked `output/` and `rora-frontend/.playwright-cli/` were
preserved. All historical index/ledger sections are retained. Round 3's
exact-R3 iPhone receipt #544 and reconciliation #546 remain authoritative over
older round-3 ledger cells.

## Implementation

- **B5-4.01.1:** every variant uses `#000000` and a 1px `#FFFFFF` border.
  The dimmed backdrop, layout, dimensions, radius and 180ms fade remain.
- **B5-4.01.2:** all three 52px icons use local `#D83A7B`; uncertain uses
  only lucide Wi-Fi. Offline keeps Wi-Fi-off; service keeps the x-eyes face.
- **B5-4.01.3:** white titles/buttons, neutral `#CCCCCC` body, black buttons,
  white borders, neutral `#1F1F1F` pressed state and pink focus ring.
  Pattern: `main/main.css` `.main-shared-verse-dialog .main-shared-verse-close`
  has the existing black-sheet white border/white text and white-tinted
  pressed state. The service buttons keep their own sizes, radii and order.
  Unrelated `.rora-service-access` rules are outside the modal and unchanged.
- **B5-4.02.1–.2:** removed the resume button, its CSS and reopen-only focus
  state/import. Close/Escape/outside/interruption retain the existing exit,
  inert ownership, focus return and scroll-lock cleanup. Dismissal changes only
  notice presentation. The same incident stays dismissed; scoped recovery or
  route change allows a later incident. The `online` health check stays.
- **B5-4.02.3:** updated the store's old reopen assertion to check complete
  scoped recovery instead, and added close/no-replay/page-reset coverage.
  Added a real-host browser fixture covering all variants, focus and tab
  trapping, Close/Escape/outside, successor sheet/keyboard interruptions,
  repeated failures, recovery/page changes and read-only retry/online.

Production implementation changes are confined to `ServiceNoticeHost.jsx`
and `serviceNotice.css`. `SERVICE_COPY`, the store implementation and its
Verse-lane importers remain byte-identical to R. No backend, SQL, native,
admin-portal or deployment change.

## Verification

- Node service/store/presentation/terminal-response suite: **23/23 pass**.
- Chromium + desktop WebKit real-host browser suite: **16/16 pass**.
  WebKit's normal Tab movement is used to establish keyboard focus-visible
  before testing its ring; programmatic trap wrapping alone need not do that.
- Client `npm run build`: passed, including command-panel precheck and bundle
  guard (69 text assets, zero forbidden findings).
- Legal checker: only the four inherited readiness issues; no binding mismatch.
  `activationAllowed=false` remains. Neither affected production file is bound.
- Build gate: `client-build-check` was rejected as the wrong action name for
  this task; no build ran under it. The permitted `android-build` gate passed.
- Physical Android development check and artifact receipts follow below.

## Development-only fixture

The separate `tests/fixtures/service-notice-mobile.vite.mjs` config adds
controls through the build's HTML entry, without a hook in production code.
The controls drive the real notice store at a synthetic path and make **no
request**, create no durable action/draft, and never change the network.
Normal website/mobile build entries do not import the fixture. Release
absence is checked by the supplied artifact scanner.

The [fixture instructions](../../../../rora-frontend/tests/fixtures/service-notice-README.md)
give the iMac the identical build procedure for its physical check. A fixture
build is development evidence only; final phone delivery must use combined R4.

## Remaining delivery

Independent iMac review/physical evidence, server assembly, website-only
release under the owner's grant, deploy verification and both exact-R4
install receipts are pending. Round 3's intermittent iPhone timeout cause,
owner natural recheck, incident #531, O1, inherited legal issues and carried
round-2 checks remain exactly as qualified in `final-report-round3.md`.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. No Verse branch/worktree used.

C:\rw\main-b4\docs\reports\main-batch5\android\round4-connection-modal.md
C:\rw\main-b4\docs\reports\main-batch5\android\round4-evidence
