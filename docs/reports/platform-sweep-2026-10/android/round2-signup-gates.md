# Phase 3: signup country/state responses and birthday completion

Execution `android-mvu1z7te-bzmyb`, task `android-fix-continue`. Implementation started at `ad5b18844115c00fe1b063373b7d84b090b22efc`; retry a2 finishes on base `e1c5351a151ae24a046e288363b5e7b08ca5ee8f`, which includes the separate successful Release 1 receipt #1243; client progress input #1233 is `8c23deea7906ae920b38b1a18e667ef5fcf0b61c`. All remain ancestors of this checkpoint. The four supplied #1233 artifact hashes match. Exact initial contract source fetched: #1224, `8948152eda85589a371a316badb66cf928d333f0`. Retry fetched #1240 `35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5` and #1242 `c68a7c292b1e7b95224aba797da8d4643062a47f`: contract v2 changes country-list/status documentation, with the client wire shapes unchanged. No backend merge in this chunk.

**Outcome: client implementation and local fixture proof, pending server integration, independent review and installed/live proof.** No native build, install, real signup, account switch, production request or social action. Retry rechecked the interrupted source and finished its missing verification receipt. Source-ready `client-work` continues the client chain; this is not a release or a store-readiness claim.

## IDs and pinned criteria

| Canonical finding | Client delta | Proposed state |
|---|---|---|
| PS-GEO-API-905 | Country refusal replaces signup form, including probe, authoritative POST failures and OAuth redirects. Existing-account sign-in remains available. | Client implemented; canonical remains open pending server/G-0 and release proof. |
| PS-AGE-LEGAL-901 | Server-requested state fallback for both completion routes; exact request plus selected region; terminal adult-state response on signup and existing sign-in. | Client implemented against fixed shape; canonical remains open. |
| PS-AGE-API-902 | Exact repeated-save `409 birthday_locked` with `birthdayRequired:false` completes the existing missing-birthday flow. | Client delta implemented; canonical remains open pending review/release. |

Pinned: owner Phase 3 decisions of 29 October 2026, §4 16-5/16-11 and §5 G-1; published `signup-gates-2026-10-29.1`, wire-compatible with `.2`; ASVS 5.0.0 L2 for session/input boundaries and WCAG 2.2 AA for applicable focus/target checks. This work implements the owner's decided mechanism; it makes no new legal determination or state-list decision. These are server/coordinator IDs, so no duplicate Android finding was created. Android findings.json remains unchanged.

## Implementation

- `src/pages/auth/signupGates.js` accepts only the documented HTTP status/code pairs. It does not infer eligibility from an unknown or malformed response. The state options cover U.S. states, DC and territories; they are not a client enforcement list. The server owns country/state decisions, effective age and the trusted headers.
- `signupAvailability.js` preserves the existing no-cache probe and waitlist behavior, adding the documented country refusal. Probe failure retains existing behavior; authoritative signup routes must enforce admission. Neither a probe outage nor a client screen is an authorization decision.
- `SignupGate.jsx` replaces email/OAuth signup forms on a terminal refusal and retains sign-in/support links. The server's `428 region_required` displays a labelled state selector, validation and an explicit Continue action. Heading focus, select and submit targets were checked in the browser. No state is collected before the server asks.
- `Register.jsx` and `RegisterComplete.jsx` retain the exact complete-profile payload in component memory for the state continuation. The only added field is `region`; signup token, birthday, store signal, displayed legal receipt and idempotency key remain identical. No URL or storage persistence is added. A pending continuation cannot double-submit, cannot cross the session generation and cannot apply after unmount. A connection/server error on the continuation stops resubmission and offers sign-in to check the outcome. No automatic replay is added.
- `Login.jsx` probes before starting new signup. Existing login keeps its existing server-authoritative path, including an adult-state refusal. `oauthErrorCopy.js` maps the two published redirect codes.
- `BirthdayCompletion.jsx` treats only the exact locked acknowledgment as done, with the existing session-generation guard. Missing/true `birthdayRequired`, unrelated codes and late responses cannot mark another account's birthday saved. Existing support/correction and missing-birthday behavior carries forward.

**MAIN UI TOUCHED:** owner-approved signup country refusal, signup state selection/refusal, login's signup entry and OAuth refusal copy, and the missing-birthday completion acknowledgment. No feed/Verse redesign. Existing signup CSS is reused with scoped 48-pixel selector/submit/sign-in targets.

## Verification

| Proof | Result |
|---|---|
| Node, `node --test tests/signupGates.test.mjs` | 3 tests passed; exact status/code matrix, malformed probes and birthday acknowledgment. |
| Playwright CLI actual-component fixture | 71 assertions passed, zero external requests and zero real API requests. Email and OAuth completion, probe/POST/redirect refusals, existing login, exact region payload, no automatic submit, terminal refusal, unknown result, session-change races and birthday conflicts. |
| Prior birthday/support driver, port substituted only | 54 assertions passed, zero external/real API requests. Settings support round trips, signup/OAuth date preservation, missing/saved/unknown birthdays and late-account response. |
| Focused ESLint | 0 errors, 0 warnings. The standalone fixture's existing-style refresh exemption is documented inline. |
| Viewport observation | Country screen at 412×915 and 1280×915; state screen at 412×915. No country-screen horizontal overflow; region selector and submit at least 48 CSS pixels. Screenshots retained. This is not native touch/TalkBack evidence. |
| Legal integrity | Nine local source mismatches (six still differ from server #1240), enumerated in `legal-binding-request.json`; activationAllowed remains false. Ordinary build not attempted; no bypass. |

`check_go(android-build)` returned go before the isolated Vite fixture. The fixture binds only 127.0.0.1:4223, rejects API proxy paths, and stubs all account operations. It uses synthetic adult date data and mocked gate responses; no minor account is created. The fixture browser and its own server are closed; port 4223 is absent.

Fixture corrections: the initial desktop login fixture omitted the app's existing App.css import, making the layout incomplete; adding that stylesheet to the fixture resolved it. The completed run passed. Existing birthday fixture router warnings concern its unmatched outer fixture path; no product console error was observed. The 48-pixel submit target and explicit selected-region assertion were added and the complete new driver rerun successfully. Retry a2 independently repeated the 71-assertion driver, 3 Node tests and focused lint against the recovered source; the 54 unchanged birthday/support assertions carry from attempt1. The pre-driver local favicon404 is fixture-only; there were no product console errors. The final receipt check found and corrected the interrupted request's stale CSS hash to the tested source (ca785859…); no product change was needed in a2. No unrelated product fix resulted from fixture setup.

## Remaining work and handoff

1. Server: reconcile 901 and the source-implemented905/G-0 against this exact shape; confirm a `428` is issued before account creation/consent commitment so the documented same-body continuation is safe. Newer #1242 implements905 and supplies the 12-country list on source; 901 still follows. This client does not establish backend readiness. State rules and Cloudflare origin/location-transform enablement remain server/coordinator/owner responsibilities.
2. Server: reconcile all nine current source-binding hashes (six still need refresh relative to #1240) in `evidence/round2-signup-gates/legal-binding-request.json`. They replace earlier requests for overlapping files, preserving activationAllowed=false and the selected legal documents. Shared legal bindings were not edited here.
3. Client: continue 409 against `app-version-2026-10-29.1`, keeping full-app update enforcement separate from the existing recipe `update_required`; continue contract integration of 011/903 and prior source as authorized. Independent client-contract/client-parity and a guarded ordinary build/A16 proof remain outstanding.
4. Separate Release1 retry is complete as #1243/e1c5351a1: unchanged installed build, benign339 published and unsent, knownContent successful/zero holds. No repeat upload. This fix retry read fresh device status only: launcher/build2 unchanged/no lock or forward. A read-only background WebView journal check timed out and its forward was removed; no fresh app-data preservation verdict is claimed. Carry #1243, and never replay cancelled5d6d1532 or successful733c1dce.
5. Prior 717 bound-Work identity and missing-resource cleanup contract limits remain with the server; original iPhone residue cleanup belongs to iMac. Prior accepted source/fixture passes carry; no broad re-audit.

PS-3.14 and PS-3.15 remain **in_progress**, with this additional source/fixture evidence. No item is marked verified/done. SWEEP-SOCIAL ledger delta zero; existing ledger and Android findings bytes unchanged. Original 12 untracked entries retained. All three Vercel deployment guards remain false. No production variable, deploy, migration, other checkout or backend/iOS/contract edit.

Skills used: [playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md), CLI-driven isolated fixtures; rora-android-phone for read-only retry status/attempted journal inspection only, no native input. Source/receipt integrity verified by evidence/round2-signup-gates/verify.mjs. Fixture browser closed and own port4223 listener stopped.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-signup-gates.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-signup-gates/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
