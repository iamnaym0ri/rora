# MAIN-B5 round 2, server unit 1: interlinked engagement, comment access, anonymous Verses, Library shelves, DM payloads

**Branch:** `server/main-batch5`, a delta on R `28f1646a` (merged at `3f6d947d` from `server/main-batch5-r` `cee77187`; code trees equal R before this unit). **Production:** read only, unchanged. Contracts: [contracts.md, round 2](../contracts.md#round-2-manifest-revision-2).

## 0. Start of round 2

| Check | Result |
|---|---|
| Merge `cee77187` into `server/main-batch5` | `3f6d947d`, no conflict. `rora-frontend/src`, `rora-frontend/ios`, `rora-admin-portal`, `backend-logic`, `shared` and `infra` trees equal R `28f1646a` (only docs differ). |
| `/health` | `deployedSha` `28f1646a64f980bfbb9711d3cdc1727168102e94`, status ok (2026-10-19). |
| Railway | Deployment `8877da0d-2dd6-428f-b567-4c2347cc9d44` SUCCESS at `28f1646a`; `19ff295a` REMOVED. |

## 1. What this unit implements

| ID | Result | Where |
|---|---|---|
| B5-2.08.1 | **Implemented.** One store per Verse, keyed by `verse_id`; the card's routes and the profile post's routes read and write the same rows. | `verseEngagementService.js`, `profileVerseLibraryService.js` |
| B5-2.08.2 | **Implemented.** Rora's own Verses: comments and shares in the same `verse_id` tables (no schema change needed), likes keep `verse_likes`. | `toggleCardLike`, `togglePredefinedVerseLike` |
| B5-2.08.3 | **Implemented.** Ever joined writes (owner, members, left, dormant; banned excluded, flagged); invite-only and first generation counts only for others; public read only. Likes and shares for anyone who can see the card. Both views. | `commentAccessFor`, `loadVerseCards` |
| B5-2.08.4 | **Implemented.** One members-only setting per Verse (`verse_engagement_settings`, D8), one route for both places. | `updateEngagementSettings` |
| B5-2.08.5 | **Implemented.** One share row per DM recipient and per external tap; Verse shares and taps accept anyone who can see the card, Rora's Verses included. | `feedInteractionService.js` |
| B5-2.09.1 | **Implemented.** Anonymous per viewer whenever outside the post's audience (default or chosen, post off, profile not openable, block). | `postVisibleTo` |
| B5-2.09.2 | **Partially implemented.** Server-enforced on: engagement batch, share card, DM Verse card, Verse preview author row, comment lists (owner's own comments masked), reply and mention notifications. **Not yet:** Friends Activity, Verse Activity, the preview's member/founder/owner-badge lists, the external link card. | see contracts |
| B5-2.09.3 | **Partially implemented.** Name edit, picture removal, the owner-only `editable` flag. **Not yet:** picture upload with image moderation. | `engagement-settings` |
| B5-2.10.1–10.3 | **Implemented.** `library_shelves` per row, `libraryShelves` in the owner's order, recipe-shelf filter. | `librarySections.js`, `verseModel.js` |
| B5-2.05.2 / 05.5 | **Implemented (server).** The share card (profile post shape + member count + static stats + per-viewer author); a Verse in a DM rebuilt per reader. | `verseShareCard.js` |
| B5-2.06.3 | **No server change.** The C5-10.3 per-reader profile card already carries banner, picture, names and `canOpenProfile`. | contracts |
| B5-2.11.3 | **Implemented (server), media gap.** Full post in the DM for every Verse, Join only where `canSelfJoin`; the message-bound centred-view packet. **Not yet:** media bytes of a members-only post for a non-member (media-authority grant, sensitive). | `mainPostAccess.js`, `contentDeliveryService.js` |
| B5-2.02.1 / 02.2 | **No server change, verified.** Independent per-recipient operations; status-first retry with the same operation. Test added. | `mainBatch5ShareSend.test.mjs` |
| B5-2.12.3 | **Verified (server).** Every setting of the sheet proved at the API, plus "post off ⇒ anonymous". | `mainBatch5R2VerseEngagement.test.mjs` |
| B5-2.P.1 | **Server part.** Comment access and anonymity cost a fixed set of batched reads per page, never one per row (test asserts the same read count for 1 and 4 Verses). | test |
| B5-2.04.x, 2.05.4, 2.06.4 | **Next unit.** | |

## 2. Design notes

- **"Ever joined" without a new table.** Leave's 30-day purge keeps the `verse_sub_accounts` row (it sets `purged_at` and deletes dependent data), and only account deletion and ownership transfer delete `verse_memberships` rows (live catalog, 2026-10-19). So "ever joined" = a persona row for the Verse (any state, including the 5 legacy Aesthetic seats with `verse_id` NULL, matched by template), or any membership row. Live counts: 135 personas, 127 memberships, 0 memberships without a persona. No trigger or history table on Verse-lane tables was needed.
- **Banned members** cannot write through the card (`verse_comment_not_allowed`). The owner's words say "ever joined … regardless of anything"; we read a ban as the Verse owner's moderation decision, which must not be bypassed. The owner can overrule.
- **Anonymity is computed once per page** from publications, friendships, profile visibility, blocks and settings, and the owner's identity is loaded only for Verses that show it.
- **The DM grant** satisfies only the audience step of the Verse read rule (a synthetic seat for that Verse); everything else in the rule, plus moderation and age, still runs. It is reached only through a message the reader can fully see.
- **Card visibility** (who can like, share and read): active, not an outreach draft, not contained unless a member, no block with the owner.

## 3. Database (D8)

| File | sha256 | Sensitivity |
|---|---|---|
| `backend-logic/scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.sql` | `3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff` | Low: a new empty table, RLS on, service_role only |
| `…rollback.sql` | `f05a89222ca7630588ad4978f802cae16b65c32226e902af64bb8d645d9d8a30` (at this unit; superseded in unit 3 by `67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec`, which refuses while D10 is applied) | Drops the table (owner preferences only) |

Live catalog read first (read-only transaction): no such table; `verses.verse_id` integer. Proven on disposable PostgreSQL: [6 checks](evidence/d8-engagement-settings-pgproof-r2-unit1.txt), including the runtime identity's (service_role) read and write and `authenticated` refused. **Not applied:** production SQL goes into the round-2 release proposal ([draft](release-steps-draft-round2.md)). Until D8 is applied the API reads defaults and the settings routes answer `503 verse_settings_unavailable`.

## 4. Verification

- Targeted suites: [154 tests in 11 files pass](evidence/vitest-r2-unit1.txt), including the new `mainBatch5R2VerseEngagement.test.mjs` (32 tests: owner, member, non-member friend, non-friend, blocked, left, dormant, banned, signed-out; comment access through both views; members-only; anonymous author, masking and editing; share card; DM Verse card; settings sheet; shelves; fixed read count) and the round-2 cases added to `mainBatch5ShareAccess` (DM full post, invite-only without Join, message-bound packet: participant only, hidden message, wrong thread, held, contained).
- Whole backend suite against R: [0 tests newly failing](evidence/vitest-full-vs-base-r2-unit1.txt) (inherited environment load failures compared, not read alone).
- Round-1 tests updated to the round-2 contract (not weakened): the C5-9.2 `locked` expectations became the B5-2.11.3 full-post/Preview expectations; the Profile Verse share gate is now the card's; two older suites mock the new rule where they test something else (block policy, creator picture), and the rule has its own suite.
- Legal bindings: four backend source hashes rebound in `shared/legal/release.json`; `scripts/checkLegalRelease.mjs` reports only the four inherited readiness issues, no source mismatch; `activationAllowed` stays false.

## 5. Coexistence

- **Verse-lane files touched (minimal):** `backend-logic/verseArch/verseModel.js` (B5-2.10: `library_shelves`, shelf filter, `libraryShelves`), `backend-logic/verseArch/verseService.js` (B5-2.10 section check; B5-2.09.2 preview author row via the Main rule).
- **Contact to report:** B5-2.08.4's members-only toggle must also appear in the Verse's own owner settings (Verse-lane UI); it calls the Main route `PATCH /rora/main/verses/:verseId/engagement-settings`, no Verse-lane backend change. No `verse/*` branch exists on origin; no Verse-lane migration was seen on the tables used (read-only catalog: no new triggers on `verse_memberships` beyond `media_cache_invalidation`).

## 6. Not yet done (next server unit)

1. C5-2.04: app-first links (chat in-app browsers), web fallback through sign-up, server-generated preview images (post, Verse card, profile card), preview privacy G1/G2.
2. C5-2.09: Friends Activity, Verse Activity, preview member/founder/owner-badge lists; anonymous picture upload with image moderation.
3. C5-2.11.3: the message-bound media grant for non-members (sensitive: media authorization).

## 7. Retry addendum (attempt 2): push, and C5-2.04.1 part 1

- **Push:** the owner reloaded the SSH agent; `d7beb860` was pushed (`9eea9318..d7beb860`) after a fresh check that the remote still held `9eea9318`. Nothing else had changed on `server/main-batch5`.
- **B5-2.04.1 part 1 (iMac finding #402):** the website's crawler rewrite treated chat-app in-app browsers as crawlers (their user agents contain `TikTok`, `Snapchat`, `Pinterest`, `Tumblr`, `WhatsApp`), so a person's tap got the card and was sent to the `?rora_web=1` web copy, which Universal Links exclude. `rora-frontend/vercel.json` now gives those app names the card only when the agent is not a mobile in-app browser; definite crawler tokens keep the card. Proof: the actual rewrite list evaluated in order against 13 person and 19 crawler user agents ([test](../../../../backend-logic/tests/mainBatch5R2LinkRouting.test.mjs)). Live proof is the owner's chat-app tap after the website deploy (W1).
- **Bounded content handoff:** `roratrial://link/s/<type>/<id>` (post, verse-post, verse, profile), separate from the OAuth return; the card page offers it as "Open in the Rora app". The shared parser, Android intent filter and the share landing page's button are android's; iOS forwarding is the iMac's to confirm. Contract: [C5-2.04.1](../contracts.md#c5-2041-app-first-in-app-browsers-are-people-and-a-bounded-app-handoff-part-1).
- **Owner decision 19 Oct:** round-2 migrations implementing the recorded answers are pre-approved; D8 is marked "owner-approved 19 Oct" in the [release draft](release-steps-draft-round2.md).
- **Not yet:** the web fallback through sign-up, `verse` link resolution, server-generated preview images and preview privacy (C5-2.04 part 2).
