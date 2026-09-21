// =====================================================================
// Outreach drafts — the preview payload (Track A / A2a, R5)
// =====================================================================
//
// What the token route returns so the recipient's phone can render the draft
// AS THE REAL RECIPE — its layout, design profile, regions and navigation —
// through the recipe's own layout roots in a read-only preview mode.
//
// It is built ONLY from the draft's configuration:
//
//   · the compiled Verse identity and theme coordinates the Verse shell stamps
//     on `.verse-surface` (tone, archetype, style profile, region shape, tokens);
//   · the recipe instance's structural layout (`projectRecipeStateLayout`) and
//     the applied Design Studio presentation (`runtimePresentation`) — the same
//     two values `recipeState` gives a member;
//   · the recipe's structure: Reader topic shelves, Showcase wall identity,
//     Channel Hub rooms and channels.
//
// It deliberately carries NO content, NO people and NO activity: no works,
// posts or messages; no owner, curator, artist or member identity; no counts,
// presence, unread numbers or timestamps. Reader's scaffold containers
// contribute their topic LABEL only — never a row, a title or a body — so they
// render as labelled structure and never as posts. No internal id leaves the
// server: Channel Hub's client contract needs positive integer ids, so rooms
// and channels are renumbered 1..n here, and the Verse id is a constant.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { projectRecipeStateLayout } from "../recipeLayoutSelection.js";
import { projectRecipeStatePresentation } from "../channelHub/presentationSelection.js";
import { designStudioService } from "../designStudio/designStudioService.js";
import { projectWallIdentity } from "../recipes/showcaseRuntimeService.js";
import { OUTREACH_RECIPES } from "./outreachDraftContract.js";

// The Verse id the preview's client model uses. Never the real one.
export const PREVIEW_VERSE_ID = 1;
const MAX_TOPICS = 12;
const MAX_ROOMS = 50;
const MAX_CHANNELS_PER_ROOM = 100;

// The only `--rora-*` design tokens the shell stamps (Verse.jsx designStyle).
const SURFACE_TOKEN_KEYS = Object.freeze([
  "accent", "accentSoft", "accentStrong", "bgBase", "bgRail", "bgStage", "bgElevated",
  "textBase", "fontDisplay", "fontBody", "densityRow", "densityRowTouch", "railBorder",
  "railShadow", "channelRowRadius", "channelRowPad", "memberRowGap", "memberRailLayout",
  "navigationSkin",
]);

function text(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function findFeature(compiledPayload, type) {
  const collections = [
    compiledPayload?.features,
    compiledPayload?.routes?.feed?.features,
    compiledPayload?.routes?.home?.features,
  ];
  for (const collection of collections) {
    const features = Array.isArray(collection) ? collection : Object.values(collection || {});
    const found = features.find((entry) => entry?.type === type);
    if (found) return found;
  }
  return null;
}

/** The theme coordinates the Verse shell stamps on `.verse-surface`. */
export function projectSurface(verse) {
  const payload = verse?.compiled_payload || {};
  const runtime = isObject(payload?.manifest?.runtime) ? payload.manifest.runtime : {};
  const tokens = isObject(runtime.designTokens) ? runtime.designTokens : {};
  const identityFeature = findFeature(payload, "verseIdentity");
  const designTokens = {};
  for (const key of SURFACE_TOKEN_KEYS) {
    if (typeof tokens[key] === "string" && tokens[key].length <= 300) designTokens[key] = tokens[key];
  }
  return {
    tone: text(payload.tone, 40) || null,
    archetype: text(runtime.archetype, 60) || null,
    styleProfile: text(runtime.styleProfile, 60) || null,
    defaultSurface: text(runtime.defaultSurface, 40) || null,
    regionPolicyShape: text(runtime.regionPolicy?.shape, 60) || null,
    navigationSkin: text(runtime.navigationModel || tokens.navigationSkin, 60) || null,
    accentColor: text(identityFeature?.props?.ui?.accentColor, 40) || null,
    designTokens,
  };
}

/** Reader archive identity — the same projection `/reader/runtime` makes. */
export function projectReaderIdentity(verse) {
  const feature = findFeature(verse?.compiled_payload, "readerArchive") || {};
  const ui = isObject(feature?.props?.ui) ? feature.props.ui : {};
  const verseTitle = text(verse?.compiled_payload?.name || "Reader Archive", 200);
  return {
    verseTitle,
    title: text(ui.archiveDisplayName || ui.title || verseTitle, 200),
    description: text(ui.subtitle, 1200),
    recipeLabel: text(ui.recipeLabel || "Reader", 120),
    surfaceLabel: text(ui.surfaceLabel || "Archive", 120),
  };
}

/**
 * Reader's topic shelves. A Reader topic exists only as the empty, owner-only
 * draft the translation scaffold filed under it, so the label is read from
 * those rows — and ONLY the label. A row with any body is not a scaffold
 * container and contributes nothing. Falls back to the compiled topic presets
 * when the draft carries no scaffold.
 */
export async function loadReaderTopics(verse, { db = supabase } = {}) {
  const labels = [];
  const seen = new Set();
  const push = (value) => {
    const label = text(value, 80);
    const key = label.toLowerCase();
    if (!label || seen.has(key) || labels.length >= MAX_TOPICS) return;
    seen.add(key);
    labels.push(label);
  };
  const { data, error } = await db
    .from("rora_posts")
    .select("id, text_content, metadata, created_at")
    .eq("verse_id", String(verse.verse_id))
    .eq("user_id", verse.owner_user_id)
    .eq("visibility", "private")
    .order("created_at", { ascending: true })
    .limit(60);
  if (error) throw error;
  for (const row of data || []) {
    const reader = isObject(row?.metadata?.reader) ? row.metadata.reader : null;
    if (!reader || reader.kind !== "work") continue;
    if (text(row.text_content, 1)) continue; // has a body: not a container
    push(reader.topic || reader.title);
  }
  if (labels.length === 0) {
    const recipe = verse?.compiled_payload?.manifest?.recipe || {};
    for (const value of [
      ...(Array.isArray(recipe?.starterStructure?.readerTopics) ? recipe.starterStructure.readerTopics : []),
      ...(Array.isArray(recipe?.variant?.readerTopics) ? recipe.variant.readerTopics : []),
    ]) push(value);
  }
  return labels;
}

function postingFor(writePolicy) {
  return String(writePolicy || "members").toLowerCase() === "members"
    ? { postingState: "enabled" }
    : { postingState: "read_only", postingRestriction: "channel_policy" };
}

/**
 * Channel Hub rooms and channels as a NEW MEMBER would see them, in the wall
 * contract's own shape (`runtime/wallSummaryContract.js`): readable channels
 * carry structure only — no latest, recent, unread, presence, media or activity
 * field — and a channel a member could not read stays `locked`. Private rooms
 * are omitted. Ids are renumbered.
 */
export async function loadChannelHubRooms(verse, { db = supabase } = {}) {
  const [{ data: rooms, error: roomError }, { data: channels, error: channelError }] = await Promise.all([
    db.from("verse_chat_rooms")
      .select("id, name, is_private, status, sort_index")
      .eq("verse_id", verse.verse_id)
      .eq("status", "active")
      .order("sort_index", { ascending: true })
      .order("id", { ascending: true })
      .limit(MAX_ROOMS),
    db.from("verse_chat_channels")
      .select("id, room_id, slug, name, kind, topic, write_policy, read_policy, status, sort_index")
      .eq("verse_id", verse.verse_id)
      .eq("status", "active")
      .order("room_id", { ascending: true })
      .order("sort_index", { ascending: true })
      .order("id", { ascending: true })
      .limit(MAX_ROOMS * MAX_CHANNELS_PER_ROOM),
  ]);
  if (roomError) throw roomError;
  if (channelError) throw channelError;

  let nextChannelId = 1;
  const out = [];
  for (const room of (rooms || []).filter((entry) => entry.is_private !== true)) {
    const roomId = out.length + 1;
    const roomChannels = (channels || [])
      .filter((channel) => Number(channel.room_id) === Number(room.id))
      .slice(0, MAX_CHANNELS_PER_ROOM)
      .map((channel) => {
        const id = nextChannelId;
        nextChannelId += 1;
        const readPolicy = String(channel.read_policy || "members").toLowerCase();
        if (readPolicy !== "members") return { access: "locked", id, roomId };
        const topic = text(channel.topic, 500);
        return {
          access: "readable",
          id,
          roomId,
          slug: text(channel.slug, 120) || `channel-${id}`,
          name: text(channel.name || channel.slug, 120) || `Channel ${id}`,
          kind: text(channel.kind || "text", 48),
          readPolicy: "members",
          ...postingFor(channel.write_policy),
          ...(topic ? { topic } : {}),
        };
      });
    out.push({ id: roomId, name: text(room.name, 120) || `Room ${roomId}`, channels: roomChannels });
  }
  return out;
}

async function loadPresentation(verse) {
  let layoutKey = null;
  let presentationKey = null;
  let surfaces = null;
  try {
    const instance = await getActiveRecipeInstanceForVerse(verse.verse_id);
    layoutKey = projectRecipeStateLayout(instance).layoutKey;
    presentationKey = projectRecipeStatePresentation(instance).presentationKey;
  } catch (err) {
    logger.warn({ err, where: "outreachDrafts.preview.layout" }, "Draft preview layout unavailable; using the canonical layout");
  }
  try {
    const presentation = await designStudioService.runtimePresentation({ verseId: verse.verse_id });
    surfaces = presentation?.surfaces || null;
  } catch (err) {
    logger.warn({ err, where: "outreachDrafts.preview.presentation" }, "Draft preview presentation unavailable; using the recipe base");
  }
  return { layoutKey, presentationKey, surfaces };
}

/**
 * The whole payload. `deps` exists for the contract tests; production uses
 * the defaults.
 */
export async function buildDraftPreviewPayload({ draft, verse }, deps = {}) {
  const {
    presentation: loadPresentationFn = loadPresentation,
    readerTopics = loadReaderTopics,
    channelHubRooms = loadChannelHubRooms,
  } = deps;
  const recipeKey = draft.recipe_key;
  const communityName = text(draft.community_public_name, 40);
  const presentation = await loadPresentationFn(verse);

  let structure = null;
  if (recipeKey === "editorial_journal.reader") {
    structure = { ...projectReaderIdentity(verse), topics: await readerTopics(verse) };
  } else if (recipeKey === "gallery_showcase.showcase_wall") {
    const identity = projectWallIdentity(verse);
    structure = {
      verseTitle: text(identity.verseTitle, 200),
      title: text(identity.title, 200),
      statement: text(identity.statement, 1200),
      materialsLabel: text(identity.materialsLabel, 120),
    };
  } else if (recipeKey === "chat_community.channel_hub") {
    const payload = verse?.compiled_payload || {};
    structure = {
      name: text(payload.name, 200),
      descriptor: text(payload.description || payload.tagline, 600) || null,
      rooms: await channelHubRooms(verse),
    };
  }

  return {
    draft: {
      communityName,
      recipeKey,
      recipeLabel: OUTREACH_RECIPES[recipeKey] || recipeKey,
      expiresAt: draft.expires_at,
    },
    verse: {
      id: PREVIEW_VERSE_ID,
      name: text(verse?.compiled_payload?.name || communityName, 200),
      tagline: text(verse?.compiled_payload?.tagline, 200) || null,
    },
    surface: projectSurface(verse),
    presentation,
    structure,
  };
}
