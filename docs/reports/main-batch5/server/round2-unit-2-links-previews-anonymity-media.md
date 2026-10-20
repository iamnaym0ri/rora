# MAIN-B5 round 2, server unit 2: Verse links, preview images and privacy, the rest of anonymity, DM media for non-members

**Branch:** `server/main-batch5`, on top of server-source `8fd1c40c` (#413), a delta on R `28f1646a`. **Production:** read only, unchanged. Contracts: [contracts.md, round 2](../contracts.md#round-2-manifest-revision-2), sections C5-2.04 part 2, C5-2.09 (the rest), C5-2.11.3 media (D9), C5-2.10 F5/F6.

## 1. Results

| ID | Result | Evidence |
|---|---|---|
| B5-2.04.2 | **Implemented (server part).** People on any `/s/` link go to the website's share page (302, no resolve, no error page). OAuth `next=/s/…` returns to the link after sign-up and login (proved); email sign-up/login keep `next` in the website (android). | `mainBatch5R2LinkPreviews` (person path, OAuth next) |
| B5-2.04.3 | **Implemented.** Server-generated preview images for posts, Verses (square, member count, static stats) and profiles (tinted banner card with "View profile"); `og:image` with its size; bounded fetch, two renders at a time, cached. | `sharePreviewImage.js`; tests; renders inspected locally |
| B5-2.04.4 | **Implemented.** G1: an unreadable Verse post previews as its Verse's card with "Join to see this post", never the post. G2: anonymous author on Verse cards and as a post's creator when the owner wrote it. Everything else stays generic. | `mainBatch5LinkPages` (public and invite-only G1), `mainBatch5R2LinkPreviews` |
| B5-2.05.4 | **Implemented (server part).** `verse` links: resolver, canonical URL, card, app dispatch target, square preview image; `shareUrl` on the share card. | same |
| B5-2.06.4 | **Implemented (server part)** for public profiles: the profile card image. A non-public profile is not described externally (generic card), stated in the contract. | same |
| B5-2.09.2 | **Implemented, except one Verse-lane rail.** Friends Activity and Verse Activity never tie an anonymous Verse to its owner; the preview payload has no member/founder lists. The in-Verse member rail (Verse lane) still returns Main account ids to members: reported. | `mainBatch5R2AnonymousActivity` |
| B5-2.09.3 | **Partial.** The picture upload with image moderation is not done: it needs a new media-safety release target (sensitive), planned as the next unit. Name editing and removal work (unit 1). | contract "Still to do" |
| B5-2.11.3 | **Implemented (server), Showcase cover excepted.** D9 lets a DM participant read the media of a post shared into that DM. A Showcase work's cover goes through a Verse-lane route and still needs membership (reported). | D9 proof 9/9 |
| B5-2.10.1/10.2 | **F5/F6 confirmed** (first generation only on its shelf; Tech, Anime, Car only on Predefined). | catalog tests |
| B5-2.P.1 | **Server part.** Preview rendering is cached, bounded and off the API's paths; anonymity checks stay batched. | renderer design; unit-1 read-count test |

## 2. Design notes

- **One model for card and image.** `previewFromResolution` turns the share resolution (payload or refusal) into the preview model, so the card's text and its image cannot disagree, and neither holds more than an anonymous visitor may see. The controller resolves once per request.
- **Source images are fetched like a visitor.** Only https URLs on Rora's own media origin (`RORA_PUBLIC_MEDIA_ORIGIN`) and site origin, without credentials, with a 4 s timeout and an 8 MB cap. The media gateway's anonymous rule therefore governs every byte that reaches an image. Raw storage URLs are refused.
- **Media projection.** The engagement and share-card responses from unit 1 are now passed through `projectMediaDeep`, as every other Main route does, so no raw storage URL reaches a client.
- **D9 patches the live function in place** (D6/D7 pattern): the definition comes from `pg_get_functiondef`. The migration refuses unless the anchor occurs exactly once, does nothing on a second run, and keeps owner, SECURITY DEFINER, search_path and grants. The new block runs last in the post loop, after every existing refusal.

## 3. Database

| Step | File | sha256 | Sensitivity |
|---|---|---|---|
| D8 (unit 1) | `MAIN_B5R2_2026-10-19_verse_engagement_settings.sql` | `3f0a503c…69f03ff` | Low; owner-approved 19 Oct |
| **D9** | `MAIN_B5R2_2026-10-19_dm_shared_post_media.sql` | `12b004f1d6858f929210a661147409f7550de8f66463beac007ebfb0f590b705` | **High by kind (media authorization), owner-approved 19 Oct** (implements owner answer D4) |
| D9 rollback | `MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql` | `e1e809be476e305f443566856c3bdaba01df2a7376fb156efe3ac01386ea7f85` | |

- **D9 proof:** the live `authorize_owned_media_v4`, its live helpers and the live table shapes were captured read-only on 2026-10-19 (`tests/fixtures/mainBatch5R2LiveMediaAuthority.sql`, sha256 `444dcd6e…7d53db19`). Two orthogonal leaves are stubbed and documented in the fixture.
- **[9 checks](evidence/d9-dm-shared-post-media-pgproof-r2-unit2.txt):**
  - before D9 the recipient is refused;
  - after D9 a members-tier post and a predefined public post are granted;
  - private and predefined members-only tiers stay closed;
  - a closed seat, a held message, a moderated message, another source or another post grant nothing;
  - a block with the sender or the owner, pending review, containment and a private author still refuse;
  - the ACL is kept and the helper is not executable by `anon` or `authenticated`;
  - a re-run changes nothing;
  - rollback is byte-for-byte;
  - a drifted function is refused.
- Production SQL: none. Both go into the release proposal ([draft](release-steps-draft-round2.md)).

## 4. Verification

- [13 targeted files, 293 tests pass](evidence/vitest-r2-unit2.txt). New: `mainBatch5R2LinkPreviews` (21), `mainBatch5R2AnonymousActivity` (8). Updated to the round-2 contract: `mainBatch5LinkPages` (G1 for public and invite-only Verses), `mainBatch5ShareAccess` (person path 302), `recipePublicationShare` (mocks the card rule it does not test).
- [Whole backend suite against R: 0 newly failing](evidence/vitest-full-vs-base-r2-unit2.txt).
- D8 proof re-run: 6/6. D9 proof: 9/9.
- Legal bindings: no new source mismatch (`checkLegalRelease`: the four inherited readiness issues only; activation stays false).

## 5. Coexistence

- **Verse-lane files touched this unit:** none.
- **Contact to report:**
  - The in-Verse member rail (`verseArch/verseService.js` `listVerseMembershipsHandler`) returns Main account ids, the owner's included, to members. A member the Verse is anonymous to could match the owner (B5-2.09.2).
  - The Showcase work-image route (`/verses/:id/showcase/works/:postId/image`) needs membership. A non-member DM recipient sees a shared Showcase work without its cover (B5-2.11.3).
  - Both are Verse-lane routes; neither was changed.

## 6. Next server unit

1. The anonymous picture upload with image moderation (C16): a media-safety release target for `verse_engagement_settings.anonymous_picture` (a widened subject check, two patched functions, proven on the live definitions), the upload route, and the owner's pending view.
2. The iMac's review of `8fd1c40c` and of this source, folded in when it lands.
3. The independent review of the iMac's ios-source `6a5282e0` (native delta `e42c4e4c`), when that task arrives.
