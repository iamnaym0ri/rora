# Local frontend rendering: UUID compatibility

## Fixed

`AuthProvider` evaluated `crypto.randomUUID()` during rendering when creating a legal-submission ref. If the browser did not expose that function, React could not mount the application. The email signup and OAuth completion screens contained the same call. `useRef(expression)` also evaluates that expression again on every render even though React retains the original ref value.

The three components now initialize the ref with `null` and create its value inside the existing submission error boundary. A shared helper prefers native `randomUUID()` and otherwise builds a UUID v4 from `crypto.getRandomValues()`, including the required version and variant bits. It preserves cryptographic randomness and the server's existing UUID validation contract. The generated key stays in the ref for subsequent retries.

If neither secure random API exists, public/auth screens still render. Submitting acceptance reports the existing error and remains gated; no malformed acceptance request is sent. This condition does not substitute a predictable key or bypass acceptance.

Changed source:

- [AuthProvider](../../rora-frontend/src/Auth.jsx)
- [Email signup](../../rora-frontend/src/pages/Register.jsx)
- [OAuth completion](../../rora-frontend/src/pages/RegisterComplete.jsx)
- [UUID helper](../../rora-frontend/src/main/utils/createIdempotencyKey.js)

## Verification

The new browser regression first failed against the original code: disabling `crypto.randomUUID` prevented the login form from rendering. The regression suite uses synthetic API responses and explicitly disables browser APIs before app scripts execute. It covers login, both signup routes, native/fallback UUID acceptance, retry identity, document hashes, and rejection when secure randomness is unavailable.

Commands run from `rora-frontend`:

```sh
npx playwright test tests/visual/auth-uuid-compatibility.spec.ts
npx eslint src/Auth.jsx src/pages/Register.jsx src/pages/RegisterComplete.jsx src/main/utils/createIdempotencyKey.js
npm run build
```

All seven browser cases passed, along with the build, targeted lint, and whitespace check. The production bundle assertion found zero forbidden items in 65 text assets; the existing large-chunk warning remains. Saved evidence: [original reproduction failure](assets/auth-local-uuid-2026-09-06/before.log), [passing regression suite](assets/auth-local-uuid-2026-09-06/browser.log), and [build output](assets/auth-local-uuid-2026-09-06/build.log).

## Scope and limits

This is a focused follow-up to the legal implementation. It does not activate new legal documents or run production database operations. The earlier completion packet remains a historical checkpoint; this report documents the subsequent changes to its three auth files. Unrelated UUID consumers and backend contracts were not changed. Browser verification simulates the missing API locally; it does not claim exhaustive coverage of every browser/device.
