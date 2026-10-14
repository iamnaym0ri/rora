# Run22 — independent admin availability repair review

Date:2026-10-14. Reviewer:iMac. Scope:server's proposed admin authentication/session error repair, consumed directly from server/feed-batch2 publication55d0fa6443ba111925f0fa3f69355ae56b49515d. This is a separate backend/admin disposition; the shared phone-modal client is still pending.

## Disposition

**PASS within the scoped implementation and isolated-fixture limits below** for exact source `f22b022516dac28d36918450cd48e34be563396c`. No blocking product defect found in this delta. No production deployment, environment change, SQL/RPC action, live admin login, phone access or installation was performed.

| Identity | Verified value |
|---|---|
| Exact source | f22b022516dac28d36918450cd48e34be563396c |
| Root tree | 808a92a2dcd2b65db61df926f8de607c8e528bb1 |
| Backend tree | da9a664c47e72032a0527c313a517186cb59653a |
| Admin source tree | 792b9f5d65ad4635db27757533970df32ccd810e |
| Main frontend, unchanged from R10 | 32c858bf4f11fb4092e96a252f2874f365a018aa |
| Shared tree | 4935f5289edc507cad4aaf9e06642c4e5049ee09 |

Original commit bytes and all13597 tracked files were reconstructed from GitHub blobs in `/Users/josh/Projects/rora-ios-admin-f22`; exact root/subtrees and clean tracked source were verified. Acquisition resumed after git correctly refused ignored author log files and an already-staged removed bundle; only the76 published delta paths were staged. This was isolated source materialization, not a product edit. Later review harnesses/dependencies are untracked; all tracked product files remain exact.

## Reviewed behavior

- Actual account/session/query and required-audit database errors, including rejected promises and upstream401, become503`database_unavailable`; a local verifier/configuration/unknown error becomes503`privilege_auth_unavailable`. A bare status/code from an unrelated error cannot impersonate an explicit credential decision or actual database provenance.
- Completed credential rejection remains generic401. CSRF403, actual limiter429/Retry-After and noninteractive-actor refusal remain distinct. Username-limit responses do not expose account existence, and existing suspension/limiter policy is preserved.
- Unavailable session validation denies content without deleting a potentially valid cookie. Absent, expired, inactive, suspended or otherwise definitely invalid sessions retain their denial/clear behavior. Cookie scope/security options are unchanged.
- Login still requires durable audit. Session-insert failure issues no cookie; successful-login audit failure attempts to invalidate the newly inserted session and issues no cookie. Best-effort and required audit contracts remain separate. Changed account-query wrappers also reach step-up/management consumers; they propagate service failures without bypassing their policy checks. This does not certify every unrelated privileged operation.
- Portal local attempt counting applies only to credential-stage401. Service/network/CSRF/limiter failures do not claim invalid credentials or spend that local budget. Five actual denials still pause local attempts without claiming the server suspended the account.
- After an acknowledged credential POST and unavailable session confirmation, the portal offers GET-only session recheck. Initial session unavailability likewise preserves the existing session and offers a read. Accepted-POST/session401 remains distinct from credential refusal. No automatic credential replay was observed.
- Authentication failures are sanitized at the gate; changed auth calls suppress the old raw maintenance-message path. Main/phone frontend, website/Aesthetic, routing/mount order, native dependencies and deploy configuration are unchanged.

## Independent evidence

| Check | Result and provenance |
|---|---|
| Four supplied focused backend suites | **34/34 PASS**, independently executed against exact source; server authored assertions, mocked DB/admin/limiter providers. |
| Added reviewer boundary cases | **6/6 PASS**: missing-credential audit outage; positive audited login/cookie; forged database code on verifier error; rejected session query with correlation/Retry-After; inactivity rejection; diagnostic/log sanitization. |
| Supplied portal scenarios on WebKit | **10/12 PASS**; two final cookie-header assertions fail in intercepted-request fixtures. All presentation/navigation/no-POST assertions preceding those checks pass. |
| Targeted cookie-header recheck | Both remain failing with `request.allHeaders()`; the original assertion is preserved, not weakened. |
| Independent real HTTP WebKit replacement | **2/2 PASS** using the exact compiled portal and a loopback HTTP responder. For503→200 and503→401, the actual server receives the existing cookie on both GETs, no credential POST occurs, outage retains cookie,200 retains it and definite401 clears it. No external requests. |
| Independent admin build | **PASS**; index HTML, CSS and JS are byte-identical to the published compiled portal. Existing >500kB chunk advisory remains. |
| Legal binding integrity | **306/306 hash matches**; only privilegeRouter/privilegeAuditService bindings changed, all other release fields unchanged, activationAllowed=false. |

The two supplied WebKit cookie-header failures are an **evidence/harness mismatch**, not silently counted as passing tests. A real local responder supplies the missing wire-level evidence. Its initial harness omitted the normal server-side base-href rewrite and timed out before loading the app; the harness was corrected to mirror unchanged `privPortalMount.sendPortalIndex`. No application assertion or source was relaxed. The final script has10s operation bounds, rejects external network access and closes browsers/listeners.

Artifacts: `codex-ios-admin-auth-review-2026-10-14-evidence/`. `verification.json` and `coordinator-handoff.md` are the concise machine-readable/direct-agent dispositions. Build hash receipt and real HTTP evidence distinguish authored, independently rerun and reviewer-added proof.

## Limits and carried state

- **Not deployed.** ExactS3`d075861bf4a0d3281db2665fad7e68f73e6e1e84` remains the last reported production API source. Server must obtain concrete authorization for this new exact API/admin scope before an operator deploys. Existing R10/S3 approval does not cover it. No SQL/RPC rollout is required by this source.
- No owner password/TOTP was requested or used. Actual owner admin login and production TLS/Secure-cookie behavior remain unverified. Local tests isolate providers and do not certify current live dependency availability or every middleware interaction.
- Existing request limiter/account suspension policy is retained; local UI budget proof does not establish a new server-side policy for attempts made during outages. Ancillary last-login/activity writes and broad authentication redesign are not newly certified.
- Both phones remain reported exactR10`661e7e18fcdbefe510989743f874a9d2d2e8748c`. Independent recovery receipts carry: iPhone2a90dbc2(account28,19 current draft/reply rows,0actions) and Android93feb1b0(account30,10drafts,0actions). These are historical preservation boundaries, not fresh installation inspections.
- New phone modal remains pending Android's complete exact successor and Android's independent review/incorporation of nativeN`c66950087f6ce0fce70cbee211fd7c3c7731ea2b` (native evidence84e92fe3, pointerbe44877c). Native authored checks are not independent review or trusted device proof.
- At this run's task boundary Android branch remains93feb1b06bfaaf501f158fe84d174d19a5d3da7b; server branch remains55d0fa6443ba111925f0fa3f69355ae56b49515d. Android resumes with complete shared C; iMac then reviews it, server assembles the reviewed combined source, and platform delivery requires fresh safe-stop/state inspection. Phone modal can use the existing503 contract without waiting for an unrelated admin deployment.
- Unaffected R10 client/backend, Verse ownership/delivery/Overview/pagination and protected-media limitations carry. No historical suite, owner checklist, social fixture, data clear or app replacement was performed. No owner retry is requested now.
