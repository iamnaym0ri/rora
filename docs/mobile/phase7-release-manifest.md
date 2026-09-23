# Release manifest and deployment contract

Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`,
worktree `/home/iamnaym0ri/projects/rora-p7-distribution-preparation`.

This ties a source revision to the migrations it needs, the configuration it was
built with, and the artifacts that came out — so that "which build is that" has
one answer. **Nothing here was deployed, merged, published or applied to a
production database.**

## 1. Source

| Anchor | SHA |
| --- | --- |
| Complete Phase 6 tip (base) | `242b412d3986ea47620728a8f251367d673abc7f` |
| Phase 7 opening fix — fair push recovery | `8f8493aa` |
| Phase 7 release preparation and store controls | `b0ba1d13` |
| Final Phase 7 tip | resolved in the closing message, after the documentation commit |
| Main / Track A inspected | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Pre-parallel comparison anchor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |

Dependency locks, pinned by content:

| Lock | sha256 (first 16) |
| --- | --- |
| `rora-frontend/package-lock.json` | `3576d77ea9b05948` |
| `backend-logic/package-lock.json` | `9e8bda3121120e79` |

Neither lock was changed by this phase. No dependency was added, upgraded or
forced.

## 2. Migrations — apply in this order, before the code

All three are Track B migrations, applied by this phase **only** to disposable
PostgreSQL and the isolated `rora-b2-trial` stack. Production application and
shared-owner review remain open, as they were for Phases 5 and 6.

| # | File | sha256 (first 16) | Adds |
| --- | --- | --- | --- |
| 1 | `TRACK_B_2026-09-23_push_delivery.sql` | `0184eb7b4ab0d328` | `push_installations`, `push_deliveries`, the worker's state-transition functions |
| 2 | `TRACK_B_2026-09-23_dm_notification_recovery.sql` | `fbbc39495b34478e` | DM notification jobs, action receipts, the operation triggers, the catalog preflight |
| 3 | `TRACK_B_2026-09-23_push_fair_recovery.sql` | `53146c8fc2967401` | `push_find_recoverable_events_v1`, the `phase7-recovery-v1` contract, and a concurrent index on `inbox_events` |

**Two things about file 3 that will bite if they are missed.**

It ends with a `CREATE INDEX CONCURRENTLY` **after** its `commit`. `inbox_events`
is a shared, high-traffic Track A table whose eight existing indexes all lead
with `user_id`; the recovery sweep is the first reader that asks about the
table as a whole, and without the index every pass is a sequential scan of the
whole notification history. Concurrently, because an ordinary `CREATE INDEX`
would block notification writes for its duration. **Run the file with a client
that does not wrap it in one transaction** — `psql`, not
`psql --single-transaction`. A failed concurrent build leaves an INVALID index:
drop it and re-run that statement.

The index is the one change in this phase that touches a shared Track A table.
It is additive and takes no exclusive lock in its concurrent form, but it is
still the schema owner's call.

## 3. Preflight

```sh
npm --prefix backend-logic run preflight:mobile
```

Catalog-only: it reads `pg_catalog` and never claims, purges or sends. It is
**mandatory before the production server listens, even with push disabled** —
a missing deletion-manifest table is fatal to a safe rollout, which is a
different state from an optional provider being switched off.

The required contract moved to **`phase7-recovery-v1`**, because the dispatcher
now calls a function a Phase 6 database does not have. `phase6-actions-v1` still
means exactly what it meant, so a deployment pinned to it is unaffected; asking
for `phase7-recovery-v1` against a Phase 6 database returns `schema_contract`
and blocks the rollout. Both directions are proved on disposable PostgreSQL by
`tests/phase7ReleaseSchema.pgproof.mjs`.

Make sure the API schema cache has observed the reviewed migration before
running the check.

## 4. Workers

Rora has no in-repo scheduler; every recurring job is a standalone script run
by an external cron. Scheduling these is a release configuration step, not
something to assume exists.

| Job | Command | Cadence | Notes |
| --- | --- | --- | --- |
| Push + DM dispatcher | `npm --prefix backend-logic run push:dispatch` (`--watch` for resident) | Resident, or every minute | Recovers atomic DM jobs even while provider sending is off. Six attempts, 60s leases, four-hour cutoff, 24-hour cleanup. Multiple instances are safe — the claim is `FOR UPDATE SKIP LOCKED`. |
| Action receipt cleanup | `npm --prefix backend-logic run cleanup:mobile-actions` | Daily | Deletes receipts older than thirty days. **Keep the protected-data verifier keys available across that window**, or a retry cannot recognise its own earlier request. |
| Push retention | `npm --prefix backend-logic run cleanup:pushRetention` | Daily | Existing. |
| Media and account lifecycle | Existing jobs, unchanged | — | The account-deletion sweep is in-process on a 60s tick, lease-fenced. |

**The recovery signal to watch.** The dispatcher now logs `exhausted` at warn
when a sweep ran out of budget before the end of its window. One is noise;
sustained exhaustion means holes are being made faster than they are closed,
and it is the only number here an operator can act on. `unavailable` means the
Phase 7 migration has not been applied and recovery is not running at all —
which is said out loud rather than behaving like an empty window. The full
contract is in [phase7-recovery-contract](phase7-recovery-contract.md).

## 5. Build configuration

One profile module resolves the identity and hands the same values to Vite,
Gradle and Capacitor: `rora-frontend/scripts/mobile/releaseProfile.mjs`.

| Variable | Trial default | Release |
| --- | --- | --- |
| `RORA_RELEASE_CHANNEL` | `trial` | `release` |
| `RORA_APP_ID` | `com.rorasocial.trial` | **required**, and refused if it still ends `.trial` |
| `RORA_APP_NAME` | `Rora Trial` | **required** |
| `RORA_APP_VERSION` | `1.0` | **required**, `1.2` or `1.2.3` |
| `RORA_APP_BUILD` | `1` | **required**, a positive integer above the last submitted |
| `RORA_LINK_HOST` | `mobile-trial.invalid` | **required**, a real host that serves the association files |
| `VITE_BACKEND_URL`, `VITE_MOBILE_SITE_ORIGIN` | `.invalid` placeholders | **required** HTTPS origins; placeholders and loopback refused |
| `RORA_ANDROID_KEYSTORE` + `_PASSWORD`, `RORA_ANDROID_KEY_ALIAS`, `RORA_ANDROID_KEY_PASSWORD` | absent | all four or none; half-configured is an error |
| `RORA_REQUIRE_SIGNING` | unset | `1` makes an unsigned artifact a build failure |

The trial channel keeps Phase 6's refusal to point at production. The release
channel has **no defaults**, because an app id or a build number is a decision
someone signs their name to.

```sh
export JAVA_HOME=<Temurin JDK 21>   ANDROID_HOME=<SDK with API 36, build-tools 36.0.0>
npm --prefix rora-frontend run mobile:release:plan     # resolve and stop
npm --prefix rora-frontend run mobile:release          # build, sync, bundle, verify
node rora-frontend/scripts/mobile/verifyArtifact.mjs <artifact> --assets rora-frontend/dist-mobile
```

`mobile:release` runs the web build (with the legal-artifact and
private-data-plane guards), `cap sync android`, `bundleRelease`, then opens the
archive and checks it against the profile before writing
`android/app/build/outputs/rora/release-provenance.json`.

## 6. Artifacts produced here

Provisional trial identity, produced 2026-09-23T21:03:09Z on Node 24.14.1,
Temurin JDK 21.0.12.1+1, Android SDK API 36 / build-tools 36.0.0, Gradle 8.14.3,
AGP 8.13.0. Applied identity: `com.rorasocial.trial`, versionName `1.0.0`,
versionCode `2` — matching the profile, which the build asserts.

| Artifact | Bytes | sha256 | Signing |
| --- | --- | --- | --- |
| `app-release.aab` | 19,804,369 | `9be93b031ef1bf6dee3a9ab1b1d175717d8b76ca6461bac81805946513f39574` | unsigned upload bundle |
| `app-release-unsigned.apk` | 20,757,269 | `4b3be5abbeb9bb2e4c1a92097024e823d4eeaddc8c8cfa825385cb1a6ba980c6` | genuinely unsigned |

Both carry 87 web assets, each hash-matching the built `dist-mobile`, and four
native libraries, every one 16 KB-aligned in both senses. Zero forbidden
private-data-plane findings inside the packaged assets. Zero issues reported.

**These are construction evidence, not store artifacts.** They carry a
provisional identity, they are unsigned, and nothing was installed or run on a
device.

## 7. Rollback boundary, stated honestly

Reverting the application code returns the code. It does **not** reverse the
migrations and it does not reverse data written under them.

| If you revert | What happens |
| --- | --- |
| Phase 7 code only, schema left applied | Safe. The extra function and index are unused by Phase 6 code; `phase6-actions-v1` still passes. |
| Phase 7 code **and** the Phase 7 migration | Safe only if no Phase 7 code is running. Dropping the function makes the preflight fail for a Phase 7 build, which is the intended behaviour. |
| Phase 6 or Phase 5 migrations | **Not a rollback.** Dropping `push_deliveries` or the receipts table discards queued work and the tombstones that stop deleted content being recreated by a retry. Restore from backup instead. |

Prerequisites before applying anything: a verified backup with a tested
restore, and the preflight passing against the intended release database.
Test the preflight against absent, present and version-mismatched isolated
schemas first — that is what `phase7ReleaseSchema.pgproof.mjs` does.

## 8. Track A overlaps, refreshed

Measured at the pre-parallel anchor `f8374869`. Track B has changed 582 paths,
Track A 132. **22 paths overlap**, unchanged from the Phase 6 count.

Phase 7 touched 39 paths, of which exactly **two** are in Track A's set:

| Path | Phase 7's change | Reconciliation |
| --- | --- | --- |
| `rora-frontend/src/main.jsx` | Two public routes and their imports | Purely additive. Take both sides' routes. |
| `shared/legal/release.json` | Source bindings only | Recompute after combining source. **Do not copy either branch's hashes over changed code.** |

Everything else Phase 7 changed — the push architecture, the native project,
the release scripts, the new pages, the tests — is Track B-only.

The Phase 6 bounded-reconciliation guidance stands unchanged: union the
account-deletion entries and verify every migration first; add Main result
routes and the server preflight around existing mounts; preserve Track A's
publication and founding hooks, the profile audience policy and
`outreachDraftGuard`; keep `/p/:token` on its intentional browser fallback
until the Track A renderer and its read-only restrictions are integrated.
Those newer Track A modules are not installed on this branch, so none of it was
attempted here. **No merge occurred and no shared-owner review is implied.**

## 9. Activation prerequisites that still block

- `shared/legal/release.json` has `activationAllowed: false` and 10 of 14
  requirements unmet. `scripts/checkLegalRelease.mjs` reports exactly four
  issues — `release_prerequisites_unresolved`, two selection mismatches and
  `release_evidence_incomplete` — and **no `source_mismatch`**. That is the
  intended steady state, and it was not weakened to get a green result.
- Apple token storage before Apple provider activation is unchanged: the
  migration is written and unapplied, so `/auth/providers` answers
  `apple: false` and the button is not offered.
- APNs keys, FCM configuration, `google-services.json`, seller accounts, signing
  keys and served association files do not exist. Follow the Phase 5
  configuration sequence in Phase 8.
