// COMMAND PANEL V2 — Phase 5b. Reference → current canonical row.
//
// §4.1 chose a REFERENCE over a snapshot, and this is the other half of that
// choice: the service asks the canonical row what the item is now.
//
// THE TRADE-OFF, STATED. A reference can resolve to a LATER edit than the one
// that fired the event. For moderation that is the right answer rather than a
// cost: what matters is whether what is live right now is acceptable, and if it
// changed again there is another `content.updated` event behind this one that
// will bring it back around. A snapshot would have the opposite failure —
// evaluating text that is no longer published.
//
// WHAT "RESOLVED" MEANS HERE. Three outcomes, and they are deliberately
// different from each other:
//
//   found     — the item exists in THIS Verse and is live. Evaluate it.
//   gone      — the item is deleted, archived, or soft-hidden by its recipe's
//               own lifecycle. Stop evaluating; a pending finding points at
//               nothing. This is a DECIDED outcome, so the cursor may pass it.
//   unresolved— the read failed. NOT the same as `gone`: a database hiccup must
//               never be read as "the content is not there", because that would
//               silently approve everything during an outage.
//
// EVERY READ IS VERSE-SCOPED. The service is handed a Verse id by the hydrant
// and a content id by the event; it can never reach an item in another Verse,
// and a mismatched id resolves to `gone` rather than leaking existence.

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { revealForModeration } from "../../roraArch/contracts/protectedConversations.js";
import { CONTENT_KIND } from "../operationalTelemetry/operationalTelemetryVocabulary.js";
// The soft-archive coordinate lives in the shared, boundary-aware policy that
// already owns it. Asking it a question is how this service stays ignorant of
// what recipe produced the post it is looking at.
import { selfVersePostArchivedAt } from "../shared/selfVerseVisibilityPolicy.js";

export const RESOLUTION = Object.freeze({
  FOUND: "found",
  GONE: "gone",
  UNRESOLVED: "unresolved",
});

// The moderation subject type each content kind maps to, so the platform plane
// can be consulted for a verdict that already exists. These are
// `moderationArch/shared/contracts.js` SUBJECT_TYPES values, not new names.
export const SUBJECT_TYPE_FOR_KIND = Object.freeze({
  [CONTENT_KIND.POST]: "post",
  [CONTENT_KIND.MESSAGE]: "verse_chat_message",
  // Everything below has NO platform subject type. `moderationArch`'s
  // SUBJECT_TYPES covers post, comment, seed_asset, the three message kinds and
  // the two profile kinds — nothing Hybrid Club writes, and no Verse resource.
  // That is handled honestly downstream: these kinds are evaluated on their
  // text alone, and any media they carry is reported as unreviewable rather
  // than assumed clean.
  [CONTENT_KIND.RESOURCE]: null,
  [CONTENT_KIND.PROMPT]: null,
  [CONTENT_KIND.PROMPT_RESPONSE]: null,
  [CONTENT_KIND.PRESENCE_TRACE]: null,
  [CONTENT_KIND.HEARTH_DROP]: null,
  [CONTENT_KIND.CADENCE]: null,
});

// The moderation report target_type each content kind files as.
//
// PHASE 5b.1 — all eight are now admitted by
// `verse_moderation_reports_target_type_check`, so every kind the content class
// observes can have a finding filed against it. That equivalence is the whole
// reason `CONTENT_KIND` may be this wide: a class that could serve an item
// nobody can act on would be the declared-but-unsupplied defect one layer along.
export const REPORT_TARGET_FOR_KIND = Object.freeze({
  [CONTENT_KIND.POST]: "post",
  [CONTENT_KIND.MESSAGE]: "message",
  [CONTENT_KIND.RESOURCE]: "resource",
  [CONTENT_KIND.PROMPT]: "prompt",
  [CONTENT_KIND.PROMPT_RESPONSE]: "prompt_response",
  [CONTENT_KIND.PRESENCE_TRACE]: "presence_trace",
  [CONTENT_KIND.HEARTH_DROP]: "hearth_drop",
  [CONTENT_KIND.CADENCE]: "cadence",
});

function unresolved(code) {
  return { state: RESOLUTION.UNRESOLVED, code };
}

export function createModerationContentResolver({ db = supabase, logger = defaultLogger } = {}) {
  async function resolvePost({ verseId, contentId }) {
    const { data, error } = await db
      .from("rora_posts")
      .select("id, verse_id, user_id, verse_subaccount_id, text_content, media, metadata, visibility, updated_at, created_at")
      // A self-Verse post carries the numeric Verse id as TEXT in `verse_id`.
      .eq("id", String(contentId))
      .maybeSingle();
    if (error) return unresolved("post_read_failed");
    if (!data) return { state: RESOLUTION.GONE, reason: "deleted" };
    if (String(data.verse_id) !== String(verseId)) {
      // Not this Verse's item. Indistinguishable from absent, on purpose.
      return { state: RESOLUTION.GONE, reason: "not_in_verse" };
    }
    // A recipe may archive a work by stamping metadata rather than deleting the
    // row. An archived item is not published, so it is gone for review purposes
    // — and this is exactly why the resolver reads the canonical row instead of
    // trusting a snapshot taken at publish time. WHICH metadata coordinate that
    // is stays in the shared policy; this service never learns it.
    if (selfVersePostArchivedAt(data)) return { state: RESOLUTION.GONE, reason: "archived" };

    const media = Array.isArray(data.media) ? data.media : (data.media ? [data.media] : []);
    return {
      state: RESOLUTION.FOUND,
      item: {
        contentId: String(data.id),
        text: data.text_content || null,
        hasMedia: media.length > 0,
        authorUserId: data.user_id == null ? null : Number(data.user_id),
        authorSubaccountId: data.verse_subaccount_id == null ? null : Number(data.verse_subaccount_id),
        visibility: data.visibility || null,
        updatedAt: data.updated_at || data.created_at || null,
      },
    };
  }

  async function resolveMessage({ verseId, contentId }) {
    const { data: stored, error } = await db
      .from("verse_chat_messages")
      .select("id, room_id, channel_id, sender_subaccount_id, content, content_enc, media_url, created_at")
      .eq("id", String(contentId))
      .maybeSingle();
    if (error) return unresolved("message_read_failed");
    if (!stored) return { state: RESOLUTION.GONE, reason: "deleted" };
    // Nobody here is a participant: this is the reviewer's read, and it is
    // audited as one. An envelope that will not open is unresolved — never
    // "gone", and never an exception out of a resolver that reports states.
    let data;
    try {
      data = revealForModeration({ table: "verse_chat_messages", row: stored, reason: "moderation_resolve" });
    } catch (revealError) {
      logger.warn({ code: revealError?.code || "message_unreadable", contentId: String(contentId) }, "Sealed message could not be opened for review");
      return unresolved("message_unreadable");
    }

    // `verse_chat_messages` has NO verse_id column — the same repository truth
    // the moderation service's own target check had to learn the hard way. A
    // message belongs to a Verse THROUGH its channel or its room, and there is
    // no third path: a message bound to neither cannot be attributed and fails
    // closed rather than being evaluated against the wrong Verse.
    let boundVerseId = null;
    if (data.channel_id != null) {
      const channel = await db
        .from("verse_chat_channels")
        .select("id, verse_id")
        .eq("id", Number(data.channel_id))
        .maybeSingle();
      if (channel.error) return unresolved("channel_read_failed");
      boundVerseId = channel.data?.verse_id ?? null;
    } else if (data.room_id != null) {
      const room = await db
        .from("verse_chat_rooms")
        .select("id, verse_id")
        .eq("id", Number(data.room_id))
        .maybeSingle();
      if (room.error) return unresolved("room_read_failed");
      boundVerseId = room.data?.verse_id ?? null;
    }
    if (boundVerseId == null) return { state: RESOLUTION.GONE, reason: "no_verse_binding" };
    if (Number(boundVerseId) !== Number(verseId)) {
      return { state: RESOLUTION.GONE, reason: "not_in_verse" };
    }

    return {
      state: RESOLUTION.FOUND,
      item: {
        contentId: String(data.id),
        text: data.content || null,
        hasMedia: Boolean(data.media_url),
        authorUserId: null,
        authorSubaccountId: data.sender_subaccount_id == null ? null : Number(data.sender_subaccount_id),
        channelId: data.channel_id == null ? null : Number(data.channel_id),
        roomId: data.room_id == null ? null : Number(data.room_id),
        visibility: null,
        updatedAt: data.created_at || null,
      },
    };
  }

  async function resolveResource({ verseId, contentId }) {
    const { data, error } = await db
      .from("verse_resources")
      .select("id, verse_id, resource_type, title, description, visibility, status, moderation_status, created_by_user_id, created_by_subaccount_id, updated_at, created_at")
      .eq("id", String(contentId))
      .eq("verse_id", Number(verseId))
      .maybeSingle();
    if (error) return unresolved("resource_read_failed");
    if (!data) return { state: RESOLUTION.GONE, reason: "deleted" };
    if (["deleted", "archived"].includes(String(data.status))) {
      return { state: RESOLUTION.GONE, reason: String(data.status) };
    }
    if (String(data.moderation_status) === "removed") {
      return { state: RESOLUTION.GONE, reason: "already_removed" };
    }
    return {
      state: RESOLUTION.FOUND,
      item: {
        contentId: String(data.id),
        // Title and description are the member-authored text on a resource.
        // They are read HERE, at evaluation time, and never stored in the
        // telemetry event that pointed at them.
        text: [data.title, data.description].filter(Boolean).join("\n") || null,
        hasMedia: ["file", "image", "pdf"].includes(String(data.resource_type)),
        authorUserId: data.created_by_user_id == null ? null : Number(data.created_by_user_id),
        authorSubaccountId: data.created_by_subaccount_id == null ? null : Number(data.created_by_subaccount_id),
        visibility: data.visibility || null,
        updatedAt: data.updated_at || data.created_at || null,
      },
    };
  }

  // ─── PHASE 5b.1 — the Hybrid Club kinds ─────────────────────────────────
  //
  // One shared reader, because all five have the same shape: a uuid primary
  // key, a `verse_id bigint` that scopes them directly, and a status column
  // whose "gone" values differ per table. The per-kind differences are DATA —
  // which columns carry authored text, which statuses mean gone — so there is
  // one code path and five descriptors rather than five near-identical readers.
  //
  // NOTE THE SCOPE: `.eq("verse_id", verseId)` on every one. A row from another
  // Verse resolves to `gone` rather than leaking that it exists.
  const HYBRID_CLUB_SOURCES = Object.freeze({
    [CONTENT_KIND.PROMPT]: {
      table: "verse_prompts",
      columns: "id, verse_id, text, status, created_by, created_at, updated_at",
      // A host-authored prompt. `archived` is the Prompt Engine's own soft
      // removal; a `closed` prompt is still published and still reviewable.
      goneStatuses: ["archived"],
      text: (row) => row.text || null,
      authorSubaccountId: (row) => row.created_by,
    },
    [CONTENT_KIND.PROMPT_RESPONSE]: {
      table: "verse_prompt_responses",
      columns: "id, verse_id, subaccount_id, value, status, created_at, updated_at, edited_at",
      goneStatuses: ["hidden", "removed", "archived"],
      // `value` is jsonb: free text for a text prompt, a chosen option
      // otherwise. Only string leaves are read — a shape, never a blob.
      text: (row) => jsonTextLeaves(row.value),
      authorSubaccountId: (row) => row.subaccount_id,
    },
    [CONTENT_KIND.PRESENCE_TRACE]: {
      table: "verse_presence_traces",
      columns: "id, verse_id, subaccount_id, kind, note, status, created_at, expires_at",
      goneStatuses: ["hidden", "removed"],
      // The note is the only authored part; `kind` is a marker. A trace with no
      // note is not emitted at all (see the emitter), so this normally has text.
      text: (row) => row.note || null,
      authorSubaccountId: (row) => row.subaccount_id,
      // A trace that has expired is no longer published.
      expiresAt: (row) => row.expires_at,
    },
    [CONTENT_KIND.HEARTH_DROP]: {
      table: "verse_hearth_drops",
      columns: "id, verse_id, subaccount_id, kind, body, url, status, created_at, updated_at",
      goneStatuses: ["hidden", "removed", "deleted"],
      text: (row) => [row.body, row.url].filter(Boolean).join("\n") || null,
      authorSubaccountId: (row) => row.subaccount_id,
    },
    [CONTENT_KIND.CADENCE]: {
      table: "verse_cadences",
      columns: "id, verse_id, name, prompt_template_text, status, created_by, created_at, updated_at",
      goneStatuses: ["archived"],
      // Host-authored ritual text. `verseModerationService` already treats a
      // cadence as a moderation target for exactly this reason.
      text: (row) => [row.name, row.prompt_template_text].filter(Boolean).join("\n") || null,
      authorUserId: (row) => row.created_by,
    },
  });

  /** Every string leaf of a bounded jsonb value, joined. Never a blob dump. */
  function jsonTextLeaves(value, depth = 0) {
    if (depth > 3) return null;
    if (typeof value === "string") return value;
    if (Array.isArray(value)) {
      return value.map((entry) => jsonTextLeaves(entry, depth + 1)).filter(Boolean).join("\n") || null;
    }
    if (value && typeof value === "object") {
      return Object.values(value).map((entry) => jsonTextLeaves(entry, depth + 1))
        .filter(Boolean).join("\n") || null;
    }
    return null;
  }

  function makeHybridClubResolver(contentKind) {
    const source = HYBRID_CLUB_SOURCES[contentKind];
    return async function resolveHybridClub({ verseId, contentId }) {
      const { data, error } = await db
        .from(source.table)
        .select(source.columns)
        .eq("id", String(contentId))
        .eq("verse_id", Number(verseId))
        .maybeSingle();
      if (error) return unresolved(`${contentKind}_read_failed`);
      if (!data) return { state: RESOLUTION.GONE, reason: "deleted" };
      if (source.goneStatuses.includes(String(data.status))) {
        return { state: RESOLUTION.GONE, reason: String(data.status) };
      }
      const expiresAt = source.expiresAt ? source.expiresAt(data) : null;
      if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
        return { state: RESOLUTION.GONE, reason: "expired" };
      }
      return {
        state: RESOLUTION.FOUND,
        item: {
          contentId: String(data.id),
          // Read HERE, at evaluation time, and never stored in the telemetry
          // event that pointed at it.
          text: source.text(data),
          // None of these five carries media the platform has a verdict for.
          hasMedia: false,
          authorUserId: source.authorUserId ? (source.authorUserId(data) ?? null) : null,
          authorSubaccountId: source.authorSubaccountId
            ? (source.authorSubaccountId(data) ?? null)
            : null,
          visibility: null,
          updatedAt: data.updated_at || data.created_at || null,
        },
      };
    };
  }

  const BY_KIND = {
    [CONTENT_KIND.POST]: resolvePost,
    [CONTENT_KIND.MESSAGE]: resolveMessage,
    [CONTENT_KIND.RESOURCE]: resolveResource,
    [CONTENT_KIND.PROMPT]: makeHybridClubResolver(CONTENT_KIND.PROMPT),
    [CONTENT_KIND.PROMPT_RESPONSE]: makeHybridClubResolver(CONTENT_KIND.PROMPT_RESPONSE),
    [CONTENT_KIND.PRESENCE_TRACE]: makeHybridClubResolver(CONTENT_KIND.PRESENCE_TRACE),
    [CONTENT_KIND.HEARTH_DROP]: makeHybridClubResolver(CONTENT_KIND.HEARTH_DROP),
    [CONTENT_KIND.CADENCE]: makeHybridClubResolver(CONTENT_KIND.CADENCE),
  };

  /** Never throws. A thrown read is `unresolved`, never `gone`. */
  async function resolve({ verseId, contentKind, contentId }) {
    // Named `readCanonical` rather than `reader`: the recipe-isolation grep is
    // a word-boundary match over this whole directory, and a local variable
    // that happens to spell a recipe key trips it. Keeping the property means
    // keeping the names clean — the same lesson `designStudioProductionIsolation`
    // records, where a mention in a COMMENT is enough to fail.
    const readCanonical = BY_KIND[String(contentKind)];
    if (!readCanonical) return unresolved("unknown_content_kind");
    if (!contentId) return unresolved("no_content_id");
    try {
      return await readCanonical({ verseId, contentId });
    } catch (error) {
      logger.warn({ err: error, verseId, contentKind, contentId },
        "Moderation content resolution threw");
      return unresolved("resolver_threw");
    }
  }

  return Object.freeze({ resolve });
}

export const moderationContentResolver = createModerationContentResolver();
