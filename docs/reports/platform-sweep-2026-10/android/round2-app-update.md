# Round 2: full-app update requirement (409 / R-022)

Implemented in this containing client-work commit, based on `d43b904f8ce7149fb5b0860b2c37629d41ebfd13`. PS-COMPAT-ANDROID-409 is proposed **fixed-unverified** for source implementation. R-022's minimum-version client gap is addressed on source; final installed/live closure is still outstanding. The server refers to this item as PS-STORE-ANDROID-409; the Android register's canonical ID remains PS-COMPAT-ANDROID-409. No duplicate finding was added.

The exact source contract is `app-version-2026-10-29.2` at server-work `454708c580a11997e367e5252ae15768ba9b5dcd` (#1251), fetched and read without merging server work. The original client input and its four artifact hashes were verified. This turn does not claim server #1240 incorporation or a server-source review.

## Behavior and preservation

- `AppUpdateGate` mounts above recovery hydration, routing and Auth. Bundled Android/iOS clients probe at launch and resume, including signed-out and legal-gated screens. The ordinary web build has no platform declaration, probe or update screen. Native lifecycle listener registration is cleaned up even if it completes after unmount.
- The existing `X-Rora-Client` declaration is shared with the gate through `installedBuild.js`; header values/capabilities do not change. A full-app signal requires exact HTTP 426, `code: update_required`, the matching native platform and a valid minimum version. Recipe compatibility remains separate. Only responses from the configured API's `/rora/main` and `/verses` routes can activate the interceptor gate.
- The screen stays above routes and existing portals. Shared focus, Back-layer and scroll primitives are reused; the browser's modal top layer also isolates later portals. Escape and backdrop do not dismiss it. Android's existing Back handler minimizes the app when the requirement is active. There is no account switch, logout, storage clearing or draft reset.
- A confirmed requirement stays for the installed document's lifetime. Stale cached allowed probes, offline replies and account changes cannot lift it. Installing an update starts a new document. Concurrent probes coalesce; a late probe cannot replace a newer 426.
- Axios never retries a 426. Later requests to gated API routes fail locally before CSRF acquisition or transport, preserving the caller's operation identity and payload. The server's exact probe/legal-catalog/logout exemptions remain, including HEAD on the two read exemptions. “Check again” calls only the public policy probe; it never replays a mutation or retries the account's old work.
- Auth treats the marked reply as compatibility only: no cold OAuth retry/redirect, no warm account-generation reset, and no discard of already-known legal acceptance. The prior auth classifier already categorized 426 as an unexpected backend response, not an explicit account restriction; the new early exits avoid its recovery side effects.
- Store handoff requires an HTTPS link to the matching official store's app-detail path. Credentials, foreign hosts, active schemes and malformed links are refused. The screen handles an unavailable store link and an OS browser-open failure. It does not invent a store record or offer a generic download. The server currently ships no minimum or store URL; the final release must set the approved floor and actual store records.

**MAIN UI TOUCHED:** owner-approved full-app update screen, store/recheck controls, and associated auth/Back/resume handling. This requirement can cover a Verse too, without restyling its UI. No other Main surface changed in this delta.

## Evidence

| Level | Result |
|---|---|
| C — source/contract | Exact server v2 contract; four input artifact hashes; twelve source/test hashes recorded; existing header/recipe contracts preserved. |
| I — Node fixtures | 15 passing tests: eight new policy/security/race cases plus seven existing installed-client/recipe compatibility tests. |
| I — browser fixtures | 38 passing assertions using the actual AppUpdateGate, AuthProvider and Axios interceptors. Synthetic account 999 only; zero external and zero real API requests. |
| I — preservation | Warm session/account generation, legal acceptance, local storage/cookies, unsent textarea and idempotency identity retained; no mutation resend; Check again only reads policy. Cold startup refusal does not navigate to login or create an account. |
| I — layout | Chromium at 412×915 and 320×480 with doubled root text size. Focus isolation with a later portal, Escape handling, vertical scrolling and 48-CSS-pixel controls checked. Screenshots inspected. |
| C — lint/integrity | Focused ESLint: zero errors/warnings. `git diff --check` clean. All three Vercel guards remain false; activationAllowed remains false. |
| P2 / D / O | No physical-phone or disposable-DB work in this client turn; no owner acceptance claimed. |

Commands and outputs are in `evidence/round2-app-update/`: `node.txt`, `browser.txt`, `eslint.json`, `verification.json`, `source-app-version-contract.json`, four screenshots and `verify.mjs`. The browser is a local fixture with a synthetic Axios adapter, not a live backend or device test. Native store-opening, hardware Back, safe areas, real keyboard dismissal and OS resume still need both-phone proof. The iOS store URL parser has fixture coverage; this is not an iPhone parity verdict.

`check_go(android-build)` allowed the isolated Vite fixture. It used only process-local development configuration on 127.0.0.1:4225. No ordinary build, APK, AAB, installation, provider setup, production variable, migration or deployment occurred. The owned browser and Vite process were stopped. There were no product console errors in the recorded browser run. Earlier development HMR messages were fixture refresh notices, not test failures.

## Remaining work

1. Server: refresh exactly `Auth.jsx`, `axios.jsx` and `main.jsx` to the hashes in `legal-binding-request.json`. The earlier nine-file request is already satisfied at #1251; this branch still has twelve local binding mismatches because the newer server source has not yet been incorporated. Keep activationAllowed=false. This blocks an ordinary build; no guard was bypassed.
2. Coordinator: route the corrected server-source incorporation separately. Continue independent 011 held-text and 903 age/zone integration next. #1246 now confirms 901's 428 is before account creation; existing sign-in 403/OAuth state refusal wiring carries. 904's parent-verification contract is still a separate dependency.
3. After binding integration and review: build the ordinary client under check_go, freshly preserve/lock the A16, install in place and test mock update signals. iMac must check parity. Never set a live minimum solely to exercise accounts 28/30. Final release policy/version/build values, actual store URLs and final release artifacts are still required.
4. Independent client-contract/client-parity review, installed verification and owner acceptance are separate. This is client-work, not the complete reviewable client-source. Earlier accepted evidence carries; no broad historical audit was rerun.

PS-3.18 remains **in_progress** with its client 409 facet source-implemented. SWEEP-SOCIAL ledger delta zero. Phone untouched; last preservation receipt is #1243/e1c5351a1. Release 1's Android and iPhone benign uploads are complete (#1243/#1247); server reconciliation is separate. Never replay them. Original twelve untracked entries remain. No other role's product files, contracts or legal bindings were edited.

Skills used: [playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md), using the cached CLI and isolated synthetic fixtures. No phone or design skill used in this turn.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-app-update.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-app-update/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
