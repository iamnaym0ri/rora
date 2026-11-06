# PLATFORM-SWEEP release 2.2.5 application receipt

Release: **`ddfbe34e8a03efd6bb8284e139cfc19375f7c678`**. Owner-granted direct operator session on rora-Server, 5 November 2026. Operator checkout: `/home/iamnaym0ri/rora-ps-release22/wt`. Exact Git archive: `/home/iamnaym0ri/rora-ps-release225/src`.

## Result: stopped during P0, no production changes

At **2026-11-05T23:39:20.038Z**, the first Railway metadata request through `RAIL_TOKEN=cli node infra/release/rel.mjs rail` returned **`Railway request failed: Not Authorized`**, exit 1. The owner's explicit stop rule requires a Railway login refresh before any production write. No alternative credential or authentication method was attempted.

The owner must refresh the Railway CLI login on rora-Server before this release can resume. P0 is incomplete and must pass before any migration or deployment. This is an authentication stop, not a CI failure or a completed release.

## Completed read-only checks

- The specified SSH agent listed one ED25519 identity. Authenticated fetch of `prod-pin` and `server/platform-sweep-22-r` succeeded.
- The operator checkout was clean at `501558f66` and fast-forwarded to the exact release SHA. No shared relay or legal-timer checkout was modified. The 2.2.4 receipt and exact-release 2.2.5 proposal were read.
- Fetched `origin/prod-pin` remains **`77f4db665eb4de6f95fadad6780ce5315615ce01`**. No pin push occurred.
- Exact-release CI passed at **2026-11-05T23:39:06.436Z**: all **10 required jobs success**, including Legal Artifact Integrity. Runs: **Rora Baseline Checks `42125297021`**, **Secret Scan `42125296795`**, **Rora Backend Suites `42125296768`**. The gate reported no reasons or exceptions. Evidence: `release-2-2-5-application/p0/ci.json`.
- Public health at **2026-11-05T23:39:20.349Z**: HTTP 200, status `ok`, deployed SHA **`77f4db665eb4de6f95fadad6780ce5315615ce01`**, Supabase/sessionStore/Redis healthy, **19/19** reported workers `ok`. Evidence: `release-2-2-5-application/p0/health.json`.
- All **15** published 2.2.4 tool hashes passed `sha256sum -c tools-sha256.txt`. No migration/deploy tool was retargeted or executed before the stop.

Local harness note: an initial CI launch preceded completion of the asynchronous archive export and failed locally with module-not-found, without querying CI. The export then completed successfully; the exact-release helper was rerun and returned the successful CI gate above.

## Unexecuted work and unchanged state

| Item | Result |
| --- | --- |
| Migrations 31, 32, 33, 34, 35, 36, 37, 38, 39, 40 | Each **NOT APPLIED**; no database connection or SQL executed by this session |
| API deployment / rollback | Neither performed; live SHA independently confirmed as R2.2.4 |
| Embed worker deployment / rollback | Neither performed |
| Web deployment / `www` domain change | Neither performed; association checks not run |
| Smoke / social actions / temporary sessions | Not started; ledger delta 0 |
| Account 28 reconciliation | Not attempted; both outcomes remain **UNKNOWN** |
| `prod-pin` | Unchanged at the fetched R2.2.4 SHA |
| Receipt publication | Local only; no commit or push |

Owner-supplied expected rollback targets remain **unverified by fresh provider reads**: API `8876b7ef-3b43-4f0b-811d-3d58c1846bdd`, worker `8cba9d56-433e-4431-b69b-ceab29cd781c`, web `dpl_DVK1MgocjdsdkcXA2nmEwQeMa67j`. Railway authorization failed before active deployments, `canRollback`, triggers or variable fingerprints could be established. No rollback was needed or attempted.

Outstanding P0 includes fresh provider/deployment/trigger/variable-name checks, full source/tree/lock/legal integrity checks, migration/prerequisite catalog reads, and the restore point. No production variables, secrets, services, backup, legal activation, product code, phone/store state or user email were changed. The release must not be reported live and the backend-live gate must not be confirmed from this receipt.
