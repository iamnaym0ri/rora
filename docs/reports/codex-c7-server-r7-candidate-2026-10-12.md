# C7 R7 ready — consolidated return repair

R7 is ready for the already-authorized exact-source device transitions. The matching iMac source PASS is verified, the existing validation and website artifact are bound to the final combined source, and the stale review hold is cleared. No completed test/build/review was repeated. Main and production remain held.

## Exact build handoff

| Identity | Value |
| --- | --- |
| Candidate status | `C7_RELEASE_CANDIDATE_READY` |
| Revision | **7** |
| Complete combined R — build this | `6da463d5717148160dd05c243ae3f38c6b3d2b39` |
| Reviewed client C | `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6` |
| Combined root | `6635b2ac74d3d2a2d664ed89f81b622df2837cba` |
| Combined frontend | `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f` |
| Client root | `53d82dbdab881c34befe40768fec6ed09c198a58` |
| Client frontend | `50eea0d0ec79f5fe6dbba73ec81bd17aa904536f` |
| Matching iMac review | `19f75428cf5d81e684578ccd71f76073fb85bbeb` |
| Preparation carried | `ca348eb8250b172b13081e95576754d5b3e94e60` |
| Publication branch | `server/c7-main-media-closure` |

Fetch current `server-candidate.json`, `server-candidate-control.json` and `coordinator-device-handoff.json` under `docs/mobile/product-readiness/c7-2026-10-08/`. Build the complete exact R above. C alone and the later documentation tip are not build substitutes. Historical receipts/control inside R do not override the current published handoff.

R7 explicitly supersedes R6 `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` as candidate. It does not relabel either current installation or production. The preceding current records are archived under `history/*-before-r7-publication.json`; all previous platform receipts remain intact.

## Source, review and validation binding

R has parents `ca348eb8250b172b13081e95576754d5b3e94e60` and exact client C. C descends from accepted iPhone repair `15059d79291afc6a5e003e063382d9356162c30a`, then combined R6. Ancestry retains F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, and existing combined history.

The complete frontend equals C exactly, including the already-present `savedSubmissionsLive.test.mjs` correction, blob `f146897039067e6922b3f70bd3dd3a6c90968a70`. It was neither duplicated nor dropped. The root difference from C is retained server documentation only. Runtime changes from R6 are confined to `MessagesSection.jsx` and `conversationMemory.js`, with two affected contract files. From installed iPhone15059, the material runtime delta is the shared request-ownership guard in `MessagesSection.jsx`, plus its new test.

Backend, worker, shared/legal, admin, deployment guards and both native trees remain identical to R6. Signing, identifiers, entitlements, APNs environment, origins, portrait/fullscreen/Back/anchor/native-renderer corrections and Fable isolation remain unchanged. No migration, configuration expansion or backend release is involved.

iMac Update041 independently passes Android's added `C7-LOOKINTO-RETURN-STALE-REFRESH` guard. Its receipt pins exact C/frontend/root and reports 40 contracts, six additional summary/cleanup checks and six desktop WebKit successor cases. The old-source newer403/older200 race is independently reproduced. The review covers request ordering, session generation, full Verse-instance identity, cleanup/StrictMode epochs, independent summary ownership, polling ownership and mutation gates while preserving immediate cached return.

Android's independent review of iMac's original repair remains distinct from iMac's independent guard review and each author's checks. The original latency owner acceptance stays closed within its tested scope. New guard physical alignment is pending; no source test is treated as physical certification.

| Evidence | Disposition |
| --- | --- |
| Server preparation contracts | 40 PASS,0 FAIL; carried exact source |
| Focused lint | PASS; carried |
| Legal bindings | 306 matched,0 mismatches; activation remains false |
| Serial website/mobile builds and exposure guards | PASS; carried, with existing chunk-size warnings |
| Complete preparation checkout | 13,059 tracked files verified, no omissions; repository-prescribed CRLF normalization retained |
| Android source review/guard fixtures | Original repair independently reviewed; guard authored negative/positive evidence carried |
| iMac final review | Matching PASS; 40 contracts,6 summary/cleanup,6 WebKit cases; old-source negative retained |
| Final source versus tested preparation | Documentation-only difference; whole frontend/native/configuration equality |
| Website artifact | All170 retained file hashes matched manifest |
| New tests/builds during publication | **None**; review consumption, identity/equivalence and artifact checks only |

The original preparation root was `cd28b60dfd1c969f797eb6f950ecee1fc8afee51`. Final root differs only through documentation, so completed runtime validation carries without a rerun. The source/evidence binding receipt records this explicitly.

Review limitations remain: desktop WebKit is not physical WKWebView proof; controlled session callbacks are not full live account-switch UX. iMac's initial truncated source comparison, polling-negative harness cancellation and summary-harness errors were discarded/corrected before its reported passes; no source overlay was applied. Preserve the fullscreen pre-entry model limitation, sampled transient restoration and scoped owner acceptance from completed R6 evidence. No repeated portrait/fullscreen owner journey is required for this unchanged scope.

## Website artifact and release boundary

The prepared website artifact is now bound to exact R7. Its receipt is `docs/mobile/product-readiness/c7-2026-10-08/server-website-artifact.json`; the full manifest is `docs/reports/codex-c7-server-r7-preparation-2026-10-12-evidence/dist-manifest.json`.

| Artifact | Identity |
| --- | --- |
| Retained directory | `/home/iamnaym0ri/projects/rora-c7-r7/rora-frontend/dist` |
| Files / total bytes | 170 /132,111,615 |
| Entry | `/assets/index-EgzP8sAw.js` |
| Entry SHA-256 | `7f8860fa3c22665fbf7d86831cc576337f73b104788ff553b06bf6aee8c993e6` |
| Manifest SHA-256 | `1e10b6cc1e3f851ffe53053a89a0345e3882560a3963b532ca4f7ee5c168ef51` |

The bundle was built with the recorded public production origins and no private environment or credentials. Binding establishes exact content equivalence to R7; it does not claim a new build ran after the source commit. The separate mobile validation manifest is not an Android or iOS installed-artifact receipt.

Future production scope remains **main website only**. API deployment `68126557-d466-4e12-8f82-690704dead69`, dispatcher `4298cb76-8597-4866-b04a-c53ff9ffded6`, and worker `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` retain their actual deployments; unchanged runtime trees need no deployment for labels. Website rollback remains R1 `b4642c052118e47f296f9373b494e0deb673d1ae`, deployment `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, from the previously verified record. No provider diagnosis or fresh production read was repeated.

The coordinator still needs platform alignment/results and an explicit website release cue/window, followed by the planned final currency/guard/rollback checks. Website/main deployment authority has not been granted. Automatic deployments remain disabled. No landing, waitlist, admin or unrelated release is included.

## Device transition now authorized

Actual installed state remains Android **pr-17/R6**, account30, and iPhone **15059 repair**, account28. Both have three legitimate drafts in their supplied state records. New R7 installation and physical results are pending independently; completion of one platform never implies completion of the other.

Both device leads may build complete exact R7 under existing authority. Host builds may run in parallel; coordinate owner/device actions so they do not overlap. Each replacement requires a fresh reliable account, durable pending-action, draft and instrumentation boundary. Historical, failed or suspended inspection is not proof of zero pending actions.

Install in place, preserving signing, identifiers, accounts, sessions and all legitimate drafts, including reconciled intervening UI-created state. No uninstall or data clearing. Verify each platform's own signed artifact, packaged/installed assets and actual loaded entry against its own build; do not require Android/iOS hashes to match. Preserve native-byte-verification and development/distribution signing limits.

Each platform publishes a fresh exact-R7 installation/preflight receipt and, after its own preflight PASS, one brief relevant Look Into → Verse → return result. Keep race/denial tests isolated. A concrete mismatch blocks the affected platform's further physical work. No historical micro-action checklist or replay of unaffected accepted journeys is requested.

The source-review hold is cleared in current control. Fresh installation/preflight and brief return acceptance remain separate gates. Source readiness is not overall beta acceptance.

## Preserved boundaries and evidence

The central findings ledger marks the shared stale-refresh defect corrected for source review in R7, with platform alignment pending. The naming-policy difference remains a separate UX finding; the identity mapping is closed and unchanged. Missing renderer/overflow, broader accessibility and assigned server A4/A8/A9/account/session/live scopes retain their existing ownership and limits.

No sends, calls, Edit Save, live inbox/shared-fixture mutations, recovery faults, phone actions by the server or collectors occurred. The recovery/arrival plan remains inactive. Photo312/event1917, Video323/event1928 and closed correlations are preserved; never replay `0947aa67` or `20dcb1ce`.

Evidence: `docs/reports/codex-c7-server-r7-candidate-2026-10-12-evidence/`, including exact iMac snapshots, final source/evidence binding, validation disposition and website artifact binding. Preparation evidence remains unchanged at its original paths.
