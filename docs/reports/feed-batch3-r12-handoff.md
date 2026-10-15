# Feed Batch 3 — operative R12 platform handoff

**Delivery update:** Android R12 receipt `69b976adf2b606b79376ca0a9f12d830b65f8ff0` is independently reconciled: installation/preservation/preflight PASS, both Aesthetic avatars render. No further Android replacement. iPhone R12 receipt remains pending; see [delivery reconciliation](feed-batch3-delivery.md). The execution sequence below remains operative for iMac and is historical for completed Android delivery.

**Android and iMac: proceed with exact R12 builds and the bounded pre-install reads below, then in-place delivery at fresh safe stopping points under existing authority.** The owner authorized the exact SQL/API proposal. Server execution and catalog/runtime/media verification passed; the deployed API dependency is present. Authenticated application reads still require each phone's preserved session before its installation. At original handoff both phones were R11; current independent state is recorded in the delivery update above. No owner retry or delivery-complete claim yet.

| Identity | Exact source |
| --- | --- |
| Combined R / revision | `8de78a8b100e91055ed02401c9864bdb53af21c2` / 12 |
| Complete C | `5d8e78da4ccc2918678b1d188a42be6913d9bd04` |
| Root | `617da20b62e52fe179324703d13dc4a852dd1aad` |
| Frontend | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f` |
| Backend / deployed S | `42a5b36b0708e8428afd36fa468943a7db7401fe` / `79b56524cfd64e52d574a683a9f42fef4a7175e9` |
| Shared | `7e3ea32d9faaa120085a27c25d8c028efedbff0e` |
| Legal manifest blob | `4ee4794e795d1e3faf2fd4c29d11a68191247590` |
| Client PASS | `874a4f6ad24ebd4ed8c87194de2582aa7b65ac19` |
| Backend/SQL PASS | `eff70e901a3863460812113879075031f71336cd` |
| API deployment | `4d2327da-13f7-48a8-9759-23fa5f62a704` |

Publication branch: `server/feed-batch3`. Build the immutable R above, not a later documentation tip. All 306 legal bindings verify, including both client and all three server contributions; activation remains false. Native/signing/dependency/deployment guards, separate admin and website/Aesthetic are preserved. C's older backend was excluded. [Assembly evidence](feed-batch3-release-evidence/assembly.json) carries the matching source/fixture reviews; unaffected suites were not repeated.

## Successful server dependency receipt

[Rollout receipt](feed-batch3-release-evidence/rollout-receipt.json) links authorization, fresh prerequisites, SQL application, deployment and live verification. Exact SQL SHA-256 `164798eb6e3978567b017dcccf2d92f2e3c5162433e9a7bd85360d229fbff1c0` committed: service-role-only `feed_share_recipients_v1`, `guard_feed_share_friend_v1` and the narrow `guard_feed_share_friend` insert trigger. Exact function bodies, modes/search paths/grants and trigger wiring pass. Existing protected triggers, table ACL/RLS, runtime settings and all data are preserved. Bounded reads through the actual PostgREST service-role identity passed for accounts28/30, including a continuation without duplicate IDs; these are not authenticated app-session proof.

Only Railway API `rora`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, environment `85b92c97-449a-42ec-9919-0be2d81e43b8`, deployed S above. Actual provider source and `/health` match; final verification at `2026-10-15T01:22:52.769Z` shows only the new API deployment active, unchanged configuration/unrelated services and zero automatic API triggers. Prior S3 deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4` was freshly verified restorable before rollout. Rollback was not needed; its existing authority retains additive objects and all data.

Both existing persona1/12 assets returned HTTP200 JPEG bytes through the deployed `/media/v1/o/:signedReference` gateway and fully decoded (736×736 and514×483); original records are unchanged. No replacement asset is required. This verifies actual bytes, not an authenticated comments response or physical rendering. Anonymous `/media/owned`403 is a different route. No new session, credential replay, live social test write, row rewrite, environment edit, website/admin or unrelated release occurred.

## Direct platform sequence

1. Build exact R12 with existing platform signing. Before installation, use the preserved current R11 session for bounded authenticated Feed/comment/native reads and `GET /rora/main/feed/share/recipients` with a small limit, plus one continuation when available. Confirm persona fields and request the returned canonical avatar media URL; record sanitized status/type/dimensions. Use only joined/eligible native resources; missing Reader/Showcase fixtures remain explicit. No credential export, new sessions or mutations. If an unexpected backend/authentication error appears, stop installation and send server path/status/time/correlation evidence; server retains the approved prior-API restoration authority.
2. At a fresh safe stopping point, inspect actual account/session/signing, every legitimate draft/reply and pending operation including `mutation`. Preserve intervening owner activity; historical counts are not replacement-boundary evidence. Never replace during active use.
3. Install the exact R12 artifact in place, with no uninstall/storage clear/logout/forced account switch. Verify installed source/assets, account/session and all legitimate draft/pending preservation.
4. Check normal authenticated recovery/native connectivity and the affected Search-versus-Inbox bottom geometry/grip, loading/empty comments, edit visibility/metadata/actions, reply excerpt/collapse continuity, native avatar/typography, opaque Share header and friend picker. Use existing read-only data and carried isolated mutation/access-loss/retry fixtures; do not send live messages/comments/shares. Record initial caret and keyboard behavior only if actually observed; no arbitrary lifecycle workaround is certified.
5. Remove temporary instrumentation, return each phone and publish independent artifact/install/preflight/preservation/limitations receipts. Server reconciles both; Android updates its single requirement ledger. No routine owner relay or readiness approval is needed.

Android publication `4e902b2991a72aa38d929edbc3875577a0b2e724` is consumed; it requests no further client correction. Its waiting-for-server state is superseded by this handoff. iMac's matching PASS and carried backend clearance are consumed. The machine controls under `docs/mobile/product-readiness/c7-2026-10-08/` in this publication are operative; older controls inside immutable R are historical.

## Evidence limits and ownership

Initial native caret paint remains unverified. Current-viewer production avatar rendering, real keyboard/touch/accessibility behavior and eligible live share destinations still need bounded platform observations. New mutation/send/retry/access-loss proof is isolated; absence of a live fixture is not a pass. Per-parent reply continuation, loaded-reply limitations, best-effort post-commit hooks and native Verse notification/Overview integration remain separately tracked. Verse activity is not rerouted into Main inbox. Preserve website/Aesthetic, Photo312/event1917, Video323/event1928 and closed recovery proof; never replay0947aa67 or20dcb1ce.

[Delivery record](feed-batch3-release-evidence/delivery.json): Android installed observations are reconciled; iPhone installed observation and both owner-acceptance states remain pending. The next platform agent is iMac, followed by server pair reconciliation; repository publication does not claim an idle external session has automatically resumed.
