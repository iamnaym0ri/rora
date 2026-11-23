import { engagementForPosts } from "./postEngagement.js";
import { MEMBER_WORK_IMAGE_PATH_RE, memberWorkImagePath } from '../../verseArch/recipes/showcaseWorkImagePath.js';
import { buildSharedPostRoute } from "../contracts/sharedPostTarget.js";
import { projectJoinedVerseRecipeContent } from "../contracts/joinedVerseFeed.js";
import { collectSharedPostMedia } from "../contracts/sharedPostMedia.js";
import { supabase } from '../../shared/db.js';
import { logger } from '../../shared/logger.js';
import { canReadMainPost, mainPostAudience } from '../contracts/mainPostAudience.js';
import { AGE_STATUS_COLUMNS } from '../contracts/ageRepresentation.js';
import { classifyContent, mayAccess, viewerEligibility } from '../contracts/contentEligibility.js';
import { NUMERIC_VERSE_LABEL, authorPrivacyAllows, canonicalVerseType, decideVersePost, resolvePostVerse, verseParticipation, viewerSeatPersona } from '../contracts/versePostReadRule.js';
import { outreachDraftGuard } from '../../verseArch/outreach/outreachDraftGuardInstance.js';
import { getVerseMetadataBatch } from '../contracts/verseMetadataRegistry.js';
import { canViewAtVisibility, getEffectiveProfileVisibilityMany } from '../contracts/profileVisibility.js';
import { resolveProfilePicture } from '../contracts/profileDefaults.js';
import { getBidirectionalBlockedIds } from '../models/blockModel.js';
import { filterPosts } from '../../moderationArch/moderationHooks.js';
import { containedVerseIds } from '../../verseSupportArch/verseContainmentGate.js';
import { ACCESS_CLASS, blockStatesFor } from '../../verseSupportArch/verseAccessRegistry.js';
import { cardIdentity, isRoraVerse, verseAccessClass } from './verseEngagementService.js';
import { resolveVerseHeroImages } from '../../verseArch/shared/verseHeroImage.js';
import { refreshSharedVerseMessages } from './verseShareCard.js';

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
    // 2.2.19y: the decision's own Verse (a predefined Verse's post names it by key) rides along with the seat.
    if (decision.readable) readable.set(String(row.id), decision);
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
/**
 * Steps 7 and 8 for rows that passed their audience: one `moderate()` batch
 * (blocks, lifecycle, moderation state) and the non-visible drop, then age and
 * classification. `age` is read lazily and handed back for the next page.
 */
async function screenRows(permitted, viewerId, viewer, age, { database, moderate }) {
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
  // No author exception: prohibited reaches nobody, mature only a known adult.
  const rows = shown.filter(({ classification }) => mayAccess(classification, age || viewerEligibility(null)).allowed)
    .map(({ row }) => row);
  return { rows, age };
}

export async function visiblePostReferences(ids, viewerId, { database = supabase, moderate = filterPosts, eligibility = null, accessOnly = false } = {}) {
  const keys = [...new Set(ids.map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];
  const result = new Map();
  if (!keys.length) return result;
  const audience = await mainPostAudience(viewerId, database);
  const viewer = audience.viewerId;
  let age = viewer ? eligibility : viewerEligibility(null);
  for (let offset = 0; offset < keys.length; offset += 150) {
    // Counts callers need the same authority, without post bodies/media packets.
    const columns = accessOnly ? 'id,user_id,verse_type,verse_id,verse_subaccount_id,visibility,metadata' : '*';
    const { data, error } = await database.from('rora_posts').select(columns).in('id', keys.slice(offset, offset + 150));
    if (error) throw error;
    const page = data || [];
    const seats = await readableVersePosts(page.filter(r => r.verse_type != null), viewer, database);
    const permitted = page.filter(r => (r.verse_type == null ? canReadMainPost(r, audience) : seats.has(String(r.id))));
    const screened = await screenRows(permitted, viewerId, viewer, age, { database, moderate });
    age = screened.age;
    for (const row of screened.rows) {
      result.set(String(row.id), row);
      if (row.verse_type != null) {
        const decision = seats.get(String(row.id));
        SEATS.set(row, { viewer, participation: decision?.participation || NO_SEAT, verseId: positiveId(decision?.verseId) });
      }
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

/**
 * 2.2.19y: the numeric id of the Verse a row `visiblePostReferences` admitted resolved to (steps 1-6 of the read
 * rule), as a string; null for any other row. A predefined Verse's post carries the Verse's key (`aesthetics`) or a
 * legacy alias in `verse_id`; this is the predefined row's id, the one its `verse.stats` topic is named by. No read.
 */
export function admittedVerseIdOf(row) {
  const id = row && typeof row === 'object' ? SEATS.get(row)?.verseId : null;
  return id ? String(id) : null;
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

// ─── MAIN-B5 C5-9.2: what one viewer may see of a shared Verse post ─────────
//
// A shared Verse post reaches people in four different positions, and each one
// is answered from the same Verse read rule the feed and the bytes use:
//
//   member      — holds a seat in the post's Verse and may read it: the post.
//   joinable    — no seat, and the Verse is PUBLIC: the Verse's public identity
//                 and how to join or preview it; the post itself only when the
//                 rule already lets this viewer read it (a public post).
//   locked      — no seat, and the Verse is not public (invite-only, first
//                 generation, unlisted): nothing but the fact that it is locked.
//                 No post id, no Verse id, name, slug or image.
//   unavailable — the post is gone, held, or this member may not read it, or
//                 its Verse is unavailable or contained.
export const SHARED_POST_ACCESS = Object.freeze({
  MEMBER: 'member', JOINABLE: 'joinable', LOCKED: 'locked', UNAVAILABLE: 'unavailable',
});
const SHARED_POST_COLUMNS = 'id, user_id, verse_id, verse_type, verse_subaccount_id, visibility, metadata, post_type';
// owner_user_id: isRoraVerse (List 01 S3 identity); it never leaves the server.
const SHARE_VERSE_COLUMNS = 'verse_id, owner_user_id, slug, template_key, visibility, status, is_predefined, compiled_payload, builder_config';

async function shareVerseIdentity(verseRows, database) {
  const predefinedKeys = [...new Set(verseRows.filter((verse) => verse.is_predefined === true)
    .map((verse) => canonicalVerseType(verse.template_key)).filter(Boolean))];
  let metadata = new Map();
  if (predefinedKeys.length) {
    try {
      metadata = new Map((await getVerseMetadataBatch(predefinedKeys)).map((entry) => [entry.verseKey, entry]));
    } catch (err) {
      logger.warn({ err, context: 'mainPostAccess.shareVerseIdentity' }, 'Predefined Verse names unavailable; using slugs');
    }
  }
  const identity = new Map();
  for (const verse of verseRows) {
    const slug = verse.slug || null;
    const predefined = metadata.get(canonicalVerseType(verse.template_key)) || null;
    const recipeKey = verse.compiled_payload?.manifest?.recipe?.key || null;
    const { joinMode } = verseAccessClass(verse, recipeKey);
    // REFINEMENT List 01 S3: a public Verse anyone may join shows its picture; an invite-only, unlisted or
    // private one shows none. The picture is the one every Verse card resolves (resolveVerseHeroImages: the
    // owner's showcase, the compiled hero, an image hero as the Aesthetic recipe keeps it, then Rora's own art
    // for Rora's Verses), which is also the one the media authority admits (verseListingVisuals).
    const listed = verse.visibility === 'public' && joinMode === 'public';
    // The title font NativeVerseTitle needs (fontClass for Rora's Verses, nativeFontFamily otherwise), as the
    // complete card identity so the client reads nothing more; a description only where the Verse is listed.
    const card = cardIdentity({ verse, isRora: isRoraVerse(verse), isOwner: false, activeMember: false }, metadata);
    identity.set(String(verse.verse_id), {
      verse: {
        verseId: Number(verse.verse_id),
        slug,
        name: verse.compiled_payload?.name || verse.builder_config?.name || predefined?.displayName || slug,
        templateKey: verse.template_key || null,
        recipeKey,
        isPredefined: verse.is_predefined === true,
        // The owner's own image reaches non-members of a public Verse only.
        heroImageUrl: listed ? resolveVerseHeroImages(verse, verse.is_predefined === true ? predefined : null).heroImageUrl || null : null,
        identity: listed ? card : { ...card, description: null, descriptionState: 'withheld' },
      },
      // POST /rora/main/verses/join takes exactly these two fields.
      join: { verseType: verse.template_key || null, verseId: Number(verse.verse_id) },
      // C5-2.11.3: offer Join only where the Verse admits self-join. An
      // invite-only Verse answers the join with 403 VERSE_INVITE_ONLY anyway.
      canSelfJoin: joinMode === 'public',
      previewPath: slug ? `/main/${encodeURIComponent(slug)}/preview` : null,
    });
  }
  return identity;
}

// C5-2.11.3: the viewer reads a post shared to them in a DM as a member would,
// from the DM it was shared in. Only the audience step is satisfied by the
// share: availability, containment, the post's own tier, a private author,
// moderation and age all still apply.
function withSharedSeat(facts, verse) {
  const membershipByVerse = new Map(facts.membershipByVerse);
  membershipByVerse.set(String(verse.verse_id), { verse_id: verse.verse_id, subaccount_id: null, role: 'member', status: 'active' });
  return { ...facts, membershipByVerse };
}

/**
 * The C5-9.2 position of `viewerId` for each shared Verse post id. Returns a
 * Map of String(id) → { access, row?, participation?, verse?, join?, previewPath? }.
 * `row` is present only when the viewer may read the post. Ids that are not
 * Verse posts are absent (Main posts keep their own rule).
 *
 * Cost: the members' case adds nothing to the ordinary read; the extra Verse
 * facts are read only for posts the viewer cannot take part in.
 */
/**
 * Outreach drafts are hidden on every surface (Track A guard), the operator's
 * own included, exactly as the Joined feed drops their seats. Any position
 * other than unavailable whose Verse the guard hides becomes unavailable. The
 * guard's owner fallback needs `owner_user_id`, so it is selected (R4, iMac
 * review of bf9bbc79).
 */
/**
 * MAIN-B5 R4: the Verse ids the outreach-draft guard hides. One rule for the
 * packet, DM cards and anonymous share resolution (R4 follow-up, iMac review of
 * c27eca4c). The guard reads `owner_user_id` for its operator fallback when the
 * draft set cannot be read. A failed Verse read throws: callers fail closed.
 */
export async function outreachHiddenVerseIds(ids, { database = supabase, guard = outreachDraftGuard } = {}) {
  if (!(await guard.exclusion())) return new Set(); // feature off: no query
  const verseIds = [...new Set(ids.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_VERSE_ID))];
  if (!verseIds.length) return new Set();
  const verseRows = await rows(database.from('verses').select('verse_id, slug, owner_user_id').in('verse_id', verseIds));
  const kept = new Set((await guard.filterRows(verseRows)).map((row) => Number(row.verse_id)));
  return new Set(verseRows.map((row) => Number(row.verse_id)).filter((id) => !kept.has(id)));
}

async function hideOutreachDrafts(result, database, guard) {
  const hidden = await outreachHiddenVerseIds([...result.values()]
    .filter((entry) => entry.access !== SHARED_POST_ACCESS.UNAVAILABLE)
    .map((entry) => entry.verseId), { database, guard });
  if (!hidden.size) return;
  for (const [key, entry] of result) {
    if (entry.access !== SHARED_POST_ACCESS.UNAVAILABLE && hidden.has(Number(entry.verseId))) {
      result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: 'outreach_draft' });
    }
  }
}

export async function sharedVersePostAccess(ids, viewerId, { database = supabase, readPosts = visiblePostReferences, guard = outreachDraftGuard,
  dmShared = false, moderate = filterPosts } = {}) {
  const keys = [...new Set(ids.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))].map(String);
  const result = new Map();
  if (!keys.length) return result;
  const viewer = positiveId(viewerId);
  const visible = await readPosts(keys.map(Number), viewerId);
  const pending = [];
  for (const key of keys) {
    const row = visible.get(key);
    if (row && row.verse_type == null) continue;
    if (row && (await versePostParticipation(row, viewerId, { database })).participant) {
      result.set(key, { access: SHARED_POST_ACCESS.MEMBER, row, verseId: NUMERIC_VERSE_LABEL.test(String(row.verse_id)) ? Number(row.verse_id) : null });
    } else {
      pending.push(key);
    }
  }
  if (!pending.length) {
    await hideOutreachDrafts(result, database, guard);
    return result;
  }

  const raw = [];
  for (let offset = 0; offset < pending.length; offset += 150) {
    raw.push(...await rows(database.from('rora_posts').select(SHARED_POST_COLUMNS).in('id', pending.slice(offset, offset + 150))));
  }
  const rawById = new Map(raw.map((row) => [String(row.id), row]));
  const versePosts = raw.filter((row) => row.verse_type != null);
  const facts = versePosts.length ? await verseFacts(versePosts, viewer, database) : null;
  const joinable = [];
  const sharedRows = [];
  for (const key of pending) {
    const post = rawById.get(key);
    if (!post) { result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: 'missing' }); continue; }
    if (post.verse_type == null) continue;
    const decision = decideVersePost(post, facts);
    const verse = resolvePostVerse(post, facts);
    if (!verse || ['unresolved', 'verse_unavailable', 'verse_contained'].includes(decision.reason)) {
      result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: decision.reason || 'unresolved' });
      continue;
    }
    const membership = viewer === null ? null : facts.membershipByVerse.get(String(verse.verse_id)) || null;
    const seat = viewerSeatPersona(verse, viewer, membership, facts.viewerPersonas);
    const participation = verseParticipation(verse, viewer, membership, seat);
    if (participation.participant) {
      // A member who may not read it (held, private author, age, block).
      result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: decision.reason || 'not_visible' });
    } else if (decision.reason === 'author_private' || !authorPrivacyAllows(post, verse, viewer, seat, facts)) {
      // A private author's post is refused to a viewer WITHOUT a seat too,
      // whichever step refused first (R3, iMac review of bf9bbc79): the send
      // answers 403 share_recipient_post_access_denied and a card shows
      // nothing, as C5-9.1 promises.
      result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: 'author_private' });
    } else if (dmShared && viewer !== null) {
      // C5-2.11.3 (supersedes round 1's locked card): a post shared to this
      // reader in a DM shows in full, for every Verse, invite-only and first
      // generation included. Screened below, as any read is.
      const shared = decideVersePost(post, withSharedSeat(facts, verse));
      if (!shared.readable) {
        result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: shared.reason || 'not_visible' });
      } else {
        result.set(key, { access: SHARED_POST_ACCESS.JOINABLE, row: null, shared: true, participation, verseId: verse.verse_id });
        sharedRows.push(key);
        joinable.push(String(verse.verse_id));
      }
    } else {
      // A public Verse: the post itself only when the rule already lets this
      // viewer read it. Any other Verse (C5-2.11.3: no locked card any more):
      // its identity, Preview, and Join where it admits self-join; never the post.
      const row = verse.visibility === 'public' ? visible.get(key) || null : null;
      result.set(key, { access: SHARED_POST_ACCESS.JOINABLE, row, participation, verseId: verse.verse_id });
      joinable.push(String(verse.verse_id));
    }
  }
  if (sharedRows.length) {
    const fullRows = await rows(database.from('rora_posts').select('*').in('id', sharedRows.map(Number)));
    const { rows: screened } = await screenRows(fullRows, viewerId, viewer, null, { database, moderate });
    const readable = new Map(screened.map((row) => [String(row.id), row]));
    for (const key of sharedRows) {
      const entry = result.get(key);
      const row = readable.get(key);
      result.set(key, row ? { ...entry, row } : { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: 'not_visible' });
    }
  }
  await hideOutreachDrafts(result, database, guard);
  if (joinable.length) {
    const verseRows = await rows(database.from('verses').select(SHARE_VERSE_COLUMNS).in('verse_id', [...new Set(joinable)].map(Number)));
    const identity = await shareVerseIdentity(verseRows, database);
    for (const [key, entry] of result) {
      if (entry.access !== SHARED_POST_ACCESS.JOINABLE) continue;
      const found = identity.get(String(entry.verseId));
      if (!found) { result.set(key, { access: SHARED_POST_ACCESS.UNAVAILABLE, reason: 'verse_unavailable' }); continue; }
      result.set(key, { access: entry.access, row: entry.row, shared: entry.shared === true, participation: entry.participation, verseId: entry.verseId, ...found });
    }
  }
  return result;
}

const POST_TYPES = new Set(['post', 'tweet', 'main_post', 'main_tweet', 'verse_post', 'verse-post', 'verse_media']);
// MAIN-B5 C5-5.2: the Joined feed saves Verse posts as `<verse_type>_post`
// (`self_verse_post`, `aesthetics_post`, …; feedSavedIdentity). Those are
// rora_posts ids too, so saving one proves access and a saved list filters
// it, exactly like `post` and `verse_post`. Before this, such a save skipped
// the access check and its saved row was listed from client snapshots.
const DERIVED_POST_TYPE = /^[a-z][a-z0-9_]{0,48}_post$/;
export function savedPostId(row) {
  const type = String(row?.content_type || '');
  return POST_TYPES.has(type) || type === 'reader_work' || DERIVED_POST_TYPE.test(type) ? Number(row.content_id) || -1 : null;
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

const VERSE_SHARE_TYPES = new Set(['verse_post', 'verse-post', 'verse_media', 'reader_work', 'showcase_work']);
const storedVerseRef = (message) => {
  const ref = message?.meta?.sharedContent;
  return Boolean(ref && (ref.source === 'verse' || VERSE_SHARE_TYPES.has(ref.contentType)));
};

// The rich card for a Verse post the viewer may read, rebuilt from the current
// native work, never from a message snapshot. Null when its native route is
// missing or the work is archived (then it is unavailable).
function versePostCard(row, verse, engagement = null) {
  const enterVerseUrl = buildSharedPostRoute(row, verse);
  const manifest = verse?.compiled_payload?.manifest || {};
  const recipeKey = manifest.recipe?.key || null;
  const recipeContent = projectJoinedVerseRecipeContent(recipeKey, row.metadata);
  if (!enterVerseUrl || recipeContent?.archivedAt) return null;
  const media = collectSharedPostMedia(row.media);
  if (recipeKey === 'showcase_wall' && recipeContent?.coverResourceId && !media.length) {
    media.push({ url: memberWorkImagePath(verse.verse_id, row.id, recipeContent.coverResourceId), type: 'image' });
  }
  return {
    contentId: String(row.id), contentType: 'verse_post', source: 'verse', postType: row.post_type,
    verseType: row.verse_type, verseId: row.verse_id, authorUserId: row.user_id,
    authorSubaccountId: row.verse_subaccount_id, text: row.text_content || row.media?.caption || null,
    media,
    // 2.2.19k S1.1: counts from the one engagement read (cached columns when it is unavailable).
    likeCount: engagement ? ((engagement.stars || engagement.likes)?.count ?? 0) : row.like_count || 0,
    commentCount: engagement ? engagement.comments.count : row.comment_count || 0,
    ...(engagement ? { engagement } : {}),
    recipeKey, recipeContent, verseSlug: verse?.slug || null, verseName: verse?.compiled_payload?.name || null,
    defaultSurface: manifest.runtime?.defaultSurface || null,
    enterVerseUrl, navTarget: { verseKey: verse?.slug || row.verse_type, enterVerseUrl, params: {
      postId: row.id, verseId: verse?.verse_id || row.verse_id, slug: verse?.slug || null,
      templateKey: verse?.template_key || null, recipeKey, defaultSurface: manifest.runtime?.defaultSurface || null,
    } },
  };
}

// List 03 part 2: the path may carry its cover version (?v=<resourceId>).
const SHOWCASE_WORK_IMAGE = MEMBER_WORK_IMAGE_PATH_RE;
const sharedCardMessage = (message, forwarding, sharedContent, body = 'Shared a post with you.') => ({
  ...message, body, attachments: [], meta: { ...forwarding, type: 'shared_content', sharedContent },
});
const unavailableCard = (message, forwarding, id, contentType) => sharedCardMessage(message, forwarding,
  { contentId: String(id), contentType, unavailable: true, ...(contentType === 'verse_post' ? { access: SHARED_POST_ACCESS.UNAVAILABLE } : {}) },
  'Shared content is unavailable.');

// Historical DM cards carry copied post bodies. Re-resolve all post cards on every
// read, including thread previews; never return their old snapshot after an
// audience/moderation/deletion change. The message itself remains in history.
//
// MAIN-B5 C5-9.2: a shared Verse post is projected for THIS viewer's position —
// member, joinable, locked or unavailable (see SHARED_POST_ACCESS). `access` is
// injectable for isolated tests; it defaults to sharedVersePostAccess over the
// same visible rows, so a member's card costs no extra read.
// ─── MAIN-B5 C5-10.3: a shared profile, as its reader may see it ────────────
//
// The stored message names the profile by id only. Each read shows the
// profile's current username, display name and picture (what user search
// already shows anyone) and, only when this reader may open the profile, its
// banner and `canOpenProfile`. A hidden (deleted, banned, suspended) or blocked
// account is unavailable.
const sharedProfileId = (message) => {
  if (message?._moderation?.viewerVisibility && message._moderation.viewerVisibility !== 'full') return null;
  const ref = message?.meta?.sharedContent;
  return ref?.contentType === 'profile' ? positiveId(ref.profileUserId ?? ref.contentId) : null;
};

export async function refreshSharedProfileMessages(messages, viewerId, { database = supabase, blocked = getBidirectionalBlockedIds } = {}) {
  const ids = unique(messages.map(sharedProfileId).filter(Boolean));
  if (!ids.length) return messages;
  const viewer = positiveId(viewerId);
  const [users, profiles, visibility, friends, blockedIds, hidden] = await Promise.all([
    rows(database.from('rora').select('id, username, name').in('id', ids)),
    rows(database.from('user_profiles').select('user_id, profile_picture, banner_picture').in('user_id', ids)),
    getEffectiveProfileVisibilityMany(ids),
    viewer ? rows(database.from('friends').select('friend_id').eq('user_id', viewer).in('friend_id', ids)) : [],
    viewer ? blocked(viewer) : [],
    hiddenAccountIds(ids, database),
  ]);
  const userById = new Map(users.map((row) => [Number(row.id), row]));
  const profileById = new Map(profiles.map((row) => [Number(row.user_id), row]));
  const friendIds = new Set(friends.map((row) => Number(row.friend_id)));
  const blockedSet = new Set((blockedIds || []).map(Number));
  return messages.map((message) => {
    const id = sharedProfileId(message);
    if (!id) return message;
    const forwarding = sharedForwardingMeta(message.meta);
    const user = userById.get(id);
    if (!user || hidden.has(String(id)) || blockedSet.has(id)) {
      return sharedCardMessage(message, forwarding, { contentId: String(id), contentType: 'profile', unavailable: true,
        access: SHARED_POST_ACCESS.UNAVAILABLE }, 'Shared content is unavailable.');
    }
    const canOpenProfile = canViewAtVisibility({ visibility: visibility.get(id), isSelf: viewer === id, isFriend: friendIds.has(id) });
    const profile = profileById.get(id) || {};
    return sharedCardMessage(message, forwarding, {
      contentId: String(id), contentType: 'profile', profileUserId: id,
      username: user.username || null, displayName: user.name || user.username || 'Rora user',
      profilePicture: resolveProfilePicture(profile.profile_picture),
      bannerPicture: canOpenProfile ? profile.banner_picture || null : null,
      canOpenProfile,
      profilePath: user.username ? `/profile/${encodeURIComponent(user.username)}` : null,
    }, 'Shared a profile with you.');
  });
}

export async function refreshSharedPostMessages(messages, viewerId, { readPosts = visiblePostReferences, database = supabase, access = null } = {}) {
  if (messages.some(sharedProfileId)) messages = await refreshSharedProfileMessages(messages, viewerId, { database });
  // C5-2.05.5: a shared Verse card, rebuilt for this reader.
  messages = await refreshSharedVerseMessages(messages, viewerId, { database });
  const ids = messages.map(sharedPostId).filter(Boolean);
  const visible = await readPosts(ids, viewerId);
  // C5-2.11.3: these posts were shared to this reader in a DM.
  const positions = ids.length
    ? await (access || sharedVersePostAccess)(ids, viewerId, { database, readPosts: async () => visible, dmShared: true })
    : new Map();
  const verseIds = [...new Set([...visible.values(), ...[...positions.values()].map((entry) => entry.row).filter(Boolean)]
    .filter(row => row.verse_type != null)
    .map(row => Number(row.verse_id)).filter(id => Number.isSafeInteger(id) && id > 0))];
  const verseRows = verseIds.length ? await rows(database.from('verses')
    .select('verse_id, slug, template_key, visibility, is_predefined, compiled_payload').in('verse_id', verseIds)) : [];
  const verses = new Map(verseRows.map(row => [Number(row.verse_id), row]));
  // 2.2.19k S1.1: the same engagement numbers the feed and the Verse show.
  const cardRows = [...new Map([...visible.values(), ...[...positions.values()].map((entry) => entry.row).filter(Boolean)]
    .filter((row) => row?.verse_type != null).map((row) => [String(row.id), row])).values()];
  const engagementById = cardRows.length ? await engagementForPosts({
    viewerId, posts: cardRows,
    verseFor: (row) => verses.get(Number(row.verse_id)) || null,
    recipeKeyFor: (row) => verses.get(Number(row.verse_id))?.compiled_payload?.manifest?.recipe?.key || null,
  }, { supabase: database }) : new Map();
  return messages.map(message => {
    const id = sharedPostId(message);
    if (!id) return message;
    const row = visible.get(String(id));
    const forwarding = sharedForwardingMeta(message.meta);
    const position = positions.get(String(id));
    if (position || row?.verse_type != null) {
      const state = position?.access || SHARED_POST_ACCESS.MEMBER;
      if (state === SHARED_POST_ACCESS.LOCKED) {
        // Nothing about the post or its Verse: not even an id.
        return sharedCardMessage(message, forwarding, { contentType: 'verse_post', source: 'verse',
          access: SHARED_POST_ACCESS.LOCKED, lockReason: position.lockReason || 'invite_only' });
      }
      if (state === SHARED_POST_ACCESS.UNAVAILABLE) {
        return unavailableCard(message, forwarding, id, row || storedVerseRef(message) ? 'verse_post' : 'post');
      }
      const readable = state === SHARED_POST_ACCESS.MEMBER ? row : position.row;
      const card = readable ? versePostCard(readable, verses.get(Number(readable.verse_id)), engagementById.get(String(readable.id)) || null) : null;
      if (state === SHARED_POST_ACCESS.MEMBER) {
        return card ? sharedCardMessage(message, forwarding, { ...card, access: SHARED_POST_ACCESS.MEMBER })
          : unavailableCard(message, forwarding, id, 'verse_post');
      }
      // Joinable: the Verse and how to join or preview it, and the post in
      // full (C5-2.11.3) — it was shared to this reader. Join only where the
      // Verse admits self-join (`canSelfJoin`). A Showcase cover reaches a
      // non-member through this message, not the Verse's members-only route.
      const threadId = message.thread_id ?? message.threadId;
      const sharedCard = card && position.shared && threadId && message.id
        ? { ...card, media: (card.media || []).map((item) => (SHOWCASE_WORK_IMAGE.test(String(item?.url || ''))
          ? { ...item, url: `/rora/main/messages/threads/${threadId}/messages/${message.id}/shared-post/cover` } : item)) }
        : card;
      return sharedCardMessage(message, forwarding, {
        ...(sharedCard || { contentId: String(id), contentType: 'verse_post', source: 'verse' }),
        access: SHARED_POST_ACCESS.JOINABLE, readable: Boolean(card),
        verse: position.verse, join: position.join, canSelfJoin: position.canSelfJoin === true, previewPath: position.previewPath,
      });
    }
    if (!row) return unavailableCard(message, forwarding, id, storedVerseRef(message) ? 'verse_post' : 'post');
    return { ...message, body: 'Shared a post with you.', attachments: [], meta: {
      ...forwarding, type: 'shared_content', sharedContent: { contentId: String(row.id), contentType: 'post', source: 'main',
        postType: row.post_type, authorUserId: row.user_id, text: row.text_content || row.media?.caption || null,
        media: collectSharedPostMedia(row.media), likeCount: row.like_count || 0, commentCount: row.comment_count || 0,
        navTarget: { surface: 'post', params: { postId: row.id } } },
    } };
  });
}
