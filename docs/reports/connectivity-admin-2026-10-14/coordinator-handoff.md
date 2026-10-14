# Coordinator handoff — availability recovery and accurate admin errors

Owner confirmed that missing VPS billing caused the outage and that payment is handled. The owner requests accurate error handling, especially admin, then this relay so the coordinator can issue the next briefs. Server source work is complete; production remains unchanged.

## Exact prepared source

- Proposed admin/API source: **`f22b022516dac28d36918450cd48e34be563396c`**, published on `server/feed-batch2` with this handoff as its documentation successor.
- Root tree: `808a92a2dcd2b65db61df926f8de607c8e528bb1`.
- Backend tree: `da9a664c47e72032a0527c313a517186cb59653a`.
- Admin source tree: `792b9f5d65ad4635db27757533970df32ccd810e`.
- Main frontend remains R10 tree `32c858bf4f11fb4092e96a252f2874f365a018aa`; no shared-phone implementation was edited by server.
- Compiled admin entry: `index-7fLC91Rf.js`, SHA256 `784e965d45ed8fff2bb193b7d8c6a57bc84800a64d4a57de55d91b4a543a2511`.

Known account/session/audit database failures now return503 `database_unavailable` with a database-specific message. Completed credential denials retain401; actual attempt-budget exhaustion returns429 with a retry delay. CSRF, transport, unknown failures and unconfirmed sessions remain distinct. Anonymous refusals still do not reveal account existence/status or password-versus-TOTP details. Required audit, rate counters, suspension safeguards, IP restrictions, noninteractive-actor exclusion and all authentication checks remain enforced.

Unavailable session validation preserves the cookie. Initial verification failures and unavailable verification after an accepted login offer **Check session again**, using existing-cookie GETs without another credential POST. Definite invalidity still denies access and clears an invalid cookie. No unverified account view is displayed. The local credential-failure budget no longer counts service/transport/CSRF failures or claims server account suspension.

Verification: **34/34 focused backend checks,12/12 isolated Chromium checks, production portal build PASS**. Server lead reviewed the final delta and verified all13 source/test hashes against those passing runs, exact compiled artifacts, only the two affected legal bindings changed, all306 bindings valid and activation still false. Native/dependency/deployment settings and Main frontend remain unchanged. Negative baseline cases reproduced the old masking/cookie-loss behavior. Evidence: `auth-source-repair.md`, `source-checks/`, `source-integrity.json`, `legal-integrity.json`. Independent exact-source review remains pending; no production fault injection or real credential attempt was performed.

## Reconciled current service/device state

| Surface | Observed result | Limit / next evidence |
|---|---|---|
| Website | Public document/entry200; entry bytes match preserved W `deddcfb937bbd2327cf7d319259a76a187b6f057`. Shared API dependency recovered. | No owner-authenticated website journey claimed. Provider metadata read403; byte identity is the fresh website proof. |
| API/database | Data VPS back online; read-only Postgres/REST and dependency health recovered17:04UTC; public `/rora/main/me` reaches expected anonymous401. | This alone is not authenticated journey proof. No restart, environment change, rollout or SQL mutation. |
| Admin | Public document/JS and CSRF route reachable; bounded metadata finds both privileged accounts active. Source masking/cookie-loss repair prepared above. | Actual owner login/password validity untested. No matching recent audit rows is not proof that no attempt occurred while DB was down. New source is not live. |
| Android | `5960f0ca0f4a7874075e9e7bbe83cc54c39a31f3`: actual R10 APK, account30,10 drafts/0 actions and session fingerprint preserved; authenticated503 `database_unavailable` with working Wi-Fi/TLS/CORS. Chrome reproduced it. | A post-recovery authenticated Android/Feed result is still missing from consumed publications. |
| iPhone | **`2a90dbc2cb525bdbdd2e80355f309b4aac00ac08` verifies actual R10 recovery**: existing session `/me`200, legal status200/acceptedAll, Feed reads200 and48 packet containers at `/main/feed`, no gate. Account28's19 current durable draft/reply rows,0 actions and session fingerprint preserved. | Earlier legal-read timeout is historical; its exact transient cause was not established. This recovery does not certify proposed error UI. |

Both phones remain installed R10 `661e7e18fcdbefe510989743f874a9d2d2e8748c`. Historical10-draft iPhone installation counts have not replaced its fresh19-row preservation evidence. `platform-reconciliation.json` records independent request IDs, times and evidence limits.

Deployed API remains S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4`;106 config bindings matched the verified release. Railway bridge logs and independent operator probes confirmed the same offline data host, while Redis stayed healthy. Owner billing confirmation explains that observed host outage. Legacy avatar-host DNS failure remains separately tracked. No evidence establishes a breach.

## Next briefs / ownership

1. **iMac / designated independent reviewer:** review exact admin/API source `f22b022516dac28d36918450cd48e34be563396c` and affected auth/audit/session/UI delta, carrying the focused evidence above. Avoid another baseline suite. Record any concrete finding before production clearance.
2. **Coordinator/operator:** review the concrete API-only proposal in `rollout-proposal.md`. Existing S3/Batch2 authorization does not cover this executable SHA; no new production authorization has been requested or inferred from the billing fix. Source and proposal are ready for one exact approval after review.
3. **Android/iMac:** continue the separately published shared service-error/modal brief. Android `447efe98a92c2fb4e4ff9666cedc769fdeadff1e` and iMac owner relay `d727680a86ddfdbbb4c5473a10fda417eb460617` supersede the one-line wording scope. Server has consumed both and iMac's focused findings. Existing Main `database_unavailable` contract already supports that client work; it does **not** depend on deploying this admin repair. No competing shared-client edits or invented API endpoint are needed. Android's bounded existing-session recovery observation remains outstanding.
4. **Server integration:** consume complete shared C plus matching iMac/native review at the next meaningful boundary; assemble only cleared sources and give the exact combined handoff under existing installation authority. The current admin source is proposed, not reviewed production or a new installed phone candidate. Preserve safe stops, fresh state, signing, website/Aesthetic, unchanged services, existing legal bindings and automatic-deployment guards.

No owner checklist, credential relay, password reset, app replacement or production restart is requested here. No automatic cross-session execution is implied. The next needed inputs are independent admin review, the eventual complete shared-client/review pair, and exact production authorization if the coordinator elects to deploy the admin repair.
