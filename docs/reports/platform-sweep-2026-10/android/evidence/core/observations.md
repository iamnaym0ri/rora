# Checkpoint4 — owner-only DM flow and dependency disposition

Phase1 evidence only. Task android-audit-continue, execution android-mvsryx6v-ym2f9. Started from fetched 3c9fe67482833ed9bffc06b22552e20b7bfd93ea (#1067). Product and installed s2-ux2r remain unchanged. No build, install, deploy, product fix, account switch or network change. MAIN UI TOUCHED: none.

## Installed A16 evidence

Lock holder `android-managed PLATFORM-SWEEP android-mvsryx6v-ym2f9`, acquired 2026-10-29T00:00:04Z and released 00:11:34Z. Fresh installed APK SHA256 was 46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b, matching the retained s2-ux2r. Fresh preservation found account30, four original drafts, zero pending actions. The current account username is mr.jj; the brief's older hack3r label is not an account switch.

Read-only inspection established existing direct thread2's sole counterparty as account28, unread0 and empty composer before any test text. No other thread opened. This was a direct conversation, not a Main feed post. All native controls were freshly located; no JS event invocation, setter or state mutation was used. Phone actions are in phone-actions.jsonl, labelled by proof type.

| Native action / UTC | Installed observation | Limit |
|---|---|---|
| One Send, 00:02:10Z | Tagged text appeared as message335, pending=false/failed=false; composer empty. Reopened thread retained335 | Sender UI/normal app read, not a production DB query |
| Message actions → Edit, 00:04:18Z; Save edit, 00:05:31Z | Own edited tagged text and edited marker persisted after reopening | Edited string `[sweep-test] Android DM  Edited.audit 20261029.`; no other message edited |
| Unsend for everyone → confirmation, 00:06:50Z |335 absent; tagged text absent; composer empty | No assertion about retention in backups, push previews or the peer's already-delivered notification |
| Reopen thread, 00:07:45Z |335/tagged text still absent; visible message count returned from41 to40; thread preview reverted | No iPhone receipt/badge proof; F-WA7a/b remain open |

The actions menu opens upward into the visible viewport when expanded; the earlier closed-menu measurement is not a menu-position defect. During edit autofocus the input was partly obscured near the header and moving the caret inserted text mid-message. Save/reopen succeeded. This is an observation needing a targeted focus/keyboard reproduction, not a new confirmed finding or a claim that text was lost. A local screenshot contains existing owner conversation/profile content and is intentionally not committed; the bounded action log contains the own test text and control/geometry evidence only.

## Cleanup and preservation

All original four draft rows (account/key/type/value hashes) match the fresh baseline. Pending actions remain0. The localStorage key set is unchanged; only its recovery-journal mirror changed, matching the new journal hash. Rora session and CSRF-cookie hashes are unchanged; only `.pexels.com` cookie `__cf_bm` changed. This is a metadata observation, not a claim about that provider's retention. No credential values were printed. See preservation-before.json, preservation-final.json and preservation-comparison.json. The initial comparison incorrectly expected the journal mirror to remain equal; it was corrected to verify this specific delta rather than masking it.

The journal is **not byte-identical**: one new empty `draft:message:main:2` envelope remains with `{text:'', reply:null, files:[], selection:0, gifHint:false}`. The read-only journal inspection proves it contains no test message, attachment or reply. `MessagesSection.jsx:3210` deliberately writes an empty saved draft after send; `useDurableDraft.js:31` persists that value. The screen does not consume the hook's discard method. No UI discard was available for this empty envelope, and no direct storage deletion was performed. Report this bookkeeping delta; do not call the final state four drafts or exact-journal restoration. Content cleanup is observed; the empty envelope remains disclosed for final ledger reconciliation. This alone does not demonstrate data loss or justify a separate product defect.

Returned to Main Feed, then HOME. Launcher foreground, keyboard hidden, lock released; adb forward list empty. One refused non-visible tap left the helper's9222 forward; it was removed under our own lock. One quoting error was refused before input. Neither is app behavior. TalkBack remains owner-approved deferred/off; font settings were not changed this turn. No calls/video, report, follow, media upload, other-member interaction or changes to existing owner content.

## Frontend dependency finding408

Server audit receipt at490ff2e1be35de2e6a2378bb9e31acd8f14b9576 is copied as server-frontend-audit-receipt.json with provenance here. Server and Android frontend lock blobs are identical:28b880479212fbea36f9420f21c3dacca65ea59c. Actual pin is Axios1.18.0 (not1.19); follow-redirects1.16.0. Receipt reports two high-severity packages and14 advisory IDs. Official GitHub advisory metadata checked2026-10-29 is stored without copying advisory prose.

The application uses the browser build; Axios package browser mappings replace its Node HTTP adapter with null. Defaults prefer XHR; no production src/scripts adapter override, maxRedirects, fetchOptions or alternate axios deep import was found in the bounded search. CapacitorHttp is disabled (`capacitor.config.ts:27`). `src/axios.jsx:170–199` preserves own headers and returns the same config; its only axios.request call236 retries originalConfig. These are source observations, not universal taint analysis or proof of every deployed bundle.

| Advisory IDs | Disposition for this client |
|---|---|
| c29m-xwm3-cm6r, mghh-pgcx-3jjj, 3pq3-5fj3-cg6v, 542g-h47m-68v8, m8m8-qj5v-23w3, 44g4-m2mj-wpvx (all GHSA-) | Node HTTP/data/proxy/HTTP2 paths; no client-browser reachability established |
| q3jh-wrc6-jgq8, 8r9p-f939-6h3c (GHSA-, follow-redirects) | Node redirect handling; not the browser's XHR transport |
| vh66-26gq-q6x8, 4hqw-qxg8-jxx2, r4gj-5m52-g5wh (GHSA-) | Fetch-specific prerequisites; normal browser selection is XHR. No maxRedirects security assumption found |
| GHSA-9fr6-4gfg-395g | Default-instance inherited-method gadget reproduced in isolation; requires an existing prototype-pollution primitive and omitted own method. No such Rora exploit chain demonstrated |
| GHSA-x97p-jq2g-jp4f | Serialization gadget requires prior prototype pollution; no such primitive demonstrated. Keep update obligation, not an unconditional Rora compromise claim |
| GHSA-j8rh-479h-cp32 | Requires prior pollution and a replacement interceptor config lacking own headers; reviewed interceptor preserves own headers |

`node evidence/core/dependency-boundary.mjs` (from report directory) passes4 checks: browser XHR selection; Node HTTP unavailable; mocked inherited-method reproduction; explicit GET control. Zero network requests. It tests the installed dependency browser distribution with a stub XHR and restores Object.prototype in finally. No production scanner or exploit was run. [Axios method advisory](https://github.com/advisories/GHSA-9fr6-4gfg-395g), [Node-only data parser advisory](https://github.com/advisories/GHSA-c29m-xwm3-cm6r), [form serializer advisory](https://github.com/advisories/GHSA-x97p-jq2g-jp4f).

Proposed PS-SEC-WEB-408=P2/open: vulnerable dependency maintenance with bounded reachability, not demonstrated P0/P1 exposure. After owner triage, update Axios and resolve follow-redirects to patched compatible versions, then exercise browser/native CSRF, multipart, timeouts and reliable-action recovery. Receipt recommends Axios1.21.0; the14 listed advisories first patch Axios1.20.0 or follow-redirects1.16.1. Recheck the then-current advisory set at implementation. R-035's historical zero-advisory frontend subclaim is superseded; its other historical positive scopes are not globally revoked.

## Play and remaining work

Signing input presence rechecked00:13:09Z: all four names absent at User and Process scope. Release AAB/fingerprint remain UNKNOWN(owner supplies); no build attempt. Existing coordinator request stands; do not send credentials to the board.

play-readiness.md incorporates the reviewable urgent-L1 source9f0b33fa as a future disclosure delta, not live behavior. It corrects the distinction between an optional upload and mandatory scanning, and keeps IP/user-agent form classification dependent on actual use. Server must reconcile the draft in its territory; no legal binding or published copy changed here.

Remaining Phase1: other A16/social/media/report/block/core flows; remaining accessibility samples with TalkBack deferred; authenticated web; CP partial proof and legacy closure; emulator offline/tablet/16KB runtime; signing and Console facts; final cleanup/crosschecks. Native sender DM progress does not close those rows. Skills: rora-android-phone; security-best-practices review method carried. No new Playwright session this turn.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/core/observations.md
