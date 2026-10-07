# Historical media coverage inventory and targeted backfill proposal

**Snapshot: production, read-only transaction, 2026-10-07T03:39Z.** Nothing was changed. This is **outside** the media-safety release: deploying the new admission and screening code does not sweep, re-screen, hold or release any of this content. The new code screens only new admissions, and subjects whose admission the new code itself creates.

## Inventory

| Surface | Items with media | Never screened (no completed provider result) | Notes |
|---|---|---|---|
| Main user profiles | profile picture 18; banner 5; background 2 | **18 profiles** | Publicly served; the byte authority has no moderation check for these fields |
| Verse profiles (`verse_sub_accounts`, not purged) | picture 73; banner 49 | **73 profiles** | `pfp` was never queued; `banner` only after publication |
| Verse boards | 2 covers | 2 (no screening path existed) | |
| Verse resources | 6 images (plus 6 text, 3 file, 1 link) | 6 images | `moderation_status = 'clean'` is a **column default, not a screening result** |
| Verse DMs (`dm_messages`) | 2 with media (last 2026-02-25) | 2 | |
| Verse chat (`verse_chat_messages`) | 2 with media (last 2026-08-25) | 2 | |
| Channel Hub attachments | 7 images (last 2026-08-25) | 7 | No screening path existed |
| Main DM attachments | 8 messages | 5 without a completed provider result | Includes GIF/external and pre-queue items; message 278 is held |
| Posts with media | 3,225 | 3,225 never through the publication gate | Includes predefined seed content (separate `seed_asset` review) and pre-gate posts; the gate started 2026-09-23 |
| Verse design visuals | 0 found in `builder_config` | — | |
| Held items with no pending automated job | post 14, Main DM 1 (278), `seed_asset` 97 | — | Awaiting human review. Post 3479 has been held since 2026-10-05 after its job was skipped `source_unavailable` |

## Why this is not "current coverage complete"

The new code covers new uploads on every surface in the coverage matrix. The items above were admitted under older rules and remain as they are until a deliberate decision. **The release must not claim historical coverage.**

## Targeted backfill proposal (needs the owner's decision; not part of the release)

1. **Phase A: observe only.**
   - An operator-triggered, rate-limited job (for example 30 objects/minute) screens historical objects through the same worker adapters and records `rora.media-safety.v1` results.
   - It **changes no visibility state** and sends no notifications. Results go to `media_screening_results` and a review list.
   - Order: public, high-reach surfaces first (Main profile pictures, Verse profile pictures, boards, Resource images), then Channel Hub/Verse chat/Verse DM, then posts.
   - Cost at today's volume: about 150 images on non-post surfaces, within Vision's free tier. 3,225 posts ≈ 3,225 units ≈ $3.30 at list price after the free tier.
2. **Phase B: human review of non-pass results.**
   - Reviewers see the result list in the portal.
   - Any hold or removal is a normal audited human moderation action, never automated, on historical content.
3. **Phase C: optional, after Phase B.** The owner may approve automated holds for historical items with `refuse` outcomes, using the same audited writer with `origin = historical_backfill`.
4. **Held-without-job recovery** (post 3479 and others): a separate operator action re-queues screening for held subjects with no pending job. A clean result still requires the admission/gate revision to match; human-review holds stay with humans.

Nothing in this proposal runs automatically. Each phase needs a recorded owner decision and a runbook entry.
