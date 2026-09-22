# Phase 3 handoff — account, transport and platform interfaces

Lead for Phase 3: Fable. Base this work on the Phase 2 tip of `track-b/p2-auth-networking`.

Phase 3 owns the mobile visual language, navigation and interaction polish. Everything below is
already wired and working; Phase 3 arranges and styles it. **Do not re-derive an authorization
decision in a component.** Every state below is a name for something the server already decided,
and the server decides it again on the next call regardless of what the UI believes.

Paths are under `rora-frontend/` unless marked backend.

## Standing operator instruction — carried into this phase

We do not currently have the hardware or external accounts needed for end-to-end validation.
**Complete code, architecture, configuration templates, setup instructions and available local
checks in this phase.** Physical iPhone/Android testing, live provider verification, signing,
external configuration and release validation are the **Phase 8 gate**. Missing access must not stop
construction — consolidate anything needing hardware, provider consoles, credentials or unavailable
tooling into the deferred register (`docs/mobile/deferred-evidence.md`) and carry this instruction
into the next handoff. Construction completion does not imply verified native operation.

---

## 1. Account state — read `accountState`, not `user`

`src/main/contracts/accountState.js` is the contract. `AuthProvider` (`src/Auth.jsx`) exposes it
through `useAuth()`:

```js
const { accountState, retryAccountState, user, login, verifyTwoFactor, logout } = useAuth();
```

`accountState` is `{ status, actions, allowsProtectedContent, retryable, user, code, pendingDeletion,
suspendedUntil, appealEligible }`.

| `status` | What it means | Screen Phase 3 owns |
| --- | --- | --- |
| `resolving` | No authoritative answer yet | Loading. Never render protected content |
| `anonymous` | The server said there is no session | Signed-out / sign-in |
| `active` | Fully usable | The product |
| `backend_unavailable` | **We could not reach a verdict** | Offline / retry. **Not** a sign-out |
| `two_factor_pending` | Password accepted, challenge outstanding | Code entry |
| `signup_incomplete` | Signup began, gates unfinished | Continue onboarding |
| `birthday_required` | Server demands a birthday | Birthday entry |
| `legal_acceptance_required` | Current documents unaccepted | Legal acceptance |
| `eligibility_review_required` | Age/eligibility needs human review | Contact support |
| `pending_deletion` | Deletion scheduled, recoverable | Restore-account |
| `suspended` | Temporary moderation removal | Suspended, with appeal |
| `banned` | Permanent moderation removal | Banned, no appeal |
| `account_missing` | Session referenced a deleted account | Sign-in |

Use `allowsProtectedContent` to gate rendering. It is true for `active`, and — see the nuance below
— for `backend_unavailable` when someone was already signed in. It is false for every other state.
Use `actions` (values from `ACCOUNT_ACTION`) to decide which affordances to offer; offering one
never grants it.

**The distinction that matters most.** `backend_unavailable` is not a logout. It means the request
never reached a verdict — offline, DNS, TLS, timeout, 5xx or 429. The last known account is kept in
`accountState.user`, account-scoped state must **not** be cleared, and the screen should offer
`retryAccountState()`. Before Phase 2, a cold start or a foreground on a bad connection silently
signed people out of a session the server still considered valid. Do not reintroduce that by
treating every falsy `user` as signed out.

`backend_unavailable` has one nuance worth knowing. If someone was **already signed in** when the
connection dropped, `allowsProtectedContent` stays **true** and the screen they were on survives —
those bytes were authorized and delivered before the blip, and no new ones can arrive while the
backend is unreachable, so blanking the app buys nothing. On a **cold start**, where nothing is
known, it is **false** and nothing protected renders. Design the offline state as a banner or an
inline retry over the existing screen, not as a takeover.

`classifyAuthFailure(error)` is exported if a surface needs to classify its own failed call the same
way.

---

## 2. Providers

`src/main/utils/authProviders.js` — `isAuthProviderEnabled(provider)`. Render a provider button
**only** when it returns true.

| Provider | State |
| --- | --- |
| Google | Enabled by default. Live on the backend |
| Discord | Enabled by default. Live on the backend |
| Apple | **Disabled by default.** Backend complete; Settings has a connect action; **the sign-in button does not exist yet** |

**Phase 3 owns the Apple sign-in button.** `Login.jsx` and `Register.jsx` list providers explicitly
and Apple is not among them, because Apple's Human Interface Guidelines mandate specific button
styling (exact mark, wording, contrast and sizing) that this codebase does not have. Build it to
those guidelines and gate it on `isAuthProviderEnabled('apple')` like the others, so it stays
invisible until the registration exists.

Settings is already done: it has a working Apple **connect** row, shown only when the server reports
Apple as connectable, which it does only when Apple is configured. Do not duplicate that logic —
read `linkedAccounts.apple.available`.

A disabled provider must simply not appear. Do not render a button that explains it is unavailable,
and never render one that cannot complete — the report's deferred register tracks the missing
registrations, and Phase 8 supplies them.

Error copy for every provider failure already exists in `src/main/utils/oauthErrorCopy.js`, keyed by
the code the backend returns; it always returns real copy, never null. Use it rather than writing
new sentences. A backend error code with no entry there fails `npm run test:auth-oauth`, so if you
add a code, add the copy in the same change.

### Native provider sign-in

`src/platform/mobileOAuth.js`:

```js
await startMobileOAuth(provider, intent, next); // intent: 'login' | 'signup' | 'link'
```

It opens the system browser (`ASWebAuthenticationSession` on iOS, Custom Tabs on Android) — never an
embedded WebView, which Google blocks. The return arrives through `NativePlatformBridge` and
resolves to one of three outcomes:

- `{ outcome: 'login', userId, next }` — a session now exists. The bridge refreshes the account and
  navigates to `next`.
- `{ outcome: 'signup', signupToken, provider, next: '/register/complete' }` — **no session**. The
  bridge navigates to the in-app complete-profile step carrying the token.
- `{ outcome: 'link', result, provider, already }` — **no session change at all**. The bridge emits
  a `rora:provider-linked` window event; Settings already listens and turns `result` into the same
  sentence the web redirect flow uses.
- `{ outcome: 'two_factor', userId }` — the provider matched, but a second factor is outstanding and
  **no session exists**. The bridge routes to `/login?error=oauth_two_factor_required`, the same
  signal the web redirect uses, so the existing code form appears. Do not build a second one.

`intent: 'link'` is the inverse of the other two: it requires a signed-in app session and attaches a
provider to it. The system browser stays anonymous throughout.

**A signup requires the birthday screened first, in the app**, through the ordinary
`POST /rora/main/auth/signup/eligibility` route. The server refuses a signup attempt from an
unscreened app session with `eligibility_required`. Phase 3 owns that screen's design; the order is
fixed: birthday → provider → complete profile.

`cancelMobileOAuth()` abandons an attempt. Only one attempt can exist at a time; starting a new one
cancels the old.

---

## 3. Transport

**One rule: use `src/axios.jsx`.** It is the configured global axios singleton — `import axios from
'axios'` anywhere gets the same instance and the same interceptors. It already carries credentials,
CSRF, request ids, timeouts, the installed-client header and, on native, per-account cancellation.
Do not create a second client, and do not call `fetch` for an authenticated endpoint.

- **Cancellation.** Pass `config.signal`. On native, every request is additionally bound to the
  account generation: switching accounts aborts everything in flight and rejects late responses with
  `ERR_CANCELED`, so a previous account's reply can never repopulate the next account's UI. You get
  this for free; do not defeat it by catching and retrying blindly.
- **Uploads.** Put a `FormData` body on the request and an `Idempotency-Key` is minted per body and
  held stable across retries. **Never add an automatic retry that could duplicate a write.**
- **CSRF.** Handled. One automatic retry on `csrf_invalid`, and nothing else is retried.
- **Session expiry.** A 440 triggers `window.onSessionTimeout()`, which clears the account and routes
  to `/login?session=expired` with the current path as `next`.

### Realtime

`src/main/lib/roraRealtimeAdapter.js` only. `subscribeToInbox`, `subscribeToMessageSignals`,
`subscribeToThreadInserts`, `subscribeToVerseChat`, `subscribeToVersePresence`,
`subscribeToVerseConfig`, `subscribeToProfileActivity`, plus `suspendRealtime()`, `resumeRealtime()`
and `closeRealtime()`.

It is a single `EventSource` authenticated by the session cookie, with bounded backoff (1s → 30s)
and resync on reconnect. `NativePlatformBridge` already suspends it on background and resumes it on
foreground and on `online`, re-validating the account first. **Do not open a second realtime client**
— the one existing violation of that rule was a Phase 1 regression and was removed.

### Media — ask `nativeMediaMode()` first

Protected media URLs are minted server-side and arrive inside API payloads. **On web**, render them
as ordinary `<img>`/`<video>` `src` values; do not add a `crossOrigin` attribute, do not rebuild
media URLs by hand, and never substitute a public URL for a protected object.

**On native this is not enough, and the reason is not cookies.** Private media answers
`Cross-Origin-Resource-Policy: same-site`; a bundled document is `https://localhost` or
`capacitor://localhost`, which is not the same site as the API origin, so the WebView drops the
response regardless of how good the session cookie is.

`src/platform/nativeMedia.js`:

```js
const mode = nativeMediaMode('image');       // 'direct' | 'blob' | 'unsupported'
const { url, revoke } = await loadProtectedMedia(src);  // when mode === 'blob'
```

- `direct` — web. Use the `src` as-is.
- `blob` — native images. A credentialed fetch is a CORS request, which CORP does not govern, so it
  succeeds where `<img src>` cannot. **You must call `revoke()`** when the consumer unmounts; an
  un-revoked blob holds the bytes for the life of the document.
- `unsupported` — **native video**. A blob is the whole file in memory, so it cannot stream or serve
  Range. Show an honest state; do not render an element that will silently never load. Closing this
  needs an architectural decision and is tracked in the closure addendum.

`src/utils/mediaFallback.js` already swaps in a placeholder for a failed protected image.

---

## 4. Routing and links

`src/platform/urlPolicy.js` is the allowlist for anything arriving from the OS.
`parseInternalDestination(url, siteOrigin)` returns a safe in-app path or null; it enforces exact
origin, rejects credentialed and malformed URLs, and rebuilds the query from a short allowlist.

Allowed destinations include `/app`, `/login`, `/register`, `/register/complete`, `/settings`,
`/main/*`, `/verse/*`, `/join/:slug`, `/profile/:username`, `/showcase/:slug`, `/s/*` share links,
and Track A's read-only outreach preview `/p/:token`.

**Opening a link never performs a mutation.** It must not join a Verse, claim ownership or accept an
invitation as a side effect of navigation. Keep it that way: a link leads to a screen where a person
chooses, and the choice is the mutation.

Pending destinations ride the `next` query parameter (`src/main/utils/authNext.js`,
`withNextQuery`). After login, onboarding or recovery completes, send the person to `next` and let
the destination re-authorize — it will answer `missing`, `forbidden` or `expired` truthfully on its
own.

---

## 5. Unsupported recipes

`backend-logic/roraArch/contracts/installedClient.js` and its frontend mirror
`src/main/contracts/installedClient.js`.

A bundled build declares the recipe families it ships renderers for. When a persisted recipe is not
one of them, the verdict is `state: 'update_required'`, `mutationsAllowed: false`, and **the real
recipe id and payload are returned untouched**.

Phase 3 owns that screen. It must: name the Verse honestly, say the app needs updating, keep reads
and navigation working, and disable recipe-specific editing. It must **never** fall back to another
recipe's renderer or write a downgraded payload. A build that does not understand a payload must not
save one.

`SUPPORTED_RECIPE_FAMILIES` in the frontend contract is the list to extend when renderers are added.

---

## 6. Platform primitives

| Function | Module | Use |
| --- | --- | --- |
| `registerNativeDismiss(fn)` / `dismissNativeTop()` | `platform/backStack.js` | Hardware back closes the top layer before navigating. Register on open, unregister on close |
| `shareCanonicalLink(url, title)` | `platform/native.js` | System share sheet; accepts only an allowed canonical site URL |
| `openExternal(url)` | `platform/native.js` | HTTPS only, opens the system browser |
| `suspendRealtime` / `resumeRealtime` / `closeRealtime` | `main/lib/roraRealtimeAdapter.js` | Already wired to lifecycle; call directly only for a deliberate case |
| `nativeSessionBoundary` | `platform/sessionBoundary.js` | `register(cleanup)` to have something torn down on account change |
| `isNativeTrial()` | `platform/native.js` | Branch on native only for genuine platform differences |

`NativePlatformBridge.jsx` already owns: OAuth return, deep links, app state changes, hardware back,
anchor-click and `window.open` interception, and push-proof plumbing. Phase 3 should not duplicate
these listeners.

---

## 7. What Phase 3 owns, and what it does not

**Owns:** navigation structure and mobile shell, every screen listed above, layout, typography,
motion, safe areas, keyboard and composer behaviour, empty and error presentation, accessibility.
Router and Main surfaces through `src/main.jsx`, Main/mobile surfaces and
`main/mobile/MobileOverlayPrimitives.jsx`.

**Does not own:** backend audience decisions, persisted recipe identity, the compiler, account or
transport internals, or any authorization rule. If a screen seems to need one of those changed, that
is a finding to raise, not a change to make in a component.

Preserve web responsiveness and accessibility — these are shared components, and the web client
ships from the same source.

---

## 8. Local scenarios to design against

The isolated staging stack (`docs/mobile/staging/README.md`) has synthetic accounts and no
production data. Reach each state locally:

| Scenario | How |
| --- | --- |
| Signed out | Fresh app session |
| Backend unavailable | Stop the local API, or block the origin, then cold start and foreground |
| Two-factor pending | Enable 2FA on a synthetic account, then sign in |
| Signup incomplete | Start a provider signup and stop at complete-profile |
| Birthday required | Synthetic account with no birthday |
| Legal acceptance | Synthetic account that has not accepted current documents |
| Suspended / banned | Set the moderation subject state on a synthetic account |
| Pending deletion | Schedule deletion on a synthetic account, then sign in |
| Deletion, no password | A synthetic OAuth-only account: the dialog offers an emailed code |
| Provider failure | Point a provider at an unconfigured client id |
| Unsupported recipe | Remove a family from `SUPPORTED_RECIPE_FAMILIES` and open that Verse |

Use synthetic accounts only. Never exercise these against production data, and never send a real
message or push notification as a test.

---

## 9. Known limits Phase 3 should design around, not fix

- **Account linking works on native** and Settings already routes to it. The Discord *profile
  import* does not: it needs a scope only the web connect route requests, so the sign-in link is
  made but the connector card still fills in from the web.
- **No device verification exists.** Nothing below the WebView has been proven on a real phone.
  Treat WebView cookie, media byte and SSE behaviour as unverified until Phase 8.
- **Apple is configuration-pending** on the backend, but its **button is genuine Phase 3 work**
  (see §2). Apple token revocation on account deletion is also unimplemented and is a
  pre-submission gap tracked in the Phase 2 report, not something to solve in a component.
- Deactivation still requires a password and so is unreachable for an OAuth-only account. Deletion
  is fixed; deactivation is a recorded residual.
