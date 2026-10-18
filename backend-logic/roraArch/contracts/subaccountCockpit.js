import { assertFirstGenerationSelfJoin } from "../../verseArch/shared/firstGenerationAdmission.js";
/**
 * Subaccount Cockpit Foundation
 *
 * Contracts and logic for the Overview redesign "constellation" view.
 * Manages subaccount snapshot cards, slot/display semantics,
 * default/current/pinned/deactivated state, activity metadata,
 * and per-subaccount actions.
 */

import { supabase } from "../../shared/db.js";
import { getPanelsForVerse } from "./statePanelRegistry.js";
import { getVerseMetadata } from "./verseMetadataRegistry.js";
import { deriveBackerBadgeDisplayState, normalizeBackerBadgeEntitlement } from "./backerBadge.js";
import { logger } from "../../shared/logger.js";

// --- Subaccount States ---

export const SUBACCOUNT_STATE = {
  ACTIVE: "active",
  PINNED: "pinned",
  DEFAULT: "default",
  DEACTIVATED: "deactivated",
};

// --- Slot Semantics ---
// Overview shows N visible slots + overflow

export const COCKPIT_CONFIG = {
  MAX_VISIBLE_SLOTS: 5,       // Main visible subaccount cards
  OVERFLOW_BEHAVIOR: "drawer", // How overflow subaccounts are accessed
};

/**
 * The manifest runtime bits, from either a full `verses` row or the projected
 * select above. Both paths read the same two values, so they cannot drift.
 */
function safeManifestRuntime(row) {
  const verse = row?.verse;
  if (verse?.defaultSurface !== undefined || verse?.archetype !== undefined) {
    return { defaultSurface: verse.defaultSurface || null, archetype: verse.archetype || null };
  }
  const manifest = verse?.compiled_payload?.manifest;
  return manifest && typeof manifest === "object" && !Array.isArray(manifest)
    ? (manifest.runtime || {})
    : {};
}

// "joshua-verse" / "joshua_verse" -> "Joshua Verse"
function humanizeSlug(slug) {
  const text = String(slug || "").trim();
  if (!text) return "";
  return text
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// The owner-chosen verse name lives in the compiled manifest, not a `name`
// column. Prefer compiled_payload.name, then a humanized slug.
function resolveVerseInstanceName(verse) {
  const compiledName = String(verse?.compiledName ?? verse?.compiled_payload?.name ?? "").trim();
  if (compiledName) return compiledName;
  return humanizeSlug(verse?.slug);
}

function readSubaccountMuted(accSettings) {
  if (!accSettings || typeof accSettings !== "object" || Array.isArray(accSettings)) return false;
  const verseSettings = accSettings.verse_settings;
  if (!verseSettings || typeof verseSettings !== "object" || Array.isArray(verseSettings)) return false;
  const notifications = verseSettings.notifications;
  return !!(notifications && typeof notifications === "object" && notifications.muted === true);
}

async function loadMembershipContextBySubaccount(userId, subaccountIds = [], subaccountVerseIds = new Map()) {
  const ids = [...new Set(
    (Array.isArray(subaccountIds) ? subaccountIds : [])
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0)
  )];
  if (ids.length === 0) return new Map();

  try {
    const { data, error } = await supabase
      .from("verse_memberships")
      // PROJECTED, not `compiled_payload`. The whole column is ~970KB for a
      // 37-membership account against ~50KB for the three values actually read
      // below (`name`, `defaultSurface`, `archetype`) — 19x the bytes, on a
      // read the Overview repeats every 30 seconds.
      .select(`
        verse_id,
        subaccount_id,
        status,
        role,
        verse:verses (
          slug,
          template_key,
          is_predefined,
          status,
          compiledName:compiled_payload->>name,
          defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
          archetype:compiled_payload->manifest->runtime->>archetype
        )
      `)
      .eq("user_id", userId)
      .in("subaccount_id", ids)
      .neq("status", "inactive");

    if (error) throw error;

    const map = new Map();
    for (const row of data || []) {
      const subaccountId = Number(row?.subaccount_id);
      if (!Number.isFinite(subaccountId) || subaccountId <= 0) continue;
      // A subaccount can hold memberships to sibling verses. Prefer the
      // membership tied to the subaccount's OWN verse so its card shows its own
      // name; otherwise keep the first seen.
      const ownVerseId = Number(subaccountVerseIds.get(subaccountId)) || null;
      const rowVerseId = Number(row?.verse_id) || null;
      if (map.has(subaccountId) && !(ownVerseId && rowVerseId === ownVerseId)) continue;
      const runtime = safeManifestRuntime(row);
      map.set(subaccountId, {
        verseId: Number(row?.verse_id) || null,
        // The viewer's role in THIS Verse. The cockpit has never selected it,
        // so nothing downstream could gate on it — every card offered the same
        // actions to an owner and a member alike. Carried here so the
        // membership payload (and the card) can tell them apart.
        role: String(row?.role || "member").trim().toLowerCase(),
        slug: row?.verse?.slug || null,
        // `verses` has no `name` column — the owner-chosen name lives in the
        // compiled manifest (`compiled_payload.name`). Selecting a `name`
        // column here previously errored the whole join, so EVERY self-verse
        // lost its instance name and fell back to the generic template label
        // (e.g. six distinct verses all reading "Aesthetic…"). Resolve the real
        // name from the manifest, falling back to a humanized slug.
        name: resolveVerseInstanceName(row?.verse) || null,
        templateKey: row?.verse?.template_key || null,
        isPredefined: row?.verse?.is_predefined === true,
        // The Verse's own lifecycle. A DISCARDED Verse keeps its subaccount
        // rows and its membership rows; only the verse row changes status. The
        // cockpit never looked, so deleted Verses kept rendering cards —
        // measured on one live account: 12 of its 31 cards pointed at Verses
        // that no longer exist.
        verseStatus: String(row?.verse?.status || "").trim().toLowerCase() || null,
        defaultSurface: runtime?.defaultSurface || null,
        archetype: runtime?.archetype || null,
      });
    }
    return map;
  } catch (err) {
    logger.warn({ err, userId, context: "loadMembershipContextBySubaccount" }, "Failed to load cockpit membership context");
    return new Map();
  }
}

/**
 * Verse context for subaccounts NO membership row covers.
 *
 * MEASURED: 10 of 107 live subaccounts point at an active Verse and have no
 * `verse_memberships` row — three of them on the account this pass was built
 * against, its Anime, Car and Tech cards. They are legacy founder subaccounts
 * minted before memberships existed.
 *
 * Because the context above is membership-first, those three snapshots carried
 * `verseId: null`, and `verseId` is the key EVERYTHING downstream joins on: the
 * membership payload, the hero, the member and post counts. So the card knew
 * the Verse's name and nothing else — three cards with a handle and blank space
 * beside two cards with a picture and two numbers.
 *
 * `role` stays null here. No row says what they are in that Verse and inventing
 * one would put controls on the card the backend might refuse.
 */
async function loadVerseContextForUnmappedSubaccounts(subaccounts, membershipContext) {
  const wanted = new Map(); // verseId -> [subaccountId]
  for (const sa of subaccounts || []) {
    const subaccountId = Number(sa?.id);
    const verseId = Number(sa?.verse_id);
    if (!Number.isFinite(subaccountId) || membershipContext.has(subaccountId)) continue;
    if (!Number.isFinite(verseId) || verseId <= 0) continue;
    if (!wanted.has(verseId)) wanted.set(verseId, []);
    wanted.get(verseId).push(subaccountId);
  }
  if (wanted.size === 0) return;

  try {
    const { data, error } = await supabase
      .from("verses")
      .select(`
        verse_id, slug, template_key, is_predefined, status,
        compiledName:compiled_payload->>name,
        defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
        archetype:compiled_payload->manifest->runtime->>archetype
      `)
      .in("verse_id", [...wanted.keys()]);
    if (error) throw error;

    for (const verse of data || []) {
      const verseId = Number(verse?.verse_id);
      const runtime = safeManifestRuntime({ verse });
      for (const subaccountId of wanted.get(verseId) || []) {
        membershipContext.set(subaccountId, {
          verseId,
          role: null,
          slug: verse?.slug || null,
          name: resolveVerseInstanceName(verse) || null,
          templateKey: verse?.template_key || null,
          isPredefined: verse?.is_predefined === true,
          verseStatus: String(verse?.status || "").trim().toLowerCase() || null,
          defaultSurface: runtime?.defaultSurface || null,
          archetype: runtime?.archetype || null,
        });
      }
    }
  } catch (err) {
    logger.warn({ err, context: "loadVerseContextForUnmappedSubaccounts" }, "Could not resolve Verses for membership-less subaccounts");
  }
}

/**
 * @typedef {Object} SubaccountSnapshot
 * @property {number} id                    - Subaccount ID
 * @property {number} userId                - Owner user ID
 * @property {string} verseKey              - Verse type key
 * @property {string} verseName             - Verse display name
 * @property {string} [fontClass]           - Verse font class
 * @property {string} [accentColor]         - Verse accent
 * @property {string} [iconUrl]             - Verse icon
 * @property {Object} profileData           - Subaccount profile (display name, pfp, etc.)
 * @property {string} state                 - One of SUBACCOUNT_STATE
 * @property {boolean} isDefault            - Is the default verse
 * @property {boolean} isPinned             - Is pinned to visible slots
 * @property {number|null} displaySlot      - Slot position (null if overflow)
 * @property {string|null} lastActiveAt     - Last activity timestamp
 * @property {string|null} deactivatedAt    - Deactivation timestamp (null if active)
 * @property {Object} activityMeta          - Last event summary
 * @property {Array} panels                 - Available state panels from registry
 * @property {Object|null} deactivationMeta - Optional deactivation metadata
 */

/**
 * Build cockpit data for a user's subaccounts.
 * Returns sorted snapshots ready for the Overview UI.
 *
 * @param {number} userId
 * @returns {Promise<{visible: SubaccountSnapshot[], overflow: SubaccountSnapshot[], deactivated: SubaccountSnapshot[]}>}
 */
// Resolve which versetypes correspond to predefined verses by consulting
// the `verses` table. Returns a Set of lowercased versetype keys (which
// match `template_key` / `versetype` for predefined rows). Cockpit needs
// this so it can dedupe predefined-verse snapshots even when the duplicate
// row is the legacy (verse_id=NULL) flavour that has no membership context.
async function loadPredefinedVersetypeSet() {
  try {
    const { data, error } = await supabase
      .from("verses")
      .select("template_key")
      .eq("is_predefined", true);
    if (error) throw error;
    const out = new Set();
    for (const row of data || []) {
      const cleaned = String(row?.template_key || "").trim().toLowerCase();
      if (cleaned) out.add(cleaned);
    }
    // Aesthetics is always predefined; include it explicitly so the
    // cockpit dedup never depends on the verses table being populated.
    out.add("aesthetics");
    return out;
  } catch (err) {
    logger.warn({ err, context: "loadPredefinedVersetypeSet" }, "Failed to resolve predefined versetypes; cockpit dedup will fall back to per-snapshot isPredefined flag");
    return new Set(["aesthetics"]);
  }
}

/**
 * Memberships that produced no subaccount row.
 *
 * MEMBERSHIP-FIRST, the compatibility half. The cockpit begins at
 * `verse_sub_accounts`, which means a Verse you have genuinely joined shows NO
 * CARD AT ALL unless something also minted you a subaccount there. That was
 * invisible while every Verse was one of four founder templates that always
 * did; a self-verse has no reason to.
 *
 * Rather than rewrite the snapshot pipeline (and with it slot ordering, the
 * predefined dedupe, and the legacy `verse_id IS NULL` rows that have no
 * membership at all), this fills the gap from the other end: any active
 * membership with no subaccount becomes a synthetic snapshot carrying the
 * Verse's identity and an empty profile. Everything downstream — sorting,
 * dedupe, slotting — treats it like any other row.
 *
 * A synthetic row is marked `synthetic: true` so a reader can tell "no profile
 * was ever created here" from "a profile exists and is empty". They are
 * different facts and only one of them is worth prompting about.
 */
async function loadMembershipsWithoutSubaccount(userId, knownSubaccountIds) {
  try {
    const { data, error } = await supabase
      .from("verse_memberships")
      .select(`
        verse_id, role, subaccount_id, joined_at,
        verse:verses (
          verse_id, slug, template_key, is_predefined, status,
          compiledName:compiled_payload->>name,
          defaultSurface:compiled_payload->manifest->runtime->>defaultSurface,
          archetype:compiled_payload->manifest->runtime->>archetype
        )
      `)
      .eq("user_id", userId)
      .eq("status", "active");
    if (error) throw error;

    const known = knownSubaccountIds instanceof Set ? knownSubaccountIds : new Set(knownSubaccountIds || []);
    const out = [];
    for (const row of data || []) {
      if (row?.subaccount_id != null && known.has(Number(row.subaccount_id))) continue;
      const verse = row?.verse;
      if (!verse || verse.status !== "active") continue;
      out.push({ membership: row, verse });
    }
    return out;
  } catch (err) {
    logger.warn({ err, userId, context: "loadMembershipsWithoutSubaccount" }, "Could not backfill membership-only cockpit rows");
    return [];
  }
}

export async function buildCockpitData(userId) {
  const entitlement = await getBackerBadgeEntitlement(userId);

  // Fetch subaccounts
  const { data: subaccounts, error } = await supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("user_id", userId);

  if (error) {
    logger.error({ err: error, context: "buildCockpitData" }, "Failed to fetch cockpit subaccounts");
    return { visible: [], overflow: [], deactivated: [] };
  }

  const subaccountVerseIds = new Map(
    (subaccounts || []).map((sa) => [Number(sa.id), Number(sa.verse_id) || null])
  );
  const [membershipContext, predefinedVersetypes, orphanMemberships] = await Promise.all([
    loadMembershipContextBySubaccount(userId, (subaccounts || []).map((sa) => sa.id), subaccountVerseIds),
    loadPredefinedVersetypeSet(),
    loadMembershipsWithoutSubaccount(userId, new Set((subaccounts || []).map((sa) => Number(sa.id)))),
  ]);

  // Sequential, because it can only ask about what the membership read missed.
  await loadVerseContextForUnmappedSubaccounts(subaccounts, membershipContext);

  // Build snapshots with verse metadata
  const snapshots = [];
  for (const sa of subaccounts || []) {
    const meta = await getVerseMetadata(sa.versetype);
    const panels = getPanelsForVerse(sa.versetype);
    const instance = membershipContext.get(Number(sa.id)) || {};

    const state = sa.deactivated_at
      ? SUBACCOUNT_STATE.DEACTIVATED
      : sa.is_default
      ? SUBACCOUNT_STATE.DEFAULT
      : sa.is_pinned
      ? SUBACCOUNT_STATE.PINNED
      : SUBACCOUNT_STATE.ACTIVE;
    const deactivationMeta =
      sa?.acc_settings &&
      typeof sa.acc_settings === "object" &&
      !Array.isArray(sa.acc_settings)
        ? sa.acc_settings.deactivation || null
        : null;
    const socialCounts = extractSocialCounts(sa?.acc_settings);
    const badgeState = deriveBackerBadgeDisplayState({
      entitlement,
      showBackerBadge: sa?.show_backer_badge !== false,
    });

    const versetypeKey = String(sa.versetype || "").trim().toLowerCase();
    snapshots.push({
      id: sa.id,
      userId: sa.user_id,
      verseKey: sa.versetype,
      verseId: instance.verseId || null,
      slug: instance.slug || null,
      templateKey: instance.templateKey || null,
      // Legacy rows (verse_id NULL, no membership row) have no membership
      // context, so `instance.isPredefined` is undefined. Fall back to the
      // resolved-versetype set so the flag still reflects reality.
      isPredefined: instance.isPredefined === true
        || (!!versetypeKey && predefinedVersetypes.has(versetypeKey)),
      role: instance.role || null,
      verseStatus: instance.verseStatus || null,
      defaultSurface: instance.defaultSurface || null,
      archetype: instance.archetype || null,
      verseName: meta?.displayName || sa.versetype,
      instanceName: instance.name || null,
      fontClass: meta?.fontClass || null,
      accentColor: meta?.accentColor || null,
      iconUrl: meta?.iconUrl || null,
      profileData: sa.profiledata || {},
      state,
      isDefault: !!sa.is_default,
      isPinned: !!sa.is_pinned,
      isMuted: readSubaccountMuted(sa.acc_settings),
      displaySlot: sa.display_slot ?? null,
      lastActiveAt: sa.last_active_at || sa.created_at || null,
      deactivatedAt: sa.deactivated_at || null,
      activityMeta: buildActivityMeta(sa),
      panels,
      deactivationMeta,
      socialCounts,
      isBacker: badgeState.isBacker,
      backerBadgeTier: badgeState.backerBadgeTier,
      showBackerBadge: badgeState.showBackerBadge,
      shouldShowBackerBadge: badgeState.shouldShowBackerBadge,
    });
  }

  // The membership-only rows. A Verse you joined that never minted you a
  // subaccount still belongs on your Overview — it is a Verse you are in.
  for (const { membership, verse } of orphanMemberships) {
    const templateKey = String(verse?.template_key || "").trim();
    const meta = await getVerseMetadata(templateKey).catch(() => null);
    snapshots.push({
      // Negative, and derived from the verse id: this row has no subaccount, so
      // it has no subaccount id to use as one. A negative id can never collide
      // with a real `verse_sub_accounts.id`, and it makes a synthetic row
      // obvious in a log line without needing the flag.
      id: -Math.abs(Number(verse.verse_id)),
      synthetic: true,
      userId,
      verseKey: templateKey,
      verseId: Number(verse.verse_id) || null,
      slug: verse.slug || null,
      templateKey: templateKey || null,
      isPredefined: verse.is_predefined === true,
      defaultSurface: safeManifestRuntime({ verse })?.defaultSurface || null,
      archetype: safeManifestRuntime({ verse })?.archetype || null,
      verseName: meta?.displayName || templateKey,
      instanceName: resolveVerseInstanceName(verse) || null,
      role: String(membership?.role || "member").trim().toLowerCase(),
      fontClass: meta?.fontClass || null,
      accentColor: meta?.accentColor || null,
      iconUrl: meta?.iconUrl || null,
      profileData: {},
      state: SUBACCOUNT_STATE.ACTIVE,
      isDefault: false,
      isPinned: false,
      displaySlot: null,
      lastActiveAt: membership?.joined_at || null,
      deactivatedAt: null,
      activityMeta: { lastActiveAt: membership?.joined_at || null, hasProfileData: false, hasSettings: false },
      panels: getPanelsForVerse(templateKey),
      deactivationMeta: null,
      socialCounts: { followers: null, following: null },
      isBacker: false,
      backerBadgeTier: null,
      showBackerBadge: false,
      shouldShowBackerBadge: false,
    });
  }

  // Sort: default first, then pinned, then by last active
  snapshots.sort((a, b) => {
    if (a.state === SUBACCOUNT_STATE.DEACTIVATED && b.state !== SUBACCOUNT_STATE.DEACTIVATED) return 1;
    if (b.state === SUBACCOUNT_STATE.DEACTIVATED && a.state !== SUBACCOUNT_STATE.DEACTIVATED) return -1;
    // `normalizeDisplaySlot`, not `Number(...)`: an unassigned card has
    // `display_slot === null`, and `Number(null)` is 0 — so this comparison used
    // to rank every unassigned card as if it claimed the first position.
    const aSlot = normalizeDisplaySlot(a.displaySlot);
    const bSlot = normalizeDisplaySlot(b.displaySlot);
    if (aSlot !== null || bSlot !== null) {
      if (aSlot === null) return 1;
      if (bSlot === null) return -1;
      if (aSlot !== bSlot) return aSlot - bSlot;
    }
    if (a.isDefault && !b.isDefault) return -1;
    if (b.isDefault && !a.isDefault) return 1;
    if (a.isPinned && !b.isPinned) return -1;
    if (b.isPinned && !a.isPinned) return 1;
    const aTime = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
    const bTime = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
    return bTime - aTime;
  });

  // Defense in depth: collapse duplicates for predefined verses. The
  // application-level fix in subAccCreation prevents *new* duplicates
  // and the dedupePredefinedSubaccounts script cleans up existing ones,
  // but if either gets bypassed the cockpit should still render each
  // predefined verse exactly once. Self-verses are NOT collapsed here —
  // a user may legitimately own multiple instances of the same template.
  //
  // Detection uses two signals so we catch both flavours of duplicate:
  //   - snapshot.isPredefined === true (Phase-2 row with membership row)
  //   - versetype matches a predefined verse (legacy row with verse_id=NULL,
  //     which has no membership row so the flag never gets set)
  // Verses that no longer exist do not get cards.
  //
  // A subaccount outlives the Verse it belonged to — discarding a Verse changes
  // `verses.status` and leaves both the subaccount row and the membership row
  // untouched. Because the cockpit was built subaccount-first and never read
  // the Verse's status, those leftovers kept rendering as live memberships.
  //
  // A snapshot with NO resolved status is the legacy `verse_id IS NULL` shape.
  // Most of those are the founder verses and must be kept — dropping them
  // because we could not find a Verse row would delete Aesthetics, Anime, Tech
  // and Car from everyone's Overview.
  //
  // But "no verse_id" is only legitimate when the versetype NAMES a founder
  // verse. A row whose versetype is a self-verse TEMPLATE (`aesthetic_club`)
  // and which has no verse_id points at nothing at all: no verse row, no
  // membership. One such row exists live, and because `aesthetic_club` is not
  // in the predefined set the dedupe never touched it — so it rendered a second
  // card labelled "Aesthetics Verse" beside the real one.
  const liveSnapshots = snapshots.filter((snapshot) => {
    const status = snapshot?.verseStatus;

    if (!status) {
      const rawKey = String(snapshot?.verseKey || "").trim().toLowerCase();
      // Same alias the dedupe below canonicalizes, so the two agree.
      const versetypeKey = rawKey === "aesthetic" ? "aesthetics" : rawKey;
      if (versetypeKey && predefinedVersetypes.has(versetypeKey)) return true;
      logger.info(
        { userId, subaccountId: snapshot?.id, versetype: rawKey, context: "buildCockpitData" },
        "Dropping orphan cockpit snapshot: no verse_id and its versetype names no predefined Verse",
      );
      return false;
    }

    if (status === "active") return true;
    logger.info(
      { userId, verseId: snapshot.verseId, status, context: "buildCockpitData" },
      "Dropping cockpit snapshot for a Verse that is no longer active",
    );
    return false;
  });

  const deduped = [];
  const seenPredefinedKeys = new Set();
  for (const snapshot of liveSnapshots) {
    // Canonicalize the versetype so legacy aliases collapse with their modern
    // key (mirrors the frontend's "aesthetic" -> "aesthetics" normalization).
    // Without this, a stray versetype="aesthetic" row escapes the predefined
    // set (which only holds "aesthetics") and renders a SECOND "Aesthetics
    // Verse" card next to the real one.
    const rawVersetypeKey = String(snapshot?.verseKey || "").trim().toLowerCase();
    const versetypeKey = rawVersetypeKey === "aesthetic" ? "aesthetics" : rawVersetypeKey;
    const isPredefinedSnapshot = snapshot?.isPredefined === true
      || (versetypeKey && predefinedVersetypes.has(versetypeKey));
    if (isPredefinedSnapshot && versetypeKey) {
      if (seenPredefinedKeys.has(versetypeKey)) {
        logger.warn(
          { userId, verseKey: versetypeKey, duplicateId: snapshot.id, context: "buildCockpitData" },
          "Dropping duplicate predefined-verse subaccount snapshot at cockpit read; run dedupePredefinedSubaccounts.js to backfill"
        );
        continue;
      }
      seenPredefinedKeys.add(versetypeKey);
    }
    deduped.push(snapshot);
  }

  const active = deduped.filter((s) => s.state !== SUBACCOUNT_STATE.DEACTIVATED);
  const deactivated = deduped.filter((s) => s.state === SUBACCOUNT_STATE.DEACTIVATED);

  return { ...splitByLayout(active), deactivated };
}

/**
 * A `display_slot` as a POSITION, or null for "not assigned".
 *
 * READ THE NULL CHECK FIRST — it is the whole point of this function.
 * `Number(null)` is **0**, and `Number.isInteger(0)` is true, so every naive
 * `Number(row.displaySlot)` in this codebase silently read an UNASSIGNED card as
 * a card claiming position 0. Three separate places did exactly that: this
 * split, the cockpit sort below, and the payload's `viewer.displaySlot`. The
 * visible symptom was the first unassigned card in the sort quietly taking the
 * Bottom Left position away from whatever the user had actually put there — the
 * "it's like it was beat to it by another subaccount" defect.
 */
export function normalizeDisplaySlot(value, maxSlots = COCKPIT_CONFIG.MAX_VISIBLE_SLOTS) {
  if (value === null || value === undefined || value === "") return null;
  const slot = Number(value);
  if (!Number.isInteger(slot) || slot < 0 || slot >= maxSlots) return null;
  return slot;
}

/**
 * The five orbit positions, and everything that is not in one.
 *
 * `display_slot` IS THE LAYOUT. It used to be a hint the layout ignored: this
 * function was `active.slice(0, 5)`, so the five visible cards were whichever
 * five sorted highest and the slot editor's answer only survived because the
 * sort happened to put slotted rows first. Assign three slots out of five and
 * the remaining two filled themselves with whatever was next in the sort — so a
 * slot could not be left empty, and the two cards that "arrived" pushed the
 * editor's own indexes out of step with the positions it was labelling. That is
 * the whole of the "I changed slot 3 and slot 5 moved" defect.
 *
 * Now a position holds a card if and only if some active row CLAIMS it. An
 * unclaimed position is empty and stays empty; nothing flows into it.
 *
 * Exported for the contract suite: this is pure, and the rule above is worth a
 * test rather than a comment.
 */
export function splitByLayout(active, maxSlots = COCKPIT_CONFIG.MAX_VISIBLE_SLOTS) {
  const rows = Array.isArray(active) ? active : [];
  const byPosition = new Array(maxSlots).fill(null);
  const rest = [];

  for (const row of rows) {
    const slot = normalizeDisplaySlot(row?.displaySlot, maxSlots);
    if (slot === null || byPosition[slot]) {
      // A second claim on one position is a stale write, not a second card:
      // keep the first and let the other fall to the overflow browser, where
      // it is still reachable and still assignable.
      rest.push(row);
      continue;
    }
    byPosition[slot] = row;
  }

  // No first-run auto-fill: an unassigned account belongs in overflow until
  // the owner explicitly chooses a position in Edit Slots.
  return { visible: byPosition.filter(Boolean), overflow: rest };
}

// --- Subaccount Actions ---

/**
 * Set a subaccount as the default verse.
 */
export async function setDefault(userId, subaccountId) {
  // Clear existing default
  await supabase
    .from("verse_sub_accounts")
    .update({ is_default: false })
    .eq("user_id", userId)
    .eq("is_default", true);

  // Set new default
  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({ is_default: true })
    .eq("id", subaccountId)
    .eq("user_id", userId);

  if (error) throw error;
}

/**
 * Pin/unpin a subaccount.
 */
export async function togglePin(userId, subaccountId) {
  const { data, error: fetchErr } = await supabase
    .from("verse_sub_accounts")
    .select("is_pinned")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr || !data) throw fetchErr || new Error("Subaccount not found");

  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({ is_pinned: !data.is_pinned })
    .eq("id", subaccountId)
    .eq("user_id", userId);

  if (error) throw error;
  return !data.is_pinned;
}

// MAIN-B5 C5-14.2 (owner decision 2026-10-18, P1-P4): Deactivate makes the
// caller's own persona DORMANT until they reactivate it. There is no duration
// (P3): a client may still send one and it is ignored. Leave is a different
// action (verseHubModel) and keeps its 30-day purge.
const DORMANT_REFUSALS = Object.freeze({
  verse_owner_cannot_deactivate: "VERSE_OWNER_CANNOT_LEAVE",
  verse_membership_banned: "VERSE_MEMBERSHIP_BANNED",
  subaccount_left: "SUBACCOUNT_LEFT",
});

function dormantRefusal(error) {
  const known = DORMANT_REFUSALS[String(error?.hint || "")];
  if (known) return Object.assign(new Error(error.message), { code: known });
  // Without migration D5 the function does not exist. Never fall back to the
  // leave function: that would start the irreversible purge timer again.
  if (error?.code === "PGRST202" || error?.code === "42883") {
    return Object.assign(new Error("Deactivate is not available yet"), { code: "DEACTIVATE_UNAVAILABLE" });
  }
  if (error?.code === "P0002") return Object.assign(new Error("Subaccount not found"), { code: "SUBACCOUNT_NOT_FOUND" });
  return error;
}

function settingsObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/**
 * Deactivate a subaccount: dormant and reversible. Its data is kept.
 */
export async function deactivateSubaccount(userId, subaccountId, options = {}) {
  const nowIso = new Date().toISOString();
  const reason = String(options?.reason || "").trim().slice(0, 500);

  const { data: existing, error: fetchErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, verse_id, acc_settings")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  // MAIN-B5 C5-14.3: a persona that is not the caller's is not found. Before,
  // the update below matched nothing and the route still answered success.
  if (!existing) {
    throw Object.assign(new Error("Subaccount not found"), { code: "SUBACCOUNT_NOT_FOUND" });
  }

  if (existing?.verse_id != null) {
    const { data: verse, error: verseError } = await supabase.from("verses")
      .select("owner_user_id, is_predefined")
      .eq("verse_id", existing.verse_id)
      .maybeSingle();
    if (verseError) throw verseError;
    if (verse && verse.is_predefined !== true) {
      if (Number(verse.owner_user_id) === Number(userId)) {
        const error = new Error("Verse owners cannot deactivate their own Verse identity.");
        error.code = "VERSE_OWNER_CANNOT_LEAVE";
        throw error;
      }
      // One atomic write: inactive membership, deactivated_at, no purge timer,
      // acc_settings.deactivation.mode = 'dormant', default/pin cleared (D5).
      const { error: lifecycleError } = await supabase.rpc("set_self_verse_identity_dormant_v1", {
        p_user_id: Number(userId),
        p_verse_id: Number(existing.verse_id),
        p_reason: reason || null,
      });
      if (lifecycleError) throw dormantRefusal(lifecycleError);
      return;
    }
  }

  // Predefined personas never had a purge timer: they are marked dormant here.
  const nextSettings = {
    ...settingsObject(existing?.acc_settings),
    deactivation: { mode: "dormant", reason: reason || null, deactivatedAt: nowIso },
  };
  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({
      deactivated_at: nowIso,
      is_default: false,
      is_pinned: false,
      acc_settings: nextSettings,
    })
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .is("deactivated_at", null);

  if (error) throw error;
}

/**
 * Reactivate a deactivated subaccount.
 */
export async function reactivateSubaccount(userId, subaccountId) {
  const { data: existing, error: fetchErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, verse_id, versetype, profiledata, acc_settings")
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .maybeSingle();
  if (fetchErr) throw fetchErr;
  if (!existing) {
    throw Object.assign(new Error("Subaccount not found"), { code: "SUBACCOUNT_NOT_FOUND" });
  }

  // MAIN-B5 C5-14.2 (P2): the caller's own dormant, unpurged persona may be
  // restored in a first-generation Verse; every other self-join is unchanged.
  await assertFirstGenerationSelfJoin({ verseId: existing.verse_id, verseType: existing.versetype, userId,
    dormantSubaccountId: existing.id });

  const { deactivation: _deactivation, ...rest } = settingsObject(existing.acc_settings);

  if (existing.verse_id != null) {
    const { data: verse, error: verseError } = await supabase.from("verses")
      .select("is_predefined")
      .eq("verse_id", existing.verse_id)
      .maybeSingle();
    if (verseError) throw verseError;
    if (verse && verse.is_predefined !== true) {
      const { data: membership, error: membershipError } = await supabase.from("verse_memberships")
        .select("role")
        .eq("verse_id", existing.verse_id)
        .eq("user_id", userId)
        .maybeSingle();
      if (membershipError) throw membershipError;
      const { error: lifecycleError } = await supabase.rpc("ensure_self_verse_identity_v1", {
        p_user_id: Number(userId),
        p_verse_id: Number(existing.verse_id),
        p_verse_type: existing.versetype,
        p_profiledata: existing.profiledata || {},
        p_acc_settings: rest,
        p_role: membership?.role || "member",
      });
      if (lifecycleError) throw lifecycleError;
      // ensure_ keeps an unpurged persona's settings as they are, so the
      // dormant marker is cleared here once the persona is active again.
      const { error: settingsError } = await supabase.from("verse_sub_accounts")
        .update({ acc_settings: rest })
        .eq("id", existing.id).eq("user_id", userId).is("deactivated_at", null);
      if (settingsError) throw settingsError;
      return;
    }
  }

  const { error } = await supabase
    .from("verse_sub_accounts")
    .update({ deactivated_at: null, acc_settings: rest })
    .eq("id", subaccountId)
    .eq("user_id", userId);

  if (error) throw error;
}

/**
 * The assignments a slot map actually authorises, in write order.
 *
 * PURE, and exported, because this is the half of `updateSlotOrder` that can be
 * silently wrong — which ids and which positions are accepted — while the half
 * that talks to the database can only fail loudly. It is tested directly.
 *
 * The incoming map is the WHOLE layout, not a patch: a position the caller did
 * not send is a position the user emptied, and the clear at the end of
 * `updateSlotOrder` is what makes that stick.
 *
 * @param {Array<{subaccountId: number, slot: number}>} slotMap
 * @returns {Array<{subaccountId: number, slot: number}>}
 */
export function normalizeSlotMap(slotMap, maxSlots = COCKPIT_CONFIG.MAX_VISIBLE_SLOTS) {
  const assignments = [];
  const seenSlots = new Set();
  const seenIds = new Set();
  for (const entry of Array.isArray(slotMap) ? slotMap : []) {
    const subaccountId = Number(entry?.subaccountId);
    const slot = Number(entry?.slot);
    // A synthetic cockpit row — a Verse you joined that never minted you a
    // subaccount — carries a NEGATIVE id derived from its verse id, and there
    // is no `verse_sub_accounts` row to write `display_slot` on. Writing it
    // anyway matched nothing and failed silently, leaving the position empty
    // and the user staring at a slot that refused their choice.
    if (!Number.isInteger(subaccountId) || subaccountId <= 0) continue;
    if (!Number.isInteger(slot) || slot < 0 || slot >= maxSlots) continue;
    // One card cannot be in two positions and one position cannot hold two
    // cards; the first claim wins, matching how `splitByLayout` reads them back.
    if (seenSlots.has(slot) || seenIds.has(subaccountId)) continue;
    seenSlots.add(slot);
    seenIds.add(subaccountId);
    assignments.push({ subaccountId, slot });
  }
  return assignments;
}

/**
 * Update display slot ordering.
 * @param {number} userId
 * @param {Array<{subaccountId: number, slot: number}>} slotMap
 */
export async function updateSlotOrder(userId, slotMap) {
  const assignments = normalizeSlotMap(slotMap);

  // WRITE FIRST, CLEAR LAST — the opposite of the order this used to run in,
  // and the reason matters. There is no transaction across PostgREST calls, so
  // clearing every slot and then writing them back one at a time means any
  // failure in the middle leaves the user with NO LAYOUT AT ALL. Observed once
  // during this pass: a flaky network window between the clear and the writes
  // wiped a five-slot arrangement, and the client could only report "failed".
  //
  // This way a partial failure leaves a layout that is stale, not absent. There
  // is no unique index on `display_slot` (checked), so the intermediate state
  // where two rows briefly claim one position is legal — and `splitByLayout`
  // already keeps the first claim and sends the other to overflow, so even that
  // window renders something sane.
  for (const { subaccountId, slot } of assignments) {
    const { error } = await supabase
      .from("verse_sub_accounts")
      .update({ display_slot: slot })
      .eq("id", subaccountId)
      .eq("user_id", userId);
    if (error) throw error;
  }

  const keepIds = assignments.map((a) => a.subaccountId);
  let clear = supabase
    .from("verse_sub_accounts")
    .update({ display_slot: null })
    .eq("user_id", userId)
    .not("display_slot", "is", null);
  if (keepIds.length > 0) clear = clear.not("id", "in", `(${keepIds.join(",")})`);
  const { error: clearError } = await clear;
  if (clearError) throw clearError;

  return { assigned: assignments.length };
}

export async function setBackerBadgeVisibility(userId, subaccountId, showBackerBadge) {
  const entitlement = await getBackerBadgeEntitlement(userId);
  if (!entitlement.isBacker) {
    const error = new Error("Backer badge entitlement not found");
    error.status = 400;
    error.code = "backer_badge_unavailable";
    throw error;
  }

  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .update({ show_backer_badge: showBackerBadge !== false })
    .eq("id", subaccountId)
    .eq("user_id", userId)
    .select("id, user_id, show_backer_badge")
    .single();

  if (error) throw error;

  return {
    subaccountId: data.id,
    ...deriveBackerBadgeDisplayState({
      entitlement,
      showBackerBadge: data.show_backer_badge !== false,
    }),
  };
}

/**
 * Touch last_active_at for a subaccount.
 */
export async function touchSubaccountActivity(subaccountId) {
  await supabase
    .from("verse_sub_accounts")
    .update({ last_active_at: new Date().toISOString() })
    .eq("id", subaccountId);
}

// --- Internal ---

function buildActivityMeta(sa) {
  return {
    lastActiveAt: sa.last_active_at || null,
    hasProfileData: !!(sa.profiledata && Object.keys(sa.profiledata).length > 0),
    hasSettings: !!(sa.acc_settings && Object.keys(sa.acc_settings).length > 0),
  };
}

function extractSocialCounts(rawSettings) {
  const settings =
    rawSettings && typeof rawSettings === "object" && !Array.isArray(rawSettings)
      ? rawSettings
      : {};

  const hasFollowSystem =
    "followers" in settings ||
    "followers_count" in settings ||
    "followersCount" in settings ||
    "following" in settings ||
    "following_count" in settings ||
    "followingCount" in settings;

  if (!hasFollowSystem) return { followers: null, following: null };

  const followersRaw = settings.followers_count ?? settings.followersCount ?? settings.followers;
  const followingRaw = settings.following_count ?? settings.followingCount ?? settings.following;

  const followers = Array.isArray(followersRaw)
    ? followersRaw.length
    : Number.isFinite(Number(followersRaw))
    ? Math.max(0, Number(followersRaw))
    : 0;

  const following = Array.isArray(followingRaw)
    ? followingRaw.length
    : Number.isFinite(Number(followingRaw))
    ? Math.max(0, Number(followingRaw))
    : 0;

  return { followers, following };
}

async function getBackerBadgeEntitlement(userId) {
  const { data, error } = await supabase
    .from("rora")
    .select("is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;
  return normalizeBackerBadgeEntitlement(data || {});
}
