/**
 * Builds the Verse Membership Payload for every Verse a user belongs to.
 *
 * MEMBERSHIP-FIRST. The old cockpit began at `verse_sub_accounts` and enriched
 * from membership, so a joined Verse with no subaccount row produced no card at
 * all, and the card's identity was a profile most self-verses never ask their
 * members to fill in. This begins at `verse_memberships` — the row that
 * actually says "you belong here" — and treats the subaccount as ONE FACET of
 * the answer rather than the subject of it.
 *
 * BATCHED, NOT PER-CARD. A user with 37 memberships would otherwise mean 37×N
 * round trips on a 30-second poll. Every count below is one grouped query over
 * the whole membership set, folded into maps. The cost of this service is a
 * fixed handful of queries regardless of how many Verses someone is in.
 *
 * HONEST FACTS. A fact is emitted only when it was measured. A Verse whose
 * room count could not be read shows no room fact — it does not show "0 rooms".
 * That distinction is the one this codebase keeps re-learning the hard way, and
 * it is cheaper to hold here than to explain in a bug report later.
 */

import { supabase } from "../../shared/db.js";
import { nativeFontFamilyOf } from "../contracts/verseNativeFont.js";
import { verseDisplayName } from "../contracts/verseDisplayName.js";
import { logger } from "../../shared/logger.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { normalizeDisplaySlot } from "../contracts/subaccountCockpit.js";
import { resolveHeroFromParts, resolvePaletteFromParts } from "../../verseArch/shared/verseHeroImage.js";
import { effectiveBuilderSurface, effectiveBuilderSurfaceFromParts } from "../../verseArch/shared/verseOwnerSurface.js";
import {
  MEMBERSHIP_PAYLOAD_VERSION,
  resolveAttention,
  resolveControls,
  resolveDetails,
  resolveRecipeProfile,
  unavailablePayload,
} from "../contracts/verseMembershipPayload.js";

/** The window every "this week" number in `details` is measured over. */
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Founder-Verse totals, cached across users.
 *
 * THE FOUR FOUNDER VERSES DO NOT KEEP THEIR NUMBERS WHERE SELF-VERSES DO, and
 * the grouped reads below silently returned nothing for them because of it.
 *
 *   · `rora_posts.verse_id` is a TEXT column holding two different kinds of
 *     thing. A self-verse writes its numeric id ("183"); a founder Verse writes
 *     its SLUG ("aesthetics"). `.in("verse_id", [1, 137, …])` matched none of
 *     the latter — the Aesthetics card showed no post count while the table
 *     held 2,916 rows for it.
 *
 *   · A founder Verse's POPULATION is `verse_sub_accounts`, not
 *     `verse_memberships`. Measured: Aesthetics has 28 membership rows and 30
 *     subaccounts; Tech, Anime and Car have ZERO membership rows and 2-3
 *     subaccounts each. Counting memberships there reported "Members 0" for a
 *     Verse the viewer is visibly standing in.
 *
 * Reading either the same way as a self-verse would mean pulling thousands of
 * rows on a 30-second poll just to length them. A HEAD count is one round trip
 * and no rows, and both answers are identical for every user in the product, so
 * they are cached for a minute: with four founder Verses this costs a handful of
 * cheap requests a minute across the whole instance instead of per poll per
 * user.
 */
const FOUNDER_COUNT_TTL_MS = 60_000;
const founderCounts = new Map(); // slug -> { at, posts, members }

async function countFounderTotals(slug) {
  const key = String(slug || "").trim().toLowerCase();
  if (!key) return { posts: null, members: null };
  const cached = founderCounts.get(key);
  if (cached && Date.now() - cached.at < FOUNDER_COUNT_TTL_MS) return cached;

  const [posts, members] = await Promise.all([
    (async () => {
      try {
        const { count, error } = await supabase
          .from("rora_posts").select("id", { count: "exact", head: true }).eq("verse_id", key);
        if (error) throw error;
        return Number.isFinite(Number(count)) ? Number(count) : null;
      } catch (err) {
        logger.warn({ err, slug: key, where: "membershipPayload.founder.posts" }, "Founder-Verse post count unavailable");
        return null;
      }
    })(),
    (async () => {
      try {
        const { count, error } = await supabase
          .from("verse_sub_accounts").select("id", { count: "exact", head: true })
          .eq("versetype", key).is("deactivated_at", null);
        if (error) throw error;
        return Number.isFinite(Number(count)) ? Number(count) : null;
      } catch (err) {
        logger.warn({ err, slug: key, where: "membershipPayload.founder.members" }, "Founder-Verse member count unavailable");
        return null;
      }
    })(),
  ]);

  const entry = { at: Date.now(), posts, members };
  // A total that failed is not cached as a total: a bad network window would
  // otherwise pin "0 posts" on the Aesthetics card for a full minute.
  if (posts != null || members != null) founderCounts.set(key, entry);
  return entry;
}

function readSubaccountMute(subaccount) {
  const accSettings = subaccount?.acc_settings;
  if (!accSettings || typeof accSettings !== "object" || Array.isArray(accSettings)) return null;
  const verseSettings = accSettings.verse_settings;
  if (!verseSettings || typeof verseSettings !== "object" || Array.isArray(verseSettings)) return null;
  const notifications = verseSettings.notifications;
  if (!notifications || typeof notifications !== "object" || Array.isArray(notifications)) return null;
  return typeof notifications.muted === "boolean" ? notifications.muted : null;
}

/**
 * Per-instance mute uses the same subaccount notification setting enforced by
 * the inbox gate. Membership metadata is read only as a rolling-deploy/legacy
 * fallback for toggles written before Overview shared the canonical setting.
 */
export function readMuted(membership, subaccount = null) {
  const canonical = readSubaccountMute(subaccount);
  if (canonical != null) return canonical;
  const meta = membership?.metadata;
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return false;
  return meta.muted === true;
}

function readCustomRole(membership) {
  const meta = membership?.metadata;
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null;
  const custom = String(meta.custom_role || meta.customRole || "").trim();
  return custom || null;
}

// `verseDisplayName` lives in ../contracts/verseDisplayName.js (one rule for
// Main and the Verse runtimes, VERSE-B6 C6-ID.F1).

/**
 * The Verse fields this service needs, named the same whether they arrived from
 * a full `verses` row or from the projected select below. Everything downstream
 * reads this shape, so the two paths cannot drift.
 */
function recipeKeyOf(verse) {
  const projected = verse?.recipeKey;
  if (projected != null) return String(projected).trim().toLowerCase() || null;
  return String(verse?.compiled_payload?.manifest?.recipe?.key || "").trim().toLowerCase() || null;
}

function heroUiOf(verse) {
  if (verse?.heroUi !== undefined) return verse.heroUi;
  const ui = verse?.compiled_payload?.routes?.feed?.features?.[0]?.props?.ui;
  return ui && typeof ui === "object" ? ui : null;
}

function defaultSurfaceOf(verse) {
  return verse?.defaultSurface
    ?? verse?.compiled_payload?.manifest?.runtime?.defaultSurface
    ?? null;
}

function membershipSurface(verse) {
  return verse?.surfaceAuthority !== undefined
    ? effectiveBuilderSurfaceFromParts({ builderConfig: verse.builder_config, manifest: { configAuthority: verse.surfaceAuthority, builderSurface: verse.builderSurface } })
    : effectiveBuilderSurface(verse);
}

function browseAnimationUrlOf(verse, verseMeta = null) {
  const showcase = membershipSurface(verse).showcase;
  const block = showcase && typeof showcase === "object" && !Array.isArray(showcase) ? showcase : {};
  // The compiled copy is read alongside the stored one because a canonical
  // Verse's `builder_config` is frozen at cutover — an owner's search cover
  // reaches the read model through `compiled_payload` and nowhere else.
  const compiled = heroUiOf(verse);
  const ui = compiled && typeof compiled === "object" ? compiled : {};
  const value = String(
    block.browseAnimationUrl
    || ui.browseAnimationUrl
    || block.searchImageUrl
    || block.search_image_url
    // The predefined Verse's configured search GIF is projected from
    // verse_definitions.assets.searchGifPath by the metadata registry. A
    // self-Verse shares that registry key but must never borrow its stock GIF.
    || (verse?.is_predefined === true ? verseMeta?.visuals?.searchGifUrl : null)
    || "",
  ).trim();
  return value || null;
}

function countMap(rows, key, { since = null, sinceKey = "" } = {}) {
  const out = new Map();
  const floor = since instanceof Date ? since.getTime() : null;
  for (const row of rows || []) {
    const id = Number(row?.[key]);
    if (!Number.isFinite(id) || id <= 0) continue;
    if (floor != null) {
      const at = row?.[sinceKey] ? new Date(row[sinceKey]).getTime() : NaN;
      if (!Number.isFinite(at) || at < floor) continue;
    }
    out.set(id, (out.get(id) || 0) + 1);
  }
  return out;
}

/**
 * The counted rows of `rora_posts`, folded by the Verse they belong to.
 *
 * The fold has to be told which text key means which Verse, because the column
 * holds two different kinds of thing (see `countPostsForSlug` above). Passing
 * the map in rather than deriving it here keeps this callable from a test with
 * no database.
 */
export function foldPostRows(rows, verseIdByKey, { since = null } = {}) {
  const out = new Map();
  const floor = since instanceof Date ? since.getTime() : null;
  for (const row of rows || []) {
    const verseId = verseIdByKey.get(String(row?.verse_id ?? "").trim().toLowerCase());
    if (!Number.isFinite(verseId)) continue;
    if (floor != null) {
      const at = row?.created_at ? new Date(row.created_at).getTime() : NaN;
      if (!Number.isFinite(at) || at < floor) continue;
    }
    out.set(verseId, (out.get(verseId) || 0) + 1);
  }
  return out;
}

/** The shape every counter block fills in, and what an empty one looks like. */
function emptyCounters() {
  return {
    members: new Map(), newMembers: new Map(),
    rooms: new Map(), channels: new Map(),
    posts: new Map(), newPosts: new Map(),
    reports: new Map(), accessRequests: new Map(),
    subaccountBoards: new Map(),
    // Which of the reads above actually answered. A count map cannot tell you
    // the difference on its own: a Verse with no open reports and a moderation
    // table nobody could read both come back as "no entry for this verse id".
    // Facts stay conservative and omit either; DETAILS use this to print the
    // measured zero, because "Open reports 0" is the sentence an owner is
    // looking for and omitting it reads as broken rather than as calm.
    measured: new Set(),
  };
}

/**
 * A count that distinguishes "none" from "not measured".
 * Returns a number when the read succeeded, `null` when it did not.
 */
function measuredCount(counters, key, id) {
  const value = counters?.[key]?.get(Number(id));
  if (Number.isFinite(value)) return value;
  return counters?.measured?.has(key) ? 0 : null;
}

/**
 * Every count the fact, detail and identity projectors can draw on, for the
 * whole membership set, in a fixed number of queries.
 *
 * WIDENED, NOT MULTIPLIED. The v2 widget wants four more numbers than v1 did
 * (new members this week, new content this week, the viewer's own posts, their
 * boards) and none of them costs an extra round trip: three come from selecting
 * one more COLUMN on a query that already ran, and boards is one grouped read of
 * a table holding five rows live. The founder-Verse post totals are the one
 * genuinely new request, and they are cached across users.
 *
 * @param {number[]} verseIds
 * @param {Map<string, number>} verseIdByPostKey  the text keys `rora_posts.verse_id`
 *   may hold, mapped back to a numeric verse id — see `countPostsForSlug`.
 * @param {number[]} subaccountIds  the viewer's own subaccounts
 */
async function loadCounters(verseIds, verseIdByPostKey = new Map(), subaccountIds = []) {
  if (!Array.isArray(verseIds) || verseIds.length === 0) return emptyCounters();
  const since = new Date(Date.now() - RECENT_WINDOW_MS);

  const measured = new Set();
  const safe = async (label, fn, fallback = new Map()) => {
    try {
      const result = await fn();
      measured.add(label);
      return result;
    } catch (err) {
      logger.warn({ err, where: `membershipPayload.${label}` }, "Membership payload counter unavailable");
      return fallback;
    }
  };

  // Only the keys that are NOT plain numeric verse ids need their own read; the
  // numeric ones are already covered by the grouped `.in()` below.
  const slugKeys = [...verseIdByPostKey.keys()].filter((key) => !/^\d+$/.test(key));

  const [
    memberRows, rooms, channels, postRows, reports, accessRequests,
    subaccountBoards, slugCounts,
  ] = await Promise.all([
    safe("members", async () => {
      const { data, error } = await supabase
        .from("verse_memberships").select("verse_id, joined_at").in("verse_id", verseIds).eq("status", "active");
      if (error) throw error;
      return data || [];
    }, []),
    safe("rooms", async () => {
      const { data, error } = await supabase
        .from("verse_chat_rooms").select("verse_id").in("verse_id", verseIds).eq("status", "active");
      if (error) throw error;
      return countMap(data, "verse_id");
    }),
    safe("channels", async () => {
      const { data, error } = await supabase
        .from("verse_chat_channels").select("verse_id").in("verse_id", verseIds).eq("status", "active");
      if (error) throw error;
      return countMap(data, "verse_id");
    }),
    safe("posts", async () => {
      const { data, error } = await supabase
        .from("rora_posts")
        .select("verse_id, verse_subaccount_id, created_at")
        .in("verse_id", verseIds);
      if (error) throw error;
      return data || [];
    }, []),
    safe("reports", async () => {
      const { data, error } = await supabase
        .from("verse_moderation_reports").select("verse_id").in("verse_id", verseIds).eq("status", "open");
      if (error) throw error;
      return countMap(data, "verse_id");
    }),
    safe("accessRequests", async () => {
      const { data, error } = await supabase
        .from("verse_channel_access_requests").select("verse_id").in("verse_id", verseIds).eq("status", "pending");
      if (error) throw error;
      return countMap(data, "verse_id");
    }),
    subaccountIds.length
      ? safe("boards", async () => {
        const { data, error } = await supabase
          .from("verse_boards").select("subaccount_id").in("subaccount_id", subaccountIds);
        if (error) throw error;
        return countMap(data, "subaccount_id");
      })
      : Promise.resolve(new Map()),
    Promise.all(slugKeys.map(async (slug) => [slug, await countFounderTotals(slug)])),
  ]);

  const posts = foldPostRows(postRows, verseIdByPostKey);
  const members = countMap(memberRows, "verse_id");
  for (const [slug, totals] of slugCounts) {
    const verseId = verseIdByPostKey.get(slug);
    if (!Number.isFinite(verseId)) continue;
    // `value == null` FIRST: `Number(null)` is 0 and `Number.isFinite(0)` is
    // true, so a head count that FAILED would otherwise be written as a
    // confident zero — the Aesthetics card claiming no posts at all.
    if (totals?.posts != null && Number.isFinite(Number(totals.posts))) posts.set(verseId, Number(totals.posts));
    if (totals?.members != null && Number.isFinite(Number(totals.members))) members.set(verseId, Number(totals.members));
  }

  // The two derived maps answer exactly when the read they were folded from did.
  if (measured.has("members")) measured.add("newMembers");
  if (measured.has("posts")) measured.add("newPosts");
  if (measured.has("boards")) measured.add("subaccountBoards");

  return {
    measured,
    members,
    newMembers: countMap(memberRows, "verse_id", { since, sinceKey: "joined_at" }),
    rooms,
    channels,
    posts,
    // Neither weekly map is backfilled from a founder Verse's head count: a
    // head count answers "how many", never "how many lately", and reporting the
    // total as a weekly figure would be a lie the card cannot detect.
    newPosts: foldPostRows(postRows, verseIdByPostKey, { since }),
    reports,
    accessRequests,
    subaccountBoards,
  };
}

/**
 * The facts for one Verse, in the order its recipe declared them.
 *
 * A declared key with no measurement is SKIPPED. That is what keeps "this Verse
 * has no rooms" and "nobody could read the room table" from rendering as the
 * same sentence.
 */
/** Fact key → the label it prints and the counter it reads. */
const FACT_SOURCES = Object.freeze({
  members:  { label: "Members",  counter: "members" },
  rooms:    { label: "Rooms",    counter: "rooms" },
  channels: { label: "Channels", counter: "channels" },
  posts:    { label: "Posts",    counter: "posts" },
  works:    { label: "Works",    counter: "posts" },
  entries:  { label: "Entries",  counter: "posts" },
  drops:    { label: "Drops",    counter: "posts" },
});

function factSources(counters) {
  const out = {};
  for (const [key, source] of Object.entries(FACT_SOURCES)) {
    out[key] = { label: source.label, map: counters[source.counter] };
  }
  return out;
}

function buildFacts(profile, verseId, counters) {
  const SOURCES = factSources(counters);
  const out = [];
  for (const key of profile.factKeys || []) {
    const source = SOURCES[key];
    if (!source) continue;
    const value = source.map.get(Number(verseId));
    if (!Number.isFinite(value)) continue;
    out.push({ key, label: source.label, value });
  }
  return out;
}

/**
 * The two numbers every card carries, whatever recipe it is.
 *
 * `facts` is a per-recipe list and stays one — a Room Network card has room and
 * channel counts a Reader card should never claim. But the ORBIT cards are read
 * side by side, five at a time, and five cards each showing a different pair of
 * numbers is five cards that cannot be compared. These two are the pair: how
 * many people are in it, and how much of the thing it exists to hold.
 *
 * Both obey the honesty rule — `null` where nothing was measured, so the card
 * omits the line rather than printing a zero it did not count.
 */
function buildHeadline(profile, verseId, counters) {
  const contentKey = profile.contentKey || null;
  const source = contentKey ? FACT_SOURCES[contentKey] : null;
  // `measuredCount`, not a bare map lookup: a Verse whose post table answered
  // and held nothing for it has ZERO posts, and a card that omits the line
  // there reads as broken rather than as empty. `facts` stays conservative —
  // that list is per-recipe and its absences carry meaning.
  const content = source ? measuredCount(counters, source.counter, verseId) : null;
  return {
    members: measuredCount(counters, "members", verseId),
    content: contentKey && content != null
      ? { key: contentKey, label: profile.contentLabel || source.label, value: content }
      : null,
  };
}

function socialCountsOf(subaccount) {
  const settings = subaccount?.acc_settings;
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return { followers: null, following: null };
  }
  const read = (...keys) => {
    for (const key of keys) {
      if (!(key in settings)) continue;
      const raw = settings[key];
      if (Array.isArray(raw)) return raw.length;
      const n = Number(raw);
      if (Number.isFinite(n)) return Math.max(0, n);
    }
    return null;
  };
  return {
    followers: read("followers_count", "followersCount", "followers"),
    following: read("following_count", "followingCount", "following"),
  };
}

/**
 * The viewer's identity in this Verse.
 *
 * ALWAYS BUILT NOW. v1 returned `null` for any recipe whose members have no
 * public face — a Reader subscriber, a Showcase visitor — on the reasoning that
 * rendering an empty profile shell fills a card with the absence of a thing
 * nobody asked for. That reasoning still holds for the WIDGET, and
 * `isPublicFace` below is how it keeps holding: the widget says "Your identity
 * here" for a face others see, and labels it as private to you otherwise.
 *
 * It does not hold for the orbit CARD, which shows five Verses at once and has
 * to say who you are in each of them in the same words. A card with a name on it
 * and a card without are not two designs, they are one design and one hole.
 *
 * Where the subaccount itself is thin — measured live, 50 of 106 self-verse
 * subaccounts carry no avatar — the fields come back null and the CLIENT falls
 * back to the main account, which is what it was already doing and is the truth:
 * that IS who you are there.
 */
function buildSubaccountFacet(profile, subaccount, counters) {
  if (!subaccount) return null;
  const data = subaccount.profiledata && typeof subaccount.profiledata === "object" ? subaccount.profiledata : {};
  const displayName = String(data.displayName || data.display_name || data.name || "").trim();
  const username = String(data.username || data.handle || "").replace(/^@/, "").trim();
  const avatarUrl = String(data.pfp || data.profilePicture || data.profile_picture || data.avatar || "").trim();
  const bio = String(data.bio || data.about || data.description || "").trim();
  const boards = measuredCount(counters, "subaccountBoards", subaccount.id);
  const social = socialCountsOf(subaccount);
  return {
    id: subaccount.id ?? null,
    displayName: displayName || null,
    username: username || null,
    avatarUrl: avatarUrl || null,
    bio: bio || null,
    // Whether this identity is something OTHER members of the Verse see, or a
    // row that exists because the plumbing needed one.
    isPublicFace: profile.subaccountFacet === true,
    followers: social.followers,
    following: social.following,
    boards,
    lastActiveAt: subaccount.last_active_at || null,
    // The card uses this to decide between an identity row and a quieter
    // treatment, instead of each renderer re-deriving "is this profile real".
    hasIdentity: Boolean(displayName || username || avatarUrl),
  };
}

const VISIBILITY_LABEL = Object.freeze({
  public: "Public",
  unlisted: "Unlisted",
  invite_only: "Invite only",
  private: "Private",
});

/**
 * One membership's payload.
 *
 * Pure apart from the maps handed in, so the contract suite can exercise every
 * branch — owner vs member, dormant vs active, predefined vs self — without a
 * database.
 */
export function buildMembershipPayload({
  membership,
  verse,
  subaccount = null,
  verseMeta = null,
  counters,
  setupStepsRemaining = null,
  ownerName = null,
}) {
  if (!verse) return unavailablePayload({ verseId: membership?.verse_id, reason: "verse_unreadable" });

  const verseId = Number(verse.verse_id);
  const recipeKey = recipeKeyOf(verse);
  const profile = resolveRecipeProfile(recipeKey);
  const role = String(membership?.role || "member").trim().toLowerCase();
  const isPredefined = verse?.is_predefined === true;
  const standing = subaccount?.deactivated_at ? "dormant" : "active";
  const heroUi = heroUiOf(verse);
  const hero = resolveHeroFromParts({ builderConfig: membershipSurface(verse), heroUi, verseMeta });
  const browseAnimationUrl = browseAnimationUrlOf(verse, verseMeta);
  const carouselHero = isPredefined ? hero.heroImageUrl
    : resolveHeroFromParts({ builderConfig: membershipSurface(verse), heroUi }).heroImageUrl;
  const visibility = String(verse?.visibility || "").trim().toLowerCase();
  const customRole = readCustomRole(membership);
  const ownerSignalKeys = new Set(profile.ownerSignalKeys || []);

  return {
    version: MEMBERSHIP_PAYLOAD_VERSION,
    available: true,
    verseId,
    slug: verse.slug || null,
    recipeKey,
    recipeLabel: profile.label,
    templateKey: verse.template_key || null,
    isPredefined,

    identity: {
      name: verseDisplayName(verse),
      tagline: String(membershipSurface(verse).tagline || "").trim() || null,
      heroImageUrl: hero.heroImageUrl,
      backgroundImageUrl: hero.backgroundImageUrl,
      // The universal Verse-search visual is intentionally independent from
      // both hero slots. It may be a still image or a GIF despite this field's
      // historical `Animation` name.
      browseAnimationUrl,
      // One visual for both the card and its expanded panel. Background art
      // is deliberately not a fallback (W-15).
      carouselBackground: { kind: browseAnimationUrl ? "banner" : carouselHero ? "hero" : "black", src: browseAnimationUrl || carouselHero || null },
      // Release 2.2.19g (owner, 16 Nov): the selected Verse's panel shows its own
      // hero, with the banner above it. The Verse's OWN hero only (the same source
      // the descriptor uses), never template art; null when it has none. The
      // carousel cards keep `carouselBackground`.
      panelHeroUrl: carouselHero || null,
      // A token, not CSS — the frontend owns the palette table this names.
      heroPalette: resolvePaletteFromParts({ builderConfig: membershipSurface(verse), heroUi }),
      accentColor: hero.accentColor,
      fontClass: verseMeta?.fontClass || null,
      // Compiled per-instance identity, not template metadata. Self-verses all
      // share `aesthetic_club`, so a template lookup cannot distinguish a
      // Reader title from a Channel Hub title.
      nativeFontFamily: nativeFontFamilyOf(verse),
      defaultSurface: defaultSurfaceOf(verse),
      visibility: visibility || null,
    },

    viewer: {
      role,
      // Custom roles ride on membership metadata because `verse_memberships.role`
      // is a DB-closed vocabulary; writing a custom id into the column silently
      // removes chat READ.
      customRole,
      standing,
      muted: readMuted(membership, subaccount),
      joinedAt: membership?.joined_at || null,
      isDefault: subaccount?.is_default === true,
      isPinned: subaccount?.is_pinned === true,
      // `Number(null)` is 0, so the obvious `Number.isFinite(Number(...))` here
      // reported every UNASSIGNED subaccount as claiming orbit position 0.
      displaySlot: normalizeDisplaySlot(subaccount?.display_slot),
      subaccount: buildSubaccountFacet(profile, subaccount, counters),
    },

    // Which detail surfaces this recipe genuinely has. The Overview's panel row
    // was chosen by a TEMPLATE-keyed registry whose own comment admitted it was
    // provisional, so a Reader archive was offered a Messages panel for
    // messaging it does not have. The recipe answers now.
    surfaces: profile.surfaces || { profile: true, feed: true, activity: true },

    // These are SUBACCOUNT metrics, not Verse facts. The legacy predefined
    // Verses own the old Posts / Boards / Followers / Following model; a
    // self-recipe gets only the metrics it explicitly declares.
    identityMetricKeys: isPredefined
      ? ["posts", "boards", "followers", "following"]
      : [...(profile.identityMetricKeys || [])],

    // Lets the renderer distinguish universal membership signals from
    // recipe-native operational ones without branching on recipe names.
    ownerSignalKeys: [...ownerSignalKeys],

    facts: buildFacts(profile, verseId, counters),

    // The pair every orbit card carries, in the recipe's own words.
    headline: buildHeadline(profile, verseId, counters),

    // The fused widget's lower half. Role-gated in the contract, not here, so
    // "what may an owner see that a member may not" has one answer with a test.
    details: resolveDetails({
      role,
      values: {
        "your-role": customRole || (role ? role.charAt(0).toUpperCase() + role.slice(1) : null),
        visibility: visibility ? (VISIBILITY_LABEL[visibility] || visibility) : null,
        // Naming yourself as the person who runs it is noise on your own card.
        "run-by": role === "owner" ? null : ownerName,
        joined: membership?.joined_at || null,
        "new-members": ownerSignalKeys.has("new-members")
          ? measuredCount(counters, "newMembers", verseId)
          : null,
        // A founder Verse's post total comes from a HEAD count, which cannot be
        // sliced by date — so this stays null there rather than reporting the
        // all-time figure as a weekly one.
        "new-content": ownerSignalKeys.has("new-content")
          ? measuredCount(counters, "newPosts", verseId)
          : null,
        "reports-open": ownerSignalKeys.has("reports-open")
          ? measuredCount(counters, "reports", verseId)
          : null,
        "access-pending": ownerSignalKeys.has("access-pending")
          ? measuredCount(counters, "accessRequests", verseId)
          : null,
      },
    }),

    attention: resolveAttention({
      role,
      counts: {
        "moderation-queue": counters.reports.get(verseId) ?? null,
        "access-requests": counters.accessRequests.get(verseId) ?? null,
        "setup-incomplete": setupStepsRemaining,
      },
    }),

    controls: resolveControls({
      role,
      standing,
      isPredefined,
      isDefault: subaccount?.is_default === true,
      isPinned: subaccount?.is_pinned === true,
      muted: readMuted(membership, subaccount),
      // Decides whether the Verse can be REFERRED at all — see CONTROL.SHARE.
      visibility,
    }),
  };
}

/** The Verse fields this service reads, projected the same way in both queries. */
const VERSE_PROJECTION = `
  verse_id, slug, template_key, is_predefined, status, visibility,
  owner_user_id, builder_config,
  surfaceAuthority:compiled_payload->manifest->>configAuthority,
  builderSurface:compiled_payload->manifest->builderSurface,
  compiledName:compiled_payload->>name,
  recipeKey:compiled_payload->manifest->recipe->>key,
  defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
  designFontDisplay:compiled_payload->manifest->runtime->designTokens->>fontDisplay,
  themeFontDisplay:compiled_payload->manifest->runtime->themeTokens->>fontDisplay,
  heroUi:compiled_payload->routes->feed->features->0->props->ui
`;

/**
 * Verses the user has a SUBACCOUNT in but no membership row for.
 *
 * MEASURED, not hypothetical: 10 of 107 live subaccounts are in this state, and
 * three of them belong to the account this pass was built against — its Anime,
 * Car and Tech cards. They are legacy founder subaccounts minted before
 * `verse_memberships` existed, and because THIS service is membership-first
 * they produced no payload at all: those three cards rendered a name and a
 * handle and nothing else, no member count, no post count, no picture. Beside
 * two cards that had all of it.
 *
 * The mirror image of `loadMembershipsWithoutSubaccount` in the cockpit
 * contract, which covers the same gap from the other side. A synthesized
 * membership claims `member`, which is the weakest true thing that can be said:
 * they plainly participate — they have an identity in there — and no row says
 * they run it.
 */
async function loadSubaccountVersesWithoutMembership(subaccountRows, coveredVerseIds) {
  const wanted = [...new Set(
    (subaccountRows || [])
      .map((row) => Number(row.verse_id))
      .filter((id) => Number.isFinite(id) && id > 0 && !coveredVerseIds.has(id)),
  )];
  if (wanted.length === 0) return [];
  try {
    const { data, error } = await supabase
      .from("verses")
      .select(VERSE_PROJECTION)
      .in("verse_id", wanted)
      .eq("status", "active");
    if (error) throw error;
    const byVerseId = new Map((data || []).map((verse) => [Number(verse.verse_id), verse]));
    const out = [];
    for (const row of subaccountRows) {
      const verse = byVerseId.get(Number(row.verse_id));
      if (!verse) continue;
      out.push({
        verse_id: Number(row.verse_id),
        role: "member",
        status: "active",
        subaccount_id: Number(row.id),
        joined_at: row.created_at || null,
        metadata: null,
        membershipSynthesized: true,
        verse,
      });
      byVerseId.delete(Number(row.verse_id));
    }
    return out;
  } catch (err) {
    logger.warn({ err, where: "membershipPayload.subaccountOnlyVerses" }, "Could not backfill subaccount-only Verses");
    return [];
  }
}

/**
 * Every membership payload for a user.
 *
 * Ordering is left to the caller: the cockpit has its own slot/default/pinned
 * rules and this service must not quietly hold a second opinion about them.
 */
export async function buildMembershipPayloads(userId) {
  // PROJECTED, not `compiled_payload`. Selecting the whole column pulled 970KB
  // for a 37-membership user against 44KB for the fields actually read — 22x
  // the bytes, every 30 seconds, for a small scalar projection. The jsonb
  // paths below are exactly what `buildMembershipPayload` consumes.
  const [{ data: memberships, error }, subaccountRows] = await Promise.all([
    supabase
      .from("verse_memberships")
      .select(`
        verse_id, role, status, subaccount_id, joined_at, metadata,
        verse:verses ( ${VERSE_PROJECTION} )
      `)
      .eq("user_id", userId)
      .eq("status", "active"),
    // Every one of the user's own subaccounts, not just the ones a membership
    // names — that is what makes the backfill below possible.
    supabase
      .from("verse_sub_accounts")
      .select("id, verse_id, profiledata, acc_settings, is_default, is_pinned, display_slot, deactivated_at, last_active_at, created_at")
      .eq("user_id", userId)
      .then(({ data, error: subError }) => {
        if (subError) {
          logger.warn({ err: subError, userId, where: "membershipPayload.subaccounts" }, "Subaccount facet unavailable");
          return [];
        }
        return data || [];
      }),
  ]);

  if (error) {
    logger.error({ err: error, userId, where: "buildMembershipPayloads" }, "Failed to read memberships");
    return [];
  }

  const fromMembership = (memberships || []).filter((row) => row?.verse && row.verse.status === "active");
  const covered = new Set(fromMembership.map((row) => Number(row.verse_id)));
  const backfilled = await loadSubaccountVersesWithoutMembership(subaccountRows, covered);

  const live = [...fromMembership, ...backfilled];
  const verseIds = live.map((row) => Number(row.verse_id)).filter((id) => Number.isFinite(id) && id > 0);
  if (verseIds.length === 0) return [];

  const subaccountIds = (subaccountRows || [])
    .map((row) => Number(row.id))
    .filter((id) => Number.isFinite(id) && id > 0);

  // How `rora_posts.verse_id` may name each of these Verses. A self-verse writes
  // its numeric id; a founder Verse writes its slug. Both keys map back to the
  // one numeric id everything else in this service is keyed on.
  const verseIdByPostKey = new Map();
  for (const row of live) {
    const verseId = Number(row.verse_id);
    if (!Number.isFinite(verseId) || verseId <= 0) continue;
    verseIdByPostKey.set(String(verseId), verseId);
    if (row.verse?.is_predefined === true) {
      const slug = String(row.verse?.slug || "").trim().toLowerCase();
      if (slug) verseIdByPostKey.set(slug, verseId);
    }
  }

  // Only the owners of Verses the viewer does NOT own are worth a name: the
  // "Run by" row is suppressed on your own Verses, so looking those up would be
  // a read whose answer is thrown away.
  const foreignOwnerIds = [...new Set(live
    .filter((row) => String(row.role || "").trim().toLowerCase() !== "owner")
    .map((row) => Number(row.verse?.owner_user_id))
    .filter((id) => Number.isFinite(id) && id > 0))];

  const [counters, ownerRows] = await Promise.all([
    loadCounters(verseIds, verseIdByPostKey, subaccountIds),
    foreignOwnerIds.length
      ? supabase
        .from("rora")
        .select("id, username, name")
        .in("id", foreignOwnerIds)
        .then(({ data, error: ownerError }) => {
          if (ownerError) {
            logger.warn({ err: ownerError, userId, where: "membershipPayload.owners" }, "Verse owner names unavailable");
            return [];
          }
          return data || [];
        })
      : Promise.resolve([]),
  ]);

  const subaccountById = new Map((subaccountRows || []).map((row) => [Number(row.id), row]));
  const ownerNameById = new Map((ownerRows || []).map((row) => [
    Number(row.id),
    String(row.name || "").trim() || (row.username ? `@${row.username}` : null),
  ]));

  // Template metadata, resolved ONCE PER TEMPLATE and in parallel.
  //
  // This was `await getVerseMetadata(...)` inside the per-membership loop,
  // which is a serial round trip per card: measured at 5.8 SECONDS for a user
  // with 36 memberships, on a read the Overview polls every 30 seconds. The
  // templates repeat heavily (29 of that user's 36 Verses share a handful), so
  // deduping first turns 36 serial calls into a handful of parallel ones.
  // A failure here costs styling, never the card.
  const templateKeys = [...new Set(
    live.map((row) => String(row.verse?.template_key || "").trim()).filter(Boolean),
  )];
  const metaEntries = await Promise.all(templateKeys.map(async (key) => [
    key,
    await getVerseMetadata(key).catch(() => null),
  ]));
  const metaByTemplate = new Map(metaEntries);

  const payloads = live.map((membership) => buildMembershipPayload({
    membership,
    verse: membership.verse,
    subaccount: subaccountById.get(Number(membership.subaccount_id)) || null,
    verseMeta: metaByTemplate.get(String(membership.verse?.template_key || "").trim()) || null,
    counters,
    ownerName: ownerNameById.get(Number(membership.verse?.owner_user_id)) || null,
  }));
  // List 03 part 4: a picture no one can be served (removed, deleted, unscreened) is sent as null, as on the cards.
  const { withoutDeadMembershipVisuals } = await import("../../mediaArch/verseListingVisuals.js");
  return withoutDeadMembershipVisuals(payloads);
}

/**
 * Mute or unmute a Verse for one member.
 *
 * The flag lives on the Verse-scoped subaccount notification settings already
 * enforced by `isVerseNotificationEnabled`. `verse_user_settings` is keyed on
 * `verse_type` — a TEMPLATE — so muting one Channel Hub there would mute every
 * Channel Hub the user belongs to. Measured live: one account holds 12 Verses
 * on a single template.
 *
 * Read-modify-write on `acc_settings` can race another settings save. The scope
 * is one user's own exact Verse identity and this endpoint is rate-limited; the
 * nested documents are preserved. A database json-path setter is the next step
 * if concurrent Verse-settings editing becomes common.
 */
export async function setVerseMuted({ userId, verseId, muted }) {
  const { data: existing, error: readError } = await supabase
    .from("verse_memberships")
    .select("id, subaccount_id")
    .eq("user_id", userId)
    .eq("verse_id", verseId)
    .eq("status", "active")
    .maybeSingle();
  if (readError) throw readError;
  if (!existing) {
    const error = new Error("You are not a member of this Verse.");
    error.status = 404;
    error.code = "not_a_member";
    throw error;
  }

  const subaccountId = Number(existing.subaccount_id);
  if (!Number.isInteger(subaccountId) || subaccountId <= 0) {
    const error = new Error("This Verse membership has no editable subaccount settings.");
    error.status = 409;
    error.code = "subaccount_missing";
    throw error;
  }

  const { data: subaccount, error: subaccountError } = await supabase
    .from("verse_sub_accounts")
    .select("id, acc_settings")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .eq("verse_id", verseId)
    .maybeSingle();
  if (subaccountError) throw subaccountError;
  if (!subaccount) {
    const error = new Error("This Verse subaccount could not be found.");
    error.status = 409;
    error.code = "subaccount_missing";
    throw error;
  }

  const current = subaccount.acc_settings && typeof subaccount.acc_settings === "object" && !Array.isArray(subaccount.acc_settings)
    ? subaccount.acc_settings
    : {};
  const verseSettings = current.verse_settings && typeof current.verse_settings === "object" && !Array.isArray(current.verse_settings)
    ? current.verse_settings
    : {};
  const notifications = verseSettings.notifications && typeof verseSettings.notifications === "object" && !Array.isArray(verseSettings.notifications)
    ? verseSettings.notifications
    : {};
  const next = {
    ...current,
    verse_settings: {
      ...verseSettings,
      notifications: { ...notifications, muted: muted === true },
    },
  };

  const { error: writeError } = await supabase
    .from("verse_sub_accounts")
    .update({ acc_settings: next })
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .eq("verse_id", verseId);
  if (writeError) throw writeError;

  return { verseId: Number(verseId), muted: muted === true };
}
