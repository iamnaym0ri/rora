# Independent atomic Main delete review — 5 October 2026

Status after authorized repair: **6/6 focused concurrency/API cases passed**.
The Main save handler now uses a serialized service-only RPC and returns 404 if
deletion won. Integrate the SQL fragment and alias cleanup below into the lead's
unapplied deletion migration before deployment. No production/schema application
is claimed by this helper.

Reviewed the lead's uncommitted `delete_owned_main_content_v1` migration,
model integration, focused proof and deployment runner in `rora-p8b-main`.
Reviewed migration SHA256:
`317e4ffbdffd096a7fea5a513eb682c53f82035e8f6e5b1bfabb508eaa28e832`.
No production operation or lead-worktree edit was performed.

## Finding: concurrent save can retain a deleted post snapshot

**P2; reproduced existing defect, not introduced by the new delete RPC.**
`savedContentService.js:62` authorizes the source before the separate insert at
line 105. The new deletion transaction removes existing saves at migration line
31, but that does not serialize a save which was authorized earlier and inserts
after deletion commits.

Reproduction on the isolated current-schema clone, real save route and PostgREST:

1. Create a synthetic public Main post and authorize a second fixture principal.
2. Start `POST /rora/main/saved/toggle` and hold its `POST /saved_content` request
   at the existing proof gateway, after source authorization and before insertion.
3. Call the reviewed `delete_owned_main_content_v1` for the author; it succeeds.
4. Release the delayed insert. The route returns **200 `{"saved":true}`**, and
   `saved_content` retains **one orphan snapshot** for the deleted post.
5. The Saved list returns zero items because current source-authorization
   filtering hides the orphan. No visible-content exposure was reproduced.

The save response is false success and the deleted content snapshot survives.
A narrow fix should take a conflicting parent-row lock and recheck existence
inside the save insertion transaction; a second JavaScript existence check alone
does not eliminate the race. Map a disappeared source to the existing 404 result.
The initial review made no repair; the lead then authorized the bounded fix below.

## Passed review boundaries

- Service-role-only execution, `SECURITY INVOKER`, empty function search path and
  fully qualified owned tables retain backend authority. Inputs reject invalid,
  empty, duplicate and oversized direct RPC sets; exact ownership/Main scope is
  verified after locking and before dependency changes.
- Two independent database connections deleting the same two posts in opposite
  caller order serialize on the sorted parent locks. The first returns both
  rows in caller order; the second returns null without partial effects.
- A concurrent ownership change holding the parent row makes deletion wait;
  after commit, the old owner's deletion returns null and preserves the post
  under the new owner. This proves the locked query rechecks current ownership.
- The one RPC transaction encompasses dependent deletes and the existing media
  cleanup/invalidation triggers. The existing postcommit invalidation dispatcher
  remains unchanged. The lead's 7/7 focused proof already verifies rollback of
  failed single/batch deletion and retained cleanup on provider failure; this
  helper did not repeat or relabel that proof.
- Runner source and rehearsal receipt show new-function baseline enforcement,
  exact manifest/catalog matching, repeat application, rollback, injected failure
  recovery, restrictive grants and the backend service-role RPC verification
  path. No new migration/runner defect was found in this bounded review.

## Independent evidence

`backend-logic/tests/mainDeleteAtomicReview.pgproof.mjs` reads the lead migration
from the explicit `RORA_DELETE_REVIEW_SQL` path and applies it only to a new
configuration-only clone. It does not copy or commit a duplicate migration.
Real SQL, Express save routes and PostgREST run against synthetic principals;
session authentication alone is doubled. The test tears down its own database
and PostgREST container.

Initial result: **2 passed, 1 failing regression assertion**, 3.8 seconds.
The failed assertion is the orphan-snapshot finding above, not an infrastructure
failure. Its original JSON/text logs are preserved. The test now covers six cases
and defaults to the integrated deletion migration; the environment override is
available for the combined pre-commit rehearsal.

Evidence files remain at:
`docs/reports/phase8b-product-readiness-inbox-contract-2026-10-05-evidence/delete-atomic-review.json`
and the adjacent `.txt` log. The coordinator's lead owns production deployment,
schema application and the combined status receipt.

## Authorized save repair and alias reproduction

`savedContentService.js` retains the existing source-authorization check and
canonical Main snapshot construction. For a resolved Main source only, it calls
`save_main_content_v1`. A missing source returns false and maps to the established
404 `Content not found`; normal successful save/unsave responses stay unchanged.
Non-Main saved surfaces continue using their existing insertion path.

The RPC takes a `FOR KEY SHARE` parent-row lock until the save transaction commits.
That conflicts with deletion's `FOR UPDATE`/DELETE lock. If deletion commits
first, insertion rechecks and refuses the missing source. If saving commits first,
the waiting delete sees and removes the committed snapshot. The RPC is
`SECURITY INVOKER`, uses an empty search path, allows execution only by
`service_role`, and takes the authenticated user and canonical field values from
the existing service. It does not expose a new public client endpoint.

Canonical Main packets use `main_post`/`main_tweet`
(`mainContentContract.js:237`). Generic packet saving forwards the packet type
unchanged (`contentPacket.js:110`); generic feed/save status uses `post`/`tweet`
(`contentDeliveryService.js:313`), and Main share contracts also use `post`.
No physical Main UI alias-save usage is claimed. The actual existing save API
accepts all seven `savedPostId` aliases against a Main post. Real route calls
confirmed 200 for each, then the original deletion predicate left five orphan
snapshots: `post`, `tweet`, `verse_post`, `verse-post`, `verse_media`.

The exact locked Main IDs make cleanup widening safe: these seven types already
resolve to `rora_posts` under the existing authority, and a globally unique post
ID cannot simultaneously belong to another Verse post. No new content-type
interpretation is introduced. Replace only the deletion predicate with:

```sql
AND content_type IN ('main_post', 'main_tweet', 'post', 'tweet', 'verse_post', 'verse-post', 'verse_media');
```

Append this fragment inside the lead migration's transaction, before its schema
reload notification. This report is the helper handoff, not a separate migration:

```sql
CREATE OR REPLACE FUNCTION public.save_main_content_v1(
  p_user_id bigint, p_post_id bigint, p_content_type text,
  p_title_snapshot text, p_media_snapshot jsonb, p_nav_target jsonb)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR p_post_id IS NULL OR p_post_id <= 0
    OR p_content_type IS NULL
    OR p_content_type NOT IN ('main_post','main_tweet','post','tweet','verse_post','verse-post','verse_media') THEN
    RETURN false;
  END IF;
  PERFORM p.id FROM public.rora_posts p
    WHERE p.id=p_post_id AND p.verse_type IS NULL FOR KEY SHARE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.saved_content (
    user_id,content_id,content_type,source_verse_key,source_subaccount_id,
    title_snapshot,media_snapshot,author_username,author_pfp,nav_target)
  VALUES (
    p_user_id,p_post_id::text,p_content_type,NULL,NULL,
    p_title_snapshot,p_media_snapshot,NULL,NULL,p_nav_target);
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb) TO service_role;
```

Add `DROP FUNCTION IF EXISTS public.save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb)`
to the existing rollback, after reverting callers. Include the second function in
the lead's catalog/grant/rehearsal manifest and backend-runtime check. A safe
runtime invocation with negative user/post IDs and null optional fields returns
false before reading or writing data.

Combined-SQL verification: **6/6 passed, zero failures/skips**, 3.4 seconds.
The expanded proof covers both save/delete orderings, overlapping reverse-order
deletes, ownership changes, all accepted aliases, canonical snapshots overriding
forged client fields, normal save/unsave, non-Main fallback and restrictive grants.
The first fix run passed 5/6 and reproduced the five alias leftovers; final SQL
with the widened exact-ID predicate passed all six. Both intermediate and final
evidence are retained as `delete-save-first-fix.*` and `delete-save-fixed.*` beside
the original review evidence. Test/handler syntax and `git diff --check` passed.

The private combined SQL was used only in the disposable clone and is not a new
durable migration. The final JSON evidence records its SHA256. The lead must
rehearse/apply the integrated two-function migration, update bound legal-source
fingerprints for `savedContentService.js`, and include this helper's scoped
commit in its source/status receipt. Existing RPC rollback/deployment order still
applies. No frontend code was changed.
