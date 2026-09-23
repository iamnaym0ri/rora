# Deferred setup and evidence register

Single current register for construction. B2 device-evidence and links/push documents remain historical instructions. Missing hardware/provider access is not a Phase 1 blocker and requires no acquisition action now. No developer enrollment, Play account, Mac builder, physical test devices or provider credentials were supplied. No launch region/deadline is recorded.

| Item / state | Executor preparation / exact future action | Needed by / evidence owner |
| --- | --- | --- |
| Apple/Google seller accounts: none | Account holder decides legal seller identity and individual/organization enrollment; completes identity, agreements and payments in official consoles. Record actual enrollment and Play account type/creation date; derive applicable testing requirements from the then-current console. No fictitious IDs. | Phase 7 preparation; Phase 8 distribution, account holder + release lead |
| Final application identities: provisional only | Keep `com.rorasocial.trial` during construction. Phase 7 prepares substitutions for Capacitor, Android namespace/applicationId, Xcode bundle ID, version/build, signing and association generation. Owner chooses final IDs before registration; do not rename silently. | Phase 7, release lead / account holder |
| Mac/Xcode/signing: unavailable | Use owned or hosted Mac; follow `docs/mobile/README.md` iOS steps, resolve pinned SPM packages, supply actual development team and profiles via secure builder configuration. Compile Swift TrialAuth/scene/notification code; archive and validate. Source inspection and `cap sync` are not a compile. | Phase 8, Astra |
| iPhone/Android devices: unavailable | Arrange physical devices/build access in Phase 8. Establish private DNS/LAN/VPN routing to the HTTPS gateway; trust development CA only where appropriate. Release-variant evidence needs system-trusted TLS. Keep DB/Redis/Storage ports private. Install and record OS/build/model and debug/release signing status. | Phase 8, Astra |
| OAuth/provider setup: pending | Phase 2 prepares provider IDs, redirect/return URI list, signup/link/2FA/recovery matrices and secret names. Account holder configures real Google/Discord/Apple registrations; secrets go only to protected backend/builder configuration. Exercise cancellation, wrong account, app killed, stale code, replay, completion gates and account switch on installed clients. | Phase 2 implementation can proceed; real integration Phase 8 |
| App/Universal links: no verified association | Supply actual Apple team + bundle and Android signing SHA-256 to `scripts/mobile/associations.mjs`; serve generated files on an owner-controlled publicly trusted host. Validate cold/warm/installed/uninstalled links without auto-joining a Verse. Empty local files are intentionally not claims. | Phase 4 config; Phase 8 verification |
| APNs/FCM: no real delivery | Phase 5 replaces transient proof with production installation/outbox/preferences/lifecycle contracts. Account holder supplies APNs/FCM app configuration through secure channels. Prove permission denial, token rotation, logout invalidation, privacy-safe payloads, foreground/background/killed delivery and deep links. | Phase 5 construction; Phase 8 delivery evidence |
| Cookie/media/SSE/call behavior: Node proof only | Phase 2/4 prepare coherent request transport and media runtime. Phase 8 tests login + `/me`, CSRF, images/video/Range/uploads, SSE reconnection and foreground LiveKit calls in both WebViews. No remote CDN purge or background calling claim. | Phase 2/4 implementation; Phase 6 recovery; Phase 8 proof |
| Remote media cache purge: unexercised | Configure real purge/cleanup credentials and supported transforms; capture acknowledged purge/outbox generation, old URL/cache-key rejection and private byte denial after audience/moderation/deletion change. Distinguish accepted purge request from verified byte removal. | Phase 8 operations evidence; media owner |
| Branding/store materials/privacy manifests: placeholders | Phase 7 replaces generated icons/splash, inventories shipped SDKs/data collection, prepares reviewer/demo access and listing/privacy drafts matching implemented behavior. Human review/legal acceptance remains separate. | Phase 7 preparation; Phase 8 final screenshots/submission |
| Performance/accessibility/install evidence: none | Follow the B2 device matrix with real content; include scrolling, keyboard, safe areas, back gestures, VoiceOver/TalkBack, reduced motion, interruptions, memory and account cleanup. Fix and retest; do not equate bundle size or APK compilation with performance. | Phase 3/6 construction; Phase 8 Astra, visual fixes handed to Fable |
| Shared-zone integration review: pending | Review the bounded privacy and foundation commits against Track A `e1308d2ffb2fa1ecb7d3b7a2cfee4bf3849455a7` or its successor. Resolve import/route/friend-activity overlap manually; do not overwrite either worktree. No schema migration was introduced. | Before integration, actual shared-file owners and Track B strategy |
| uuid development-chain advisory: retained | Monitor supported Capacitor CLI/xcode fix, validate sync on both native platforms, then update without a forced major/downgrade. Current xcode uses `uuid.v4()` without an external buffer; affected v3/v5/v6 path was not found there. Audit remains nonzero, not risk-free. | Phase 2 maintenance / Phase 7 release owner |

Only an explicit later release instruction authorizes publication/submission. Phase 1 does not ask for hardware procurement or account enrollment.


## Track B, construction Phase 2 closure (2026-09-22)

The standing operator instruction applies: complete code, configuration templates and available
local checks now; hardware, provider consoles and release validation are the **Phase 8 gate**. These
rows are consolidated here rather than scattered across reports.

| Item / state | Executor preparation / exact future action | Needed by / evidence owner |
| --- | --- | --- |
| **Apple registration: none** | Code complete and dark. Account holder performs the console steps in the Phase 2 report §5.2 (App ID with the capability, Services ID with the exact return URL, a downloaded `.p8` — Apple serves it once — Team ID, and the email-relay/SPF registration) and sets `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` or `APPLE_PRIVATE_KEY_PATH`, `APPLE_CALLBACK_URL`, then `VITE_AUTH_APPLE_ENABLED=true`. No identifier was invented | Phase 8, account holder |
| **Apple revocation: unexercised** | Implemented and unit-proved against stubs. Needs a real registration to confirm Apple accepts the generated ES256 client secret and the revoke call, and one end-to-end deletion of a real Apple-linked test account | Phase 8, release lead |
| **Apple token column: migration written, NOT applied** | `backend-logic/scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql`. Additive nullable column on the shared `oauth_identities` table; needs both strategies' sign-off. Code tolerates its absence, so nothing is blocked | Before Apple ships; shared-table reviewers |
| **Native origin allowlist: prepared, not enabled** | `RORA_NATIVE_APP_ORIGINS`, empty by default. A release deployment sets the app's exact origins. Deliberately independent of the trial gate, which also enables development endpoints | Phase 7 configuration; Phase 8 verification |
| **WebView media bytes: unverified** | Images now use a credentialed fetch → blob adapter, which CORP does not govern. Needs a device to confirm actual WKWebView/Android WebView behaviour, cache behaviour and third-party-cookie handling | Phase 8, Astra |
| **Video and Range in a bundled WebView: UNRESOLVED SOFTWARE** | Not a deferred check — an open architectural decision. A blob cannot stream or serve Range. Options: a dedicated authenticated media path with its own resource policy, or a native streaming adapter. Must be decided before video works in the app | Owner decision, then Phase 4/6 implementation |
| **2FA over the handoff: unexercised live** | Implemented and unit-proved. Needs a real Google/Discord round trip into a real second factor on a device | Phase 8, Astra |
| **Android compilation: toolchain absent** | No JDK and no Android SDK in the current environment, so `assembleDebug` could not run this pass. `npx cap sync` passes for android, ios and web. Restore the toolchain or build on a configured machine | Phase 8, Astra |
| **iOS compilation / signing: unavailable** | Unchanged. No Mac | Phase 8, Astra |
| **OAuth-only deactivation: open follow-up** | `requestDeactivationSchema` still requires a password, so an OAuth-only account cannot deactivate. Same shape as the deletion fix. Deliberately out of scope for this pass | Account lifecycle owner |


## Track B, construction Phase 3 (2026-09-22)

The standing operator instruction applies unchanged. Two lists, kept apart on purpose: software
that is still unfinished and is carried to a named owner, and verification that only hardware,
consoles or providers can give.

### Carried software (an owner, not a device)

| Item / state | Exact future action | Owner |
| --- | --- | --- |
| **Private video / authenticated Range in the bundled WebView: UNFINISHED** | `ProtectedVideo` renders an honest "not available in the app yet" state on native; `nativeMediaMode("video")` answers `unsupported`. Implement one of the two designs in `docs/mobile/phase4-handoff.md` §1.3 behind `useProtectedMedia({ kind: "video" })` | Astra, Phase 4 |
| **Message attachment links open the raw API URL in the system browser (no session)** | Replace the anchor in `MessageView.jsx` with a credentialed save through `attachmentSave.js` and the OS share/save sheet | Astra, Phase 4 |
| **Camera / photos / files / system share** | Adapters at the action locations in the handoff §1.4 and §2; reuse the Channel Hub chip contract | Astra, Phase 4 |
| ~~Recipe compatibility verdict never attached server-side~~ | **Closed by the Phase 3 closure pass:** the entry payload carries the verdict and recipe-specific writes from a declared, incompatible build are refused before any side effect (`verseArch/shared/recipeCompatibilityGate.js`) | — |
| **Apple storage migration prerequisite** | `TRACK_B_2026-09-22_apple_revocation_token.sql` remains written and unapplied (sensitive: auth table). **The readiness guard now exists in code** (`roraArch/contracts/appleReadiness.js`): until the column is present, Apple is reported unavailable to the sign-in screens, withheld from the Settings connect list, and refused at both start routes with the existing `oauth_provider_unavailable` copy. Apply the migration with both strategies' sign-off, then set `VITE_AUTH_APPLE_ENABLED=true`; missing storage is never treated as completed revocation | Auth/backend owner + shared-table reviewers |
| **OAuth-only deactivation** | Unchanged follow-up | Account lifecycle owner |

### Device and provider verification (Phase 8)

| Item / state | Exact future action | Evidence owner |
| --- | --- | --- |
| iOS keyboard, safe areas, edge gestures | Open every composer (Main, messages, Reader, Showcase, Channel Hub) on an iPhone: the field, send/attach and validation stay visible over the keyboard; no double inset; no clipped top bar under the notch; swipe-back does not fight a horizontal scroller | Astra, fixes to Fable |
| Android hardware back | One press closes: search sheet, menu, inbox, verse-settings drawer, post focus, full-image viewer, Reader/Showcase dialogs, Channel Hub context sheet / navigator / room map, profile overlay, Command Panel, Design Studio, confirm dialogs; a gate (legal, birthday, deletion, account state) ignores it; nothing open → one history step → minimize | Astra |
| VoiceOver / TalkBack | Sheets announce as dialogs, focus lands inside on open and returns to the opener on close, the page behind is not reachable while a sheet is open, the dock announces the current destination, offline and restriction screens are read in order | Astra |
| Warm offline strip | Background the app, cut the network, foreground: the screen stays, the strip appears, retry recovers without a sign-out | Astra |
| Protected images on device | Feed, post focus, profile banner/avatar, messages attachments, Showcase plates, Reader/Channel Hub avatars load through the blob path in WKWebView and Android WebView; a sign-out or account switch clears them at once | Astra |
| Apple sign-in / sign-up on device | With a real registration and the flag on: Login and Register show the Apple button first; the system-browser round trip returns into the app for login, signup (birthday first) and 2FA | Account holder + Astra |
| Enlarged text / reduced motion | OS text at 125–150 % and Reduce Motion on: no clipped labels, no infinite animation, sheets and section changes settle immediately | Astra |
| Frame rate / scroll | Long feed and long Channel Hub floor on a modest phone: no jank from image decode (aspect boxes are reserved where the payload has sizes) | Astra |
