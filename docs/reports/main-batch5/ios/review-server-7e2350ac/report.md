# MAIN-B5 round 2: independent review of server 7e2350ac

**Verdict: CHANGES REQUIRED.** Three new reproducible findings: R3 and R4 are privacy failures; R5 defeats the stated source-download bound. Findings R1/R2 from [the previous review](../review-server-8fd1c40c/report.md) remain unresolved by design in this source; they were not reclassified or rerun here.

Reviewed exact pushed source `7e2350aca7cb52f8923fa4f8348fbd0ce32f8b0f`, bounded against `8fd1c40ce2f10f7aef517ff36cff9437d9794a62`. Execution `imac-mvfodxc7-z95m4`, source message #418. Work stayed on `ios/main-batch5`, initially `f4aafde736f78a3c7f1e57f8166e3c69b014428e`. Source was fetched from GitHub and extracted into an ignored review archive. All 2,069 archived tracked backend/shared/config blobs match that commit: [source and SQL hash audit](evidence/source-audit.json). No implementation file was changed.

## Findings

### R3 — P1: a pending-review shared DM still grants media to its recipient

Location: `backend-logic/scripts/sql/MAIN_B5R2_2026-10-19_dm_shared_post_media.sql:54` (`media_post_shared_with_v1`). B5-2.11.3 / U10; review responsibility B5-2.R.1.

The new helper rejects a DM only when its moderation `visibility_state` is not `visible`. It does not reject `decision_state = pending_review`. These fields are independent: the actual moderation reader explicitly withholds pending-review messages from ordinary recipients even if their visibility remains `visible` (`moderationArch/moderation/readFilter.js:239`). D9's helper therefore grants the media through a message the recipient cannot read.

Reproduction uses the supplied captured live function and exact migration on disposable PostgreSQL, with the supplied owner/member/nonmember rows. After D9, message 801 is released (`visible_at` non-null), its participant seat is open, and neither sender nor owner is blocked. Adding a `main_dm_message` moderation state with `visible` + `pending_review` leaves `authorize_owned_media_v4` returning the members-only image to the never-joined recipient. Expected: no row. Actual: one row. [Failing proof](pending-dm-probe.pgproof.mjs), [output](evidence/independent-pending-dm.txt). The source proof only covers `pending_review` on the underlying **post**, not on the shared DM.

Requested correction: make the helper enforce the real DM's moderation/release predicates, including pending review, before granting anything. Add this case to D9's durable proof, preserve the earlier media refusals, and rerun rollback/drift checks. Do not apply the current D9 to production.

### R4 — P1: anonymous owner identity survives in the post's canonical URL and OG metadata

Location: `backend-logic/shareArch/shareService.js:525` (slug/URL construction), before the new anonymity projection at line 544. B5-2.04.4 / B5-2.09.2 / G2.

An image-only or otherwise untitled public post uses `creator.displayName` or `creator.username` as its slug. The new G2 code masks the creator later, leaving the already-built `slug` and `canonicalUrl` intact. The crawler then places that owner-derived URL in `og:url`, canonical/App Links metadata and web handoff URLs.

The real share resolver, model, anonymous-author rule and `/s/verse-post/5001` controller over isolated rows reproduce this. The owner's profile Verse publication is hidden; creator correctly becomes `{userId:null, username:"username", anonymous:true}`, while the URL is `https://rorasocial.com/s/verse-post/5001/hidden-owner-marker`. The public HTML contains that identity too. [Probe](preview-probes.test.mjs), [output](evidence/independent-js-probes.txt). No real post or share was created.

Requested correction: determine the viewer-safe author before deriving any field, or use an identity-independent fallback slug. Assert the absence of the real owner across the complete JSON payload and OG HTML, not only the `creator` object. Include empty-title/text and recipe fallbacks.

### R5 — P2: source image size is checked only after the whole body is buffered

Location: `backend-logic/shareArch/sharePreviewImage.js:110`–112. B5-2.P.1.

The early Content-Length check works only when the header exists and is truthful. `response.arrayBuffer()` then consumes the entire body before enforcing the 8 MiB limit. Chunked image responses can therefore allocate far beyond the stated cap; the four-second timeout is not a byte bound. Two concurrent renders still permit two oversized buffers, and each render can fetch more than one source.

A synthetic image response without Content-Length streams 32 one-MiB chunks. The actual helper consumes all 32, never cancels the stream, then returns null. [Probe](preview-probes.test.mjs), [output](evidence/independent-js-probes.txt): `chunksConsumedMiB:32, cancelled:false`. No network request is made by this fixture.

Requested correction: read the body incrementally, stop/cancel as soon as the cap is exceeded, and retain the deadline, origin allowlist, credential omission and redirect refusal. Test missing and incorrect Content-Length with a bounded stream.

## Checks that passed and their limits

| Area | Independent result |
| --- | --- |
| Supplied JS suites | 129 distinct tests across six suites pass after the environment/timeout adjustments below. |
| D9 supplied proof | 9/9 pass on disposable PostgreSQL: baseline/DM tiers, participants, sender/owner blocks, post moderation, containment/private author, grants, idempotence, exact rollback, changed-anchor refusal. |
| Added privacy/resource regressions | Two JS failures (R4/R5), plus the SQL failure (R3). |
| Added G1 controls | Invite-only and an actual audited first-generation ID 140 without a recipe return the generic Verse card and `Join to see this post`; no marked private body/media or real owner appears in the model/OG HTML. |
| Added redirect controls | Nine `next` variants retain the configured Rora origin, including scheme-relative, backslash, userinfo, encoded slash and hostile absolute URLs. |
| Added activity controls | Five tests use real friend/Verse emitters, repositories, block queries and recipient read services. Hidden-owner enter/join events are withheld from friend/member/stranger reads; eligible friends see ordinary events; narrowing the audience revokes old rows; blocks prevent new fanout and hide old rows; the owner retains their own Verse activity. |

The activity tests do not replace the emitters or repositories with prewritten events. Their only injected boundaries are the isolated DB rows, no-op logging, presence, unrelated post filtering and outreach draft guard. Joined publication rows are explicitly supplied to the in-memory query fixture. The normal activity HTTP route independently checks block/profile access before those services (`roraArch/mainController.js:2455`). New realtime emissions are content-free doorbells, followed by the filtered read (`realtimeArch/realtimeEmit.js:87`), so persisted fanout rows alone were **not** reported as a demonstrated client leak. No production RLS/realtime catalog claim is made.

Image generation's supplied tests verify JPEG dimensions, cache reuse and the private-profile fallback. The first run had three 5-second image timeouts and a missing dummy Supabase URL for `recipePublicationShare`. With a dummy loopback-only URL/key and a 30-second test timeout, the unchanged preview suite passes 21/21; the first font/render initialization takes 16.1 seconds on this Mac and reports a missing default Fontconfig file. Subsequent image tests take about 0.15 seconds. The unchanged recipe suite passes 18/18. The other four suites passed 90/90 initially. This is not a production latency measurement or a phone observation. Initial failures are retained in [vitest.txt](evidence/vitest.txt); the successful preview rerun is [here](evidence/vitest-preview-rerun.txt), and the recipe rerun plus all added JS probes are [here](evidence/independent-js-probes.txt) (34 pass, two intended regression failures).

The source-fetch origin/credential/redirect controls pass, but do not close R5. Model/OG privacy checks do not certify third-party apps' actual unfurl rendering. The source's broad API bot classifier still exists; this delta does not change the previously reviewed website in-app-UA rule. No new physical app-first claim is made. Native forwarding and the Android-owned bounded parser/landing work retain the previous review's status. Website sign-up completion itself remains client/release verification; this review checks server redirect containment.

## D9 migration evidence

- Migration SHA-256: `12b004f1d6858f929210a661147409f7550de8f66463beac007ebfb0f590b705`.
- Captured live-definition fixture SHA-256: `444dcd6e344ec896ee52453719871fc54c9d673671139ecb11d7c07e7d53db19`.
- Rollback SHA-256: `e1e809be476e305f443566856c3bdaba01df2a7376fb156efe3ac01386ea7f85`.

The proof executes the captured `authorize_owned_media_v4` before and after the exact SQL. Its synthetic leaf helpers/rows are the supplied fixture's; it is not a fresh production snapshot. With the anchor unchanged, the patch keeps the rest of the captured function; rollback restores its function definition byte for byte. The supplied drift test changes the anchor and proves refusal/transaction rollback; the code does not hash-gate every other part of the live definition. Fresh operator preflight must still inspect the live definition and any Verse-lane changes. D9 is high sensitivity because it changes media authorization. All production application remains in the operator's combined release proposal, with rollback target Railway `8877da0d`; this review grants no application permission.

Docker is unavailable here. Only the proof's disposable-server import was adapted to an isolated embedded PostgreSQL 18.4 cluster on an ephemeral loopback port. [Adapter](disposable-postgres-adapter.mjs); [nine-check output](evidence/d9-local-proof.txt). Every cluster is stopped and removed in `finally`. D8 is unchanged in this bounded delta and retains its previous six-check review evidence.

## Reproducing the added checks

From an archive of exact `7e2350ac`, with dependencies available, copy `preview-probes.test.mjs` to `backend-logic/tests/review7ePreviewProbes.test.mjs`, `activity-controls.test.mjs` to `tests/review7eActivityControls.test.mjs`, the pending-DM proof to `tests/review7ePendingDm.pgproof.mjs`, and the adapter to `tests/helpers/review7eDisposablePostgres.mjs`. Run from `backend-logic`:

```sh
SUPABASE_URL=http://127.0.0.1:1 SUPABASE_SERVICE_ROLE_KEY=isolated-review-only node node_modules/vitest/vitest.mjs run tests/review7ePreviewProbes.test.mjs tests/review7eActivityControls.test.mjs tests/recipePublicationShare.test.mjs --reporter=verbose
node tests/review7ePendingDm.pgproof.mjs
```

These intentionally fail on the three reported defects. Fixture-only secrets/identities are synthetic. No production credentials or `.env` are loaded.

## Remaining scope and preservation

R1/R2 from #417 remain for the server's next unit. Also carry the server's declared unfinished anonymous-picture moderation work and the two Verse-lane contacts below; they are not passed by this review. No phone was used, and no build, install, real social action, production SQL, environment change or deploy occurred. Only review documents, isolated probes and evidence are committed on the iMac branch. No server-complete, installed, or owner-accepted claim is made.

VERSE-LANE FILES TOUCHED: none (review documents only; the reviewed unit2 code delta also changes no Verse-lane files).

VERSE-LANE CONTACT: server #418 reports that `backend-logic/verseArch/verseService.js` member-rail output can identify the anonymous owner (B5-2.09.2), and `/verses/:id/showcase/works/:postId/image` still requires membership for a nonmember DM recipient's cover (B5-2.11.3). Both remain unresolved and need coordinated minimal changes. No Verse-lane branch/worktree was used or inspected.
