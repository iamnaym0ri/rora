import { buildSharedPostRoute } from "../contracts/sharedPostTarget.js";
import { projectJoinedVerseRecipeContent } from "../contracts/joinedVerseFeed.js";
import { collectSharedPostMedia } from "../contracts/sharedPostMedia.js";
import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import { canReadMainPost, mainPostAudience } from '../contracts/mainPostAudience.js';
import { AGE_STATUS_COLUMNS } from '../contracts/ageRepresentation.js';
import { classifyContent, mayAccess, viewerEligibility } from '../contracts/contentEligibility.js';
import { NUMERIC_VERSE_LABEL, canonicalVerseType, decideVersePost, resolvePostVerse } from '../contracts/versePostReadRule.js';
import { filterPosts } from '../../moderationArch/moderationHooks.js';
import { containedVerseIds } from '../../verseSupportArch/verseContainmentGate.js';
import { ACCESS_CLASS, blockStatesFor } from '../../verseSupportArch/verseAccessRegistry.js';

// `verses.verse_id` is an int4: a longer numeric label names no Verse, and
// asking PostgREST for it would fail the whole page rather than one post.
const MAX_VERSE_ID = 2147483647;
// `purged_at` is lifecycle authority for the viewer's seat (B4-S18-R1): a purged
// persona never admits or participates, and its absence is never read as active.
const PERSONA_COLUMNS = 'id, user_id, verse_id, versetype, deactivated_at, purged_at, acc_settings';
const VERSE_COLUMNS = 'verse_id, owner_user_id, status, visibility, is_predefined, template_key';
const NO_SEAT = Object.freeze({ participant: false, subaccountId: null });
// participant(V,R), computed by the read that admitted a Verse row, for that
// read's viewer. Keyed by the returned row object so nothing extra rides on the
// row a caller may serialise.
const SEATS = new WeakMap();

const unique = (values) => [...new Set(values)];
const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
async function rows(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// `account_content_hidden_v1` for the owners of a page's self-Verses — the
// function `media_verse_is_available_v1` itself calls (service_role may execute
// it but not the wrapper): the lifecycle states of `account_is_hidden` plus a
// ban or suspension in force (8B round 3, TRACK_B_2026-10-03_ban_hides_content).
// One call per distinct owner, concurrently: the owners are the page's
// self-Verses, not its posts, and the function stays the authority rather than
// a JS copy of its tables that could drift from it. Without that function (the
// migration rolled back on its own) the previous predicate answers, so a Verse
// page never fails for want of it.
let contentHiddenMissing = false;
const isFunctionMissing = (error) => ['PGRST202', '42883'].includes(String(error?.code || '').toUpperCase());

async function hiddenAccountIds(userIds, database) {
  const hidden = new Set();
  await Promise.all(userIds.map(async (userId) => {
    let answer = contentHiddenMissing ? null : await database.rpc('account_content_hidden_v1', { p_user_id: userId });
    if (!answer || isFunctionMissing(answer.error)) {
      if (answer) contentHiddenMissing = true;
      answer = await database.rpc('account_is_hidden', { p_user_id: userId });
    }
    if (answer.error) throw answer.error;
    if (answer.data === true) hidden.add(String(userId));
  }));
  return hidden;
}

/**
 * The facts steps 1–6 of the Verse rule need for a page of Verse posts, read
 * once for the page: one persona read (the posts' personas and the viewer's
 * own), one `verses` read, the alias rows when a post is name-keyed, and then,
 * for the Verses the posts resolve to, one containment read, one `verse`
 * moderation read, the owners' lifecycle, one memberships read and one
 * predefined-settings read — those five concurrently.
 */
async function verseFacts(verseRows, viewer, database) {
  const personaIds = unique(verseRows.map((row) => positiveId(row.verse_subaccount_id)).filter(Boolean));
  const labels = unique(verseRows.filter((row) => row.verse_id != null).map((row) => String(row.verse_id)));
  const numericIds = labels.filter((label) => NUMERIC_VERSE_LABEL.test(label) && String(Number(label)) === label)
    .map(Number).filter((id) => id <= MAX_VERSE_ID);
  const nameLabels = labels.filter((label) => !NUMERIC_VERSE_LABEL.test(label));

  const personaQuery = () => {
    const query = database.from('verse_sub_accounts').select(PERSONA_COLUMNS);
    if (!viewer) return query.in('id', personaIds);
    const own = `and(user_id.eq.${viewer},deactivated_at.is.null,purged_at.is.null)`;
    return query.or(personaIds.length ? `id.in.(${personaIds.join(',')}),${own}` : own);
  };
  const verseQuery = () => {
    const query = database.from('verses').select(VERSE_COLUMNS);
    if (!nameLabels.length) return query.in('verse_id', numericIds);
    return query.or(numericIds.length ? `verse_id.in.(${numericIds.join(',')}),is_predefined.eq.true` : 'is_predefined.eq.true');
  };
  const [personas, verses, aliases] = await Promise.all([
    personaIds.length || viewer ? rows(personaQuery()) : [],
    numericIds.length || nameLabels.length ? rows(verseQuery()) : [],
    nameLabels.length
      ? rows(database.from('media_legacy_context_aliases').select('context_label, verse_type').in('context_label', nameLabels))
      : [],
  ]);
  const facts = {
    viewerId: viewer,
    personaById: new Map(personas.map((persona) => [String(persona.id), persona])),
    viewerPersonas: viewer ? personas.filter((persona) => Number(persona.user_id) === viewer
      && persona.deactivated_at == null && persona.purged_at === null) : [],
    verseById: new Map(verses.map((verse) => [String(verse.verse_id), verse])),
    predefinedVerses: verses.filter((verse) => verse.is_predefined === true),
    aliases,
    containedVerseIds: new Set(),
    moderatedVerseIds: new Set(),
    hiddenOwnerIds: new Set(),
    membershipByVerse: new Map(),
    predefinedSettings: new Map(),
  };

  const resolved = new Map();
  const predefinedAuthors = [];
  for (const row of verseRows) {
    const verse = resolvePostVerse(row, facts);
    if (!verse) continue;
    resolved.set(String(verse.verse_id), verse);
    if (verse.is_predefined === true && positiveId(row.user_id) !== viewer) predefinedAuthors.push(positiveId(row.user_id));
  }
  if (!resolved.size) return facts;
  const verseIds = [...resolved.keys()];
  const owners = unique([...resolved.values()]
    .filter((verse) => verse.is_predefined !== true).map((verse) => positiveId(verse.owner_user_id)).filter(Boolean));
  const templates = unique([...resolved.values()]
    .filter((verse) => verse.is_predefined === true).map((verse) => canonicalVerseType(verse.template_key)).filter(Boolean));
  const authors = unique(predefinedAuthors.filter(Boolean));

  const [contained, moderated, hiddenOwners, memberships, settings] = await Promise.all([
    // Fails open by design, logged, as every DIRECT_ENTRY surface does.
    containedVerseIds({ db: database, states: blockStatesFor(ACCESS_CLASS.DIRECT_ENTRY) }),
    // Subject `verse`, as `media_verse_is_available_v1` reads it. Today's
    // subject CHECK has no `verse`, so no such row can exist yet; this keeps
    // Main and the bytes agreeing the day one can.
    rows(database.from('moderation_subject_state').select('subject_id')
      .eq('subject_type', 'verse').in('subject_id', verseIds).neq('visibility_state', 'visible')),
    owners.length ? hiddenAccountIds(owners, database) : new Set(),
    viewer ? rows(database.from('verse_memberships').select('verse_id, subaccount_id, role, status')
      .eq('user_id', viewer).eq('status', 'active').in('verse_id', verseIds.map(Number))) : [],
    templates.length && authors.length ? rows(database.from('verse_user_settings').select('user_id, verse_type, settings')
      .in('user_id', authors).in('verse_type', templates)) : [],
  ]);
  facts.containedVerseIds = new Set([...contained].map(String));
  facts.moderatedVerseIds = new Set(moderated.map((row) => String(row.subject_id)));
  facts.hiddenOwnerIds = hiddenOwners;
  facts.membershipByVerse = new Map(memberships.map((row) => [String(row.verse_id), row]));
  for (const row of settings) {
    let value = row.settings;
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch { value = {}; } }
    facts.predefinedSettings.set(`${Number(row.user_id)}:${canonicalVerseType(row.verse_type)}`, value || {});
  }
  return facts;
}

/**
 * Verse posts this viewer may reach through a Main route, by steps 1–6 of the
 * Verse rule (`versePostReadRule.js`): the Verse the post resolves to is
 * available and not quarantined, the viewer is in its audience, the post's own
 * tier admits them, and a private author follows them back. Returns a Map of
 * String(post id) → participant(V,R) for the rows that pass. Steps 7 and 8 are
 * applied by the caller, to Main and Verse rows in one batch.
 *
 * This replaces the admission floor that let these rows through on Verse
 * availability and membership alone, ahead of the moderation filter (R2,
 * 2026-10-03: 13 quarantined name-keyed posts answered 200 and took writes;
 * four private Reader works in a public self-Verse were readable and writable
 * by any signed-in account). A signed-in non-member still reads a public post
 * in a public Verse — the bytes authority, the share resolver and the Showcase
 * wall all serve it — but taking part needs a seat.
 */
async function readableVersePosts(verseRows, viewer, database) {
  const readable = new Map();
  if (!verseRows.length) return readable;
  const facts = await verseFacts(verseRows, viewer, database);
  for (const row of verseRows) {
    const decision = decideVersePost(row, facts);
    if (decision.readable) readable.set(String(row.id), decision.participation);
  }
  return readable;
}

// E(V) for step 8. A failed read withholds mature material, as the byte path's
// `viewerMayHaveRestrictedMedia` does; nothing else depends on it.
async function readViewerEligibility(viewer, database) {
  if (!viewer) return viewerEligibility(null);
  try {
    const { data, error } = await database.from('rora').select(AGE_STATUS_COLUMNS).eq('id', viewer).maybeSingle();
    if (error) throw error;
    return viewerEligibility(data);
  } catch (err) {
    logger.warn({ err, context: 'mainPostAccess.viewerEligibility' }, 'Viewer age could not be read; mature content withheld');
    return { anonymous: false, ageKnown: false, isAdult: false, mayViewMature: false, reason: 'age_unavailable' };
  }
}

// Always reload the persisted source. Snapshots, client contentType flags and
// old share/save rows are not audience authority. No permission-result cache.
//
// Per page: Main rows by their audience, Verse rows by steps 1–6 above; then
// both through ONE `moderate()` batch (blocks, lifecycle, moderation state) and
// the non-visible drop; then step 8, age and classification, for every row —
// `getContent` already applies it to a Main post and these routes did not.
// Pass `eligibility` (`req.viewerEligibility`) to skip the age read when the
// viewer is the request's own account; it is read lazily, only when a mature
// row survives to need it.
export async function visiblePostReferences(ids, viewerId, { database = supabase, moderate = filterPosts, eligibility = null } = {}) {
  const keys = [...new Set(ids.map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
  const result = new Map();
  if (!keys.length) return result;
  const audience = await mainPostAudience(viewerId, database);
  const viewer = audience.viewerId;
  let age = viewer ? eligibility : viewerEligibility(null);
  for (let offset = 0; offset < keys.length; offset += 150) {
    const { data, error } = await database.from('rora_posts').select('*').in('id', keys.slice(offset, offset + 150));
    if (error) throw error;
    const page = data || [];
    const seats = await readableVersePosts(page.filter(r => r.verse_type != null), viewer, database);
    const permitted = page.filter(r => (r.verse_type == null ? canReadMainPost(r, audience) : seats.has(String(r.id))));
    const shown = [];
    for (const row of await moderate(permitted, viewerId)) {
      // Removed, quarantined and soft-hidden (held) posts leave for everyone,
      // their author included, as their bytes do.
      if (row._moderation?.moderationState && row._moderation.moderationState !== 'visible') continue;
      shown.push({ row, classification: classifyContent(row.metadata) });
    }
    if (!age && shown.some(({ classification }) => classification.effective === 'mature')) {
      age = await readViewerEligibility(viewer, database);
    }
    for (const { row, classification } of shown) {
      // No author exception: prohibited reaches nobody, mature only a known adult.
      if (!mayAccess(classification, age || viewerEligibility(null)).allowed) continue;
      result.set(String(row.id), row);
      if (row.verse_type != null) SEATS.set(row, { viewer, participation: seats.get(String(row.id)) || NO_SEAT });
    }
  }
  return result;
}

export async function accessiblePostReference(id, viewerId, options = {}) {
  return (await visiblePostReferences([id], viewerId, options)).get(String(Number(id))) || null;
}

/**
 * participant(V,R) for a post `accessiblePostReference` returned to this
 * viewer: comment creation and like toggles on a Verse post need it on top of
 * reading the post. A Main post needs no seat. A row that did not come from a
 * read for this viewer is re-read, so the answer is never a guess.
 *
 * Resolved through the post's own Verse, never through `verse_type`: a
 * self-Verse post carries `self_verse` while its members' personas carry the
 * template type (`aesthetic_club`), so a type lookup refused every self-Verse
 * member and admitted any persona of a predefined type.
 */
export async function versePostParticipation(post, viewerId, options = {}) {
  if (!post) return NO_SEAT;
  if (post.verse_type == null) return { participant: true, subaccountId: null };
  const viewer = positiveId(viewerId);
  let seat = SEATS.get(post);
  if (!seat || seat.viewer !== viewer) {
    const fresh = (await visiblePostReferences([post.id], viewerId, options)).get(String(Number(post.id)));
    seat = fresh ? SEATS.get(fresh) : null;
  }
  return seat && seat.viewer === viewer ? seat.participation : NO_SEAT;
}

/** The existing V2 refusal for a reader who holds no seat in the post's Verse. */
export function verseMembershipRequired(post) {
  return {
    error: "You must join this verse to interact with its content.",
    code: "VERSE_MEMBERSHIP_REQUIRED",
    verseType: post?.verse_type ?? null,
  };
}

export async function filterPostReferences(items, viewerId, getPostId) {
  const ids = items.map(getPostId).filter(Boolean);
  const visible = await visiblePostReferences(ids, viewerId);
  return items.filter(item => !getPostId(item) || visible.has(String(Number(getPostId(item)))));
}

const POST_TYPES = new Set(['post', 'tweet', 'main_post', 'main_tweet', 'verse_post', 'verse-post', 'verse_media']);
export function savedPostId(row) {
  return POST_TYPES.has(row.content_type) || row.content_type === 'reader_work' ? Number(row.content_id) || -1 : null;
}
export function sharedPostId(message) {
  if (message?._moderation?.viewerVisibility && message._moderation.viewerVisibility !== 'full') return null;
  const ref = message?.meta?.sharedContent;
  return ref && (ref.source === 'main' || ref.source === 'verse' || POST_TYPES.has(ref.contentType) || ['reader_work', 'showcase_work'].includes(ref.contentType)) ? Number(ref.contentId) || -1 : null;
}

function sharedForwardingMeta(meta) {
  if (meta?.forwarded !== true) return {};
  const from = meta.forwardedFrom || {};
  const forwarding = {};
  for (const key of ['messageId', 'threadId']) {
    if (/^[1-9]\d{0,18}$/.test(String(from[key] || ''))) forwarding[key] = String(from[key]);
  }
  if (Number.isSafeInteger(Number(from.senderUserId)) && Number(from.senderUserId) > 0) forwarding.senderUserId = Number(from.senderUserId);
  return { forwarded: true, ...(Object.keys(forwarding).length ? { forwardedFrom: forwarding } : {}) };
}

// Historical DM cards carry copied post bodies. Re-resolve all post cards on every
// read, including thread previews; never return their old snapshot after an
// audience/moderation/deletion change. The message itself remains in history.
export async function refreshSharedPostMessages(messages, viewerId, { readPosts = visiblePostReferences, database = supabase } = {}) {
  const visible = await readPosts(messages.map(sharedPostId).filter(Boolean), viewerId);
  const verseIds = [...new Set([...visible.values()].filter(row => row.verse_type != null)
    .map(row => Number(row.verse_id)).filter(id => Number.isSafeInteger(id) && id > 0))];
  const verseRows = verseIds.length ? await rows(database.from('verses')
    .select('verse_id, slug, template_key, compiled_payload').in('verse_id', verseIds)) : [];
  const verses = new Map(verseRows.map(row => [Number(row.verse_id), row]));
  return messages.map(message => {
    const id = sharedPostId(message);
    if (!id) return message;
    const row = visible.get(String(id));
    const forwarding = sharedForwardingMeta(message.meta);
    if (row?.verse_type != null) {
      // Rebuild from the currently authorized native work, never a historical
      // message snapshot. A missing native route is unavailable, not a guessed
      // slug or a route supplied by the sender.
      const verse = verses.get(Number(row.verse_id));
      const enterVerseUrl = buildSharedPostRoute(row, verse);
      const manifest = verse?.compiled_payload?.manifest || {};
      const recipeKey = manifest.recipe?.key || null;
      const recipeContent = projectJoinedVerseRecipeContent(recipeKey, row.metadata);
      if (enterVerseUrl && !recipeContent?.archivedAt) {
        const media = collectSharedPostMedia(row.media);
        if (recipeKey === 'showcase_wall' && recipeContent?.coverResourceId && !media.length) {
          media.push({ url: `/verses/${verse.verse_id}/showcase/works/${row.id}/image`, type: 'image' });
        }
        return { ...message, body: 'Shared a post with you.', attachments: [], meta: {
          ...forwarding, type: 'shared_content', sharedContent: {
            contentId: String(row.id), contentType: 'verse_post', source: 'verse', postType: row.post_type,
            verseType: row.verse_type, verseId: row.verse_id, authorUserId: row.user_id,
            authorSubaccountId: row.verse_subaccount_id, text: row.text_content || row.media?.caption || null,
            media, likeCount: row.like_count || 0, commentCount: row.comment_count || 0,
            recipeKey, recipeContent, verseSlug: verse?.slug || null, defaultSurface: manifest.runtime?.defaultSurface || null,
            enterVerseUrl, navTarget: { verseKey: verse?.slug || row.verse_type, enterVerseUrl, params: {
              postId: row.id, verseId: verse?.verse_id || row.verse_id, slug: verse?.slug || null,
              templateKey: verse?.template_key || null, recipeKey, defaultSurface: manifest.runtime?.defaultSurface || null,
            } },
          },
        } };
      }
      return { ...message, body: 'Shared content is unavailable.', attachments: [],
        meta: { ...forwarding, type: 'shared_content', sharedContent: { contentId: String(id), contentType: 'verse_post', unavailable: true } } };
    }
    if (!row) return { ...message, body: 'Shared content is unavailable.', attachments: [],
      meta: { ...forwarding, type: 'shared_content', sharedContent: { contentId: String(id), contentType: 'post', unavailable: true } } };
    return { ...message, body: 'Shared a post with you.', attachments: [], meta: {
      ...forwarding, type: 'shared_content', sharedContent: { contentId: String(row.id), contentType: 'post', source: 'main',
        postType: row.post_type, authorUserId: row.user_id, text: row.text_content || row.media?.caption || null,
        media: collectSharedPostMedia(row.media), likeCount: row.like_count || 0, commentCount: row.comment_count || 0,
        navTarget: { surface: 'post', params: { postId: row.id } } },
    } };
  });
}
