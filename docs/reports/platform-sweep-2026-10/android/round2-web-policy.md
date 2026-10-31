# Round 2 — web response policy (400)

**Partially implemented; not ready to release.** The client now defines an enforcing CSP and supporting response headers. Browser probes demonstrate the intended boundaries. The server's current share-card redirect uses inline JavaScript and is blocked by that policy. A compatible client asset is provided and tested, but the server must reference and serve it before release. PS-SEC-WEB-400 remains **open**.

Task `android-fix-continue`, execution `android-mvtyn2h5-c0tcc`, PLATFORM-SWEEP revision 2. Base and completed handoff: `51f07743c776bf60f48a533d2206610b5c0b881f` / #1199. Fetched that exact source and verified all three supplied artifact hashes. Group updates #1197–1198 were read together; `15057990` is context-only server-work and was not merged. No prior work or outstanding handoff was repeated.

## Implementation

`rora-frontend/vercel.json:3` adds one all-path response-header rule. Existing association content types, legal/share rewrites and the deployment guard are unchanged.

| Boundary | Policy and reason |
| --- | --- |
| Scripts | Same-origin scripts only; inline event handlers denied. No `unsafe-inline`, `unsafe-eval`, HTTPS wildcard or third-party script origin. `index.html:27` loads a local module; there are no production iframe/script-injection loaders in the inspected client source. |
| Framing, plugins, base URL | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `frame-src 'none'`, `object-src 'none'`, `base-uri 'none'`. No current client iframe feature requires an exception. |
| Fonts, workers, manifests | Same-origin. Fonts are bundled in `public/fonts`; native push uses platform bridges, not a CDN web service worker. |
| Styles | Same-origin plus inline styles. React style props, runtime theme variables and recipe styles require this compatibility allowance. It applies to styles only, never scripts. This is not a claim that CSS injection is impossible. |
| Images/media | Same-origin and HTTPS, with local data images and blob previews/media. Remote image previews/provider avatars and local selected files remain renderable; these allowances do not permit executing those resources as scripts. No universal connection permission is inferred from image permission. |
| Connections | Same-origin, blob fetches, `https://api.rorasocial.com`, and HTTPS/WSS under `*.livekit.cloud`. Axios, media access and EventSource use the API (`src/axios.jsx:30`, `main/lib/roraRealtimeClient.js:175`, `blocks/features/channel-hub/runtime/send/useAttachmentAccess.js:36`). LiveKit receives its URL from the server (`main/messages/vc/hooks/useLiveKitRoom.js:167`). No arbitrary HTTPS/WSS or local development network is allowed. |
| Forms | Same-origin and the API. OAuth uses top-level navigation, which the fixture preserves. |
| Other headers | `nosniff`; `strict-origin-when-cross-origin`; Permissions Policy denies geolocation, payment and USB. Camera/microphone and existing media controls are not disabled. Existing deployment-side HSTS is not changed. |

This is a Vercel web response configuration, not a new CSP meta tag in the shared native shell. Native bridge origins/settings are unchanged. It does not add CSP telemetry, so no policy-report endpoint receives URLs or user data.

## Required server integration — same finding 400

`backend-logic/shareArch/shareMetaHtml.js:133` emits a dynamic inline `window.location.replace(...)`. The frontend's existing `/s/:path*` rewrites proxy that HTML for crawlers and selected in-app browsers. A blanket script policy without this integration would preserve the plain link but break the automatic handoff.

Android now supplies `rora-frontend/public/share-card-redirect.js:1`. It reads the existing `al:web:url` metadata, accepts only canonical share paths on this origin or the two approved HTTPS web origins, requires `rora_web=1`, rejects credentials/fragments/foreign destinations and avoids redirecting to the current URL. It leaves the existing plain link available on invalid metadata. It contains no inline script allowance, user state, API call or account mutation.

**Server request:** replace the inline block with an external deferred `/share-card-redirect.js` reference. Arrange for this same reviewed asset to be served at that path on the direct API card origin as well as the web proxy origin, without duplicating the redirect logic. Verify direct API cards and both web origins, including the `rora_web=1` rewrite escape. If the server chooses another CSP-compatible transport, publish its exact contract before the client policy ships. Android did not edit backend files.

Fixture proof uses the actual imported server renderer twice: unchanged HTML reproduces the blocked inline redirect; a fixture-only replacement of its script tag with the external asset completes the same handoff. A foreign destination is refused. **That fixture replacement is not a backend fix.** `releaseCompatible=false` is intentional evidence, not a passing release verdict.

## Verification and limits

- `node --test scripts/securityHeaders.test.mjs scripts/shareCardRedirect.test.mjs`: **6/6 passed**. Tests cover header/deploy boundaries, route preservation, canonical share types, alternate approved origin, loop avoidance and invalid destinations.
- Playwright CLI with the exact header values served by a loopback-only static fixture: **20/20 probes passed**, plus same- and cross-origin framing refused, six route header checks, blocked form submission, permitted mocked OAuth navigation, the reproduced current share regression, and successful proposed external redirect/refused foreign destination. API, image and LiveKit endpoints were intercepted locally; zero real external network requests or calls. The probes execute as ordinary external modules, so inline/eval denial is not tested through privileged browser evaluation.
- Positive WSS uses a single mocked socket and a static host allowance check; it is **not** proof of a real LiveKit connection. The negative WSS case reaches native CSP without interception. Initial broad WebSocket interception bypassed CSP, so it was removed. Chromium also leaves a refused form navigation pending; the final runner tests that case last, using its CSP event and absence of a network request. No product-policy relaxation was used to fix the fixture.
- ESLint on the two tests, fixture server/probe/runner and redirect asset: **0 errors / 0 warnings**. `git diff --check` passes. Existing rewrites and association headers compare equal to base. `assertLegalArtifactIntegrity()` passes; `activationAllowed=false`; all three Vercel deployment guards remain false.
- No ordinary build was retried: the known server-owned freeze inventory mismatch from #1199 is unchanged. No build, deploy, install, phone access or fresh preservation claim. The test server does not build or serve an application artifact and does not emulate Vercel routing. Full compiled-app, Vercel-edge, native and installed-flow compatibility remain unverified. The fixture files are not imported by the app; final artifact exclusion still needs the guarded build.

**Before release:** server must confirm (without credentials) that the configured API/media byte origin and LiveKit signaling/region origins fit the listed connection sources. The source proves the API hostname; the production values of `RORA_PUBLIC_MEDIA_ORIGIN` and `LIVEKIT_URL` remain **UNKNOWN (owner supplies, or server verifies under its read grant)**. Self-hosted/custom domains need an explicit reviewed allowance, never a guessed wildcard. The LiveKit Cloud allowance is based on its documented provider namespace, not a claim about Rora's current deployment. Do not release this policy until that check and share integration pass.

After the owner grants the combined web release, passively verify CSP/anti-framing/nosniff/referrer/permissions headers on both web origins, SPA and prerendered legal/deletion pages, association JSON and share cards; then run authorized app flows against the built artifact. No live pass or closure is claimed here.

## Register and continuation

PS-SEC-WEB-400 / legacy **R-033 SPA CSP limitation**: source policy and client redirect asset implemented; **open**, pending server card integration, origin confirmation, ordinary build and final edge/app proof. Android totals remain **23: 9 open / 12 fixed-unverified / 1 verified / 1 deferred**. No new finding, severity change, owner acceptance or whole-ASVS pass. PS-3.01 continues **in_progress**.

**MAIN UI TOUCHED: none.** This adds response policy and prepares an external implementation of the existing share handoff; no control, layout, styling or copy change. The current share compatibility dependency is explicitly not shipping-ready. **SWEEP-SOCIAL ledger delta: zero**, bytes unchanged. Original 12 untracked entries retained; private browser and loopback server stopped. No production request, environment change, migration, secret read or deployment.

Next independent client chunk: 717 draft discard/upload receipt recovery, using the server's reconciliation contract when available. Existing #1194 server corrections, age/state/country/birthday/quiet-hours/update contracts and O-15 native/provider proof remain as recorded in context; source-only peer updates do not widen this turn.

Skills: `security-best-practices` (`C:/Users/Joshua/.codex/skills/security-best-practices/SKILL.md`, React and browser references) and `playwright` (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`). No phone or design skill.

Sources consulted for this implementation: response-header configuration [Vercel](https://vercel.com/docs/project-configuration/vercel-json#headers); directive boundaries and header delivery [MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy), [MDN worker-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src); provider connection namespace [LiveKit firewall documentation](https://docs.livekit.io/deploy/admin/firewall/). These support policy mechanics, not claims about Rora's live configuration. Criterion remains OWASP ASVS **5.0.0 Level 2 (May 2025)** as pinned in finding400.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-web-policy.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-web-policy/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/findings.json
