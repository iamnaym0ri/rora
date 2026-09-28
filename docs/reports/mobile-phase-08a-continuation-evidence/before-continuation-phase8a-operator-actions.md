# Phase 8A audit — remaining operator actions

September 27, 2026. Companion to
[the prerequisite audit](../reports/mobile-phase-08a-prerequisite-audit.md).
Device testing remains gated. The local branch is
`audit/phase-08a-prerequisite-20260927`, based on
`3bec2537f79d8394c0e7aad7b07ae91e24b272b0`; its changes are uncommitted and have
not been pushed or deployed.

## First independent action: native API origins

The live API accepts `https://rorasocial.com` with credentialed CORS but returns
no CORS permission to `capacitor://localhost` or `https://localhost`, on both
GET and OPTIONS. This blocks the actual bundled client before phone testing.
Source already implements the release allowlist in
`backend-logic/mobileArch/webViewOrigins.js`.

The backend operator should inspect the existing `RORA_NATIVE_APP_ORIGINS`
value privately, preserve any independently required approved entries, and
configure both exact origins:

```text
RORA_NATIVE_APP_ORIGINS=https://localhost,capacitor://localhost
```

Use the existing production service's normal operator process. Do not enable
the trial profile, trial endpoints or temporary push-proof protocol. A variable
change may restart/deploy the service; that is also an operator action.

Verify GET and OPTIONS against `/rora/main/auth/providers` for each native
origin. Expect the exact requesting `Access-Control-Allow-Origin` and
`Access-Control-Allow-Credentials: true`; preflight must permit the actual
client headers/method. Verify an unrelated origin remains refused. Record
timestamp and deployed SHA. No login, notification or member-data write is
needed for this check.

`AGENTS.md` is explicit: **“Environment variables and deploys belong to the
operator.”** This action was not performed by the executor.

## Evidence/access needed to close the audit

Provide sanitized receipts or read-only access through the normal operator
account. Do not paste secrets or copy a production dump/full `.env` to the Mac.

| Required receipt | Exact scope |
| --- | --- |
| Deployment revisions | Backend and embed-worker source SHAs, successful deployment IDs/times and actual watch-path configuration. Backend public health currently proves `ce3e4347e3c078fe606cf875b488d72b0bda4699`; the worker's reported `6ac4d5ce848222f841667220d3448a3f33f3d8be` still needs current proof. Include frontend source/build evidence where available. |
| Schema | Read-only catalog comparison for the seven September 23 mobile migrations and September 26 safety-panel functions: columns, constraints, indexes, RLS, grants/function signatures; current mobile preflight; deletion manifest census. Confirm the separate Apple token column/readiness state without applying it. |
| Runtime identity | Read the six new mobile tables through the backend's actual runtime identity; retain only status/count-free success evidence. The prior report's D-066 claim does not substitute for current runtime access. |
| Worker operation | Configured service/cron and last-success receipt for push/DM recovery, daily thirty-day action-receipt cleanup, push retention, staged-media cleanup and account cleanup. Public health proves several essential workers but not all these jobs. Do not launch duplicate workers from the Mac. |
| Push readiness | Enabled/disabled flags and credential-presence booleans, provider environment, app/topic/package bindings, egress and current queue-age/eligibility review. No tokens or key material in receipts. Keep delivery off until controlled recipients and required accounts are ready. |
| Moderation | Active policy version, term count and classifier flags through the real reader; gate mode; provider-presence booleans; STANDARD-only setting; dedicated-system-actor state. No rule contents or credentials need be exported. |
| Authenticated panel | Controlled ordinary-user/mod/admin/root access, harmless held fixtures, queue visibility/reasons, permitted decisions, protected read/byte refusal, assignment/preservation/resolution and recorded audit outcomes. No real external referral as a test. An anonymous 401 is insufficient. |

The existing catalog-only `preflight:mobile` and
`tests/accountDeletionManifest.pgproof.mjs` were inspected, but are not run here
without their database connection. Have an operator use the existing configured
environment; do not run seed/reset, cleanup or purge scripts to obtain these
read-only receipts.

## Engineering proof before deploying the repairs

The local repairs preserve the publication hold, queue Main media correctly,
refuse unanswered classifier verdicts and repair legal source hashes. They
are reviewed as source changes, not a complete moderation closure.

Remaining media-worker work needs a disposable PostgreSQL/PostgREST fixture.
`tests/helpers/disposablePostgres.mjs` currently fails with `spawnSync docker
ENOENT` on this Mac. Supply a suitable isolated builder/fixture or arrange the
local Docker prerequisite; no production dump is needed for the narrow proof.

The proof must cover: held Main and Verse posts; every required attachment
and text check; missing/failed/unsupported providers; clean aggregate release;
changed source after enqueue; duplicate/out-of-order jobs; human remove,
quarantine and approval during a scan; preservation holds; and the actual
private-media byte reader. Preserve the embedding reader's public-content
boundary. Do not simply remove its visibility predicate to make scans run.

After those repairs and checks, review the complete source diff and refresh
affected artifacts/source bindings. The operator then performs any approved
backend/worker deployment and the controlled real journey is repeated. This
document is not an instruction to deploy the current partial repair as a
completed 8A release.

## Owner decisions and separate release prerequisites

- Confirm the intended canonical share host: current `/s` links use
  `rorasocial.com`, while the selected associated host is `app.rorasocial.com`.
  The latter does not resolve, and the former serves HTML at the association
  paths. Operator domain hosting can be prepared before devices; activation
  needs actual Apple Team ID and actual app-signing certificate fingerprints.
- Use the existing root policy UI for any required review/approval. Preserve
  the historical activation entry with `step_up_verified=false`; do not erase
  it, repeat the SQL bypass or automatically reactivate a policy merely to
  manufacture an approval record. Root should review the actual active diff
  and record any further action through typed acknowledgment, reason, TOTP/
  execution intent and the ops ledger.
- Preserve the reported accepted degraded system-actor state: automated
  removal plus audit does not create a case. A dedicated account requires the
  owner's account/role process. Do not borrow the owner's root identity.
- Named child-safety contact, staffing/response coverage, external referral
  procedure, launch regions, privacy/SDK disclosures, iPad distribution,
  encryption declaration, store accounts and signing are real owner/release
  prerequisites. Determine Play testing rules from the actual account.
- Apple sign-in stays unavailable until shared review, the existing token
  migration and storage readiness are satisfied. OAuth-only password-required
  deactivation remains separately assigned to the account-lifecycle owner.

Once required 8A integration and proof are complete, continue to the first
signed physical-iPhone build without another general “begin” confirmation.
