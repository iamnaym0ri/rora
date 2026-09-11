// RORA — Phase 4. THE FOUR DELEGATED READS.
//
// What an owner grant actually buys. Each adapter is the bounded projection of
// ONE capability, and the boundary is the design, not an afterthought.
//
// ─── §31 — RE-ENTERING THE DOMAIN, NOT GOING AROUND IT ──────────────────────
//
// "Do not bypass existing services and manipulate tables directly. Where
// existing domain services only accept the actual owner, introduce the smallest
// explicit delegated-authority seam required."
//
// Each read calls the DOMAIN'S OWN data layer — `verseResourceModel`,
// `serviceOutletModel`, the Config Core tables through their canonical
// projection — with the Verse id the grant names. What it does not do is call
// the owner-gated HTTP routes, because reaching those would require an owner
// session, and §30 forbids minting one. The delegated-authority seam is
// therefore exactly this file: a read-only projection layer whose ONLY caller
// is the operation engine, which has already resolved capability, scope and a
// live owner grant before any of these functions run.
//
// ─── WHAT EVERY ONE OF THESE DELIBERATELY OMITS ─────────────────────────────
//
// §17: "Do not make this inventory a backdoor into private Verse contents."
// The same rule applies with a grant, because an owner granting "read my
// resource list" did not grant "read my members' messages":
//
//   no post, comment, chat or DM content
//   no member identities or user ids
//   no resource file contents, and no signed URL that could fetch one
//   no service RESULTS — analytics output, moderation findings
//   no credentials, tokens or storage keys
//
// A grant widens WHICH Verse an operator may look at. It does not widen what
// "looking" means.

import { supabase } from "../shared/db.js";
import * as resourceModel from "../verseArch/resources/verseResourceModel.js";
import * as outletModel from "../verseArch/serviceOutlet/serviceOutletModel.js";
import { SUPPORT_CAPABILITY } from "./supportContract.js";

/** Every adapter reports what it withheld, so the omission is visible rather than assumed. */
const WITHHELD = Object.freeze([
  "post/comment/chat/message content",
  "member identities",
  "resource file contents and signed URLs",
  "service results (analytics, moderation findings)",
  "credentials, tokens and storage keys",
]);

function envelope(capabilityId, verseId, payload) {
  return {
    capabilityId,
    verseId: String(verseId),
    readAt: new Date().toISOString(),
    withheld: [...WITHHELD],
    ...payload,
  };
}

// ─── verse.internal.support_read ────────────────────────────────────

/**
 * The base grant: an operational summary, in counts and states.
 *
 * This is the capability an owner grants when they say "something is wrong with
 * my Verse, have a look". It answers "how much of what, and does it look
 * healthy" without answering "what is it". Every field is a number, a
 * timestamp or a closed-vocabulary token.
 */
export async function readSupportSummary({ verseId }) {
  const id = Number(verseId);
  const [members, resources, bindings, config, moderation] = await Promise.all([
    supabase.from("verse_memberships").select("id", { count: "exact", head: true })
      .eq("verse_id", id).neq("status", "inactive"),
    resourceModel.getResourceStatusSummary({ verseId: id }).catch((error) => ({ available: false, reason: error?.message || "read_failed" })),
    outletModel.listBindings({ verseId: id }).catch(() => null),
    supabase.from("verse_configs")
      .select("schema_version, config_revision, config_authority, updated_at, compiled_config_revision")
      .eq("verse_id", id).maybeSingle(),
    supabase.from("moderation_subject_state")
      .select("visibility_state", { count: "exact", head: true })
      .eq("origin_architecture", "verse").neq("visibility_state", "visible"),
  ]);

  return envelope(SUPPORT_CAPABILITY.SUPPORT_READ, id, {
    members: { activeCount: members.count ?? null, readable: !members.error },
    resources: resources?.available === false
      ? { readable: false, reason: resources.reason }
      : {
        readable: true,
        total: resources?.totalResources ?? null,
        active: resources?.activeResources ?? null,
        archived: resources?.archivedResources ?? null,
        removed: resources?.removedResources ?? null,
      },
    services: bindings === null
      ? { readable: false, reason: "binding_store_unavailable" }
      : {
        readable: true,
        attached: bindings.length,
        // Which services, and whether they last worked. Not what they produced.
        failing: bindings.filter((b) => Number(b.consecutive_failures || 0) > 0).length,
      },
    configuration: config.error
      ? { readable: false, reason: config.error.message }
      : config.data
        ? {
          readable: true,
          schemaVersion: config.data.schema_version,
          revision: config.data.config_revision,
          authority: config.data.config_authority,
          lastChangedAt: config.data.updated_at,
          compiledRevision: config.data.compiled_config_revision,
        }
        : { readable: true, present: false },
    // A count only, and platform-wide rather than per-subject: an owner is told
    // that moderation has acted somewhere in the Verse plane, not what it acted on.
    moderationOverlaysInVersePlane: moderation.count ?? null,
  });
}

// ─── verse.internal.config_read ─────────────────────────────────────

/**
 * The Configuration Core document, plus the metadata of its recent revisions.
 *
 * The document IS the point of this capability — an owner granting it is asking
 * someone to look at their layout and settings. The REVISION history is
 * deliberately metadata-only: who changed what path and when, never the patch
 * bodies, because a patch body can carry authored text.
 */
export async function readConfiguration({ verseId }) {
  const id = Number(verseId);
  const [config, revisions] = await Promise.all([
    supabase.from("verse_configs")
      .select("schema_version, config, config_revision, config_hash, effective_hash, config_authority, updated_at, compiled_config_revision, compiled_payload_version")
      .eq("verse_id", id).maybeSingle(),
    supabase.from("verse_config_revisions")
      .select("revision, parent_revision, actor_type, mutation_class, touched_paths, impact, side_effect_class, approval_status, created_at")
      .eq("verse_id", id).order("revision", { ascending: false }).limit(20),
  ]);
  if (config.error) throw config.error;

  return envelope(SUPPORT_CAPABILITY.CONFIG_READ, id, {
    present: Boolean(config.data),
    schemaVersion: config.data?.schema_version ?? null,
    revision: config.data?.config_revision ?? null,
    configHash: config.data?.config_hash ?? null,
    effectiveHash: config.data?.effective_hash ?? null,
    authority: config.data?.config_authority ?? null,
    lastChangedAt: config.data?.updated_at ?? null,
    compiledRevision: config.data?.compiled_config_revision ?? null,
    compiledPayloadVersion: config.data?.compiled_payload_version ?? null,
    config: config.data?.config ?? null,
    recentRevisions: (revisions.data || []).map((row) => ({
      revision: row.revision,
      parentRevision: row.parent_revision,
      // `actor_type`, never `actor_id`: an owner's support history should not
      // become a way to learn which member edited which setting.
      actorType: row.actor_type,
      mutationClass: row.mutation_class,
      touchedPaths: row.touched_paths,
      impact: row.impact,
      sideEffectClass: row.side_effect_class,
      approvalStatus: row.approval_status,
      createdAt: row.created_at,
    })),
    revisionsReadable: !revisions.error,
  });
}

// ─── verse.internal.resource_read ───────────────────────────────────

/**
 * Resource METADATA. Never a file, never a URL that could fetch one.
 *
 * `storage_object_key`, `storage_public_url` and `url` are read from the row
 * and then dropped: an operator diagnosing "my uploads are broken" needs to
 * know a resource exists, what type it is and whether its storage row looks
 * complete — not to be handed a link to the file. §12: "Do not give Admin
 * generic authority to edit owner resources", and reading one is a step on that
 * road.
 */
export async function readResources({ verseId, limit = 100 }) {
  const id = Number(verseId);
  const capped = Math.max(1, Math.min(200, Number(limit) || 100));
  const [summary, rows] = await Promise.all([
    resourceModel.getResourceStatusSummary({ verseId: id }).catch((error) => ({ available: false, reason: error?.message })),
    resourceModel.listResourcesForVerse(
      { verseId: id, statuses: ["active", "archived"], includeRemoved: false, limit: capped },
    ).catch(() => []),
  ]);

  return envelope(SUPPORT_CAPABILITY.RESOURCE_READ, id, {
    summary: summary?.available === false ? { readable: false, reason: summary.reason } : {
      readable: true,
      total: summary?.totalResources ?? null,
      active: summary?.activeResources ?? null,
      archived: summary?.archivedResources ?? null,
      privateFiles: summary?.privateFileResources ?? null,
      publicFiles: summary?.publicFileResources ?? null,
      storageMode: summary?.storageMode ?? null,
    },
    resources: (rows || []).map((row) => ({
      resourceId: String(row.id),
      resourceType: row.resource_type,
      title: row.title || null,
      status: row.status,
      visibility: row.visibility,
      moderationStatus: row.moderation_status,
      mimeType: row.mime_type || null,
      sizeBytes: row.size_bytes ?? null,
      // Whether a backing object is recorded — the actual diagnostic — without
      // the key that would let anyone fetch it.
      hasStorageObject: Boolean(row.storage_object_key),
      storageAccessMode: row.storage_access_mode || null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
    truncatedAt: capped,
  });
}

// ─── verse.internal.binding_read ────────────────────────────────────

/**
 * Which platform services the Verse has attached, and whether they are working.
 *
 * Bindings only. `serviceOutletModel.listResults` exists and is deliberately
 * NOT called: a service result is the OUTPUT of a service running over the
 * owner's content — an analytics insight, a moderation finding — and an owner
 * granting "read which services I use" did not grant "read what they found".
 */
export async function readServiceBindings({ verseId }) {
  const id = Number(verseId);
  const bindings = await outletModel.listBindings({ verseId: id }).catch(() => null);
  if (bindings === null) {
    return envelope(SUPPORT_CAPABILITY.BINDING_READ, id, { readable: false, reason: "binding_store_unavailable", bindings: [] });
  }
  return envelope(SUPPORT_CAPABILITY.BINDING_READ, id, {
    readable: true,
    bindings: bindings.map((row) => ({
      serviceKey: row.service_key,
      serviceVersion: row.service_version,
      state: row.state,
      attachmentMode: row.attachment_mode,
      grantedClasses: row.granted_classes,
      attachedAt: row.attached_at,
      lastServedAt: row.last_served_at,
      lastResultAt: row.last_result_at,
      lastResultOutcome: row.last_result_outcome,
      lastOutcome: row.last_outcome,
      consecutiveFailures: row.consecutive_failures,
    })),
  });
}

/** The adapter for each capability. A capability with no adapter cannot be granted. */
export const SUPPORT_READ_ADAPTER = Object.freeze({
  [SUPPORT_CAPABILITY.SUPPORT_READ]: readSupportSummary,
  [SUPPORT_CAPABILITY.CONFIG_READ]: readConfiguration,
  [SUPPORT_CAPABILITY.RESOURCE_READ]: readResources,
  [SUPPORT_CAPABILITY.BINDING_READ]: readServiceBindings,
});
