# Round-4 exact client review — a422d174

Reviewed candidate: `a422d17433a2a1125c9aa6bf6b311393395c81fc`, `android/main-batch5`, message #550 / `fd5eb0db-71bb-4dc1-8868-766f788dcb4b`.
Baseline: round-3 R `1805fe28588588fc8b744c73ba0c0ca0f8d701da`. The iOS branch was fast-forwarded to `648d22c10ccc2b8fc73959def4f2a0720d1ddb83` and pushed before review. The pre-existing untracked `device-readiness-20261020.md` was preserved and excluded.

## Result

PASS for the exact candidate, with one non-blocking macOS test portability note below. This is an independent source/browser review and a physical **development build** check, not an R4 installation receipt or owner acceptance. No iOS-native source contribution is needed this round.

## Scope and appearance

The only production-source differences from R are `rora-frontend/src/platform/ServiceNoticeHost.jsx` and `serviceNotice.css`. The store test is extended; new isolated browser/mobile fixtures and tests are added. The candidate's frontend tree equals Android's dev-tested `c64ac0cb004486732a3029a01db05e5ee43b8b9c`.

Exact tree/blob comparisons prove unchanged backend (including SQL and privileged portal distribution), iOS, Android native, admin portal, frontend `vercel.json`, `.well-known`, `SERVICE_COPY`, the service notice store, recipe blocks, command providers and design studio. See [source comparison](evidence/source-check.json). No Verse-lane branch or worktree was used.

- **B5-4.01.1:** all three actual host variants use `#000000` and `1px solid #FFFFFF`. Existing backdrop, 360px maximum dialog width, radius, padding, copy, layout and fade are unchanged.
- **B5-4.01.2:** one 52px icon per variant, all `#D83A7B`. Uncertain is Wi-Fi alone; offline retains Wi-Fi-off; unavailable retains the face. No triangle/warning wrapper.
- **B5-4.01.3:** both buttons are black with white borders/text, same dimensions/order; body copy is neutral `#CCCCCC`; focus ring is pink. The choice fits `.main-shared-verse-dialog .main-shared-verse-close` in `main.css`: transparent over black, white border/text, with `#ffffff1f` pressed tint. An opaque `#1F1F1F` button press is its equivalent on black. The required pink focus ring deliberately differs from that control's white ring. Old colours remain only in the separate access-denied screen selectors, outside this modal and this request.

## Dismissal and authority

- **B5-4.02.1:** resume JSX and CSS are removed. Native Close on every variant leaves zero `.rora-service-layer`, `.rora-service-resume`, inert nodes or body/html scroll locks; focus returns to the triggering fixture button. Native outside tap also dismisses fully. Escape is checked in Chromium and WebKit fixtures.
- **B5-4.02.2:** `dismiss()` still only sets presentation state. It does not retry, cancel, settle or touch durable work. The store, retry registration, operation correlation, status-first handling, online listener and route reset are unchanged. Browser checks establish same-outage suppression, recovery/new incident, page change and quiet online GET. A successor sheet and simulated keyboard interruption leave no remnant. The additional phone focus interruption is explicitly diagnostic (details below).
- **B5-4.02.3:** the old store `open()` assertion was replaced with recovery/reset/dismissal checks, not wholesale test deletion. Dialog labels, focus trap, focus return and old regression checks remain covered.

## Independent checks and test portability

- Node: `serviceNoticeStore.test.mjs` + `serviceTerminalResponse.test.mjs`: **23/23**.
- Supplied Playwright suite: **13/16** on this Mac. All three failures are the same first forward `Tab` assertion at `ServiceNoticeHost.spec.mjs:46`, expecting Close to receive focus in macOS WebKit.
- The plain-HTML [probe](evidence/tab-probe.json), with no Rora code, reproduces it: focus A; Tab → BODY; Option-Tab → B. No OS keyboard preference was changed.
- A report-only copy of the suite uses Option-Tab for the two forward moves on `darwin` + WebKit. All other assertions are unchanged: **16/16**. [Portable spec](evidence/portable.spec.mjs), [config](evidence/portable.config.mjs), [result](evidence/browser-portable.log). Candidate tests/source were not edited. This is a test-portability nit, not a product-focus regression or release blocker; Android's Windows 16/16 result is separate evidence.
- Normal Vite web build, `npm run build:mobile`, opt-in fixture build and Xcode Debug iPhoneOS build pass. The standard web build was invoked directly through Vite; the prebuild backend command-panel suite was not rerun for this modal-only review. Existing large-chunk warnings remain.
- Normal web and mobile bundles independently pass the five-marker fixture-absence verifier. The normal configs never import the fixture; only the explicit test Vite config adds its entry. It drives the real store/host, generates no request, only recovers its own synthetic path and never accesses the journal. It does not change the API URL or network. Use **normal** build commands for R4.

## Physical development build and preservation

Owner terms #548 and successful `ios-build`/`ios-install` GO gates apply. Exact candidate built in detached B5 checkout `.b5-builds/client-a422d174`, with no tracked changes. One in-place install, production API `https://api.rorasocial.com`, original bundle ID/signing/entitlements. No uninstall, clear, logout, switch, network setting change, or real social action.

- Archive sha256: `434534922c574e821bad13b47e6f6c5a4343bf1450ce513d3e8f431f52fb6ab7`.
- Certificate sha256: `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4` (unchanged).
- Before: installed R3's **160/160** asset hashes match. After: development artifact's **160/160** hashes match. The first Inspector response timed out while the asset loop completed; a fresh read recovered its completed matching result. No reinstall was made.
- Four snapshots (before build, immediately preinstall, after install, final): account **28**, **30 drafts + 3 failed actions**, zero mutation rows. All original row hashes, working/durable journal hashes and push-state hashes equal; authenticated `/rora/main/me` remains 200. No expiry/count change this turn. [Receipt](evidence/receipt.json) and full hashed snapshots contain no draft text or credentials.
- Fresh native screenshot/tree and uniquely resolved, hit-tested target before **every** tap. Only Feed, fixture controls, Close, outside backdrop and the diagnostic empty field were touched. No DM/call area was opened. Inputs delivered through WDA/XCTest on iPhone 11/iOS 27.0; Web Inspector CSS/DOM/hash reads are labelled separately.
- All three variants have native open/closed PNGs, exact black/white/pink pixel samples, no clipping, and visible dismissal. Native recording accompanies Close; this is qualitative motion evidence, not frame-time certification.
- Safe focus interruption: a temporary empty DOM input without handlers was inserted **inside the visible notice** after the appearance checks, then focused by native touch without typing. The real host's focus interruption dismissed it and the diagnostic field disappeared with the modal. This verifies that interruption mechanism on the device; it is **not** evidence from an actual product form or successor sheet.
- Final state: Feed, no notice/resume/inert/locks, no diagnostic field or fixture controls, no active keyboard. The authorized fixture dev build stays installed; its controls can return on a future fresh launch until normal R4 replaces it. Device lock released; shared tooling daemons untouched.

Exact native PNG sample coordinates (828 × 1792; source pixels, not CSS-only evidence):

| Variant | Black background | White outer border | Pink icon | Native captures |
|---|---|---|---|---|
| Uncertain | (247,904) | (772,904) | (404,735), 652 exact pixels | [Open](evidence/uncertain-open.png) · [Closed](evidence/uncertain-closed.png) |
| Offline | (686,905) | (772,904) | (396,739), 840 exact pixels | [Open](evidence/offline-open.png) · [Closed](evidence/offline-closed.png) |
| Service | (133,908) | (772,904) | (433,739), 448 exact pixels | [Open](evidence/service-open.png) · [Closed](evidence/service-closed.png) |

All background samples are RGB (0,0,0), border samples (255,255,255), icon samples (216,58,123). The verifier restricts white samples to the dialog's outside edge, and pink samples to its icon bounds. [Final Feed](evidence/final-feed.png). [Cleanup](evidence/cleanup.json) also reports zero requests to the fixture's synthetic path.

## Requirement disposition and remaining delivery

| IDs | This review |
|---|---|
| B5-4.01.1–.01.3 | Independently reviewed and observed on iPhone development artifact; exact pixels |
| B5-4.02.1–.02.3 | Reviewed and verified at the boundaries stated above; original macOS harness nit disclosed |
| B5-4.P.1 | iPhone physical dev proof complete; Android evidence #550 separately reviewed |
| B5-4.R.1 | Exact candidate passes before assembly |
| B5-4.R.5/.R.6 | Preserved and verified for this turn |
| B5-4.R.4 | Pending final combined R4 and deploy-verified; this dev install does not satisfy it |

Server should assemble R4 atop `648d22c1` with only the exact reviewed client candidate and prepare the website-only proposal. No Railway, SQL, environment or production action occurred. Final R4 phone installs and owner acceptance remain. Round-3 owner checks, timeout cause, incident #531, O1/H1 and inherited legal readiness issues carry unchanged; no old ID is reopened.

VERSE-LANE FILES TOUCHED: none.
VERSE-LANE CONTACT: none. Expected B5 R3 phone artifact was found; no Verse-lane checkout, commit or session used.
