# Feed Batch 1 — R8 source and production dependency delivered

R8 is ready for coordinated Android/iPhone builds and in-place installation under existing authority `aa51c95e08d0eb3082c2433fa096d15ddc6857fd`. The additive comment RPC and API-only rollout passed production verification. Phones remain accepted R7 until independent platform receipts arrive; neither R8 installation nor owner acceptance is claimed.

| Identity | Exact source |
| --- | --- |
| Combined R / revision | `aa0044689e4a893eb059b29e0f032c54745fc98a` / **8** |
| Complete cleared C | `3e4fb601cef7b55cd6be137a24e5f5ecf870a325` |
| Combined root | `7b367c786bc1dfebbc9289c4444243caf75bc741` |
| Frontend, exact C | `0dd4646e7d51d75fcaa22e845b24425600a2c92c` |
| Client root | `e4091025a347cc642be2f7a6eb6f2b7643c175d2` |
| API S | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| Backend, exact S | `c465ff15d117db7ffdea2b479044f6c2019c3a27` |
| Shared tree / legal manifest blob | `ff74d420bc6d2490d49f1c8f66366e8229bfe8a2` / `9be4aff812a4d8c33ef24016b6f3a033f0000588` |
| Matching client / scoped backend reviews | `9b576644ab5ae1b9bd3cae6be4ca93b5f31c0145` / `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` |
| Publication branch | `server/feed-batch1-r8` |

Build **exact R**, using a complete checkout. The later documentation publication carries operative controls/receipts and is not the phone build source. R has server parent `722fc1be74ff129c68ded9434c2ab0d59c1bf564` and exact C as its second parent. Historical R7 controls embedded in R are superseded by the [current candidate](../mobile/product-readiness/c7-2026-10-08/server-candidate.json), [control](../mobile/product-readiness/c7-2026-10-08/server-candidate-control.json) and [platform handoff](../mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json).

The batch refines Feed search/history/dismissal, Friends size/profile Back restoration, inbox actions and lifecycle, Reader previews/save identity, all-recipe in-context comments, and truthful save/share feedback. Backend changes enforce native/generic comment boundaries and current resource authority, provide atomic native comment/receipt recovery through existing APIs, and restore Reader Saved projection/removal without rewriting historical rows. No parallel Main-only comment store was introduced. Native comment/recovery contracts consumed at `97a42fad` remain compatible with final S; final S also preserves removal of existing Reader bookmarks and reports save failures truthfully. See [server contracts and hidden findings](feed-batch1-server-contracts.md) and the Android-owned [single requirement ledger](feed-batch1/ledger.md). This publication supersedes its pending-review/rollout status only; its Installed/Owner accepted entries remain No.

Assembly verified all 124 imported client blobs, reconstructed exact C's full root, and matched local/remote combined root. Complete frontend/shared trees equal C; backend equals S. Both native trees, package manifests/locks, deployment guards and unrelated service trees are unchanged from R7. All **306 legal source bindings** match; activationAllowed remains false. Author/reviewer checks carry by exact source equality; no unaffected test suite or frontend/native build was repeated by server. [Assembly evidence](feed-batch1-release-evidence/assembly.json), [validation](feed-batch1-release-evidence/assembly-validation.json).

Independent review accepts IR-FB1-01/02/03 and the Friends successor: **6/6 Friends WebKit, 6/6 affected modal checks, 12/12 state tests**. Scoped backend evidence is **44 service + 19 disposable PostgreSQL checks**, with prior **14 Saved checks** carried at exact S. The isolated checks cover authority/account/Verse boundaries, parent/reply validation, removed membership/hidden content, payload/key conflict and account isolation, atomic receipt/comment/counter concurrency, receipt failure, recovery and save-removal errors. Source evidence is not a production write/recovery certificate.

## Actual production receipt

The [rollout receipt](feed-batch1-release-evidence/rollout-receipt.json) links prerequisite, RPC, deployment and final runtime records. Required reviews passed before mutation.

- Prior API was verified active and healthy: R1 `b4642c052118e47f296f9373b494e0deb673d1ae`, deployment `68126557-d466-4e12-8f82-690704dead69`. Its API-only restoration remains authorized if needed; rollback was **not used**.
- PostgreSQL **17.6** prerequisites matched reviewed native RPC bodies, operation receipt/tombstone schema, constraints and enabled comment protection/receipt triggers. Existing API database/service-role credentials were retained through the operator's configured Tailscale routes after the host could not resolve Railway private DNS. No production variable changed; the initial route failure is preserved separately.
- Applied only `public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)` from S. SQL SHA-256 `1ffc23b51ceb9523c5f48a3e3ccbd8ac6d23a18c12359682e5e3d877f9e0e968`. Completed **2026-10-13 21:41:58 UTC**. Definition matches source; SECURITY DEFINER/search_path are pinned; service_role EXECUTE is present and PUBLIC/anon/authenticated EXECUTE absent. Existing RPCs and table ACL/RLS remain unchanged. Service-role catalog/zero-row reads, actual API service-key PostgREST reads and schema visibility passed.
- Deployed only Railway API `rora`, service `6c69ae7e-7a42-40a1-9cf7-45936d7e298c`, from exact S. Deployment **`fe533e38-79d6-45c8-8d87-c2d6662582e5`** reached SUCCESS at **21:45:40 UTC**. `/health` returned 200/ok and exact deployedSha S; database, session store and Redis were healthy. API configuration fingerprint remained unchanged and automatic deployment triggers remained zero.
- Final verification at **21:47:59 UTC** confirmed source, function definitions/protections, runtime schema visibility and unchanged unrelated deployments. Five authenticated GETs passed for Reader works/discussion/native Saved, Main Saved and joined-verse Feed. Existing ordinary fixture50 had no phone installation; its single short-lived session was removed. No owner account, comment/save/share mutation, inbox mutation, synthetic notification or recovery replay was used. Returned counts are retained; empty Saved/discussion responses do not establish positive saved-row/reply behavior.

API rollback means restoring only verified prior deployment `68126557-d466-4e12-8f82-690704dead69`, retaining the additive function and all data. The separate DROP rollback SQL is **not authorized** and was not applied in production. Older API rejection must never prompt removal of operationId or new-ID resend. Preserve pending operations and drafts if rollback ever becomes necessary.

## Platform handoff and honest limits

Android lead owns its exact-R8 artifact/signing and account30 transition; iMac lead owns its exact-R8 artifact/signing and account28 transition. Both build the same R above. Current Android is pr-18/R7 and iPhone is R7. Historical three-draft receipts are not fresh boundary evidence. At a coordinated safe owner stopping point, inspect current sessions/signing, every legitimate draft and durable pending operation; install in place without uninstall/data clear and report preservation against that fresh inspection. Keep host work bounded/serial. Each platform publishes its own artifact/source/digest, installation and preflight receipt before its brief affected observation. Server will reconcile these independently; installation alone is not journey acceptance. No extra readiness approval is needed.

Assign both platform leads a brief Feed observation: search scroll/dismissal, Friends profile Back position and measurable viewport, affected nested modal dismissal, inbox controls, Reader preview and comments rendering. Owner recheck follows both preflights and can proceed naturally across these surfaces; the owner may use social actions normally. This handoff does not authorize agent-generated sends/calls, destructive social fixtures or fault injection.

**Unexplained review result remains open:** one additional session-reset/zero-height fixture run failed an ambiguous combined assertion; eight follow-ups passed unchanged requirements. It is neither marked fixed nor labelled a confirmed harness defect. Observe any naturally encountered affected return/reset; if reproduced, distinguish viewport height from scroll position. Do not force live account switching or restart a broad suite.

No eligible Showcase work existed for phone-less fixtures50/64, so positive live Showcase HTTP coverage is missing. Live native write/recovery and notification delivery were not exercised. Native routes do not emit the generic Main inbox event; parity remains unproven. Native replies remain limited to100 per page without continuation; generic reads have no cursor/stable tie-break. Device IME/keyboard/gestures, broader accessibility, missing fixtures and store-release obligations remain explicitly open.

Website W `deddcfb937bbd2327cf7d319259a76a187b6f057`, Aesthetic `1c37a9ed053d366d28723897a6038185245cf548`, frontend `a9860352cdfd0eca600cde3681f6b31b84d02264`, deployment `dpl_7HZXDoHFJDYNneGeqiUQ8U6gpC8t` are preserved separately. No website, dispatcher, worker or unrelated deployment occurred. Automatic deployments remain disabled. Photo312, Video323/event1928 and closed recovery proof remain intact; `0947aa67` and `20dcb1ce` were never replayed. No phone polling or collector was started.
