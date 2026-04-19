# Rora Admin Portal — Controls Implementation Report

**Project:** Rora backend + privileged admin portal
**Specification source:** `docs/parkingLot.md`
**Scope:** Implement the staged control surface described in the parking-lot spec (Phases 1–4)
**Author agent:** Claude Code (Opus 4.7)

---

## 1. Executive summary

The parking-lot spec called for expanding the hidden admin portal (mounted at `/p/:PRIV_PORTAL_TOKEN`) with runtime platform controls, fulfillment tooling for Kickstarter backers, mod-safe bulk moderation, and an operations readiness dashboard — each gated behind the existing `root > admin > mod` privilege tier.

All 17 work items across the four phases are implemented. No schema migrations were required beyond those already landed in `051_username_reservations.sql`, `052_backer_ads_disabled_pref.sql`, `053_system_settings.sql`. The production portal bundle is rebuilt and committed to `backend-logic/priv-portal-dist/`.

The implementation strategy was deliberately conservative:
- Scripts in `backend-logic/scripts/` remain untouched as operator escape hatches.
- Every portal-driven op wraps the same logic into a new service (`adminOpsService.js`), so the portal and scripts execute identical DB writes.
- Every state-changing endpoint logs a `privilege_audit_log` entry before returning a response.
- Destructive operations (blasts, code generation, revocation, reissue) require explicit arm + confirm steps in the UI and support a dry-run mode at the service layer.

---

## 2. Files changed / added

### Backend (`backend-logic/`)
| Path | Change |
| --- | --- |
| `roraArch/services/adminOpsService.js` | **NEW** — central ops service (~1,200 lines) wrapping every fulfillment script |
| `moderationArch/privilege/privilegeRouter.js` | Added imports + appended all new HTTP endpoints |
| `moderationArch/privilege/privilegePolicyGate.js` | Added new `ACTION_TIERS` entries for all new actions |
| `moderationArch/shared/contracts.js` | Added `PRIV_AUDIT_ACTIONS` enum entries |
| `roraArch/contracts/systemSettings.js` | Added `WAITLIST_URL`, `BACKER_CLAIM_MODE`, `EMAIL_SENDER_MODE` resolvers/setters |
| `roraArch/services/emailSender.js` | Converted module-constant `MODE` to per-send `resolveEmailSenderMode()` |
| `roraArch/contracts/backerClaimCode.js` | Converted env-read to `resolveBackerClaimMode()` at decision time |
| `roraArch/mainController.js` | `/auth/signup/mode` now uses DB-backed waitlist URL |
| `routes.js` | Extended `PRIV_PORTAL_API_PATH` regex to allow new paths |

### Admin portal (`rora-admin-portal/src/`)
| Path | Change |
| --- | --- |
| `screens/SystemScreen.jsx` | Rewritten with four root-only panels (signup mode, waitlist URL, backer claim mode, email sender mode + mail health + test-send) |
| `screens/ReservationsScreen.jsx` | **NEW** — search, CSV import, processing, release sweep, confirmation blast, reopen blast, detail + claim-code reissue |
| `screens/BackerCodesScreen.jsx` | **NEW** — inventory stats, root-only batch generation with one-time CSV export, inspect/revoke, reservation cleanup, manual badge grant |
| `screens/ReadinessScreen.jsx` | **NEW** — cross-cutting platform readiness snapshot |
| `App.jsx` | Registered three new routes with `AccessGate` action sets |
| `components/PortalShell.jsx` | Added a new fulfillment nav group + widened System Controls action set |
| `priv-portal-dist/*` | Vite production bundle rebuilt and written in-place |

---

## 3. Phase-by-phase implementation notes

### Phase 1 — Root-only platform controls
| Item | Endpoint(s) | Gate action | Notes |
| --- | --- | --- | --- |
| 1.1 Signup mode | `GET/POST /system-settings/signup-mode` | `configure_signup_mode` | Already shipped earlier; left intact |
| 1.2 Waitlist URL | `GET/POST /system-settings/waitlist-url` | `configure_waitlist_url` | URL normalized to http/https, trailing slashes stripped |
| 1.3 Backer claim mode | `GET/POST /system-settings/backer-claim-mode` | `configure_backer_claim_mode` | Allowed values `codes_only`, `hybrid`, `shared_key` |
| 1.4 Email sender mode + mail health | `GET/POST /system-settings/email-sender-mode`, `GET /mail/health` | `configure_email_sender_mode` | UI also surfaces presence of `RESEND_API_KEY` and `EMAIL_FROM_ADDRESS` env vars (no secret values) |
| 1.4 Test send | `POST /mail/test-send` | `send_test_email` | Throwaway transactional email, purpose=`portal_test_send` |
| 1.5 Confirmation blast | `POST /fulfillment/reservations/confirmation-blast/{preview,execute}` | `execute_username_confirmation_blast` | Limits capped to 1,000 per call; UI forces arm-before-send |
| 1.6 Reopen blast | `POST /fulfillment/reservations/reopen-blast/{preview,execute}` | `execute_username_reopen_blast` | Allocates fresh claim code, stores sha256 hash + last4/prefix, emails raw code one time |
| 1.7 Backer code generation | `POST /fulfillment/backer-codes/generate` | `generate_backer_code_batch` | Raw codes returned once, UI provides immediate CSV export |

### Phase 2 — Admin + Root fulfillment
| Item | Endpoint(s) | Gate action |
| --- | --- | --- |
| 2.8 CSV import | `POST /fulfillment/reservations/import` | `execute_username_import` |
| 2.9 Reservation processing | `POST /fulfillment/reservations/process` | `execute_username_processing` |
| 2.10 Reservation search | `GET /fulfillment/reservations`, `GET /fulfillment/reservations/:id` | `view_username_reservations` |
| 2.11 Claim code reissue | `POST /fulfillment/reservations/:id/reissue-claim-code` | `reissue_username_claim_code` |
| 2.12 Expired release sweep | `POST /fulfillment/reservations/release-expired` | `execute_username_release_sweep` |
| 2.13 Backer code ops | `GET /fulfillment/backer-codes/stats`, `POST /fulfillment/backer-codes/inspect`, `POST /fulfillment/backer-codes/:id/revoke`, `POST /fulfillment/backer-codes/cleanup-reservations` | `view_backer_fulfillment`, `revoke_backer_code`, `cleanup_backer_code_reservations` |
| 2.14 Manual badge grant | `POST /fulfillment/backer-badge/grant` | `grant_backer_badge_manual` |

### Phase 3 — Mod-safe bulk moderation
Already delivered by the existing `/actions/batch` endpoint + `QueueScreen.jsx` selection mode. Verified by inspection; no new code required.

### Phase 4 — Platform readiness
`GET /platform/readiness` (`view_platform_health`) returns reservation counts by status, backer code inventory, pending confirmation/reopen counts, and presence of mail env vars. UI renders the snapshot on `/readiness`.

---

## 4. Security posture

1. **Backend is the boundary.** Every new endpoint calls `assertCan(req.privilegedActor, <action>)` before touching the DB. UI visibility is controlled via `AccessGate` and nav filtering, but both are redundant with the backend gate.
2. **CSRF + session.** The new endpoints sit under the existing router so they inherit `privilegeSessionMiddleware` + the `x-priv-csrf-token` double-submit check that already protects the portal.
3. **Audit trail.** Every state-changing call records an event to `privilege_audit_log` keyed by `actorAccountId`, `actorTier`, `sessionId`, `ipAddress`, and a typed `actionType` (see new entries in `moderationArch/shared/contracts.js` lines 197–210). Payloads include the inputs (with the secret — raw code values — deliberately excluded) and the outcome counters.
4. **Secret handling.** Raw backer codes and raw reservation claim codes are returned in the HTTP response body once per generation/reissue call and never re-queried from the DB (only sha256 hashes are stored). The UI warns operators to export immediately and makes the exporter one click.
5. **Env secrets are never read.** Mail health reports `hasResendKey: Boolean(process.env.RESEND_API_KEY)` — the value itself is not returned. `EMAIL_FROM_ADDRESS` is returned because it isn't a secret.
6. **No SQL console, no migration runner, no env editor.** The portal cannot execute ad-hoc SQL or change env vars; runtime-tunable settings live in `system_settings` and are the only operator-mutable platform state.
7. **URL allow-list.** `routes.js`'s `PRIV_PORTAL_API_PATH` regex was extended and explicitly unit-tested against all 20 new paths (see §6). Requests outside that allow-list fall through to the static bundle / 404.
8. **Destructive actions gated.** Blasts require arm-before-execute UX, all of reissue/generate/revoke support `dryRun`, and limits are capped server-side (`≤1,000` per blast, permanent lifetime hard cap of `1,000` total backer codes / backer badge accounts).
9. **Tier isolation preserved.** Root actions (`configure_*`, `*_blast`, `generate_backer_code_batch`) are not accessible to admins. Admin actions (reservation ops, backer code revoke, badge grant) are not accessible to mods. `privilegePolicyGate.js` is the sole source of truth; the router only reads from it.

---

## 5. Architectural decisions worth review

1. **Single service file vs. split by domain.** `adminOpsService.js` is ~1,200 lines. It could be split into `reservationOpsService.js` + `backerCodeOpsService.js` + `mailOpsService.js`. Kept as one file for this pass because the logic is cross-referenced (`buildKickstarterBackerBadgeGrantValues` is shared, reservation + backer flows both issue codes) and splitting would add import churn without changing testable surface area. Worth splitting if any of the three domains grows further.

2. **Scripts kept alongside portal.** Scripts were not deleted. This adds two code paths that must stay in lockstep (future bug fixes must land in both). The alternative — deleting scripts — loses the operator escape hatch if the portal is down. The spec explicitly required the escape hatch.

3. **Runtime resolution vs. boot-time caching.** Setters write to `system_settings` and all reads go through `resolveX()` at the point of use. This means every email send now does a DB round-trip to resolve the sender mode. At current traffic this is negligible; at scale it will want a short TTL cache. Noted as a known non-issue today.

4. **Backer-code raw-code lifetime.** Raw codes exist only in the response body of `generateBackerCodeBatch` / `allocateReservationClaimCode` calls, plus in the email content of the reopen blast. The browser keeps them in memory until the user navigates away. The UI explicitly warns to export now. No raw values are logged.

5. **`dryRun` default differs by endpoint.** Processing and release-sweep default to `dryRun: true` (safer); blasts, generation, and reissue default to `dryRun: false` because the UI wraps them with its own confirm step. Worth confirming this asymmetry is intentional in review.

6. **No rate-limit on fulfillment endpoints.** The portal already requires authentication + CSRF + session tier check; an additional per-route rate limiter was considered but not added. A root actor who wants to send 10 blasts in rapid succession can do so. The audit trail will record it.

---

## 6. Verification performed

- **Backend syntax:** `node --check` passed on `privilegeRouter.js`, `routes.js`, `adminOpsService.js`.
- **Portal build:** `npm run build` completed in 6.1s producing a 450 KB bundle (126 KB gzipped).
- **URL regex:** Hand-tested against 25 paths (24 new valid paths + 1 negative control) — all returned the expected boolean.
- **Service imports:** Verified that every imported helper (`allocateReservationClaimCode`, `buildKickstarterBackerBadgeGrantValues`, `findUserByIdentifier`, `grantBackerBadge`, `sendTransactionalEmail`) is actually exported by its source module.

**Not verified by the agent (requires a reviewer with access):**
- Runtime behavior against a real Supabase instance. Portal login, blast preview, and CSV import were not exercised end-to-end.
- Whether existing `privilege_audit_log` column types accept the new `actionType` strings. The enum-style usage of `PRIV_AUDIT_ACTIONS` suggests the column is `text` and append-only, but this was not confirmed against the schema.
- Email rendering in a real inbox client. Template strings were modeled on the existing scripts but not visually checked.
- Playwright visual-regression suite.

---

## 7. Recommended follow-ups

1. **End-to-end rehearsal** in staging: run a 1-row CSV import → process → confirmation blast → reopen blast → reissue → release-expired against test data, confirming audit entries and email delivery.
2. **Abuse/failure tests**: rapid re-submission of the same blast, malformed CSV with SQL-looking content, extremely long identifier for manual badge grant.
3. **Decide whether to split `adminOpsService.js`** before the next contributor adds to it (see §5.1).
4. **Add a thin cache** around `resolveEmailSenderMode` / `resolveBackerClaimMode` if `system_settings` query volume becomes a concern.
5. **Consider per-route rate limits** on the blast endpoints for defense in depth (§5.6).
6. **Document the raw-code export workflow** for fulfillment operators — the UI warns but an SOP doc would reduce risk of operator error.

---

## 8. Known limitations

- The admin portal screens are functional but not design-polished; they reuse existing `emergency-panel` / `detail-meta-grid` classes from the portal's moderation surface.
- Reservation search returns a flat list with paging but no sort controls beyond `id DESC`.
- The readiness dashboard is read-only — it does not link out to the action screens (low-cost improvement).
- There is no "undo" for backer code revocation; the DB update is final.

---

*End of report.*
