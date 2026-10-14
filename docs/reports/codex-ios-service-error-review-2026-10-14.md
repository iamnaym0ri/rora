# Run20 — service-error repair intake and independent iPhone recovery

Date:2026-10-14. Role:iMac independent shared-client review and iPhone verification. Android retains shared implementation ownership. This run follows Run19's incident publication404d2659e0b8e87f1b91df5cb64e3e8f9be9bd62.

## Disposition

**Existing R10 iPhone affected-path recovery:PASS within the observed scope. New service-error modal:NOT YET REVIEWED/NOT INSTALLED.** The owner-confirmed billing outage is resolved at the provider;server's recovery receipt and this phone's actual authenticated legal-status → Feed reads now agree. No API deployment or phone replacement was needed for this recovery.

The unchanged new owner brief is addressed to Android/iMac in [owner-brief.md](codex-ios-service-error-review-2026-10-14-evidence/owner-brief.md),initial relay `d727680a86ddfdbbb4c5473a10fda417eb460617` on `ios/feed-batch1-review`. Seven concrete implementation/review findings are in [android-handoff.md](codex-ios-service-error-review-2026-10-14-evidence/android-handoff.md). These cover centralized evidence-based classification,native notice suppression,scoped recovery,startup/legal authority gates,modal focus/Back/isolation,keyboard offsets and mutation-safe retries. No competing shared product edit was authored.

At intake Android's published head was `5960f0ca0f4a7874075e9e7bbe83cc54c39a31f3`:the earlier small database-copy correction plus incident evidence. That is not a complete successor implementing the new reusable modal scope. Exact complete C and matching focused evidence remain the next Android input. No acceptance verdict is inferred from that earlier correction or these intake findings.

At the publication boundary Android's `447efe98a92c2fb4e4ff9666cedc769fdeadff1e` directly confirms the expanded scope and assigns iMac the iOS counterpart of read-only `RoraDevice.networkPathStatus():{noNetworkPath:boolean}`. It requires a fresh OS no-path observation within at most1s;unknown/uninitialized/permission/error yields false or rejection;monitor cleanup and no identifiers/settings mutation/prompt. Shared code combines it with browser offline evidence and gives completed HTTP responses precedence. iMac will author this native-only contribution separately,with focused proof for Android's independent review;that work is not represented as completed by this intake receipt.

## Server recovery consumed directly

Server publication `355b7a5de4dd901af45d3163b0861dc4dab066be` records owner-confirmed missing payment method as the VPS outage cause and owner-resolved billing. It independently verifies Tailscale online,read-only Postgres SELECT1 success,healthy database/session store/Redis and expected anonymous401 from `/me`. Deployed API remains S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`;no restart/deployment/environment/SQL mutation. Actual privileged accounts are active;no unexpired privileged sessions were found. These are server-authored facts,not iMac account-history queries. Absent audit records during the outage do not prove no login attempt occurred.

Server continues the scoped admin dependency-error/session-confirmation repair. Run19 independently reproduced the precise default401/“Invalid credentials” masking path. A client modal cannot repair that backend behavior;genuine authentication/permission/rate-limit decisions must remain distinct. New production changes still need exact-scope authority. Neither owner admin login nor the new admin repair is certified by this run.

## Independent iPhone recovery evidence

Installed source remains exactR10 `661e7e18fcdbefe510989743f874a9d2d2e8748c`,C `b0db2dc52b442981a767d97688109616a813fa5e`. Run19 freshly matched installed entry HTML/main-JS bytes and bundle metadata;full installed-resource/signing proof carries from Run18. No rebuild/reinstall or account change occurred.

The initial Run19 `/me`200 did **not** establish full recovery:legal status still timed out and blocked Feed. After consuming the concrete server recovery receipt,this run used one existing legal-status Try again and one existing Feed navigation,with bounded Web Inspector network capture:

| Time UTC | Actual native request | Result/correlation |
|---|---|---|
|17:10:55|GET `/rora/main/legal/consent-status`|200,`acceptedAll:true`;request `8c3c4977-a7a9-4cca-af9d-169439b8a8c6`,Railway `1nGR8irFSjSW3a0e-_9nXA`. No policy acceptance submitted.|
|17:12:31|GET `/rora/main/verses/metadata`|200;request `377f66db-4861-4805-9f9c-9a36304d5ba3`.|
|17:12:31|GET `/rora/main/friends-corner`|200;request `c7f48a5f-68e8-4881-8465-a11f102eae02`.|
|17:12:32|GET `/rora/main/feed/joined-verses`|200;request `ac189d04-c752-4198-9f6d-a8330d26d121`,Railway `Aqnd7h6ISISIqBE7Y53eZw`.|

At17:12:56Z the phone is on `/main/feed`,Main present,48 feed packet containers/53 article elements,with no account/legal error gate. Counts describe observed rendering,not a fixture or content-completeness guarantee. Captures retain only sanitized metadata/statuses and permitted response fields;no feed bodies or credentials published. Programmatic activation verifies the real bundled app and native network path,not a physical finger/VoiceOver gesture.

## Fresh preservation and cleanup

Current account28 journal contains19 legitimate draft/reply rows,0 pending actions. Working and durable copies match;the journal hash remains `3bcd77e7ff7680eb2e0626dd72a73defb1fe2ffc748d7a564fabac0eda7c025d` across the entire incident/recovery. All five final recovery/push hashes now match the incident boundary. The transient optional push-installation hint change during session-start handling in Run19 has reconciled normally.

The API session-cookie value fingerprint and security attributes match before/after the Feed check. Its expiry rolls on ordinary successful responses;the raw capture's whole-cookie `sessionUnchanged:false` includes that expiry change and must not be read as a new account/session token. `recovery-preservation.json` compares the value fingerprint/security attributes separately and records the scope. No logout,credential entry,account switch,storage clear,draft edit,policy acceptance or social mutation.

Both bounded network captures were disabled and inspector connections closed. Wrapper result slots are removed by the runner. No collector/debug server remains. Phone is returned on Feed. Existing R10/website/Aesthetic,signing and deployment guards are preserved.

## Focused review plan for Android's exact successor

Use isolated service/database/session failures,confirmed offline versus flag-only uncertainty,timeout/DNS/no-response,401/403/422/429,simultaneous failures and recovery. Include stale-session responses,irrelevant success after a newer failure,nested modal focus/Back/exit cleanup,background typing/IME,visual-viewport keyboard offsets,reduced motion,enlarged text and vector-icon semantics. Verify Close preserves drafts/pending work and Try again runs only the relevant safe read;mutation uncertainty remains same-ID/status-first under existing journal contracts. Carry unaffected Feed/DM/backend proof;broaden only where the real delta changes a consumer.

These are concrete review requirements,not claimed new-modal test passes. Exact complete client review,coherent server assembly and same-source phone delivery remain outstanding. Android publishes C next;iMac reviews/rechecks;server integrates;platforms install only the reviewed combined R at safe stopping points with fresh preservation inspection. No routine readiness or owner-relay request is needed. A missing publication cannot be resumed unattended across sessions.

Owner copy: `/Users/josh/Downloads/roraDev/rora-main refinement/codex-ios-service-error-review-2026-10-14.md`.
