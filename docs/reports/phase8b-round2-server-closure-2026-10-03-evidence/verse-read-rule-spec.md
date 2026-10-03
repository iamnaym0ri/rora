# R2: what Main routes should apply to a Verse post (spec, 2026-10-03)

This was a read-only investigation. The code was read in worktree `/home/iamnaym0ri/projects/rora-p8b-r2` at `d591b799` (origin/main), and all paths below are relative to `backend-logic/`. Production was queried on 2026-10-02 through `roq.mjs` inside a READ ONLY transaction, and only counts and ids were read. No message bodies, comments, emails, tokens or media URLs were read.

Three production SQL definitions were copied to the scratchpad and are quoted below:
- `scratchpad/r2_authorize_owned_media_v4.prod.sql`
- `scratchpad/r2_verse_feed_candidates_v1.prod.sql`
- `scratchpad/r2_q_counts.sql`

---

## 0. What the current `readableVersePosts` lets through

Current code (`roraArch/services/mainPostAccess.js:26-51,67-69`): a Verse row is added to the result **before** `moderate()` runs, and is never filtered by it.

```js
// mainPostAccess.js:43-50
if (!NUMERIC_VERSE_ID.test(id)) return true;                       // name-keyed: unconditional
const verse = byId.get(id);
if (!verse || String(verse.status || '').toLowerCase() !== 'active') return false;
if (verse.visibility === 'public') return true;
return Number(verse.owner_user_id) === viewer || memberOf.has(id);
// mainPostAccess.js:67-69  (Verse rows bypass moderate(); canReadMainPost() is false for them, mainPostAudience.js:12)
for (const row of await readableVersePosts(rows.filter(r => r.verse_type != null), viewerId, database)) result.set(String(row.id), row);
```

| Gap | What is skipped for Verse posts on Main routes | Live in production (2026-10-02) |
|---|---|---|
| G1 | Moderation: `moderation_subject_state` subject `post`, including publication holds | **13** name-keyed `aesthetics` posts are `quarantined/pending_review`. Main routes still answer 200 for them and still accept comment and like writes. They have 0 comments, 0 likes and 0 saves today. |
| G2 | Post-level visibility (`private` / owner_only, members tier, Reader archive) | **4** `private` Reader works in an active **public** self-Verse can be reached and written to by *any* signed-in account. **3** private works in an unlisted Verse can be reached by its other members. **11** private works in invite-only Verses have no other members yet. |
| G3 | Block relations (`allowed_contact_content_v1`) and account lifecycle (`lifecycle_hidden_subjects`) | 0 blocks exist. The 3 posts by hidden accounts are in discarded Verses, so they are already denied. |
| G4 | `accountPrivate` with the mutual-follow rule | 0 private accounts (`verse_user_settings` and persona `acc_settings`). |
| G5 | Age / classification (mature, prohibited) | 0 posts carry `contentWarning=true` or `contentClassification`, and `media_content_restrictions` has 0 rows. Exposure would be 1 minor plus 19 unknown-age active members. |
| G6 | Platform containment (quarantine) | 0 rows in `verse_platform_containment`. |
| G7 | Name-keyed posts pass with no Verse resolution or availability check | All 3,221 resolve to predefined Verse 1 (active, public), so there is no exposure beyond G1. |
| G8 | Verse availability checks status only, not owner-hidden or `verse` moderation | 0 Verses have a hidden owner and 0 have `verse` subject rows. |

---

## 1. Q1: how the Verse product's own read paths decide

### 1.1 Routes (`verseArch/verseController.js`)

| Route | Handler | Gates actually applied |
|---|---|---|
| `GET /verses/feed` (530) | `getFeed` → `serveFeedFromCandidates` (verseService.js:11434) | persona; SQL `verse_feed_candidates_v1` (moderation, template-path visibility); `filterPostsByPrivateAccess` (lifecycle, block, accountPrivate) at 11599; `applyContentAccess` (age) at 11662 |
| `GET /verses/feed/item` (533) | `getFeedItem` (12834) → `servePostFocusFromPrimitives` (12729) | persona; SQL `verse_post_detail_v1`; `filterPostsByPrivateAccess` at 12765. **No age gate and no self-Verse tier or archive check.** |
| `GET /verses/posts` (440) | `getVersePosts` (8342) | persona; `fetchSelfVerseFeedPool` → `filterSelfVersePostsByVisibility` (tier and archive); `filterPostsByPrivateAccess`; `applyContentAccess` at 8399. **No moderation**: the v2 pool RPC has no moderation predicate. |
| `GET /verses/aesthetic/posts/get` (562) | `getAestheticPost` (14128) | `resolvePostPrivateAccess`; `filterSinglePost` (14171); `guardSingleContent` (14179) |
| `POST /verses/posts/:id/like` (443), `GET` and `POST /verses/posts/:id/comments` (565, 568), `GET /verses/posts/:id/watch` (576), `POST /verses/posts/:id/view` | `likeVersePost` (14192), `getVersePostComments` (14379), `createVersePostComment` (14427), `getWatchPostItem` (13067), `viewVersePost` (14646) | `resolvePostPrivateAccess` and `filterComments` (14418). **No age gate and no post moderation.** In practice these are author-only; see 1.11. |
| Reader `/verses/:id/reader/*`, Showcase `/verses/:id/showcase/*` | `resolveReaderRuntimeAuthority` (readerRuntimeService.js:280), `resolveShowcaseRuntimeAuthority` (showcaseRuntimeService.js:219) | active membership required; tier list; `applyContentAccess` / `guardSingleContent` in readerRoutes.js:79,93 and showcaseRoutes.js:134,146,194,206 |
| `GET /verses/showcase/public/:slug/wall` and `/works/:id` | `resolvePublicShowcaseContext` (showcaseRuntimeService.js:279) | `verses.visibility='public'` only; `visibility='public'` works only; anonymous age treatment |

### 1.2 Persona gate: a viewer needs a persona to reach any of the routes above

`ensureSubaccount(ctx)` (`verseArch/shared/verseRuntimeContext.js:130`) calls `verseModel.fetchSubAccountUser` (`verseModel.js:420`).

- **Self-Verse** (request carries a `verseId`), Mode 2 at line 460: `verse_memberships ... .eq("user_id", userId).eq("verse_id", verseId).eq("status", "active")`. With no membership, the subaccount is null and the route returns `404 "No subaccount found"`. **In the Verse runtime a non-member cannot read any self-Verse post, even in a public Verse.** The one exception is the Showcase public wall.
- **Predefined** (no `verseId`): exactly one `verse_sub_accounts` row with `versetype = verseType`.

### 1.3 Containment

```js
// verseController.js:123-127 ; verseContainmentGate.js:334-350
router.use(containmentRouterGate({ accessClass: ACCESS_CLASS.RUNTIME, leadingSegment: true, pathPrefixes: ["enter"] }));
```

- The Verse id is read from `/:id/...`, `/enter/:id`, or `req.query/body.verseId` (`verseIdFromRequest`, line 306).
- RUNTIME blocks only `quarantined` (`verseAccessRegistry.js:109`). DIRECT_ENTRY also blocks only `quarantined` (line 104).
- `containmentFor` fails **open** on a store error and caches "not contained" for 15 s (verseContainmentGate.js:181-215).
- Main's `/content/:postId/*` routes carry no Verse id, so the Main mount gate (`mainController.js:246-249`, DIRECT_ENTRY, prefixes `verses` and `profile/verses`) **never fires for them**.
- Precedent for a post-keyed call-site gate: `assertShareTargetNotContained` (`shareArch/shareService.js:816-828`) uses `blockStatesFor(ACCESS_CLASS.DIRECT_ENTRY)`.

### 1.4 Moderation: Verse posts use subject `post`; Verse comments use `comment`

- `subjectNormalizer.js:48-50`, `normalizeVersePost`: `subject_type: SUBJECT_TYPES.POST, origin_architecture: ORIGIN_ARCH.VERSE`. Comments use `SUBJECT_TYPES.COMMENT` (line 74). There is **no `verse_post` subject type** (`moderationArch/shared/contracts.js:13-22`).
- Verse comments are written through `moderateSharedContent("comment", …, { originArch: verseType ? "verse" : "main" })` (`shared/sharedModels.js:241-246`) and then `moderateVerseInternalContent`. When the Verse owner turns moderation assist off, only the platform floor runs (`moderationHooks.js:136-161`). The read side does not change.
- In production, `moderation_subject_state` has `post/verse`: 3,209 visible+clean and 13 quarantined+pending_review; `comment/verse`: 12 visible.

The SQL predicate in both `verse_feed_candidates_v1` (prod lines 81-88) and `verse_post_detail_v1`:

```sql
LEFT JOIN public.moderation_subject_state m ON m.subject_type = 'post' AND m.subject_id = p.id::text
...
AND (m.visibility_state IS NULL OR m.visibility_state = 'visible')
```

In Node, `getAestheticPost` calls `filterSinglePost(post, userId)` (subject `post`). The comment lists `getVersePostComments`, Showcase and Reader discussions call `filterComments` (subject `comment`).

The read filter (`moderationArch/moderation/readFilter.js:188-239`) behaves as follows:

| State | Normal viewer | Author (owner) |
|---|---|---|
| `removed` | stripped shell | redacted, `moderationState: 'removed'` |
| `quarantined`, or `pending_review` | `null` | annotated as `under_review_notice` |
| `soft_hidden` | `null` | annotated as own content |

`filterContentList` also applies `filterContactContent` (blocks) and `filterLifecycleContent` first (readFilter.js:45-46).

### 1.5 Publication holds

The write-time gate (`moderationArch/moderation/publicationGate.js:20-27`) returns one of three outcomes. HELD means "insert, but not readable": `metadata.moderationGate.hold` is set and a trigger writes the state. From production `rora_post_publication_hold_v1()` (AFTER INSERT on `rora_posts`):

```sql
IF NEW.metadata IS NULL OR NEW.metadata->'moderationGate'->'hold' IS NULL
   OR NEW.metadata->'moderationGate'->'hold' = 'false'::jsonb OR NEW.metadata->'moderationGate'->'hold' = 'null'::jsonb THEN RETURN NULL; END IF;
INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, verse_type, owner_user_id, owner_subaccount_id,
  visibility_state, decision_state, reason_codes, metadata)
VALUES ('post', NEW.id::text, CASE WHEN NEW.verse_type IS NULL THEN 'main' ELSE 'verse' END, NEW.verse_type, NEW.user_id, NEW.verse_subaccount_id,
  'soft_hidden', 'pending_review', ...) ON CONFLICT (subject_type, subject_id) DO NOTHING;
```

So a held Verse post is simply a `post` subject in `soft_hidden/pending_review`, and every moderation predicate above covers it. There is no separate "published" column. Production has 0 posts with `moderationGate`.

### 1.6 Post-level visibility

The persisted vocabulary is `rora_posts_visibility_check`: `public | followers | verse_only | private`. No code writes `verse_only`. Production Verse posts are only `public` (3,240) and `private` (32), and all 32 private ones are self-Verse Reader works (`reader.kind='work'`).

The self-Verse policy is pure (`verseArch/shared/selfVerseVisibilityPolicy.js`):

```js
// :10-16
if (normalized === "public") return PUBLIC;
if (normalized === "followers" || normalized === "members") return MEMBERS;
if (normalized === "private" || normalized === "owner_only") return OWNER_ONLY;
return null;                                   // NOTE: 'verse_only' → null → UNKNOWN_VISIBILITY → deny
// :41-63
if (!visibility) return { canView: false, reason: "UNKNOWN_VISIBILITY" };
if (selfVersePostArchivedAt(post)) return options.includeArchivedOwner === true && isOwner ? {canView:true} : {canView:false, reason:"ARCHIVED"};
if (visibility === PUBLIC) return { canView: true };
if (visibility === MEMBERS) return viewer.isActiveMember === true ? {canView:true} : {canView:false};   // no author exception
return isOwner || isAuthor ? {canView:true} : {canView:false, reason:"OWNER_ONLY"};                       // Verse owner OR author
```

The viewer is assembled in `verseContentSubstrate.js:39-64`, `resolveSelfVerseViewer`: `if (!verse || verse.is_predefined === true || !membership) return null;`. The Verse lookup is `fetchVerseById` (non-terminal statuses, verseModel.js:3395-3404) and the membership lookup is `fetchActiveMembership` (`status='active'`, :3856). Callers:
- `fetchAuthorizedSelfVersePost` (:116)
- `filterSelfVersePostsByVisibility` (:88)
- `resolvePostPrivateAccess` (verseService.js:7838-7852), only when `verse_id` is numeric

Other visibility paths:
- **Predefined / template path, SQL** (feed and detail): `AND (p_verse_id IS NOT NULL OR p.visibility IS NULL OR p.visibility = 'public' OR p.user_id = p_user_id)`. Non-public predefined posts are therefore visible only to their author.
- **Reader and Showcase tiers**: the owner sees `public, followers, members, private, owner_only`; a member sees `public, followers, members` (readerRuntimeService.js:988-990, showcaseRuntimeService.js:416-420). The Showcase public scope sees `['public']`.
- **Showcase work discussion** reuses `evaluateSelfVersePostVisibility` (showcaseRuntimeService.js:590-594) plus blocks and `filterComments` (:1471-1475). It deliberately exposes no anonymous reads (:1390).

### 1.7 Per-user privacy (`accountPrivate`)

`verseService.js:7663-7699`, `buildPrivateAccessState`:

```js
const isMutualFollowing = viewerFollowsTarget && targetFollowsViewer;   // persona acc_settings.following, both ways
const accountPrivate = isAccountPrivate(targetSettings);                // privacy.accountPrivate
const canViewPrivateContent = isSelf || !accountPrivate || isMutualFollowing;   // :7678
```

Where the setting is read:
- Feed (`filterPostsByPrivateAccess`, :7776-7834): `verse_user_settings(user_id, verse_type)` when the type is not `self-verse`, otherwise the persona's legacy `acc_settings.settings|verse_settings` (:7737, verseModel.js:303-321).
- Single post (`resolvePostPrivateAccess`, :7836): `getVerseSettingsForSubAccId` (verseModel.js:358). It returns null when the persona versetype differs from the request type.

The same rule is copied on the Main side:
- `contentDeliveryService.filterPrivateAccountPosts` (:523)
- `feedInteractionService.recipientsCanViewSharedVersePost` (:111)
- `reliability/reliableCommentAccess.js:18-25`

### 1.8 Blocks and lifecycle

- `filterContactContent` (`roraArch/services/contactBoundary.js:4-13`) calls `allowed_contact_content_v1`, which calls `contact_allowed_v1(a,b)` = `a IS NOT NULL AND b IS NOT NULL AND NOT EXISTS(user_blocks kind='block' either direction)`. For an anonymous viewer it returns the items unchanged.
- `filterLifecycleContent` (`roraArch/models/lifecycleVisibility.js:19-23`) calls `lifecycle_hidden_subjects(type, ids)`: account hidden or deletion pending, plus `copyright_use_restrictions`.
- Applied in Verse paths at verseService.js:7781 (lists) and 7837 (single post: blocks only).

### 1.9 Age and maturity

`roraArch/contracts/contentEligibility.js`:

```js
// classifyContent :73-79
const authorWarning = metadata?.contentWarning === true; const enforced = readEnforcedClassification(metadata); // general|mature|prohibited
const effective = enforced && RANK[enforced] >= RANK[fromAuthor] ? enforced : fromAuthor;
// viewerEligibility :111-123  (anonymous / unknown birthday / invalid → mayViewMature:false; isAdult = !status.isMinor, derived from date)
// mayAccess :137-144
if (effective === "prohibited") return { allowed: false, reason: "prohibited_content" };
if (effective === "mature" && !eligibility.mayViewMature) return { allowed: false, reason: eligibility.reason || "mature_content_restricted" };
```

Enforcement in `roraArch/services/contentAccessService.js`:
- **Lists**, `applyContentAccess` (:98-156): restricted items become `restrictedPlaceholder` (`{id, cursor, restricted:true, contentUnavailable:true}`). A failed classification read withholds content only from viewers who may not see mature material.
- **Detail**, `guardSingleContent` (:167-189): returns `null`, and the caller answers its own 404 (e.g. getAestheticPost:14177-14183: "Deliberately the same 404").
- There is **no author exception** in either.
- `req.viewerEligibility` is attached by `middlewares/requireAuth.js:84-92`.

Where it is applied in Verse: feed, `/verses/posts`, saved posts (16644), `aesthetic/posts/get`, Reader and Showcase. It is **not** applied on `feed/item`, like, comments or watch.

### 1.10 Verse status

- Self-Verse viewer: non-terminal (excludes `archived, discarded, deleted, removed`; `lifecycle/verseLifecycleStatus.js:46-58`).
- `verse()` entry requires `status === 'active'` (verseService.js:7977).
- Preview allows `active | dormant` (`contracts/versePreviewAccess.js:13`).

### 1.11 Defect: `get_verse_post` returns only the viewer's own post

```sql
-- production public.get_verse_post(integer,bigint)
select * from rora_posts where id = p_post_id and user_id = p_user_id and scope = 'verse';
```

This was probed read-only: called by the author it returns the row; called by anyone else, `SELECT *` returns one all-NULL row. PostgREST therefore hands back `{id:null,…}` or `null`.

- `resolvePostPrivateAccess` then runs `allowed_contact_content_v1(viewer,'post',['null'])`, which returns `[]`, so the route answers `404 "Post not found"`.
- So `/verses/posts/:id/{comments,like,watch,view}` and `/verses/aesthetic/posts/get` are **author-only** in production (`verseModel.getVersePost` → `shared/sharedModels.js:481-489`).
- Main is where non-authors actually interact. In the captured HTTP windows, `GET /rora/main/content/:id/interactions` appears 3,487 times and `/verses/posts/:id/comments` 0 times.

### 1.12 Other Main-side Verse-post authorities to reuse

- `reliability/reliableCommentAccess.js:6-30`: the most complete existing encoding of the Verse rule. It checks `verse.status==='active'`, `subjectVisible('post')`, author account eligible, blocks with author **and** Verse owner, membership or owner, persona, non-author deny on `private|owner_only`, and accountPrivate with mutual follow.
  - Caveat: `.eq('verse_id', post.verse_id)` throws for name-keyed ids.
  - Caveat: `subjectVisible('verse_profile', verse.verse_id)` uses the persona-profile id space. 9 persona ids equal real Verse ids today (all visible).
- `contentDeliveryService.getJoinedVerseFeed` (:86): seats in non-terminal Verses, `filterPrivateAccountPosts`, then `annotatePacketsForFeed` (moderation, blocks, lifecycle). It has **no post tier and no age gate**.
- `shareService` VERSE_POST case (:858-866, `isVersePostShareable` :343-361): post `public`, not Reader-archived, plus containment. It does **not** check Verse visibility, moderation or age. It is anonymous.

---

## 2. Q2: the bytes authority for Verse-post media

`authorize_owned_media(uuid,bigint)` is simply `SELECT * FROM authorize_owned_media_v4(p_id,p_viewer)`.

**Object-level checks** (prod lines 10-21):
- the object must not be deleted
- `media_account_unavailable_v1(owner)` and `media_account_unavailable_v1(viewer)` must both be false. That function is `account_is_hidden` OR an active deactivation request OR a `user` moderation state that is not visible.
- no erasure-ledger entry or non-live storage fence
- not copyright-restricted
- the owner must exist in `rora`
- no `user_blocks kind='block'` between owner and viewer

**The `rora_posts` branch** (prod lines 36-47):

```sql
FOR r IN SELECT p.*, v.verse_id resolved_verse_id,
    CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status, v.visibility verse_visibility
  FROM rora_posts p LEFT JOIN verses v ON v.verse_id = media_resolve_verse_v1(p.verse_id, p.verse_subaccount_id, p.user_id)
  WHERE p.user_id = o.owner_user_id AND (media_value_references_v1(p.media,o) OR ...metadata->'media'... OR ...metadata->'attachments'...) LOOP
 bound := true;
 IF copyright_use_restricted_v1('rora_posts', r.id::text, o.id) THEN CONTINUE; END IF;
 IF (r.verse_id IS NOT NULL AND r.verse_status IS DISTINCT FROM 'active')
    OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='post' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
 IF r.verse_id IS NULL OR r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active') THEN
   allowed := allowed OR p_viewer = o.owner_user_id
     OR (r.visibility='public' AND NOT EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=r.user_id AND st.verse_type=r.verse_type AND st.settings#>>'{privacy,accountPrivate}'='true'))
     OR (r.visibility IN ('verse_only','followers') AND EXISTS(active membership of p_viewer in resolved_verse_id))
     OR (r.verse_id IS NULL AND r.visibility='followers' AND friend);       -- friend rule: Main posts only
 END IF;
END LOOP;
```

Helper functions, verbatim from production:
- `media_verse_is_available_v1(v)` = `status='active' AND (is_predefined OR NOT account_is_hidden(owner_user_id)) AND NOT EXISTS(moderation_subject_state subject_type='verse' AND visibility_state<>'visible')`. service_role does **not** have EXECUTE on it.
- `media_resolve_verse_v1(label, persona, author)` (service_role has EXECUTE):
  - It needs an active persona owned by the author. If there is none, it returns NULL, the Verse counts as 'unavailable', and the object is denied.
  - A numeric label must equal the persona's Verse, or a predefined Verse whose canonical template matches the persona.
  - A name label is mapped to its canonical type (`aesthetic`→`aesthetics`, plus `media_legacy_context_aliases`, which has exactly one row today: `grunge → aesthetics`). It then needs exactly one predefined Verse of that type.

So for a Verse post the bytes function requires:
1. The resolved Verse is available.
2. The post's `post` subject is visible. This applies to the author too, and one bad parent denies the whole object (RETURN).
3. The Verse is public, or the viewer is an active member. An author who has left a non-public Verse is denied.
4. Then one of:
   - the viewer is the author
   - a public post by an author who is not private
   - a `verse_only|followers` post and the viewer is a member (no accountPrivate check)
5. There is no Verse-owner exception, no mutual-follow exception, no containment check, no Reader-archive check, and no age check in SQL.

**Age around it** (`mediaArch/ownedMedia.js:50-72`): `resolveMediaDelivery` first tries anonymous authority (`viewerId:null`).
- If the object is allowed and `restrictionForObject` (`mediaRestrictions.js:108-125`; `media_content_restrictions` by bucket and object_key; a lookup error counts as `'mature'`) finds no row, the bytes are public and cacheable.
- Otherwise it needs a session (`validateSessionUser`), re-runs the SQL with the viewer, then applies `viewerMayHaveRestrictedMedia(userId, restriction)` (:14-21):
  - `prohibited` → false for everyone
  - otherwise → `viewerEligibility(rora AGE_STATUS_COLUMNS).mayViewMature`, failing closed
- The decision is re-checked in `beforeResponse` (:93-102). `publicDelivery:false` makes the cache private.

Restriction rows are written by `recordPostMediaRestriction` (`mediaRestrictions.js:71`) on Verse create and update (verseService.js:13734, 14045; from the author warning) and on Main create (mainContentService.js:262). Repairs and backfills go through `scripts/reconcileMediaRestrictions.mjs`. **No code writes `metadata.contentClassification` today.**

---

## 3. Q3: predefined name-keyed posts

**Production:**
- `aesthetics`: 3,187 posts, `grunge`: 34 posts. All have `verse_type='aesthetics'`, all are `public`, and all have an active persona with versetype `aesthetics`.
- Every one resolves to predefined Verse 1 through `media_resolve_verse_v1` (the alias covers `grunge`), and Verse 1 is available, `public` and `active`.
- **The bytes authority does not treat them as an 'unavailable' Verse**, so their public bytes are served to anyone, including anonymous viewers.
- In practice only the 34 `grunge` posts have gateway-served bytes (82 `media_storage_references`, all owned).
- The 3,187 `aesthetics` posts are seed posts from one account whose media are third-party stock URLs (Pexels, Openverse, Unsplash) that Rora does not gate at all. That includes the 13 quarantined ones.

**Live routes that serve them:**
- `/verse/aesthetics` → `/verses/feed` with `verseType=aesthetics`. `resolveCandidateVerseId` (verseService.js:11308) maps predefined Verse 1 to `p_verse_id NULL`, so the template scope `author_sa.versetype='aesthetics'` applies, with moderation and public-or-own filters.
- `/verses/feed/item` (`verse_post_detail_v1`)
- Main joined-Verse feed: `verse_type IN (predefinedKeys)` (contentDeliveryService.js:199-207)
- Main interaction routes: name-keyed rows pass `readableVersePosts` unconditionally
- `/s/verse_post/:id`

**Not served:**
- The Verse product's own `/verses/posts/:id/comments|like` for non-authors (1.11).
- Reliable (Idempotency-Key) comment writes: `reliableCommentAccess` queries `verse_id='aesthetics'` against a bigint column.

---

## 4. Q4: which moderation helper applies on Main

- **`filterPosts(rows, viewerId)` (`moderationHooks.js:370`) is correct for Verse posts.** They are subject `post` (1.4), the trigger writes `post`, both Verse SQL readers use `subject_type='post'`, and `getAestheticPost` itself calls the single-row form `filterSinglePost` (:380).
- There is **no Verse-specific post read filter**. The Verse-specific ones are `filterVerseDmMessages` and `filterVerseChatMessages`; `moderateVersePost` and `moderateVerseInternalContent` are write-time only.
- `filterPosts` also brings blocks and lifecycle (readFilter.js:45-46).
- Keep the existing post-step in mainPostAccess.js:72: `if (row._moderation?.moderationState && row._moderation.moderationState !== 'visible') continue;`. It denies `removed`, `quarantined` and `soft_hidden` (holds) to the author as well, matching the bytes RETURN.
- **`filterComments` already applies comment-level moderation, blocks and lifecycle** on `GET /content/:id/interactions` (mainContentService.js:543) and `GET /feed/posts/:id/interactions` (feedInteractionService.js:498). For normal viewers, removed comments come back as stripped shells (`_removed:true`).
- Likers lists (`getLikeActors`, mainContentService.js:745) are not block-filtered. That is out of scope here.
- Main `createInteraction` labels the moderation origin of Verse-post comments as `"main"` (mainContentService.js:624). The edit path uses `post.verse_type ? "verse" : "main"` (:708), and V2 does the same (feedInteractionService.js:381). The subject stays `comment`, so the read filter is unaffected, but the Verse owner's assist setting is skipped.

---

## 5. Q5: mature content and minors

**Where "mature" is recorded:**
- `rora_posts.metadata.contentWarning === true`: the author's "Mark as NSFW". It is read with `readContentWarning` and `isSensitiveMetadata` (`verseArch/contracts/contentWarning.js:23-43`).
- `rora_posts.metadata.contentClassification ∈ {general, mature, prohibited}`: moderation-only, never lowered by authors (`mergeClassification`), and no writer exists today.
- `media_content_restrictions(bucket, object_key, classification ∈ {mature, prohibited}, post_id, updated_at)`: the byte fence. There is **no `post_media_restrictions` table**.
- Viewer age: `rora` `AGE_STATUS_COLUMNS = "birth_date, birth_date_enc, age_band, is_minor, eligibility_review_required"` (`ageRepresentation.js:30`). Adulthood is derived from the date on each read. `is_minor` can be stale.

**What Verse feeds do for minors and unknown-age viewers:**
- Lists (feed, `/verses/posts`, saved, Reader, Showcase): mature and prohibited items become `restrictedPlaceholder`s. A classification-read failure also gives placeholders.
- Adults get `sensitive` (blurred unless `feed.showSensitive`). Prohibited is a placeholder for everyone.
- Detail routes (`aesthetic/posts/get`, Reader and Showcase detail): 404.
- Gaps: `feed/item`, like, comments and watch apply no age gate. The public Showcase treats every caller as anonymous, so mature works are withheld from all.

**What a minor member should get on Main for a mature Verse post:** nothing. Treat it as unreadable everywhere `visiblePostReferences` decides:
- `GET .../interactions`, `GET .../likes`, `POST .../like`, `POST .../interaction`, edit and delete → `404 {"error":"Content not found"}` (V2: `"Post not found"`)
- `toggleSave` → 404
- DM share send → 404 if the sender **or any recipient** may not see it
- DM card refresh → `"Shared content is unavailable."`
- Saved list, inbox and friend activity → the row is omitted

This uses the same refusal shape as an audience denial, as `getContent` (mainContentService.js:390-397) and `getAestheticPost` do, so existence is not confirmed. Unknown-age viewers count as minors. There is no author exception: a minor author of a mature post is also refused. Prohibited content is refused to everyone. Bytes: refused through restriction rows (§2).

---

## 6. Q6: production counts (read-only, 2026-10-02)

Verse posts total **3,272**. All have `scope='verse'` and none has a null persona. Crosstab from `r2_q_counts.sql`:

| Key | Verse visibility / status | Post visibility | Moderation | Mature / prohibited restriction | Gate hold | n |
|---|---|---|---|---|---|---|
| name | predefined (Verse 1: public, active) | public | quarantined / pending_review | no / no | no | 13 |
| name | predefined | public | visible | no / no | no | 3,208 |
| numeric | public, predefined (Verse 1), active | public | visible | no / no | no | 1 |
| numeric | public self, active | private | none | no / no | no | 4 |
| numeric | unlisted, active | public | none | no / no | no | 4 |
| numeric | unlisted, active | private | none | no / no | no | 3 |
| numeric | invite_only, active | public | none | no / no | no | 14 |
| numeric | invite_only, active | private | none | no / no | no | 11 |
| numeric | invite_only, discarded | private | none | no / no | no | 14 |

- Held or unpublished (`metadata.moderationGate.hold`): **0**.
- Non-visible states: **13**, all `quarantined/pending_review` name-keyed `aesthetics` seed posts.
- `contentWarning=true`: 0. `contentClassification` present: 0. `media_content_restrictions`: 0 rows.
- Containment rows: 0. Private accounts: 0 in `verse_user_settings` and 0 in personas. `user_blocks` of kind block: 0.
- Verse posts by hidden accounts: 3, all in discarded Verses.
- Self-Verse posts carry `verse_type='self_verse'`, but their personas have versetype `aesthetic_club` (49 posts).
- Verses: public/active 10 self + 4 predefined; unlisted/active 6; invite_only/active 43; terminal 21.
- Memberships: 76 owner/active, 15 member/active (self), 35 member/active (predefined).
- Accounts: 43 total; 1 `is_minor`; 31 with no birthday (19 of them active members).

---

## (a) THE RULE

### Definitions (for a Verse post P, where `verse_type IS NOT NULL`, and a viewer V that is a user id or null)

- **R (resolved Verse)** = `media_resolve_verse_v1(P.verse_id, P.verse_subaccount_id, P.user_id)`, the exact function the bytes use, which service_role may execute.
  - In batch form: numeric `verse_id` gives that `verses` row; a name label gives the single predefined Verse of `canonical(alias(label))`.
  - Both forms require P's persona to exist, belong to P's author, have `deactivated_at IS NULL`, and be scoped to R.
  - If nothing resolves, P is unreadable for everyone.
- **member(V,R)** = `V > 0 AND (V = R.owner_user_id OR verse_memberships(verse_id=R, user_id=V, status='active'))`. This is the current `readableVersePosts` definition.
- **participant(V,R)**:
  - self-Verse: member(V,R) with an active persona in R (`membership.subaccount_id` set, persona not deactivated), or V is the Verse owner
  - predefined: V has an active persona whose canonical versetype is R's template
- **E(V)**:
  - `req.viewerEligibility` when the caller passes it
  - otherwise `viewerEligibility(rora.select(AGE_STATUS_COLUMNS).eq('id',V))`; a lookup error means `mayViewMature:false`, as in `viewerMayHaveRestrictedMedia`
  - V null → anonymous

### READ: `VerseReadable(P, V)`. Every step must pass. Any failure gives the route's not-found.

1. **Resolution.** R exists and P's author persona is valid (above).
2. **Verse available** (all viewers, including author and owner). Use the semantics of `media_verse_is_available_v1(R)`:
   - `R.status='active'`
   - `R.is_predefined OR NOT account_is_hidden(R.owner_user_id)`
   - no `moderation_subject_state(subject_type='verse', subject_id=R, visibility_state<>'visible')`

   service_role cannot execute that function. Either port it to JS (three reads, batched per page) or add a batched SQL wrapper. Use subject `verse`, not `verse_profile`.
3. **Containment.** Deny if R's containment state is in `blockStatesFor(ACCESS_CLASS.DIRECT_ENTRY)` = `['quarantined']`. Check all distinct Verses on a page with one `containedVerseIds({states})` call (`verseContainmentGate.js:218`). It fails open by design. `restricted` passes, as on every other DIRECT_ENTRY surface (share links, the Main mount).
4. **Verse audience.** `R.visibility === 'public' OR member(V,R)`. Unlisted is **not** public. This step is unchanged from today and comes before the author exception, so an author who left a non-public Verse is refused, as in the bytes.
5. **Post tier.**
   - Deny if `selfVersePostArchivedAt(P)` (Reader soft-archive). Default `includeArchivedOwner=false`.
   - If V is P's author, pass.
   - Otherwise normalize `public` → PUBLIC; `followers | members | verse_only` → MEMBERS; `private | owner_only` → OWNER_ONLY; any other value → deny.
   - For a **self-Verse**: PUBLIC passes; MEMBERS needs member(V,R); OWNER_ONLY needs V = R.owner_user_id. Reuse `evaluateSelfVersePostVisibility(P, { userId:V, ownerUserId:R.owner_user_id, isActiveMember: member(V,R) })`, as Showcase does at showcaseRuntimeService.js:590. Wrap it with the author exception and map `verse_only` to members (today it returns null and denies).
   - For a **predefined** Verse: only PUBLIC passes for non-authors (the template-path SQL `p.visibility IS NULL OR 'public' OR p.user_id = viewer`).
6. **Author privacy.** If the author is private and V ≠ author, pass only when V's persona in R and the author's persona follow each other (`acc_settings.following` both ways). Anonymous viewers and viewers without a persona in R fail. This is the semantics of `buildPrivateAccessState` (verseService.js:7678).

   Where the setting comes from:
   - predefined: `verse_user_settings(author, canonical template)`
   - self-Verse: the author persona's legacy `acc_settings.(settings|verse_settings).privacy.accountPrivate`. The table is keyed per user and template and cannot tell instances apart (verseModel.js:366-371).

   No exported helper exists. `buildPrivateAccessState` and `filterPostsByPrivateAccess` live in the bound `verseService.js`, and `recipientsCanViewSharedVersePost` is module-private, so hoist one into an unbound shared module. Production has 0 private accounts.
7. **Shared post filters, identical to Main posts.** Run Verse rows through the same `moderate()` (`filterPosts`) call as Main rows, in one batch. It removes rows hidden by blocks (between V and the author) and by lifecycle. Then apply the existing line-72 drop of any `_moderation.moderationState !== 'visible'`. That removes quarantined, removed and soft_hidden posts (including holds) for everyone, and `pending_review` posts for non-authors.
8. **Age and classification.** `mayAccess(classifyContent(P.metadata), E(V)).allowed`, using the row's own `metadata` (`select('*')` already returns it). Prohibited is refused to everyone. Mature is refused unless V is an adult with a known age. There is no author exception.

### WRITE (participation): comment create and like toggle

These are `mainContentService.createInteraction` and `toggleLike`, and `feedInteractionService.createInteractionV2` and `toggleLikeV2`.

- `VerseReadable` **and** participant(V,R). Otherwise: `403 {code:'VERSE_MEMBERSHIP_REQUIRED'}`, the existing V2 response.
- Then the existing post policy (`metadata.allowComments` / `allowLikes`).
- Resolve membership through R, not `resolveSubaccount(userId, post.verse_type)` (feedInteractionService.js:46). That lookup can never match a self-Verse persona (`self_verse` vs `aesthetic_club`), so members are refused today, while any `aesthetics` persona passes for predefined posts.
- Editing or deleting your own comment, saves, DM shares (sender **and** each recipient), DM card refresh, inbox and friend activity need only `VerseReadable`.

**Decision recorded:** reading a **public** post in a **public** Verse is allowed for signed-in non-members. This matches the bytes authority (anonymous public delivery), the Showcase public wall, the share resolver and today's behaviour. Participation still requires a seat.

The alternative, members-only discussion like the Verse runtime and Showcase discussions (§1.2, showcaseRuntimeService.js:1390), would mean adding `member(V,R)` to step 4 for comment and liker lists.

### Per viewer: Main interaction metadata vs bytes (today's SQL plus `resolveMediaDelivery`)

✓ means readable, ✗ means not readable. The universal steps (1-3 and 7) are assumed to pass unless the row says otherwise.

| Case | Author / Verse owner | Adult member | Minor or unknown-age member | Signed-in non-member | Anonymous |
|---|---|---|---|---|---|
| Public Verse, public post, general | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ read, ✗ write / ✓ | ✓ (no caller passes null for Verse posts today) / ✓ public-cacheable |
| Public Verse, `followers` or `verse_only` post | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✗ / ✗ | ✗ / ✗ |
| Public Verse, `private` post | author ✓/✓; Verse owner ✓/**✗ (D2)** | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ |
| Unlisted or invite-only Verse, any tier (private: author and owner only) | ✓ if still a member / ✓ (private: author only) | ✓ / ✓ | ✓ / ✓ | ✗ / ✗ | ✗ / ✗ |
| Mature (author warning or enforced) | adult ✓/✓ (session, private cache); minor author ✗/✗ | ✓ / ✓ (session) | **✗ / ✗** (needs a restriction row, D7) | adult ✓ in a public Verse / ✓ (session) | ✗ / ✗ |
| Prohibited | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ |
| `post` moderation not visible (quarantined, removed, held) | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ |
| Verse quarantined | ✗ / **✓ (D4)** | ✗ / ✓ | ✗ / ✓ | ✗ / ✓ | ✗ / ✓ |
| Verse restricted | as the rows above / same | | | | |
| Verse archived or discarded, owner hidden, or `verse`-moderated; persona deactivated; unresolvable | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ |
| Private author, public post | author ✓/✓ | mutual follower ✓/**✗ (D1)**; otherwise ✗/✗ | same | ✗ / ✗ | ✗ / ✗ |
| Block between viewer and author | n/a | ✗ / ✗ | ✗ / ✗ | ✗ / ✗ | n/a |
| Reader-archived work | ✗ / **✓ (D3)** | ✗ / ✓ | ✗ / ✓ | ✗ / (✓ in a public Verse) | ✗ / (✓) |
| Predefined, name-keyed, public (3,208 visible) | ✓ / ✓ | ✓ / ✓ | ✓ / ✓ | ✓ read, write needs a persona / ✓ | ✓ / ✓ |
| Predefined, name-keyed, quarantined (the 13 live) | ✗ / ✗ (no owned bytes; stock URLs) | ✗ | ✗ | ✗ | ✗ |
| Predefined, `followers` post | author ✓ / ✓ | ✗ / **✓ for predefined members (D9)** | ✗ | ✗ | ✗ |

### Where the bytes authority differs (record these; do not fix them silently in Main)

| | Difference | Count |
|---|---|---|
| D1 | Bytes have no mutual-follow exception, and `followers/verse_only` posts skip accountPrivate entirely. Bytes look privacy up as `verse_user_settings(author, P.verse_type)`, which never matches self-Verse posts (`self_verse`). | 0 private today |
| D2 | `private` bytes are author-only. The Verse product also lets the Verse owner see them. | 4+3+11 private works; all authored by their Verse owner |
| D3 | Bytes ignore Reader soft-archive. | 0 |
| D4 | Bytes ignore containment. NOT_CONTAINED lists only signed URLs, and gateway media is not signed. | 0 |
| D5 | Availability: the runtime requires non-terminal status; bytes and this rule require `active`, owner not hidden, and no `verse` moderation. | |
| D6 | Bytes RETURN when any referencing post is moderated. This rule is per post. | |
| D7 | Age is enforced on bytes only through `media_content_restrictions` rows. They are written from the author warning only, and an enforced classification has no writer, so run the reconcile script. `restrictionForObject` uses `.limit(1)` with no order, so "strongest wins" is not guaranteed for a shared object. | |
| D8 | `pending_review` with visibility `visible` passes bytes but is refused to non-authors here. | |
| D9 | Predefined non-public posts: members on bytes, author-only in Verse and here. | |

### Implementation notes (reuse map)

- **Where to change:**
  - Implement in `roraArch/services/mainPostAccess.js`. It is **not** legal-bound, so all 15 callers inherit the change: comments, likes, saves, DM shares, inbox, friend activity, reliable actions, share tracking.
  - The participation gate needs `mainContentService.js` and `messagingService.js` (for eligibility threading). Both are **legal-bound** in `shared/legal/release.json`, so after editing them their hashes must be re-recorded or `vite build` fails. `verseService.js` and `ownedMedia.js` are bound too. These are unbound: `feedInteractionService.js`, `moderationHooks.js`, `contentAccessService.js`, `contentEligibility.js`, `selfVerseVisibilityPolicy.js`, `verseContentSubstrate.js`, `verseContainmentGate.js`, `verseAccessRegistry.js`, `reliableCommentAccess.js`, `shareService.js`.
- **Functions to reuse:**
  - `filterPosts` / `filterComments` (moderationHooks.js:370/390)
  - `evaluateSelfVersePostVisibility`, `normalizeSelfVersePostVisibility`, `selfVersePostArchivedAt` (selfVerseVisibilityPolicy.js:41/10/31)
  - `containedVerseIds` / `containmentFor` with `blockStatesFor(ACCESS_CLASS.DIRECT_ENTRY)`
  - `classifyContent`, `mayAccess`, `viewerEligibility`, and `AGE_STATUS_COLUMNS`
  - the SQL `media_resolve_verse_v1`
  - the membership query already in `readableVersePosts`
- **Batch every check per page of 150 ids:**
  - one `verses` read
  - one memberships read
  - one containment read
  - one persona and settings read (privacy)
  - one `filterPosts` (three RPCs)
  - one age-columns read per call
- **Containment registry.** Add a `CALL_SITE` entry (DIRECT_ENTRY, file `roraArch/services/mainPostAccess.js`, site `visiblePostReferences`) to `VERSE_ACCESS_SURFACES` (verseAccessRegistry.js:224) so the coverage contract names it.
- **Wider gap, not Verse-specific.** Main posts on interaction routes skip the age step as well. `getContent` applies it (mainContentService.js:395), so applying step 8 to every row is the consistent fix.

---

## (b) Test matrix

**Harness:** use `tests/helpers/currentSchemaProofDatabase.mjs`, which provides the full production schema and real SQL functions plus PostgREST, in a clone such as `legal_full_schema`. Run the interaction side through the backend client (`visiblePostReferences`, `accessiblePostReference`, the four handlers with fake `req/res` as in phase8bClosureFixes.pgproof.mjs:136-188). Run the bytes side as `SELECT * FROM authorize_owned_media($id,$viewer)` plus `resolveMediaDelivery`, following combinedMediaAuthority.pgproof.mjs:15-45.

**Changes to the existing proof:** `tests/phase8bClosureFixes.pgproof.mjs:192-209` stubs `moderate`, and its schema has no `verse_sub_accounts`, no predefined Verse and no age columns.
- Under step 1 (resolution) its rows 3 (public Verse) and 4 (`'aesthetics'`) would be denied as seeded.
- The expectations `[3,4,7]` / `[1,3,4,7]` / `[1,2,3,4,7]` still hold once those rows get a valid author persona and a single predefined `aesthetics` Verse.
- So extend its seed, or move the case into the full-schema harness. Do not just delete it.

### Seed rows (synthetic, ids 993xx)

**Accounts:** `rora` rows with `birth_date`.

| id | Role | Birth date |
|---|---|---|
| 99301 | Verse owner | 1990-01-01 |
| 99302 | author, member | adult |
| 99303 | adult member | 2000-01-01 |
| 99304 | minor member | today − 16y |
| 99305 | unknown-age member | NULL |
| 99306 | non-member with an `aesthetics` persona | adult |
| 99307 | non-member with no persona | adult |
| 99308 | member whose membership is `left` (V_INV) | adult |
| 99309 | adult member blocked by the author (`user_blocks(99302→99309,'block')`) | adult |
| 99310 | adult member in mutual follow with the author's persona in V_PUB | adult |
| 99320 | hidden author (`account_deletion_requests` pending) | |
| 99321 | minor author | |

**Verses:**
- 99311 V_PUB: public, active
- 99312 V_UNL: unlisted
- 99313 V_INV: invite_only
- 99314 V_ARCH: public, archived
- 99315 V_QUAR: public, plus `verse_platform_containment` `quarantined`
- 99316 V_RESTR: plus `restricted`
- 99317 V_MODV: plus `moderation_subject_state('verse','99317','quarantined')`
- 99318 V_OWNHID: owner 99320
- 99319 PREDEF: `is_predefined`, owner NULL, template `aesthetics`, public, active. It must be the only predefined `aesthetics`; keep the `grunge → aesthetics` row in `media_legacy_context_aliases`.
- Self-Verses use template `aesthetic_club`, and their posts use `verse_type='self_verse'`.

**Memberships and personas:**
- 99301 has role `owner`, active, in every self-Verse.
- 99302, 99303, 99304, 99305, 99309, 99310 and 99321 are active members of 99311-99318. 99308 is `left` in 99313.
- Each has a persona with `verse_id` and `versetype='aesthetic_club'`, linked through `membership.subaccount_id`.
- Predefined personas (`versetype='aesthetics'`): 99302, 99303, 99304, 99306.
- 99302 and 99310 list each other's V_PUB persona in `acc_settings.following`.

**Posts:** every post has a persona and `scope='verse'`.

| Post | Verse | Visibility | Extra |
|---|---|---|---|
| P01 | V_PUB | public | |
| P02 | V_PUB | followers | |
| P03 | V_PUB | private | |
| P04 | V_UNL | public | |
| P05 | V_INV | public | |
| P06 | V_INV | private | |
| P07 | V_INV | verse_only | |
| P08 | V_ARCH | public | |
| P09 | V_QUAR | public | |
| P10 | V_RESTR | public | |
| P11 | V_MODV | public | |
| P12 | V_OWNHID | public | |
| P13 | `'aesthetics'` | public | |
| P14 | `'grunge'` | public | |
| P15 | `'aesthetics'` | public | `moderation_subject_state('post', P15, 'quarantined', 'pending_review')`, mirroring the 13 live |
| P16 | `'aesthetics'` | followers | |
| P17 | V_PUB | public | `metadata.moderationGate.hold=true`; the trigger gives soft_hidden + pending_review |
| P18 | V_PUB | public | moderation `removed/actioned` |
| P19 | V_PUB | public | `contentWarning:true`, plus a `media_content_restrictions` `mature` row for its object |
| P20 | V_PUB | public | `contentClassification:'mature'` |
| P21 | V_PUB | public | `contentClassification:'prohibited'`, plus a `prohibited` restriction row |
| P22 | V_PUB | public | author persona `acc_settings.verse_settings.privacy.accountPrivate=true`; plus P22b in PREDEF with `verse_user_settings(99302,'aesthetics')` private |
| P23 | V_PUB | public | author 99320 |
| P24 | V_PUB | public | Reader work with `metadata.reader={kind:'work', archivedAt:…}` |
| P25 | V_PUB | public | author 99321, `contentWarning:true` |
| P26 | `verse_id '999999'` | | Verse does not exist |
| P27 | V_PUB | public | author persona `deactivated_at` set |
| P28 | Main control | public | `verse_type NULL` |

**Comments, likes and media:**
- On P01: C1 by 99303 (visible), C2 by 99303 with `moderation_subject_state('comment', C2, 'quarantined')`, C3 by 99309.
- Like L1: 99303 likes P01.
- Owned media objects bound to P01, P03, P09, P14, P15, P19, P21, P22, P24.

### Expected READ results from `visiblePostReferences` (✓ = present)

Viewers: AUTH = 99302, OWN = 99301, ADU = 99303, MIN = 99304, UNK = 99305, NON = 99307, LEFT = 99308, BLK = 99309, MUT = 99310, ANON = null.

| Post | AUTH | OWN | ADU | MIN | UNK | NON | LEFT | BLK | MUT | ANON |
|---|---|---|---|---|---|---|---|---|---|---|
| P01 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ |
| P02 | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ |
| P03 | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| P04, P05 | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ |
| P06 | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| P07 | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ |
| P08, P09, P11, P12 | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| P10 | same as P01 | | | | | | | | | |
| P13, P14 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ |
| P15, P17, P18, P21, P23, P24, P26, P27 | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| P16 | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| P19, P20 | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✓ | ✗ | ✓ | ✗ |
| P22 (and P22b) | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| P25 | (author 99321 ✗) | ✓ | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ |
| P28 (Main) | unchanged: ✓ for all except BLK ✗ | | | | | | | | | |

### Expected route behaviour

- Each ✗ above gives `404 {"error":"Content not found"}` on `GET /content/:id/interactions` and `/likes` and on `POST /content/:id/like` and `/interaction`, and `404 "Post not found"` on the V2 routes.
- **Participation:**
  - P01: ADU and MIN can comment and like (201/200). NON gets `403 VERSE_MEMBERSHIP_REQUIRED`.
  - P13: 99306 (persona, no membership row) ✓; NON (no persona) 403.
  - V2 like on P01 by ADU returns 200. **Today it returns 403** because of `resolveSubaccount('self_verse')`.
  - P15 by AUTH and P19 by MIN: 404, because the read is refused before the write.
- **Comment level:** `GET /content/P01/interactions`.
  - As ADU: C1 ✓, C2 ✗, C3 ✓.
  - As AUTH: C3 ✗ (block).
  - V2 `GET /feed/posts/P01/interactions` behaves identically.
- **Saves, DM, inbox:**
  - `toggleSave(P19)` by MIN → 404.
  - DM share of P19 from ADU to MIN → 404.
  - An existing DM card for P19, refreshed for MIN → "Shared content is unavailable."
  - `savedPage` for a viewer who may not read the post omits the row.

### Expected BYTES results (current SQL; these encode D1-D9 and should not be "fixed" here)

- O(P01): anonymous delivery ✓ and public; NON ✓; BLK ✗.
- O(P03): AUTH ✓; OWN ✗ (D2).
- O(P09): anonymous ✓ (D4).
- O(P14): anonymous ✓.
- O(P15): ✗ for everyone, including AUTH.
- O(P19): the anonymous path is not public delivery; ADU session ✓ with private cache; MIN and UNK sessions ✗; AUTH ✓.
- O(P21): ✗ for everyone, including AUTH.
- O(P22): ✓ for everyone (D1, key mismatch). O(P22b): AUTH ✓; MUT ✗ (no mutual exception).
- O(P24): ✓ (D3).
- A restriction-lookup error is treated as `mature`: MIN ✗, ADU ✓.

---

## (c) Code refs

- **Main access:**
  - `roraArch/services/mainPostAccess.js:26-51` (`readableVersePosts`), `:55-77` (`visiblePostReferences`), `:72` (non-visible drop), `:101-117` (DM refresh)
  - `roraArch/contracts/mainPostAudience.js:11-17`
- **Main callers:**
  - `mainContentService.js:473/480` (like), `:524/528/543` (comments list plus `filterComments`), `:559/570/624` (create), `:687` (edit/delete), `:745/749` (likers), `:372-401` (getContent with age, the template)
  - `feedInteractionService.js:46` (`resolveSubaccount`), `:111` (privacy for share recipients), `:195/210/216` (likeV2), `:308/335/336/342` (createV2), `:430/498` (V2 list)
  - `savedContentService.js:62,161,195`; `messagingService.js:936,942`; `inboxService.js:1298`; `friendActivityService.js:374`; `reliability/operationService.js:33-35`; `shareArch/shareService.js:855`
- **Verse runtime:**
  - `verseArch/verseController.js:123-127` (containment), `:440,443,530,533,562,565,568,576` (routes)
  - `verseArch/shared/verseRuntimeContext.js:130-142`
  - `verseArch/verseModel.js:420/460` (persona), `:3395` (`fetchVerseById`), `:3856` (`fetchActiveMembership`), `:358` (settings), `:1876` (`getVersePost`)
  - `shared/sharedModels.js:481-489`, `:223-246` (comment moderation origin)
- **Verse access:**
  - `verseArch/verseService.js:7663-7699` (`buildPrivateAccessState`), `:7776-7834` (`filterPostsByPrivateAccess`), `:7836-7917` (`resolvePostPrivateAccess`), `:8342-8410` (`getVersePosts`), `:11308` (`resolveCandidateVerseId`), `:11434-11700` (feed), `:12729-12830` (post focus), `:14128-14189` (`getAestheticPost`), `:14192`, `:14379-14424`, `:14427`
  - `verseArch/shared/verseContentSubstrate.js:39-64,88-130,232-262`
  - `verseArch/shared/selfVerseVisibilityPolicy.js:10-63`
  - `verseArch/recipes/readerRuntimeService.js:280-323,975-993`
  - `verseArch/recipes/showcaseRuntimeService.js:219-268,279-314,416-420,577-599,1373-1392,1471-1475`
  - `verseArch/recipes/showcaseRoutes.js:119-155`
- **Moderation:**
  - `moderationArch/moderationHooks.js:136-161,185-203,370-395`
  - `moderationArch/moderation/subjectNormalizer.js:48-92`
  - `moderationArch/moderation/readFilter.js:38-107,188-239`
  - `moderationArch/moderation/repository.js:32-42,403-423`
  - `moderationArch/shared/contracts.js:13-33`
  - `moderationArch/moderation/publicationGate.js:20-27`
- **Blocks and lifecycle:** `roraArch/services/contactBoundary.js:4-13`; `roraArch/models/lifecycleVisibility.js:6-23`
- **Age:**
  - `roraArch/contracts/contentEligibility.js:56-79,111-144,178-182`
  - `roraArch/services/contentAccessService.js:61-68,98-189`
  - `middlewares/requireAuth.js:84-92`
  - `roraArch/contracts/ageRepresentation.js:30`
  - `verseArch/contracts/contentWarning.js:23-43`
- **Bytes:**
  - `mediaArch/ownedMedia.js:14-21,23-46,50-72,93-102`
  - `mediaArch/mediaRestrictions.js:34-57,71-94,108-125`
  - `scripts/reconcileMediaRestrictions.mjs`
- **Containment:**
  - `verseSupportArch/verseContainmentGate.js:181-226,306-351`
  - `verseSupportArch/verseAccessRegistry.js:86-180,182-197,224-470` (`main_verse_router` :237, `share_resolution` :329)
  - `roraArch/mainController.js:246-249,1289-1319` (1288-1318 at d591b799; the worktree moved to `5427b3e1` mid-investigation, and no other cited file changed)
  - `shareArch/shareService.js:343-361,816-828,858-866`
- **Other Main Verse authorities:**
  - `roraArch/reliability/reliableCommentAccess.js:6-30`
  - `pushArch/pushEligibility.js:20-43`
  - `roraArch/services/contentDeliveryService.js:86-126,183-206,493,523-610`
- **Existing tests:**
  - `tests/phase8bClosureFixes.pgproof.mjs:192-209`
  - `tests/combinedMediaAuthority.pgproof.mjs:15-45`
  - `tests/mainPostAudience.test.mjs`
  - `tests/helpers/currentSchemaProofDatabase.mjs`
- **Production SQL (read 2026-10-02):**
  - `authorize_owned_media_v4(uuid,bigint)` (file in scratchpad)
  - `media_resolve_verse_v1`, `media_verse_is_available_v1`, `media_account_unavailable_v1`, `account_is_hidden`, `media_canonical_verse_type_v1`
  - `get_verse_post`, `verse_feed_candidates_v1` (file), `verse_post_detail_v1`
  - `rora_post_publication_hold_v1`
  - `allowed_contact_content_v1`, `contact_allowed_v1`, `contact_content_actor_v1`
  - `lifecycle_hidden_subjects`
  - `rora_posts_visibility_check`
  - Grants: service_role EXECUTE on `media_resolve_verse_v1` yes; on `media_verse_is_available_v1` **no**
