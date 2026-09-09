# Media access and returning-account refresh UX

Date: 2026-09-09

## Status

The terms-screen flash and repeated cache-progress notices are fixed in the checkout and verified. Original Verse hero delivery is diagnosed but remains pending source-rights review. The owner ultimately selected keeping the originals and providing the Pin/source links; no replacement artwork was installed.

This work is local code plus read-only production diagnosis. It does not include a push, deployment, database write, cache purge, media upload, or new permission grant.

## Fixed: acceptance form during reload

Previously, `Auth.jsx` treated an unknown acceptance status as missing acceptance, so every authenticated reload could mount the agreement form before the status request returned.

The provider now distinguishes a pending status request from a response requiring agreement:

- Pending requests show the existing neutral Loading Rora state. Protected children remain suspended.
- An accepted response resumes the original route without mounting the acceptance form.
- A response requiring current-policy agreement still displays the existing checkbox and acceptance flow.
- A failed initial status check presents retry and logout without an agreement checkbox or an Accept button. It does not unlock protected routes.

No browser-storage value is used as evidence of acceptance. Server acceptance remains authoritative, including when a policy revision requires agreement again. Legal document wording, version identities, and acceptance payloads are unchanged.

Files: `rora-frontend/src/Auth.jsx`, `rora-frontend/src/components/LegalConsentOverlay.jsx`.

## Fixed: repeated cache-progress notices

The global Axios interceptor previously showed a loading toast immediately for every media-delivery receipt. The tracker also repeated retry/error notifications and reset a receipt's start time when the same header arrived again.

- Routine pending, retrying, and successful updates run without toasts.
- Duplicate pending receipts reuse their original deadline and poller.
- A bounded recent-receipt cache prevents completed/timed-out receipts from starting the same work again. Nothing is persisted to browser storage.
- Transient status-fetch errors retry within the existing five-minute budget, instead of announcing an error on every poll.
- Unresolved/expired work still reports an unconfirmed state, without claiming successful completion. Its user notice is limited to once per ten minutes and lasts eight seconds.
- Polling, server receipts, and backend invalidation enforcement remain in place. This change does not grant media access or bypass a failed authorization check.

Files: `rora-frontend/src/api/mediaDeliveryProgress.js`, `rora-frontend/src/axios.jsx`.

## Diagnosed, pending: original Verse hero images

The owner confirmed missing art both on Verse cards and inside opened Verses. Read-only database checks found all four predefined hero objects registered as `independent`, with no delivery-review row. Anonymous `authorize_owned_media` returned no allowed object for each:

| Verse | Object key in `rora-media` | Review | Anonymous authority |
| --- | --- | --- | --- |
| Aesthetic | `verse/aesthetics/displayImages/AestheticHero.jpg` | Absent | Denied |
| Tech | `verse/tech/displayImages/TechHero.jpg` | Absent | Denied |
| Anime | `verse/anime/displayImages/AnimeHero.jpg` | Absent | Denied |
| Car | `verse/car/displayImages/CarHero.jpg` | Absent | Denied |

Cold HEAD requests to the configured Rora media gateway references returned 404, `Cache-Control: no-store`, and `CF-Cache-Status: BYPASS`. The database evidence establishes an authorization restriction independently of browser caching. Old cached laptop images could explain the apparent device difference; that browser history was not inspected, so it remains an inference.

The earlier restriction is documented in `docs/reports/legal-release-execution-2026-09-07/media-amendment-review.md` and `closure-copy-provider-dispositions.md`. `2026-09-08_legal_media_integration.sql` permits a delivery review only with an owned/licensed/public-domain basis and evidence. These checks were not loosened.

The owner identified Pinterest downloads as the source. Pinterest's download feature does not itself establish reusable rights; its [copyright guidance](https://help.pinterest.com/en/article/copyright) says permission may need to come from the copyright holder. No definitive finding about infringement or licensing of these particular images has been made.

Remaining work after receiving the original Pin/source links:

1. Identify the actual source and permission basis for each requested hero and any associated background/preview asset used by the affected screens.
2. Record a supported, purpose-appropriate delivery review through the existing mechanism, or resolve any asset that cannot be cleared with the owner.
3. Verify cold media delivery and the affected cards/opened Verse screens on phone, tablet, and desktop. Check any further missing assets individually; the four checks above are not an audit of the whole media inventory.

## Verification

- `vitest run tests/mediaDeliveryProgress.test.mjs --maxWorkers=1`: 7 tests passed, covering receipt integrity, confirmed completion, duplicate/deadline handling, repeated retries, transport errors, and unresolved receipts preventing a false completion report.
- `playwright test tests/visual/legal-refresh.spec.ts --workers=1`: 5 tests passed. Accepted reloads at 390×844, 834×1194, and 1440×900 use a DOM observer to catch even transient acceptance-form renders. Additional tests cover failed-status retry and a newly required policy followed by acceptance and reload.
- `playwright test tests/visual/media-delivery-ux.spec.ts --workers=1`: 1 test passed. The real Axios interceptor and tracker produce no routine progress/retry/completion toast and share one poller across duplicate responses.
- Focused ESLint on the four changed frontend modules: passed.
- `assertLegalArtifactIntegrity()`: passed after refreshing only the three existing source hashes for Auth, media progress, and Axios in `shared/legal/release.json`.
- `npm run build`: passed, including required prebuild checks and private-data-plane bundle validation (66 text assets, zero forbidden findings). Vite emitted its large-chunk advisory.

Browser regressions used synthetic API responses and Chromium emulation. Production checks were read-only and did not authenticate as or modify a user.
