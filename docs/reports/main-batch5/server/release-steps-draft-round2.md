# MAIN-B5 round 2 release proposal: server draft (grows each unit; finalized at assembly)

> **Finalized 2026-10-19 at round-2 assembly** as [release-proposal-round2.md](release-proposal-round2.md) on `server/main-batch5-r`. That file is the one the owner decides; this draft is kept as its reviewed source.

**This is a proposal. Agents applied nothing.** At round-2 `server-assemble` the server copies this file to `docs/reports/main-batch5/server/release-proposal-round2.md` on `server/main-batch5-r` (on top of `cee77187`), fills in R, and publishes it as the `combined-source` body. The owner decides it as one bundle under a direct server session. **Rollback target: Railway `8877da0d` (R `28f1646a`).** Never redeploy `79b56524` or `4d2327da`.

## Production now (read only, 2026-10-19)

- API: Railway `8877da0d-2dd6-428f-b567-4c2347cc9d44` SUCCESS, `/health` `deployedSha` `28f1646a64f980bfbb9711d3cdc1727168102e94`.
- Website: Vercel production from R (round 1 W1). Its production deployment ID is recorded at P0 as the website rollback.

## Database steps so far

| # | File (sha256) | Change | Sensitivity | If skipped |
|---|---|---|---|---|
| **D8** | `MAIN_B5R2_2026-10-19_verse_engagement_settings.sql` `3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff`; rollback `67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec` (unit 3: refuses while D10 is applied) | New table `verse_engagement_settings` (members-only comments, anonymous author). RLS on, no policy, `service_role` only | **Low** (new empty table; nothing existing changes). **Owner-approved 19 Oct** (round-2 migrations implementing B5-2.08/2.09). Risk: none to existing data. Rollback: the rollback file drops the table after the API is rolled back to `8877da0d` | Members-only and the anonymous name answer `503`; everything else reads defaults |
| **D9** | `MAIN_B5R2_2026-10-19_dm_shared_post_media.sql` `903772d8b1dba16531b07a7d4eb5c6e49bfdb71b78abf0a20e0c25e432e15ad4` (unit 3: a message pending review grants nothing, #423 R3); rollback `e1e809be476e305f443566856c3bdaba01df2a7376fb156efe3ac01386ea7f85` | The media of a Verse post shared in a Main DM reaches that DM's participant (B5-2.11.3): a partial index on `main_messages`, a new helper `media_post_shared_with_v1`, and one block inserted into the live `authorize_owned_media_v4` (definition read from the catalog; refuses unless its anchor occurs exactly once) | **High by kind (media authorization); OWNER-APPROVED 19 Oct** (implements owner answer D4). Risk: it only ADDS access, only to that post's media, only for an open participant of a thread holding a released, unmoderated shared-post message, only for tiers a member could read; every earlier refusal runs first. Locks: the index build takes a SHARE lock on `main_messages` (245 rows today, milliseconds; `lock_timeout` 5 s). Rollback: the rollback file removes the block exactly (proved byte-for-byte), drops the helper and the index | A non-member sees a shared post's text and native content in the DM, with its media unavailable |
| **D10** | `MAIN_B5R2_2026-10-19_anonymous_author_picture.sql` `b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba`; rollback `70268f60f4fd627f298ffb67a1cd4bbc467cdfd4e62165a423e507d48af6412c` | The anonymous author's picture through media safety (C5-2.09.3, owner answer C16). Three live functions patched in place: `media_safety_slot_target_check_v1` (a `verse_visual` slot may target `verse_engagement_settings.anonymous_picture`, owner only), `media_safety_install_slot_v1` (installs it by upsert on release), `authorize_owned_media_v4` (that picture is viewable by anyone who can see the Verse). No table, constraint, RLS or grant change | **High by kind (media safety and media authorization); OWNER-APPROVED 19 Oct** (implements C16). Risk: one new slot target and one new viewable reference; every earlier refusal in the media authority still applies first. Refuses unless D8 is applied and unless every anchor occurs exactly once (all-or-nothing). Rollback: reverses the three patches exactly (proved byte-for-byte); apply it **before** D8's rollback, which now refuses while D10 is applied | Media safety's write guard refuses the admission (`slot_target_unsupported`), so the upload route answers a media error and no anonymous picture can be set |

**Apply D8, then D9 and D10, before the API deploy** (D9 and D10 only widen what media safety and the media gateway accept; either order between them). **Rollback order:** D10, D9, then D8. Verify after: the table, its two CHECKs, primary key and foreign keys, RLS on, no policy, grants (`service_role` SELECT/INSERT/UPDATE/DELETE only), and a runtime read as `service_role` (D-066).

## Website step so far

- **W1 (round 2):** deploy the website from R. It carries the C5-2.04.1 crawler-rule change in `rora-frontend/vercel.json` (in-app browsers are people; crawlers keep the card). No association-file change. Verify with UA probes (a TikTok in-app iPhone UA gets the site, `Discordbot` gets the card, `?rora_web=1` is never proxied). Rollback: the Vercel production deployment recorded at P0. Git deploys stay disabled.

## API notes so far (deploy of R)

- New public, anonymous route `GET /api/share/preview/<type>/<id>.jpg` (C5-2.04.3): server-generated preview images, `public, max-age=900`, bounded and cached in memory. It needs no environment change: the absolute image URL uses the existing `RORA_PUBLIC_MEDIA_ORIGIN` (`https://api.rorasocial.com`) and the source allow-list uses it and `FRONTEND_ORIGIN`. Fonts are bundled.
- `GET /s/<type>/<id>` on the API host now sends every person to the website (302) without resolving. Crawlers keep the card.
- New authenticated routes: `POST /rora/main/verses/:verseId/anonymous-author/picture` (media-safety admission; needs D10 to release) and `GET|HEAD /rora/main/messages/threads/:t/messages/:m/shared-post/cover` (message-bound Showcase cover). The cover and `GET …/shared-post` need an OPEN seat on every request, D9's seat rule (#428 R6).
- Inbox responses (v1 and v2) no longer carry `idempotency_key`; the stored key is unchanged (#428 R1). v1 `GET /rora/main/inbox` filters during a bounded scan (5 × 100 rows) and always returns a usable cursor (#428 R7). No schema change.
- Verify after B: `curl -A Discordbot https://rorasocial.com/s/verse/303` shows `og:image …/api/share/preview/verse/303.jpg?v=…`; that image URL answers `200 image/jpeg` 1080×1080.

## Expected additional steps (later units, not yet written)

- The link-preview image route and deep-link page changes (B5-2.04): website deploy from R, association files unchanged unless a unit says otherwise.
- The API deploy of R, the website deploy of R, the admin-portal build if the portal changes (not so far), verification and rollback.
