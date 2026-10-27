import { supabase } from "../../shared/db.js";
import {
  VALUE_REASON,
  notApplicableValue,
  okValue,
  unavailableValue,
} from "../../roraArch/contracts/valueState.js";
import { getRecipeTelemetryVocabulary } from "./operationalTelemetryVocabulary.js";

const VALUE_STATE_OK = "ok";
const PAGE_SIZE = 1000;
const MAX_SOURCE_ROWS = 50000;
const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

// NAMING PASS. These strings are what a person reads on the panel, so they are
// written for a person. `actionable`, `escalated` and `content activity` are
// operations vocabulary. No replacement claims more or less than the number it
// labels — "Reports needing you" is exactly open + reviewing + passed up, which
// is how `actionable` was already defined.
export const PLATFORM_METRIC_DEFINITIONS = Object.freeze([
  Object.freeze({ metricKey: "platform.members.active", family: "platform", kind: "gauge", label: "People here" }),
  Object.freeze({ metricKey: "platform.posts.total", family: "platform", kind: "gauge", label: "Posts" }),
  Object.freeze({ metricKey: "platform.posts.likes", family: "platform", kind: "gauge", label: "Likes on posts" }),
  Object.freeze({ metricKey: "platform.rooms.active", family: "platform", kind: "gauge", label: "Rooms open" }),
  Object.freeze({ metricKey: "platform.activity.last_at", family: "platform", kind: "timestamp", label: "Last time something happened" }),
  Object.freeze({ metricKey: "moderation.reports.open", family: "moderation", kind: "gauge", label: "Reports waiting" }),
  Object.freeze({ metricKey: "moderation.reports.reviewing", family: "moderation", kind: "gauge", label: "Reports being looked at" }),
  Object.freeze({ metricKey: "moderation.reports.escalated", family: "moderation", kind: "gauge", label: "Reports passed up" }),
  Object.freeze({ metricKey: "moderation.reports.resolved", family: "moderation", kind: "gauge", label: "Reports dealt with" }),
  Object.freeze({ metricKey: "moderation.reports.actionable", family: "moderation", kind: "gauge", label: "Reports needing you" }),
  Object.freeze({ metricKey: "platform.pins.total", family: "platform", kind: "gauge", label: "Pinned items" }),
  Object.freeze({ metricKey: "platform.access_requests.total", family: "platform", kind: "gauge", label: "Requests to join a channel" }),
  // VERSE-B6S2 turn 29: these are requests to join a CHANNEL (Channel Hub's
  // access requests), not requests to join the Verse; the old label said so.
  Object.freeze({ metricKey: "platform.access_requests.pending", family: "platform", kind: "gauge", label: "Channel requests waiting" }),
]);

// VERSE-B6S2 L-11 (LG-ALL-HOME-01, LG-ALL-INS-01): platform metrics a recipe
// has no surface for. Reader and Showcase have no rooms, pins or channel access
// requests, so those counts were read and shown as real numbers ("Rooms open 1",
// "Join requests waiting 0") on Verses that can't have them. They now answer
// `not_applicable` (the three-state rule's third state), which a renderer hides.
// Channel Hub keeps its post metrics: nothing refuses a Verse post into a
// Channel Hub Verse, so its count can be real.
const CHAT_SPACE_METRICS = Object.freeze([
  "platform.rooms.active",
  "platform.pins.total",
  "platform.access_requests.total",
  "platform.access_requests.pending",
]);
// VERSE-B6S2 turn 29 (LG-ALL-INS-01, owner O15): in Reader and Showcase every
// post IS a work, and the recipe's own `entity.works.count` is the count it
// names. "Posts" beside "Works" showed two numbers for one idea (3 vs 1 with an
// archived work), so the generic post total is not this recipe's metric.
const WORK_RECIPE_METRICS = Object.freeze([...CHAT_SPACE_METRICS, "platform.posts.total"]);
export const PLATFORM_METRICS_NOT_APPLICABLE = Object.freeze({
  reader: WORK_RECIPE_METRICS,
  showcase_wall: WORK_RECIPE_METRICS,
});
// The same platform count in the recipe's own words (labels are server-owned).
export const PLATFORM_METRIC_RECIPE_LABELS = Object.freeze({
  reader: Object.freeze({ "platform.posts.likes": "Likes on works" }),
  showcase_wall: Object.freeze({ "platform.posts.likes": "Likes on works" }),
});

/** Replace each metric the recipe can't have with a `not_applicable` envelope (slices dropped). */
export function applyPlatformMetricApplicability(recipeKey, metrics) {
  const excluded = new Set(PLATFORM_METRICS_NOT_APPLICABLE[String(recipeKey || "")] || []);
  if (excluded.size === 0) return metrics;
  return metrics.map((metric) => {
    if (!excluded.has(metric.metricKey)) return metric;
    const { slices, sliceDimension, ...rest } = metric;
    return { ...rest, envelope: notApplicableValue(VALUE_REASON.NO_SUCH_ENTITY) };
  });
}

function errorReason(error) {
  if (MISSING_TABLE_CODES.has(String(error?.code || ""))) return VALUE_REASON.BACKEND_MISSING;
  const message = String(error?.message || "").toLowerCase();
  if (message.includes("does not exist") || message.includes("schema cache")) return VALUE_REASON.BACKEND_MISSING;
  return VALUE_REASON.READ_FAILED;
}

function sourceError(code, cause = null) {
  const error = new Error(code);
  error.code = cause?.code || code;
  error.cause = cause || null;
  return error;
}

async function exactCount(table, build = (query) => query, db = supabase) {
  const query = build(db.from(table).select("*", { count: "exact", head: true }));
  const { count, error } = await query;
  if (error) throw sourceError("METRIC_COUNT_FAILED", error);
  return Number(count || 0);
}

async function readRows(table, columns, build = (query) => query, db = supabase) {
  const rows = [];
  while (rows.length < MAX_SOURCE_ROWS) {
    const query = build(db.from(table).select(columns))
      .order("id", { ascending: true })
      .range(rows.length, Math.min(rows.length + PAGE_SIZE - 1, MAX_SOURCE_ROWS - 1));
    const { data, error } = await query;
    if (error) throw sourceError("METRIC_ROWS_FAILED", error);
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
  throw sourceError("METRIC_SOURCE_TRUNCATED");
}

function definition(metricKey, family, kind, label, envelope, extra = {}) {
  return { metricKey, family, kind, label, envelope, ...extra };
}

function unavailableDefinition(metricKey, family, kind, label, reason) {
  return definition(metricKey, family, kind, label, unavailableValue(reason));
}

async function capture(def, reader) {
  try {
    const value = await reader();
    return definition(def.metricKey, def.family, def.kind, def.label, okValue(value));
  } catch (error) {
    return unavailableDefinition(def.metricKey, def.family, def.kind, def.label, errorReason(error?.cause || error));
  }
}

function epoch(value) {
  const time = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(time) && time >= 0 ? time : null;
}

function distinctNonEmpty(values) {
  const set = new Set();
  for (const value of values) {
    const normalized = String(value || "").trim().toLowerCase();
    if (normalized) set.add(normalized);
  }
  return set.size;
}

async function readPostRows(verseId, db) {
  return readRows(
    "rora_posts",
    "id, verse_id, metadata, like_count, created_at",
    (query) => query.eq("verse_id", String(verseId)),
    db,
  );
}

// ─── PHASE 5c — sliced sources ──────────────────────────────────────────────
//
// A sliced gauge reads the SAME canonical rows as its Verse-wide total and
// partitions them, so the two can never disagree: the total is not recomputed
// from the slices, and the slices are not derived from the total.
//
// `none` is not an error state. Measured (5c §A3): 25 of 42 live chat messages
// carry a room and no channel, so the "not in any channel" population is the
// MAJORITY of live messages. If the slices covered only channel-assigned rows
// they would sum to a fraction of the total the panel shows beside them, and an
// owner would be right to call that broken.

const COORDINATE_NONE = "none";

function coordinateKeyOf(value) {
  const clean = String(value ?? "").trim().toLowerCase();
  return clean ? clean : COORDINATE_NONE;
}

/** Partition rows by a coordinate, counting each group. Every row is placed. */
function sliceCounts(rows, keyOf) {
  const counts = new Map();
  for (const row of rows) {
    const key = coordinateKeyOf(keyOf(row));
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

/**
 * Attach slices to a metric definition.
 *
 * `presentKeys` seeds the map with every coordinate value that EXISTS but has no
 * rows, so a channel with no messages reports `ok: 0` rather than vanishing —
 * a real, empty channel is a successful zero, and the absence of a row would be
 * indistinguishable from a channel that was never read.
 *
 * ─── THE DEFECT THIS CLOSES ────────────────────────────────────────────────
 *
 * `presentKeys` was documented as a list of coordinate VALUES and both call
 * sites pass a list of `{ id, name }` OBJECTS — the shape was widened to carry
 * the slice label and this function was never updated. `coordinateKeyOf` ran
 * `String()` over each one, so every present key collapsed to the literal
 * `"[object object]"`, which fails the live CHECK
 *
 *     coordinate_key ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$'
 *
 * The rollup batch is one statement, so ONE bad row failed the whole write and
 * NOTHING was persisted for that Verse — not the slices, not the fifteen
 * metrics that had no slices at all. The panel then found no stored rollup and
 * rendered every metric as `unavailable`. Channel Hub is the only recipe that
 * declares `metricDimensions`, which is why it was the only recipe with no
 * Insights at all while the other six were fine.
 *
 * The label half of the same widening was also never honoured: nothing here set
 * `slice.label`, and the persist path reads `slice.label` to build
 * `coordinateLabels`. That map has shipped empty since 5c, so a by-channel
 * breakdown could only ever have rendered numeric ids.
 */
function normalizePresentKey(entry) {
  if (entry && typeof entry === "object") {
    return { key: coordinateKeyOf(entry.id ?? entry.key), label: entry.name ?? entry.label ?? null };
  }
  return { key: coordinateKeyOf(entry), label: null };
}

function withSlices(metric, counts, presentKeys = []) {
  const merged = new Map();
  const labels = new Map();
  for (const entry of presentKeys) {
    const { key, label } = normalizePresentKey(entry);
    merged.set(key, 0);
    if (label) labels.set(key, String(label));
  }
  for (const [key, value] of counts) merged.set(key, value);
  if (merged.size === 0) return metric;
  return {
    ...metric,
    slices: [...merged.entries()]
      .sort((left, right) => String(left[0]).localeCompare(String(right[0]), undefined, { numeric: true }))
      .map(([coordinateKey, value]) => {
        const slice = { coordinateKey, envelope: okValue(value) };
        const label = labels.get(coordinateKey);
        if (label) slice.label = label;
        return slice;
      }),
  };
}

async function readRoomRows(verseId, db) {
  return readRows(
    "verse_chat_rooms",
    "id, status",
    (query) => query.eq("verse_id", Number(verseId)),
    db,
  );
}

async function readChannelRows(verseId, db) {
  return readRows(
    "verse_chat_channels",
    // `name` is read for the SLICE LABEL. A panel that turned "35" into
    // "#general" would be looking a channel up, which is a recipe branch in a
    // shared surface — the thing Phase 2 spent a phase removing. Same trick 5a
    // used for a service's result labels: the row carries a key and a number,
    // the response carries the name.
    "id, name, status",
    (query) => query.eq("verse_id", Number(verseId)).eq("status", "active"),
    db,
  );
}

async function readPlatformMetrics({ verseId, slicedMetricKeys = new Set() }, db) {
  const defs = new Map(PLATFORM_METRIC_DEFINITIONS.map((item) => [item.metricKey, item]));
  const postRowsPromise = readPostRows(verseId, db);
  const roomRowsPromise = readRoomRows(verseId, db);

  // PHASE 5c — the extra reads below happen ONLY for a metric whose recipe
  // declared a dimension. Six of seven recipes declare none, and a Reader must
  // not pay a query for a coordinate it does not have.
  const wantsPinSlices = slicedMetricKeys.has("platform.pins.total");
  const wantsAccessSlices = slicedMetricKeys.has("platform.access_requests.total")
    || slicedMetricKeys.has("platform.access_requests.pending");
  const channelRowsPromise = (wantsPinSlices || wantsAccessSlices)
    ? readChannelRows(verseId, db).catch(() => null)
    : Promise.resolve(null);

  const output = await Promise.all([
    capture(defs.get("platform.members.active"), () => exactCount(
      "verse_memberships",
      (query) => query.eq("verse_id", Number(verseId)).eq("status", "active"),
      db,
    )),
    capture(defs.get("platform.posts.total"), async () => (await postRowsPromise).length),
    capture(defs.get("platform.posts.likes"), async () => (await postRowsPromise)
      .reduce((sum, row) => sum + Math.max(0, Number(row?.like_count || 0)), 0)),
    capture(defs.get("platform.rooms.active"), async () => (await roomRowsPromise)
      .filter((row) => row?.status === "active").length),
    capture(defs.get("platform.activity.last_at"), async () => {
      const [posts, rooms] = await Promise.all([postRowsPromise, roomRowsPromise]);
      // Archive is a visibility change, not deletion of the room's retained
      // messages. Last content activity must therefore inspect every Verse
      // room even though the separate active-room gauge filters by status.
      const roomIds = rooms.map((row) => row.id).filter(Boolean);
      let chatTimestamp = null;
      if (roomIds.length) {
        const { data, error } = await db
          .from("verse_chat_messages")
          .select("created_at")
          .in("room_id", roomIds)
          .order("created_at", { ascending: false })
          .limit(1);
        if (error) throw sourceError("LAST_CHAT_ACTIVITY_FAILED", error);
        chatTimestamp = data?.[0]?.created_at || null;
      }
      const postTimestamp = posts.reduce((latest, row) => {
        const current = epoch(row?.created_at);
        return current != null && current > latest ? current : latest;
      }, -1);
      const values = [epoch(chatTimestamp), postTimestamp >= 0 ? postTimestamp : null]
        .filter((value) => value != null);
      // No prior activity is a successful empty state represented by epoch 0.
      return values.length ? Math.max(...values) : 0;
    }),
    capture(defs.get("platform.pins.total"), () => exactCount(
      "verse_channel_pins", (query) => query.eq("verse_id", Number(verseId)), db,
    )),
    capture(defs.get("platform.access_requests.total"), () => exactCount(
      "verse_channel_access_requests", (query) => query.eq("verse_id", Number(verseId)), db,
    )),
    capture(defs.get("platform.access_requests.pending"), () => exactCount(
      "verse_channel_access_requests",
      (query) => query.eq("verse_id", Number(verseId)).eq("status", "pending"),
      db,
    )),
  ]);

  let reportRows;
  try {
    reportRows = await readRows(
      "verse_moderation_reports",
      "id, status",
      (query) => query.eq("verse_id", Number(verseId)).in("status", ["open", "reviewing", "escalated", "resolved"]),
      db,
    );
    const counts = { open: 0, reviewing: 0, escalated: 0, resolved: 0 };
    for (const row of reportRows) {
      if (Object.hasOwn(counts, row?.status)) counts[row.status] += 1;
    }
    output.push(
      definition("moderation.reports.open", "moderation", "gauge", "Open reports", okValue(counts.open)),
      definition("moderation.reports.reviewing", "moderation", "gauge", "Reports under review", okValue(counts.reviewing)),
      definition("moderation.reports.escalated", "moderation", "gauge", "Escalated reports", okValue(counts.escalated)),
      definition("moderation.reports.resolved", "moderation", "gauge", "Resolved reports", okValue(counts.resolved)),
      definition("moderation.reports.actionable", "moderation", "gauge", "Actionable reports",
        okValue(counts.open + counts.reviewing + counts.escalated)),
    );
  } catch (error) {
    const reason = errorReason(error?.cause || error);
    for (const key of ["open", "reviewing", "escalated", "resolved", "actionable"]) {
      const def = defs.get(`moderation.reports.${key}`);
      output.push(unavailableDefinition(def.metricKey, def.family, def.kind, def.label, reason));
    }
  }

  // ── PHASE 5c — channel slices for the channel-backed platform gauges ──────
  //
  // Slices are attached only to a metric whose OWN value is `ok`. Hanging a
  // breakdown off an `unavailable` total would be publishing the parts of a
  // number that could not be read.
  //
  // A failed slice read leaves the Verse-wide value exactly as it was. Losing
  // the grain is the right failure direction; downgrading a total that WAS read
  // successfully would be a lie in the other direction.
  const channelRows = await channelRowsPromise;
  if (channelRows) {
    const channelList = channelRows.map((row) => ({ id: String(row.id), name: row.name }));
    const attach = (metricKey, rows, filter) => {
      if (!slicedMetricKeys.has(metricKey)) return;
      const index = output.findIndex((metric) => metric.metricKey === metricKey);
      if (index < 0 || output[index].envelope?.state !== VALUE_STATE_OK) return;
      output[index] = {
        ...withSlices(output[index], sliceCounts(rows.filter(filter), (row) => row.channel_id), channelList),
        // The SOURCE names the dimension it grouped by; the DECLARATION names
        // the dimension the metric carries. The service refuses to write slices
        // when they disagree, so a catalog entry that pairs a channel-grouped
        // source with a different dimension fails loudly instead of storing a
        // breakdown under the wrong name.
        sliceDimension: "channel",
      };
    };

    if (wantsPinSlices) {
      const pins = await readRows("verse_channel_pins", "id, channel_id",
        (query) => query.eq("verse_id", Number(verseId)), db).catch(() => null);
      if (pins) attach("platform.pins.total", pins, () => true);
    }
    if (wantsAccessSlices) {
      const requests = await readRows("verse_channel_access_requests", "id, channel_id, status",
        (query) => query.eq("verse_id", Number(verseId)), db).catch(() => null);
      if (requests) {
        attach("platform.access_requests.total", requests, () => true);
        attach("platform.access_requests.pending", requests, (row) => row?.status === "pending");
      }
    }
  }

  return output;
}

const POST_ENTITY_EXTRACTORS = Object.freeze({
  reader(postRows) {
    const works = postRows.map((row) => row?.metadata?.reader)
      .filter((item) => item?.kind === "work" && !item?.archivedAt);
    return new Map([
      ["works", works.length],
      ["topics", distinctNonEmpty(works.map((item) => item.topicKey || item.topic))],
    ]);
  },
  showcase_wall(postRows) {
    const works = postRows.map((row) => row?.metadata?.showcase).filter((item) => item?.kind === "work");
    return new Map([
      ["works", works.length],
      ["series", distinctNonEmpty(works.map((item) => item.series))],
    ]);
  },
  discovery_loop(postRows) {
    const posts = postRows.map((row) => row?.metadata?.discoveryLoop).filter((item) => item?.kind === "media_post");
    return new Map([
      ["media-posts", posts.length],
      ["prompts", distinctNonEmpty(posts.flatMap((item) => [item.promptKey, item.dropKey]))],
      ["tags", distinctNonEmpty(posts.flatMap((item) => [
        ...(Array.isArray(item.tags) ? item.tags : []),
        ...(Array.isArray(item.interestTags) ? item.interestTags : []),
        ...(Array.isArray(item.moodTags) ? item.moodTags : []),
      ]))],
    ]);
  },
  collection_atlas(postRows) {
    const entries = postRows.map((row) => row?.metadata?.collectionAtlas).filter((item) => item?.kind === "entry");
    return new Map([
      ["entries", entries.length],
      ["sections", distinctNonEmpty(entries.map((item) => item.sectionKey || "uncategorized"))],
    ]);
  },
});

async function postMetadataMetrics({ recipeKey, postRows, countableEntities }) {
  const unavailable = (reason) => countableEntities.map((entity) => unavailableDefinition(
    `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, reason,
  ));
  if (!Array.isArray(postRows)) return unavailable(VALUE_REASON.READ_FAILED);

  const byKey = POST_ENTITY_EXTRACTORS[recipeKey]?.(postRows) || new Map();

  return countableEntities
    .filter((entity) => byKey.has(entity.key))
    .map((entity) => definition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, okValue(byKey.get(entity.key)),
      { entityKey: entity.key },
    ));
}

async function readChannelHubMetrics({ verseId, countableEntities, slicedMetricKeys = new Set() }, db) {
  try {
    const rooms = await readRoomRows(verseId, db);
    const roomIds = rooms.map((row) => row.id).filter(Boolean);
    const channels = await readChannelRows(verseId, db);
    const messageTotal = roomIds.length ? await exactCount(
      "verse_chat_messages", (query) => query.in("room_id", roomIds), db,
    ) : 0;
    const values = new Map([
      ["rooms", rooms.filter((row) => row?.status === "active").length],
      ["channels", channels.length],
      ["messages", messageTotal],
    ]);

    // ── PHASE 5c — messages by channel ──────────────────────────────────────
    //
    // ONE EXACT COUNT PER CHANNEL, not one read of every message row. The
    // measured worst case is 11 channels, so this is at most 11 bounded HEAD
    // requests; reading every message row to group it in JS would grow with the
    // Verse's whole history and hit `MAX_SOURCE_ROWS` on a busy Verse, turning a
    // gauge that works into an `unavailable`.
    //
    // `none` is DERIVED, and exactly: every message either has a channel or does
    // not, so the unassigned population is the total minus the sum of the parts.
    // It is 60% of live messages, and it is the reason the slices sum to the
    // total the panel shows beside them.
    let messageSlices = null;
    if (slicedMetricKeys.has("entity.messages.count") && roomIds.length) {
      const counts = new Map();
      let assigned = 0;
      for (const channel of channels) {
        const n = await exactCount(
          "verse_chat_messages", (query) => query.eq("channel_id", channel.id), db,
        );
        counts.set(String(channel.id), n);
        assigned += n;
      }
      const unassigned = Math.max(0, messageTotal - assigned);
      if (unassigned > 0) counts.set("none", unassigned);
      messageSlices = counts;
    }

    return countableEntities.map((entity) => {
      const metric = definition(
        `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel,
        okValue(values.get(entity.key) || 0), { entityKey: entity.key },
      );
      if (entity.key !== "messages" || !messageSlices) return metric;
      return {
        ...withSlices(metric, messageSlices, channels.map((row) => ({ id: String(row.id), name: row.name }))),
        sliceDimension: "channel",
      };
    });
  } catch (error) {
    const reason = errorReason(error?.cause || error);
    return countableEntities.map((entity) => unavailableDefinition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, reason,
    ));
  }
}

async function readHearthMetrics({ verseId, recipeInstanceId, countableEntities, now }, db) {
  const values = new Map();
  try {
    values.set("prompts", await exactCount(
      "verse_prompts", (query) => query.eq("verse_id", Number(verseId)).eq("recipe_instance_id", String(recipeInstanceId)), db,
    ));
    values.set("traces", await exactCount(
      "verse_presence_traces",
      (query) => query.eq("verse_id", Number(verseId)).eq("recipe_instance_id", String(recipeInstanceId))
        .eq("status", "visible").gt("expires_at", new Date(now).toISOString()),
      db,
    ));
    values.set("drops", await exactCount(
      "verse_hearth_drops",
      (query) => query.eq("verse_id", Number(verseId)).eq("recipe_instance_id", String(recipeInstanceId)).eq("status", "visible"),
      db,
    ));
    return countableEntities.map((entity) => definition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel,
      okValue(values.get(entity.key) || 0), { entityKey: entity.key },
    ));
  } catch (error) {
    const reason = errorReason(error?.cause || error);
    return countableEntities.map((entity) => unavailableDefinition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, reason,
    ));
  }
}

async function readOpenHoursMetrics({ verseId, recipeInstanceId, countableEntities }, db) {
  try {
    const cadences = await readRows(
      "verse_cadences", "id, status",
      (query) => query.eq("verse_id", Number(verseId)).eq("recipe_instance_id", String(recipeInstanceId)), db,
    );
    const cadenceIds = cadences.map((row) => row.id).filter(Boolean);
    const prompts = await readRows(
      "verse_prompts", "id",
      (query) => query.eq("verse_id", Number(verseId)).eq("recipe_instance_id", String(recipeInstanceId)), db,
    );
    const promptIds = prompts.map((row) => row.id).filter(Boolean);
    const values = new Map([
      ["cadences", cadences.filter((row) => row?.status === "active").length],
      ["responses", promptIds.length ? await exactCount(
        "verse_prompt_responses",
        (query) => query.eq("verse_id", Number(verseId)).in("prompt_id", promptIds).eq("status", "visible"), db,
      ) : 0],
      ["rituals", cadenceIds.length ? await exactCount(
        "verse_cadence_runs",
        (query) => query.eq("verse_id", Number(verseId)).in("cadence_id", cadenceIds), db,
      ) : 0],
    ]);
    return countableEntities.map((entity) => definition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel,
      okValue(values.get(entity.key) || 0), { entityKey: entity.key },
    ));
  } catch (error) {
    const reason = errorReason(error?.cause || error);
    return countableEntities.map((entity) => unavailableDefinition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, reason,
    ));
  }
}

async function readCollectionSources({ verseId, entity, db }) {
  return capture(
    { metricKey: `entity.${entity.key}.count`, family: "entity", kind: "gauge", label: entity.pluralLabel },
    () => exactCount(
      "verse_resources",
      (query) => query.eq("verse_id", Number(verseId)).eq("status", "active"),
      db,
    ),
  ).then((metric) => ({ ...metric, entityKey: entity.key }));
}

async function readPostBackedMetrics(context, db) {
  try {
    const postRows = await readPostRows(context.verseId, db);
    return postMetadataMetrics({
      recipeKey: context.recipeKey,
      postRows,
      countableEntities: context.countableEntities,
    });
  } catch (error) {
    const reason = errorReason(error?.cause || error);
    return context.countableEntities.map((entity) => unavailableDefinition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, reason,
    ));
  }
}

async function readCollectionAtlasMetrics(context, db) {
  const metrics = await readPostBackedMetrics(context, db);
  const sourceEntity = context.countableEntities.find((entity) => entity.key === "sources");
  if (sourceEntity) metrics.push(await readCollectionSources({ verseId: context.verseId, entity: sourceEntity, db }));
  return metrics;
}

const COUNTABLE_SOURCE_READERS = new Map([
  ["channel_hub", (context, db) => readChannelHubMetrics(context, db)],
  ["hearth", (context, db) => readHearthMetrics(context, db)],
  ["open_hours", (context, db) => readOpenHoursMetrics(context, db)],
  ["reader", (context, db) => readPostBackedMetrics(context, db)],
  ["showcase_wall", (context, db) => readPostBackedMetrics(context, db)],
  ["discovery_loop", (context, db) => readPostBackedMetrics(context, db)],
  ["collection_atlas", (context, db) => readCollectionAtlasMetrics(context, db)],
]);

export async function readCanonicalMetricSnapshots({
  verseId,
  recipeKey,
  recipeInstanceId,
  now = new Date(),
}, db = supabase) {
  const vocabulary = getRecipeTelemetryVocabulary(recipeKey);
  if (!vocabulary) throw new Error(`Unknown recipe telemetry vocabulary: ${recipeKey}`);

  // PHASE 5c — which metrics this recipe declared a dimension for. Six of the
  // seven recipes declare none and every extra read below is skipped for them,
  // so a Reader pays nothing for a coordinate it does not have.
  const slicedMetricKeys = new Set(
    vocabulary.metricDimensions.flatMap((dimension) => [...dimension.appliesTo]),
  );

  const platformPromise = readPlatformMetrics({ verseId, slicedMetricKeys }, db);
  const entityReader = COUNTABLE_SOURCE_READERS.get(recipeKey);
  const entityMetrics = entityReader
    ? await entityReader({
      verseId, recipeKey, recipeInstanceId, countableEntities: vocabulary.countableEntities,
      slicedMetricKeys, now,
    }, db)
    : vocabulary.countableEntities.map((entity) => unavailableDefinition(
      `entity.${entity.key}.count`, "entity", "gauge", entity.pluralLabel, VALUE_REASON.NOT_COMPUTED,
    ));

  // A declared entity with no source is unavailable, never silently omitted or
  // converted to zero. This is also the guard for future catalog additions.
  const byMetricKey = new Map(entityMetrics.map((metric) => [metric.metricKey, metric]));
  for (const entity of vocabulary.countableEntities) {
    const metricKey = `entity.${entity.key}.count`;
    if (!byMetricKey.has(metricKey)) {
      byMetricKey.set(metricKey, unavailableDefinition(
        metricKey, "entity", "gauge", entity.pluralLabel, VALUE_REASON.NOT_COMPUTED,
      ));
    }
  }

  return [...byMetricKey.values(), ...applyPlatformMetricApplicability(recipeKey, await platformPromise)];
}
