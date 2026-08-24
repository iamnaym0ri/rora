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
import { logger } from "../../shared/logger.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { resolveHeroFromParts, resolvePaletteFromParts } from "../../verseArch/shared/verseHeroImage.js";
import {
  MEMBERSHIP_PAYLOAD_VERSION,
  resolveAttention,
  resolveControls,
  resolveRecipeProfile,
  unavailablePayload,
} from "../contracts/verseMembershipPayload.js";

/** Per-instance mute lives on the membership row's own metadata. */
export function readMuted(membership) {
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

function humanizeSlug(slug) {
  return String(slug || "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * The Verse fields this service needs, named the same whether they arrived from
 * a full `verses` row or from the projected select below. Everything downstream
 * reads this shape, so the two paths cannot drift.
 */
function verseDisplayName(verse) {
  const compiled = String(verse?.compiledName ?? verse?.compiled_payload?.name ?? "").trim();
  if (compiled) return compiled;
  const builder = String(verse?.builder_config?.name || "").trim();
  if (builder) return builder;
  return humanizeSlug(verse?.slug) || "Verse";
}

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

function countMap(rows, key) {
  const out = new Map();
  for (const row of rows || []) {
    const id = Number(row?.[key]);
    if (!Number.isFinite(id) || id <= 0) continue;
    out.set(id, (out.get(id) || 0) + 1);
  }
  return out;
}

/**
 * Every count the fact projectors can draw on, for the whole membership set, in
 * a fixed number of queries.
 *
 * Each block fails independently. A moderation table that is not migrated in
 * this environment must cost the caller a missing fact, never a missing card —
 * so a rejected query leaves its map empty and the facts that depend on it are
 * simply not emitted.
 */
async function loadCounters(verseIds) {
  const empty = {
    members: new Map(), rooms: new Map(), channels: new Map(),
    posts: new Map(), reports: new Map(), accessRequests: new Map(),
  };
  if (!Array.isArray(verseIds) || verseIds.length === 0) return empty;

  const safe = async (label, fn) => {
    try { return await fn(); }
    catch (err) {
      logger.warn({ err, where: `membershipPayload.${label}` }, "Membership payload counter unavailable");
      return new Map();
    }
  };

  const [members, rooms, channels, posts, reports, accessRequests] = await Promise.all([
    safe("members", async () => {
      const { data, error } = await supabase
        .from("verse_memberships").select("verse_id").in("verse_id", verseIds).eq("status", "active");
      if (error) throw error;
      return countMap(data, "verse_id");
    }),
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
        .from("rora_posts").select("verse_id").in("verse_id", verseIds);
      if (error) throw error;
      return countMap(data, "verse_id");
    }),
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
  ]);

  return { members, rooms, channels, posts, reports, accessRequests };
}

/**
 * The facts for one Verse, in the order its recipe declared them.
 *
 * A declared key with no measurement is SKIPPED. That is what keeps "this Verse
 * has no rooms" and "nobody could read the room table" from rendering as the
 * same sentence.
 */
function buildFacts(profile, verseId, counters) {
  const SOURCES = {
    members:  { label: "Members",  map: counters.members },
    rooms:    { label: "Rooms",    map: counters.rooms },
    channels: { label: "Channels", map: counters.channels },
    posts:    { label: "Posts",    map: counters.posts },
    works:    { label: "Works",    map: counters.posts },
    entries:  { label: "Entries",  map: counters.posts },
  };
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
 * The viewer's subaccount, when the recipe considers it meaningful.
 *
 * `subaccountFacet: false` recipes get `null` rather than an emptied-out
 * object: a Reader subscriber has no public face in the archive, and rendering
 * the absence of one fills the card with a thing that was never asked for.
 */
function buildSubaccountFacet(profile, subaccount) {
  if (!profile.subaccountFacet || !subaccount) return null;
  const data = subaccount.profiledata && typeof subaccount.profiledata === "object" ? subaccount.profiledata : {};
  const displayName = String(data.displayName || data.display_name || data.name || "").trim();
  const username = String(data.username || data.handle || "").replace(/^@/, "").trim();
  const avatarUrl = String(data.pfp || data.profilePicture || data.profile_picture || data.avatar || "").trim();
  return {
    id: subaccount.id ?? null,
    displayName: displayName || null,
    username: username || null,
    avatarUrl: avatarUrl || null,
    // The card uses this to decide between an identity row and a quieter
    // treatment, instead of each renderer re-deriving "is this profile real".
    hasIdentity: Boolean(displayName || username || avatarUrl),
  };
}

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
}) {
  if (!verse) return unavailablePayload({ verseId: membership?.verse_id, reason: "verse_unreadable" });

  const verseId = Number(verse.verse_id);
  const recipeKey = recipeKeyOf(verse);
  const profile = resolveRecipeProfile(recipeKey);
  const role = String(membership?.role || "member").trim().toLowerCase();
  const isPredefined = verse?.is_predefined === true;
  const standing = subaccount?.deactivated_at ? "dormant" : "active";
  const heroUi = heroUiOf(verse);
  const hero = resolveHeroFromParts({ builderConfig: verse.builder_config, heroUi, verseMeta });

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
      tagline: String(verse?.builder_config?.tagline || "").trim() || null,
      heroImageUrl: hero.heroImageUrl,
      backgroundImageUrl: hero.backgroundImageUrl,
      // A token, not CSS — the frontend owns the palette table this names.
      heroPalette: resolvePaletteFromParts({ builderConfig: verse.builder_config, heroUi }),
      accentColor: hero.accentColor,
      fontClass: verseMeta?.fontClass || null,
      defaultSurface: defaultSurfaceOf(verse),
    },

    viewer: {
      role,
      // Custom roles ride on membership metadata because `verse_memberships.role`
      // is a DB-closed vocabulary; writing a custom id into the column silently
      // removes chat READ.
      customRole: readCustomRole(membership),
      standing,
      muted: readMuted(membership),
      joinedAt: membership?.joined_at || null,
      isDefault: subaccount?.is_default === true,
      isPinned: subaccount?.is_pinned === true,
      displaySlot: Number.isFinite(Number(subaccount?.display_slot)) ? Number(subaccount.display_slot) : null,
      subaccount: buildSubaccountFacet(profile, subaccount),
    },

    // Which detail surfaces this recipe genuinely has. The Overview's panel row
    // was chosen by a TEMPLATE-keyed registry whose own comment admitted it was
    // provisional, so a Reader archive was offered a Messages panel for
    // messaging it does not have. The recipe answers now.
    surfaces: profile.surfaces || { profile: true, feed: true, activity: true },

    facts: buildFacts(profile, verseId, counters),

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
      muted: readMuted(membership),
    }),
  };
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
  // the bytes, every 30 seconds, for four values. The four jsonb paths below
  // are exactly what `buildMembershipPayload` consumes.
  const { data: memberships, error } = await supabase
    .from("verse_memberships")
    .select(`
      verse_id, role, status, subaccount_id, joined_at, metadata,
      verse:verses (
        verse_id, slug, template_key, is_predefined, status, builder_config,
        compiledName:compiled_payload->>name,
        recipeKey:compiled_payload->manifest->recipe->>key,
        defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
        heroUi:compiled_payload->routes->feed->features->0->props->ui
      )
    `)
    .eq("user_id", userId)
    .eq("status", "active");

  if (error) {
    logger.error({ err: error, userId, where: "buildMembershipPayloads" }, "Failed to read memberships");
    return [];
  }

  const live = (memberships || []).filter((row) => row?.verse && row.verse.status === "active");
  const verseIds = live.map((row) => Number(row.verse_id)).filter((id) => Number.isFinite(id) && id > 0);
  if (verseIds.length === 0) return [];

  const subaccountIds = live.map((row) => Number(row.subaccount_id)).filter((id) => Number.isFinite(id) && id > 0);

  const [counters, subaccountRows] = await Promise.all([
    loadCounters(verseIds),
    subaccountIds.length
      ? supabase
        .from("verse_sub_accounts")
        .select("id, profiledata, is_default, is_pinned, display_slot, deactivated_at, last_active_at")
        .in("id", subaccountIds)
        .then(({ data, error: subError }) => {
          if (subError) {
            logger.warn({ err: subError, userId, where: "membershipPayload.subaccounts" }, "Subaccount facet unavailable");
            return [];
          }
          return data || [];
        })
      : Promise.resolve([]),
  ]);

  const subaccountById = new Map((subaccountRows || []).map((row) => [Number(row.id), row]));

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

  return live.map((membership) => buildMembershipPayload({
    membership,
    verse: membership.verse,
    subaccount: subaccountById.get(Number(membership.subaccount_id)) || null,
    verseMeta: metaByTemplate.get(String(membership.verse?.template_key || "").trim()) || null,
    counters,
  }));
}

/**
 * Mute or unmute a Verse for one member.
 *
 * The flag lives on `verse_memberships.metadata`, which is the row that already
 * says "this person, this Verse". The obvious-looking alternative,
 * `verse_user_settings`, is keyed on `verse_type` — a TEMPLATE — so muting one
 * Channel Hub would mute every Channel Hub the user belongs to. Measured live:
 * one account holds 12 Verses on a single template.
 *
 * Read-modify-write on a jsonb column races a concurrent writer. The scope here
 * is one user's own membership row and the only writer is that user, so the
 * race needs two of their own devices to collide on the same Verse in the same
 * instant; the cost if it happens is a lost mute toggle, which they can see and
 * redo. A CAS loop would be the answer if anything else wrote this key.
 */
export async function setVerseMuted({ userId, verseId, muted }) {
  const { data: existing, error: readError } = await supabase
    .from("verse_memberships")
    .select("id, metadata")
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

  const current = existing.metadata && typeof existing.metadata === "object" && !Array.isArray(existing.metadata)
    ? existing.metadata
    : {};
  const next = { ...current, muted: muted === true };

  const { error: writeError } = await supabase
    .from("verse_memberships")
    .update({ metadata: next })
    .eq("id", existing.id);
  if (writeError) throw writeError;

  return { verseId: Number(verseId), muted: muted === true };
}
