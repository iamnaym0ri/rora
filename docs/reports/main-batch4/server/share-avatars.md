# MAIN-B4 — permitted Share recipient avatars

2026-10-16. `server-continue-after-source`, execution `server-mvarnmfp-7jxeg`. Input publication #82 / `3c16fc05-4761-406d-8ca0-c8e0f7fcab04`, exact source `e321625bf7ec415829898bb4fd8d0d19c03be805`, was fetched from origin and all five supplied artifact hashes matched. The managed branch started clean at review checkpoint `241b220287c042d7364dfa26a297056ef4bde6fe`; both that review and the prior backend lineage are preserved.

**B4-S07 is implemented and locally verified; independent review, deployment and phone acceptance remain pending.** Runtime implementation: [`b13eca5e6b34d4bd27e3a253210c2fd67b9c47f3`](https://github.com/iamnaym0ri/rora/commit/b13eca5e6b34d4bd27e3a253210c2fd67b9c47f3). Backend tree: `163db0235fe21e42252b81be4becff2e84f13ab5`. The relay publication binds the pushed documentation child carrying this report. This is a partial backend candidate, not `server-complete` or a phone build source.

## Failure and correction

The exact iOS baseline source `71fab4996b7b72099f44236a1b3a41dec483ed09` reported five eligible friends with null pictures and no mounted image nodes. [Independent review](reviews/ios-71fab499.md) confirmed the service hardcoded `profilePicture:null`. This was a server projection failure even when a permitted Main picture existed; it did not establish that every friend had configured one.

The only changed runtime file is [`feedShareRecipientsService.js`](../../../../backend-logic/roraArch/services/feedShareRecipientsService.js). After the existing eligibility RPC supplies the page, the handler reads that page's Main profile rows and effective visibility in two bounded batches. It joins by numeric `user_id`, never by name, Verse persona or the current viewer. It excludes the pagination sentinel and makes no per-recipient query. Empty pages require no extra reads. The maximum hydration set is the existing 50-recipient page limit.

Current Main privacy wins over the legacy field using `getEffectiveProfileVisibilityMany`; `canViewAtVisibility` applies the existing public/friends/private policy to the RPC's already-admitted mutual friends. Private pictures are withheld while the eligible recipient remains listed. The existing default for genuinely absent privacy settings is preserved. Missing/blank/malformed pictures stay null. Failed profile or privacy reads withhold the decoration; they do not remove valid recipients, alter pagination or expose diagnostics. The eligibility RPC's own failure remains 503.

Permitted pictures use `resolveProfilePicture`, including R12 canonical media resolution and the local replacement for the retired default. This preserves durable media identity and the existing handling of external/already-projected URLs. It does not change stored descriptors, trusted origins or authorization. The actual media gateway rechecks byte authority, session and restrictions, including revocation before sending a response.

The recipient RPC, search/ranking, query validation, cursor structure, count fields, display names, authentication/rate limits and all send/mutation paths are unchanged. Neither a hidden picture nor a successful image fetch changes who may receive a share. [C-5.2](../contracts.md#c-52--share-recipients-permitted-main-profile-pictures-b4-s07) is the client contract.

## Current permitted media evidence

The [sanitized receipt](evidence/share-avatar-media.json) and [bounded capture script](evidence/share-avatar-media.mjs) separate actual media from absent configuration. The capture used a repeatable-read **READ ONLY** transaction. `SET LOCAL ROLE service_role` successfully read the existing recipient function and profile/settings tables; admin reads then inspected exact media provenance and evaluated the existing authority function. No application session was read, minted or changed. Only already-authorized anonymous URLs on the approved gateway were fetched.

The current eligible lists are `[30,72,74,54,31]` for account 28 and `[28,54]` for account 30, both complete within the 20-row diagnostic limit. All six profile rows were readable through the backend's database role.

| Main profile | Permitted media result |
| --- | --- |
| 28 | Public. Object `0f525528-38e1-43f4-964e-196c8173af16`; gateway 200, JPEG 60,474 bytes, full decode 736×736 RGB. |
| 30 | Public. Object `7df1117c-eb71-4c6a-82d2-f863643d57ce`; gateway 200, JPEG 25,315 bytes, full decode 514×483 RGB. |
| 54 | Public. Object `71eb4962-10d8-4bc3-8806-18893574520d`; gateway 200, PNG 7,837 bytes, full decode 625×313 RGB. |
| 31 | Friends-only. Object `63ffc889-7489-4708-ba20-f145eaf8edea`; existing authority permits account 28 and denies anonymous/account 30. Authenticated bytes were not fetched; phone decoding remains unverified. |
| 72, 74 | No configured Main picture. The null placeholder is correct and must remain available. |

Every configured image retained its exact bucket/object key, active `user_profiles` reference and owner. Hashes, registration, storage metadata, function-definition fingerprints and permission results are in the receipt. Account 28's image also appears in earlier Reader evidence because that account stored the same object on its persona; this picker explicitly reads the Main profile and does not use that persona as a fallback.

`/health` returned HTTP 200 / `ok`, still deployed at `79b56524cfd64e52d574a683a9f42fef4a7175e9`. This capture is database-role/provenance evidence plus anonymous media delivery, not an authenticated production recipient API call, a deployed candidate or a physical rendering observation.

## Verification

| Check | Result and evidence |
| --- | --- |
| Three focused pre-change regressions | **3 failed as expected** on the unchanged service's null projection: selected identity, populated pagination and endpoint-to-gateway image path. [Retained output](evidence/share-avatars-before.txt). |
| New isolated service and HTTP cases | **38/38 PASS**, including identity, privacy precedence/aliases, bounded hydration, cursor preservation, absence, read failures, current-state refresh, protected PNG decode, denied/revoked/deleted/unregistered bytes, invalid session and unavailable Storage. |
| Existing affected recipient/share/media consumers | **39/39 PASS** alongside the new cases: [77-test run](evidence/share-avatars-tests.txt). |
| Remaining shared media-fixture consumer | **4/4 PASS** for delivery revocation: [output](evidence/share-avatars-revocation.txt). Combined focused total: **81/81**. |
| Legal integrity | **306/306 bindings PASS**, `activationAllowed=false`; the changed service is not a source-binding entry. Manifest unchanged. [Receipt and runtime hash](evidence/share-avatars-legal.json). |
| Syntax and whitespace | Service/capture-script syntax checks and `git diff --check` pass. |

The new fixtures use actual handler/projection/privacy/media-router/streaming code with only database, session validation and Storage boundaries substituted. A synthetic 3×2 PNG is served through the projected endpoint and fully decoded by Sharp. No real recipient receives anything. Mock authority is distinct from the production authority-function observations above.

The first combined run exposed a stale existing media fixture: its query chain lacked `order()`, so the real restriction reader correctly failed closed. Seven existing gateway cases and two new cases failed before that test correction; [output is retained](evidence/share-avatars-fixture-before.txt). The shared test helper now includes the existing query method, and all three consumers pass. No restriction/gateway runtime logic was changed to obtain a pass. The earlier recipient fixture now models the two empty batch reads explicitly. Existing dependencies were reused; there was no dependency installation or build.

Reproduce locally from `backend-logic`:

```sh
node node_modules/vitest/vitest.mjs run tests/mainBatch4ShareAvatars.test.mjs tests/feedBatch3ShareRecipients.test.mjs tests/feedBatch3ShareProjection.test.mjs tests/mediaPublicBeforeSession.test.mjs tests/mediaGatewayCachePolicy.test.mjs
node node_modules/vitest/vitest.mjs run tests/mediaDeliveryRevocation.test.mjs
```

## Ledger, release and remaining work

- B4-05.2: server projection implemented and locally verified. Circular rendering/fallbacks and both installed-phone observations remain with Android/platform owners.
- B4-05.4: the Share picker uses Main profile identity, independently of native Verse author identity.
- B4-05.6: three permitted public images decoded, private authority checked read-only, isolated denied/unavailable paths verified. Profile 31's authenticated phone decode and actual clipping/crop remain open.
- B4-05.3: Verse preview book/info author projection remains a later server investigation. Other backend units—50 MB layers, ordering/catalog, Overview and reporting—remain incomplete.

No schema, migration, production configuration/environment, legal binding, client/native source or signing change is required by this unit. Frontend remains `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; shared/infra remain inherited. Nothing was deployed or installed. The cumulative backend changes still require the reviewed combined release proposal and operator deployment. Rollback scope for this addition is the previous recipient service; gateway and database authority remain unchanged.

Android should consume C-5.2 and update the live ledger with these limited statuses. iMac should independently review the exact new server-source, focusing on profile privacy, identity, pagination preservation and the distinction between projected references and byte permission. The carried iOS B4-IOS-R1 reporting correction remains separate and open in its exact-source review.
