# B4-S18 — owner catalog decision and first-generation admission

**Implemented in source; data/media change proposed, not production-applied.** The owner decision resolves the unlisted policy conflict. Independent review of this exact source, deployment and device verification remain pending; this publication is not server-complete or owner acceptance of delivery.

Input `84621a152c4c559332ed3fe40b823f071fd25efb` (#197), fetched from origin; all six supplied artifact pins match. Task `server-continue-after-source`, execution `server-mvbn90f9-cazqz`. Owner directive dated 2026-10-17 authorizes unlisted catalog metadata and requires first-generation invite-only admission with existing access preserved.

Implementation [`602a8b8019f2fd142613713c8ce59db79c59b47a`](https://github.com/iamnaym0ri/rora/commit/602a8b8019f2fd142613713c8ce59db79c59b47a); backend `726c7d0a12e306f52cd0f324baa88072e0c047c5`, shared `9c75812f23ac6114bf79262f9fae84c4e0a1ceb4`. Publication is a documentation descendant with identical runtime trees. Frontend/native remains R12 `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; infrastructure and worker source unchanged. [Verification record](evidence/catalog-owner-policy-verification.json), [C-11.1](../contracts.md#c-111--complete-eligible-verse-catalog-sections-and-continuation-b4-s15).

## Catalog result

The model scans every active visibility mode, with the existing draft and containment boundaries. Recipe/access/legacy filters, search, sorting, totals and pagination all apply to the full collection. `catalog_section` separates shelf placement from stored `visibility`; `join_mode` describes public/link/invite-only admission. First-generation entries always have invite-only treatment and no self-Join button. Unlisted recipe entries appear in their recipe and Public shelves under their existing link-access rules; their stored visibility and generic Main-join denial are unchanged.

[Fresh read-only candidate-model result](evidence/catalog-owner-policy-runtime.json): **63 entries**, no continuation after limit500, including **139,153,219,228,231,234**. First generation13, recipes50; Public shelf14, Invite-only49. Both Quiet Machines Reader IDs219/228 remain distinct. Persisted inventory84 includes21 inactive records, which remain excluded. No archived/deleted/discarded row was restored. Names/recipes/hero/banner metadata are exposed; newly listed entries do not reveal descriptions, taglines, arbitrary showcase fields, member/content/view/activity metrics or tagline-search side channels. Protected media still uses the existing gateway.

Generation is tied to the13 audited IDs and superseded by recipe identity. Runtime classification survives a rename. Slugs remain strict preflight coordinates for the concrete operator data proposal, not a substitute for identity.

## Admission and existing access

Source guards Main join (numeric ID and predefined key), direct entry, starter onboarding and cockpit reactivation before mutation. A first-generation outsider/departed member receives `403 / VERSE_INVITE_ONLY`; a registered account is no longer automatically enrolled in Aesthetics. Validated invitation acceptance remains unchanged. Existing owners and active memberships retain access. Active, non-purged predefined personas remain valid under their exact Verse/type scope, including the historical `aesthetic` spelling. Preview and slug resolution preserve those users' Enter behavior.

Read-only inventory found **five** active Aesthetics personas without membership rows; **three** accounts are currently eligible. A visibility-only data change would deny their existing Main post/media access. The isolated proof reproduces this loss across post, board, Verse-artwork and persona-artwork media. Source now recognizes those existing predefined personas in Main's post-audience check without weakening post tiers, author privacy or containment. No membership is manufactured.

The [single data/preservation proposal](evidence/catalog-owner-policy-proposal.sql) adds the matching persona audience checks at exactly four locations in the captured `authorize_owned_media_v4` function, retaining all other account/contact/moderation/copyright/private-content guards. Its builder pins the exact original SHA-256; the emitted SQL also refuses a changed current function fingerprint before replacement. Existing function ACL/owner must remain unchanged. The captured before-image and actual function are in [this receipt](evidence/catalog-owner-policy-media-before.json). Predefined IDs1–4 had no existing Resource Core rows in that capture.

## Exact operator data scope

Audited IDs: **1,2,3,4,11,12,13,14,137,138,139,140,145**. [Rows, recipe absence, member/persona counts and triggers](evidence/catalog-owner-policy-before.json).

| IDs | Proposed change |
| --- | --- |
| 1,2,3,4 | `visibility`: public → invite_only; configuration unchanged. |
| 13 | `visibility` and `builder_config.privacy`: public → invite_only. |
| 139 | `visibility` and `builder_config.privacy`: unlisted → invite_only. |
| 11,12,14,137,138,140,145 | Already invite-only; checked but not rewritten. |

No member/persona/content/invite rows, compiled payload or unrelated settings change. Fixed IDs, slugs, active status, recipe/canonical-authority absence and expected privacy values are checked under row locks. Any drift aborts the transaction. The data update alone is idempotent; the combined media proposal intentionally rejects a changed function on replay, requiring operator reconciliation rather than blind replacement.

**Release order matters:** apply the prior four schema dependencies, deploy the matching backend preservation code, then apply the combined media/data transaction. Do not apply data alone or restrict the rows behind the old backend. Restore the six visibility before-values (and only13/139's privacy fields) before rolling back preservation code, after checking for intervening edits. Keep every membership and operation receipt. Full preflight, trigger/cache checks and rollback are in the [single release draft](release-proposal-draft.md), carrying Cloudflare/worker50 MB dependencies. No production migration or environment change occurred here.

## Verification

- [86/86 affected JavaScript checks PASS](evidence/catalog-owner-policy-tests.txt), five files with one worker: real admission helpers/handlers, catalog, preview/avatar consumers, preview permissions and Main post-read rule. [Final catalog delta17/17 PASS](evidence/catalog-owner-policy-catalog-final.txt). Tests cover first-generation self-join denial, no onboarding/restore bypass, exact active legacy scope, existing Enter, unlisted discovery/search/sections, continuation, narrow metadata, private tiers, containment and denied access.
- [13/13 disposable PostgreSQL checks PASS](evidence/catalog-owner-policy-pgproof.txt). Exact data SQL, rollback/idempotence/concurrency, current media function and four audience additions, reproduced visibility-only loss, inactive/purged/wrong-scope/outsider denial, private post/board/author restrictions and fresh service-role execution; anonymous function execution remains denied. Dependency tables/functions are isolated fixtures; this is not a rehearsal of production triggers or provider delivery. Owned container/network removed.
- Initial combined Vitest attempt failed before the new test module loaded because an existing imported export was omitted from a mock; [failure retained](evidence/catalog-owner-policy-fixture-error.txt), corrected by preserving original module exports. This was fixture wiring, not a runtime failure.
- All13 changed/new JS files parse. **338 legal bindings** pass with activation=false; non-binding manifest fields are unchanged. [Four inherited legal-readiness issues](evidence/catalog-owner-policy-legal-readiness.json) persist. Prior strict middleware-order coverage mismatch and inherited containment read-error fail-open behavior remain explicitly carried; no claim that they passed or changed.

## Reconciliation / handoff

B4-11.1/.2/.3/.4/.6/.7/.8: server implementation and consumable contract updated; exact review/client integration/deploy/device remain separate. B4-11.5: discrepancy/search/pagination/permission audit verified with bounded read-only and isolated evidence. B4-R.1/.2/.8: lineage/legal bindings, the single release proposal and preservation maintained.

Android: consume `catalog_section` and `join_mode`; include unlisted entries in recipe/access shelves; first generation must not offer Join. iMac: review this exact source, especially existing-persona preservation, the four media-predicate changes, fixed-row data guards and release order, plus carried S16 scope. Server-complete waits for that exact pass.

Unresolved delivery dependencies: independent review, combined R, owner-applied four schema proposals plus first-generation data/media scope, numeric Cloudflare upload-limit receipt and conditional worker/provider capacity settings, Backend live, deployment verification and both phone receipts. Existing physical keyboard/caret/media observations remain with their platform owners. No production write, deploy, build/install, phone/account switch, protected replay or real social/report action was performed.
