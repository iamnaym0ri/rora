# G-0 origin lock, G-1 country gate, Shield credential trim: receipts (29 Oct)

Base `35a36bb9`. All results are source + fixture; no production write, no deploy, no environment change.

## Passive reads (recorded per SERVER PRODUCTION READS)

| Read | Method | Result |
|---|---|---|
| Embed worker unauthenticated work | one `GET https://adorable-analysis-production.up.railway.app/moderation/capabilities`, no Authorization header | `401 application/json`: the worker's bearer token is set in production; work routes refuse unauthenticated callers. `/debug/imports` and `/debug/sys` stay unauthenticated (PS-SEC-INFRA-045, not re-requested). |
| Cloudflare zone, IP Geolocation | `GET /zones/{id}/settings/ip_geolocation` with the O-7 read-only token (`~/.config/rora-sweep/cloudflare.env`, read at use, never printed); zone id resolved by name | `success=false`, error `10000` (authentication): the token has no zone-settings read. **UNKNOWN (owner supplies).** |
| Cloudflare zone, managed transforms | `GET /zones/{id}/managed_headers`, same token | `success=false`, error `10000`. Whether "Add visitor location headers" is enabled: **UNKNOWN (owner supplies).** |

## Negative control (new tests on the base tree)

`git archive 35a36bb9 backend-logic shared rora-admin-portal` into `/tmp/ps-base-35a3`, node_modules symlinked, the three test files copied in:

```
 × Shield credentials are trimmed before the Basic header is built
 FAIL  tests/originLock.test.mjs        Cannot find module '/shared/originLock.js'
 FAIL  tests/signupCountryGate.test.mjs Cannot find module '/roraArch/contracts/signupRegions.js'
 Test Files  3 failed (3)
      Tests  1 failed | 15 passed (16)
```

The trim test fails behaviourally on the base (the padded credentials produce a different Basic header); the other two files fail at import (the modules are new).

## Runs on this tree

- `npx vitest run tests/originLock.test.mjs` 6/6
- `npx vitest run tests/signupCountryGate.test.mjs` 11/11
- `npx vitest run tests/childSafetyL1Stage.test.mjs tests/childSafetyL1Review.test.mjs tests/childSafetyL1Chunk2.test.mjs tests/childSafetyL1LegalHoldGate.test.mjs` 44/44
- whole vitest: 3208 pass, the same 7 inherited failures
- `node --test` sessionlessRoutes, mobileArch signupHandoff and handoff, appleOAuthFlow, installedClient, privPortalMount, privPortalProductionBoundary: 48 pass, 0 fail (3 skipped)
