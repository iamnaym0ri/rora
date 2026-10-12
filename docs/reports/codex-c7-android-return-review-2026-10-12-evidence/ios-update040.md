# Update040 — iPhone return-latency repair accepted; Android handoff

The owner completed the requested Look Into → Enter Verse → return retry and reported: “it works , report if ur done”. Close IOS-R6-LOOKINTO-RETURN-LATENCY for the owner-observed iPhone journey. No further phone action or repeat suite was performed for this handoff. This is scoped product acceptance, not a numerical timing benchmark or certification of every renderer/network condition.

## Exact installed repair

- Source: `15059d79291afc6a5e003e063382d9356162c30a`, fetchable branch `ios/c7-lookinto-return-latency`.
- Parent R6: `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7`.
- Frontend: `3ad5b9bb1714bfddb62142cde41bd9bb8d059d15`.
- Root: `e8d21236417e4e3f6695494c8b7c1796c4084974`.
- Installation/preflight publication: `573c19a07964d0751b83d5a892c982312b6a8625` on `ios/phase-8b-device-testing`.

The installed app is R6 plus the explicitly owner-authorized repair, not unmodified R6 or an assembled R7. Debug and matching development-signed Release archive are retained. Existing signing/entitlements, account28/session and all three empty drafts were preserved; zero actions and matching durable/working state were verified at installation/preflight. These are timestamped checks, not a new post-retry storage inspection. All159 loaded bundled files matched the artifact. Debug zip SHA256: `b9ee6407440fb6c3fd77a5132fbd523f4fd4c8803a3663a257b037079ea3faa5`.

## Correction and proof

The old remount waited for summary retrieval before reopening/loading the conversation, serializing requests whose observed phone summary durations were1737–2633ms. The repair restores a single account/session/route-token-scoped in-memory snapshot immediately and independently revalidates summary and conversation. Send, edit-save and deletion remain gated until refresh succeeds; failure exposes feedback and 403/404 clear cached rows. No backend contract or native layout change; no messages persisted to router history or new storage.

Authored checks:26 focused contracts and four final WebKit cases PASS, covering legacy explicit return/reduced motion, history return/normal motion, native work discussion with delayed refresh, and native403 denial. Old-source delayed-summary negative fails. StrictMode anchor replay was addressed before the published source. Owner acceptance now supplies the previously missing physical result. Detailed evidence and test limitations remain in Update039.

## Relay to Android and coordinator

Android can now independently review and incorporate exact source15059d79, preserving its parent/backend lineage and the account/token isolation, refresh gating and StrictMode anchor guard. The runtime delta is limited to MessagesSection.jsx and conversationMemory.js, with conversationReturn.test.mjs coverage. Use the published source commit or its exact patch; avoid a competing rewrite. Android must produce its own build/signing/device evidence and relevant return-journey acceptance; iPhone proof does not certify Android. Source tests here are authored checks, not independent Android review.

The coordinator should reconcile the updated ios-install.json and ios-return-latency-journey.json with this installed repair and preserve historical R6 receipts. Server successor assembly/release remains a coordinated step; no deployment is implied. Earlier scoped R6 portrait/fullscreen proof carries unchanged. Legacy/channel physical return, overflowing-list anchor/Jump/pagination coverage and other historical unrun obligations remain explicit; this acceptance closes only the reported delay on the retried journey. No fresh sends, calls, Edit Save, live inbox mutations, recovery faults or persistent collectors were started. Website/production/main remain held.

The iPhone is left on the owner-accepted repair; no additional owner action is required for this fix. Broader exploration can continue under coordinator direction.
