// RORA — Phase 4. THE VERSE PLATFORM ENVELOPE.
//
// The other side of the moat, and the reason the drawbridge is not the only way
// Admin sees a Verse at all.
//
//     ENVELOPE   what the PLATFORM knows and governs about a Verse:
//                that it exists, its slug and recipe, who owns it (by
//                reference), whether it is archived, whether moderation has
//                acted on it, whether support access is currently granted.
//
//     INTERNALS  what the OWNER governs: configuration, resources, service
//                bindings, members, content. Reachable only under a grant.
//
// Everything in this file is the first column. §17: "Do not make this inventory
// a backdoor into private Verse contents." The test applied to every field
// below was: could an operator learn this from the platform's own records
// without opening the Verse? If not, it is not here.
//
// ─── WHAT IS DELIBERATELY ABSENT, AND WHY ───────────────────────────────────
//
//   member list          a membership is a person's association with a Verse;
//                        the count is a platform fact, the roster is not
//   config payload       owner-governed. `verse.internal.config_read` exists
//                        precisely so this cannot quietly include it
//   resource titles      an owner's resource is content. The COUNT is a
//                        capacity fact; the titles are theirs
//   service results      the output of a service over owner content
//   owner's identity     `ownerUserId` is a REFERENCE so an operator can
//                        correlate a support request. No username, no email
//
// ─── AND WHY THERE IS NO ENVELOPE *MUTATION* IN PHASE 4 ─────────────────────
//
// §16 lists quarantine/visibility-suspension as possible envelope operations,
// and gates them on "only implement operations justified by existing
// domain/safety architecture". They are not, and the recon is the reason:
// `verses.visibility` and `verses.status` are OWNER-GOVERNED columns written by
// the owner-gated lifecycle service, and `moderation_subject_state` has a live
// CHECK admitting eight subject types of which none is a whole Verse. So a
// platform quarantine today would mean either writing an owner's column — which
// is the moat collapsing from the platform side — or widening a moderation
// CHECK and teaching every Verse read path to honour a subject type that has
// never existed.
//
// That is a real piece of safety architecture and it deserves its own design,
// not a corner of a phase that is already building a drawbridge. The registry
// says so by name: `platform.verse_envelope.quarantine` is registered
// `declared` with `unsupported` / `no_runtime_consumer`, so an operator reading
// the Operations surface is told the control does not exist rather than being
// shown a button that writes a column nobody reads.

import { supabase } from "../shared/db.js";
import { GRANT_STATE, deriveGrantState } from "./supportContract.js";

const VERSE_COLUMNS =
  "verse_id, slug, template_key, visibility, status, owner_user_id, is_predefined, payload_version, created_at";

/**
 * The platform inventory. One row per Verse, all platform-side.
 *
 * Paginated by `verse_id` rather than offset so a concurrent creation cannot
 * make a page repeat or skip a Verse — the operator is reading an inventory,
 * and an inventory that silently omits a row is worse than one that is slow.
 */
export async function listVerseInventory({ limit = 50, afterVerseId = null, status = null, q = null } = {}) {
  const capped = Math.max(1, Math.min(200, Number(limit) || 50));
  let query = supabase.from("verses").select(VERSE_COLUMNS).order("verse_id", { ascending: true }).limit(capped);
  if (afterVerseId != null) query = query.gt("verse_id", Number(afterVerseId));
  if (status) query = query.eq("status", String(status));
  if (q) query = query.ilike("slug", `%${String(q).slice(0, 64)}%`);

  const { data, error } = await query;
  if (error) throw error;
  const rows = data || [];

  // One batched support lookup for the whole page rather than one per Verse.
  const verseIds = rows.map((row) => Number(row.verse_id));
  const supportByVerse = await liveSupportByVerse(verseIds);

  return {
    verses: rows.map((row) => projectEnvelope(row, { support: supportByVerse.get(String(row.verse_id)) || null })),
    nextAfterVerseId: rows.length === capped ? rows[rows.length - 1].verse_id : null,
    limit: capped,
  };
}

export async function countVerses() {
  const [total, active, archived, discarded, owned] = await Promise.all([
    supabase.from("verses").select("verse_id", { count: "exact", head: true }),
    supabase.from("verses").select("verse_id", { count: "exact", head: true }).eq("status", "active"),
    supabase.from("verses").select("verse_id", { count: "exact", head: true }).eq("status", "archived"),
    supabase.from("verses").select("verse_id", { count: "exact", head: true }).eq("status", "discarded"),
    supabase.from("verses").select("verse_id", { count: "exact", head: true }).not("owner_user_id", "is", null),
  ]);
  return {
    total: total.count ?? 0,
    active: active.count ?? 0,
    archived: archived.count ?? 0,
    discarded: discarded.count ?? 0,
    ownerGoverned: owned.count ?? 0,
    // A predefined Verse has no owner, so no owner can grant support on it.
    platformPredefined: (total.count ?? 0) - (owned.count ?? 0),
  };
}

/**
 * One Verse's envelope, in detail.
 *
 * The `ownerInternals` block is the load-bearing part of the response and the
 * reason this function exists rather than a bare row read: it enumerates what
 * an operator CANNOT see and what it would take to see it. §50 asks for the
 * moat to be visible in the UX rather than hidden in middleware, and the UX can
 * only render what the server tells it.
 */
export async function inspectVerseEnvelope({ verseId, forDelegateAccountId = null }) {
  const id = Number(verseId);
  const { data: verse, error } = await supabase.from("verses").select(VERSE_COLUMNS).eq("verse_id", id).maybeSingle();
  if (error) throw error;
  if (!verse) {
    const notFound = new Error("Verse not found.");
    notFound.status = 404;
    notFound.code = "verse_not_found";
    notFound.preEffect = true;
    throw notFound;
  }

  const [memberCount, resourceCount, bindingCount, moderationOverlay, supportByVerse] = await Promise.all([
    supabase.from("verse_memberships").select("id", { count: "exact", head: true }).eq("verse_id", id).neq("status", "inactive"),
    supabase.from("verse_resources").select("id", { count: "exact", head: true }).eq("verse_id", id),
    supabase.from("verse_service_bindings").select("verse_id", { count: "exact", head: true }).eq("verse_id", id),
    // The PLATFORM overlay on this Verse's profile subject — a platform-side
    // safety fact, not owner content.
    supabase.from("moderation_subject_state")
      .select("subject_type, visibility_state, decision_state, updated_at")
      .eq("subject_type", "verse_profile").eq("subject_id", String(id)).maybeSingle(),
    liveSupportByVerse([id]),
  ]);

  const support = supportByVerse.get(String(id)) || null;
  const delegateGrant = forDelegateAccountId && support
    ? support.grants.find((g) => String(g.delegateAccountId) === String(forDelegateAccountId)) || null
    : null;

  return {
    ...projectEnvelope(verse, { support }),
    // COUNTS, not contents. Each one is a capacity fact the platform records.
    capacity: {
      activeMembers: memberCount.count ?? null,
      resources: resourceCount.count ?? null,
      attachedServices: bindingCount.count ?? null,
    },
    moderationOverlay: moderationOverlay.data
      ? {
        present: true,
        visibilityState: moderationOverlay.data.visibility_state,
        decisionState: moderationOverlay.data.decision_state,
        updatedAt: moderationOverlay.data.updated_at,
      }
      : { present: false },
    ownerInternals: {
      // The four locks, named, with the exact key that opens each.
      locked: [
        { area: "Configuration", capability: "verse.internal.config_read" },
        { area: "Resources", capability: "verse.internal.resource_read" },
        { area: "Service bindings", capability: "verse.internal.binding_read" },
        { area: "Operational summary", capability: "verse.internal.support_read" },
      ],
      unlockedBy: "verse_owner_grant",
      // What THIS operator currently holds. Null is the common and correct case.
      yourGrant: delegateGrant,
      note: "No platform tier opens these. Only the Verse owner can, for one operator, for one purpose, for a bounded time.",
    },
  };
}

// ─── Internals ──────────────────────────────────────────────────────

function projectEnvelope(verse, { support = null } = {}) {
  return {
    verseId: String(verse.verse_id),
    slug: verse.slug,
    recipe: verse.template_key,
    // OWNER-GOVERNED values, shown because they are the platform's routing
    // facts. Admin reads them; nothing in Phase 4 writes them.
    visibility: verse.visibility,
    status: verse.status,
    isPredefined: verse.is_predefined,
    payloadVersion: verse.payload_version,
    createdAt: verse.created_at,
    // A REFERENCE, not a person. Enough to correlate a support request; not a
    // profile lookup.
    ownerUserId: verse.owner_user_id != null ? String(verse.owner_user_id) : null,
    ownerGoverned: verse.owner_user_id != null,
    support: support || { activeGrants: 0, grants: [] },
  };
}

/** Live grants for a page of Verses, derived rather than trusted from `status`. */
async function liveSupportByVerse(verseIds) {
  const out = new Map();
  if (!verseIds.length) return out;
  const { data, error } = await supabase
    .from("verse_support_grants")
    .select("id, verse_id, delegate_account_id, purpose, expires_at, effective_at, revoked_at, status")
    .in("verse_id", verseIds)
    .eq("status", "granted");
  if (error) {
    // A support-store read failure must not be rendered as "no support access".
    // §63: `unknown` is its own answer.
    for (const id of verseIds) out.set(String(id), { activeGrants: null, grants: [], readable: false, reason: error.message });
    return out;
  }
  const now = new Date();
  for (const id of verseIds) out.set(String(id), { activeGrants: 0, grants: [], readable: true });
  for (const row of data || []) {
    if (deriveGrantState(row, now) !== GRANT_STATE.ACTIVE) continue;
    const entry = out.get(String(row.verse_id));
    if (!entry) continue;
    entry.activeGrants += 1;
    entry.grants.push({
      grantId: String(row.id),
      delegateAccountId: String(row.delegate_account_id),
      purpose: row.purpose,
      expiresAt: row.expires_at,
    });
  }
  return out;
}
