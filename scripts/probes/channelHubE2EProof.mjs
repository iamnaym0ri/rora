#!/usr/bin/env node
/**
 * Phase 7 Channel Hub reference certification harness.
 *
 * Default mode is read-only. Controlled live writes are only allowed when both
 * `--apply` and `--certify-channel-hub` are present. Apply mode tags created
 * message content with `[phase7-channel-hub-cert]`, records created row ids,
 * and leaves an explicit quarantine/cleanup plan in the JSON output.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.LOG_LEVEL = process.env.LOG_LEVEL || "silent";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

const CHANNEL_HUB_RECIPE = "channel_hub";
const SELF_VERSE_TEMPLATE = "aesthetic_club";
const PHASE_TAG = "[phase7-channel-hub-cert]";
const DEFAULT_TARGET_VERSE_ID = 151;
const DEFAULT_SECOND_VERSE_ID = 152;

function writeOut(value = "") {
  process.stdout.write(`${value}\n`);
}

function writeErr(value = "") {
  process.stderr.write(`${value}\n`);
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const withoutExport = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eq = withoutExport.indexOf("=");
    if (eq <= 0) continue;
    const key = withoutExport.slice(0, eq).trim();
    let value = withoutExport.slice(eq + 1).trim();
    if (!key || process.env[key] != null) continue;
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value.replace(/\\n/g, "\n");
  }
  return true;
}

loadEnvFile(path.join(REPO_ROOT, "backend-logic", ".env"));
loadEnvFile(path.join(REPO_ROOT, ".env"));

function parseArgs(argv) {
  const args = {
    mode: "read-only",
    certifyChannelHub: false,
    dryRunApplyPlan: false,
    cleanupPlanOnly: false,
    skipCleanup: false,
    acceptInvite: false,
    targetExisting: false,
    json: false,
    verseId: null,
    secondVerseId: null,
    ownerUserId: null,
    memberUserId: null,
    contentMarker: null,
    warnings: [],
  };

  for (let i = 2; i < argv.length; i += 1) {
    const raw = argv[i];
    const next = argv[i + 1];
    const readValue = () => {
      if (raw.includes("=")) return raw.slice(raw.indexOf("=") + 1);
      if (next && !next.startsWith("--")) {
        i += 1;
        return next;
      }
      return null;
    };

    if (raw === "--read-only") args.mode = "read-only";
    else if (raw === "--apply") args.mode = "apply";
    else if (raw === "--certify-channel-hub") args.certifyChannelHub = true;
    else if (raw === "--dry-run-apply-plan") args.dryRunApplyPlan = true;
    else if (raw === "--cleanup-plan-only") args.cleanupPlanOnly = true;
    else if (raw === "--skip-cleanup") args.skipCleanup = true;
    else if (raw === "--accept-invite") args.acceptInvite = true;
    else if (raw === "--target-existing") args.targetExisting = true;
    else if (raw === "--json") args.json = true;
    else if (raw === "--verse-id" || raw.startsWith("--verse-id=")) args.verseId = toNumber(readValue());
    else if (raw === "--second-verse-id" || raw.startsWith("--second-verse-id=")) args.secondVerseId = toNumber(readValue());
    else if (raw === "--owner-user-id" || raw.startsWith("--owner-user-id=")) args.ownerUserId = toNumber(readValue());
    else if (raw === "--member-user-id" || raw.startsWith("--member-user-id=")) args.memberUserId = toNumber(readValue());
    else if (raw === "--content-marker" || raw.startsWith("--content-marker=")) args.contentMarker = String(readValue() || "").trim() || null;
    else args.warnings.push(`unknown flag ignored: ${raw}`);
  }

  return args;
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function detectEnvironment() {
  const explicit = String(process.env.RORA_ENV || process.env.APP_ENV || process.env.NODE_ENV || "")
    .trim()
    .toLowerCase();
  if (explicit.includes("prod")) return "production";
  if (explicit.includes("stag")) return "staging";
  if (explicit.includes("local") || explicit.includes("dev") || explicit === "test") return "local";

  try {
    const host = new URL(String(process.env.SUPABASE_URL || "")).host.toLowerCase();
    if (host.includes("localhost") || host.startsWith("127.")) return "local";
    if (host.endsWith(".supabase.co") || host === "supabase.co") return "production";
  } catch {
    return "unknown";
  }
  return "unknown";
}

function safeObject(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function isActiveStatus(value) {
  return String(value || "active").trim().toLowerCase() === "active";
}

function uniq(values) {
  return [...new Set((values || []).filter((v) => v != null))];
}

function compactError(error) {
  if (!error) return null;
  const fallback = (() => {
    try { return JSON.stringify(error); } catch { return String(error); }
  })();
  return {
    message: error.message || fallback,
    code: error.code || null,
    details: error.details || null,
    hint: error.hint || null,
  };
}

function statusIsIssue(status) {
  return ["FAIL", "PARTIAL", "BLOCKED", "NOT_AVAILABLE", "SKIPPED"].includes(status);
}

function addProof(out, key, result, evidence, extra = {}) {
  const proof = {
    result,
    evidence,
    blockerOrFailure: extra.blockerOrFailure || extra.failure || "None",
    deferredPhase: extra.deferredPhase || "None",
    ...extra,
  };
  delete proof.failure;
  out.contracts[key] = proof;
  out.proofCases[key] = proof;
  if (result === "FAIL") out.failures.push({ proofCase: key, ...proof });
  else if (statusIsIssue(result)) out.deferred.push({ proofCase: key, ...proof });
  return proof;
}

async function selectAll(supabase, table, columns = "*", configure = (q) => q) {
  const rows = [];
  let from = 0;
  const pageSize = 1000;
  while (true) {
    let query = supabase.from(table).select(columns);
    query = configure(query);
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

async function trySelectAll(supabase, table, columns = "*", configure = (q) => q) {
  try {
    const rows = await selectAll(supabase, table, columns, configure);
    return { available: true, rows, error: null };
  } catch (error) {
    return { available: false, rows: [], error: compactError(error) };
  }
}

async function countRows(supabase, table, configure = (q) => q) {
  try {
    let query = supabase.from(table).select("*", { count: "exact", head: true });
    query = configure(query);
    const { count, error } = await query;
    if (error) throw error;
    return { available: true, count: Number(count || 0), error: null };
  } catch (error) {
    return { available: false, count: 0, error: compactError(error) };
  }
}

async function selectByIds(supabase, table, columns, ids, idColumn = "id") {
  const cleanIds = uniq((ids || []).map((id) => toNumber(id)).filter((id) => id != null));
  const out = [];
  for (let i = 0; i < cleanIds.length; i += 500) {
    const chunk = cleanIds.slice(i, i + 500);
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .in(idColumn, chunk);
    if (error) throw error;
    out.push(...(data || []));
  }
  return out;
}

async function maybeSingle(supabase, table, columns, configure = (q) => q) {
  let query = supabase.from(table).select(columns);
  query = configure(query);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data || null;
}

function compactVerse(verse) {
  const builder = safeObject(verse?.builder_config);
  const manifest = safeObject(safeObject(verse?.compiled_payload).manifest);
  const runtime = safeObject(manifest.runtime);
  const recipe = safeObject(manifest.recipe);
  return {
    verseId: toNumber(verse?.verse_id),
    slug: verse?.slug || null,
    templateKey: verse?.template_key || null,
    ownerUserId: toNumber(verse?.owner_user_id),
    status: verse?.status || null,
    isPredefined: verse?.is_predefined === true,
    builderRecipe: builder.recipe || null,
    manifestRecipe: recipe.key || null,
    archetype: builder.archetype || runtime.archetype || null,
    defaultSurface: runtime.defaultSurface || null,
  };
}

function compactInstance(row) {
  return {
    id: row?.id == null ? null : String(row.id),
    verseId: toNumber(row?.verse_id),
    archetypeKey: row?.archetype_key || null,
    recipeKey: row?.recipe_key || null,
    variantKey: row?.variant_key || null,
    modeKey: row?.mode_key || null,
    starterKey: row?.starter_key || null,
    status: row?.status || null,
    createdAt: row?.created_at || null,
  };
}

function compactMembership(row) {
  return row ? {
    id: toNumber(row.id),
    verse_id: toNumber(row.verse_id),
    user_id: toNumber(row.user_id),
    role: row.role || null,
    subaccount_id: toNumber(row.subaccount_id),
    status: row.status || null,
    joined_at: row.joined_at || null,
  } : null;
}

function compactSubaccount(row) {
  return row ? {
    id: toNumber(row.id),
    verse_id: toNumber(row.verse_id),
    user_id: toNumber(row.user_id),
    versetype: row.versetype || null,
    active: row.deactivated_at == null && row.purged_at == null,
  } : null;
}

function compactChannel(row) {
  return row ? {
    id: toNumber(row.id),
    room_id: toNumber(row.room_id),
    verse_id: toNumber(row.verse_id),
    slug: row.slug || null,
    name: row.name || null,
    write_policy: row.write_policy || null,
    read_policy: row.read_policy || null,
    posting_mode: row.posting_mode || null,
    recipe_instance_id: row.recipe_instance_id || null,
  } : null;
}

function compactMessage(row) {
  return row ? {
    id: row.id == null ? null : String(row.id),
    room_id: toNumber(row.room_id),
    channel_id: toNumber(row.channel_id),
    recipe_instance_id: row.recipe_instance_id || null,
    sender_subaccount_id: toNumber(row.sender_subaccount_id),
    contentPreview: row.content ? String(row.content).slice(0, 120) : null,
    created_at: row.created_at || null,
  } : null;
}

function mismatchType(membership, subaccount) {
  if (!membership?.subaccount_id) return "missing_subaccount_id";
  if (!subaccount) return "subaccount_not_found";
  if (toNumber(subaccount.verse_id) !== toNumber(membership.verse_id)) return "subaccount_points_to_other_verse";
  if (toNumber(subaccount.user_id) !== toNumber(membership.user_id)) return "subaccount_points_to_other_user";
  if (subaccount.deactivated_at != null || subaccount.purged_at != null) return "inactive_subaccount_for_active_membership";
  return null;
}

async function buildIdentityInvariant(supabase) {
  const activeMemberships = await selectAll(
    supabase,
    "verse_memberships",
    "*",
    (q) => q.eq("status", "active").order("id", { ascending: true })
  );
  const subaccountIds = activeMemberships.map((row) => row.subaccount_id).filter((id) => id != null);
  const subaccounts = await selectByIds(supabase, "verse_sub_accounts", "*", subaccountIds);
  const subById = new Map(subaccounts.map((row) => [toNumber(row.id), row]));
  const mismatches = [];

  for (const membership of activeMemberships) {
    const sub = subById.get(toNumber(membership.subaccount_id)) || null;
    const type = mismatchType(membership, sub);
    if (type) {
      mismatches.push({
        type,
        membership: compactMembership(membership),
        subaccount: compactSubaccount(sub),
      });
    }
  }

  const mismatchCounts = {};
  for (const row of mismatches) mismatchCounts[row.type] = (mismatchCounts[row.type] || 0) + 1;
  return {
    ok: mismatches.length === 0,
    checkedActiveMemberships: activeMemberships.length,
    mismatchCount: mismatches.length,
    mismatchCounts: Object.fromEntries(Object.entries(mismatchCounts).sort(([a], [b]) => a.localeCompare(b))),
    mismatches,
  };
}

async function fetchRecentMessagesForRooms(supabase, roomIds, limit = 100) {
  if (!roomIds.length) return [];
  const { data, error } = await supabase
    .from("verse_chat_messages")
    .select("id, room_id, channel_id, recipe_instance_id, sender_subaccount_id, content, created_at")
    .in("room_id", roomIds)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

function createServiceUser(userId) {
  return {
    id: Number(userId),
    username: `phase7-user-${userId}`,
    display_name: `Phase 7 User ${userId}`,
    pfp: null,
  };
}

// Phase 7B: when a controlled member user id is supplied, load the real `rora`
// row so the created subaccount carries the genuine test identity (username,
// name) instead of a synthetic `phase7-user-<id>` placeholder. Falls back to the
// synthetic service user if the lookup fails so the proof can still run.
async function loadRealServiceUser(supabase, userId) {
  const numericId = Number(userId);
  if (!Number.isFinite(numericId) || numericId <= 0) return createServiceUser(userId);
  try {
    const { data, error } = await supabase
      .from("rora")
      .select("id, username, name")
      .eq("id", numericId)
      .maybeSingle();
    if (error || !data) return createServiceUser(numericId);
    return {
      id: Number(data.id),
      username: data.username || `phase7-user-${numericId}`,
      name: data.name || data.username || `phase7-user-${numericId}`,
      display_name: data.name || data.username || `phase7-user-${numericId}`,
      pfp: null,
      banner: null,
      bio: null,
    };
  } catch {
    return createServiceUser(numericId);
  }
}

function createMockRes() {
  const state = { statusCode: 200, body: null, headers: {}, locals: {} };
  const res = {
    locals: state.locals,
    status(code) { state.statusCode = Number(code); return res; },
    json(payload) { state.body = payload; return res; },
    send(payload) { state.body = payload; return res; },
    setHeader(key, value) { state.headers[String(key).toLowerCase()] = value; return res; },
    getHeader(key) { return state.headers[String(key).toLowerCase()]; },
  };
  return { res, state };
}

async function invokeHandler(handler, req) {
  const { res, state } = createMockRes();
  const safeReq = {
    headers: {},
    files: [],
    body: {},
    params: {},
    query: {},
    ...req,
  };
  await handler(safeReq, res);
  return state;
}

function buildApplyPlan({ enabled, dryRun, targetVerseId, ownerUserId, memberUserId, defaultChannel, contentMarker }) {
  return {
    enabled,
    dryRun,
    requiredFlags: ["--apply", "--certify-channel-hub"],
    tag: PHASE_TAG,
    target: {
      verseId: targetVerseId,
      ownerUserId,
      channelId: toNumber(defaultChannel?.id),
      roomId: toNumber(defaultChannel?.room_id),
      channelSlug: defaultChannel?.slug || null,
    },
    plannedWrites: [
      {
        table: "verse_chat_messages",
        path: "verseService.sendChatMessage -> verseModel.sendRoomMessageByRoomId",
        tagField: "content",
        marker: contentMarker,
      },
      {
        table: "verse_invites",
        path: "verseService.createVerseInvite",
        quarantine: "max_uses=1; expires_in_days=1; token not printed in full",
      },
      {
        table: "verse_chat_channel_reads",
        path: "verseService.markVerseChannelReadHandler",
        scope: "owner user/channel composite key",
      },
    ],
    conditionalWrites: [
      {
        table: "verse_memberships / verse_sub_accounts",
        path: "verseService.acceptVerseInvite",
        enabled: Boolean(memberUserId),
        reason: memberUserId
          ? "memberUserId supplied; accept still requires --accept-invite"
          : "not executed without an explicit controlled member user",
      },
    ],
    cleanupPolicy: "No deletes. Created message stays tagged. Created invite expires after 1 day with max_uses=1. Read marker previous value is recorded if updated.",
  };
}

function buildCleanupPlan(out) {
  return {
    destructiveCleanupPerformed: false,
    skipCleanup: out.args?.skipCleanup === true,
    policy: "quarantine/report only",
    notes: [
      "No real data was deleted.",
      "Created chat messages are tagged in content with [phase7-channel-hub-cert].",
      "Created invites are recorded by row id and configured with max_uses=1 and a one-day expiry.",
      "Read-marker upserts are captured by composite key; prior row state is recorded when present.",
    ],
    createdRows: out.createdRows,
    updatedRows: out.updatedRows,
  };
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.mode === "apply" && !args.certifyChannelHub) {
    throw new Error("Refusing apply mode without --certify-channel-hub");
  }

  const checkedAt = new Date().toISOString();
  const environment = detectEnvironment();
  const contentMarker = args.contentMarker || `${PHASE_TAG} ${checkedAt}`;
  const dryRun = args.dryRunApplyPlan || args.cleanupPlanOnly;

  const out = {
    checkedAt,
    environment,
    mode: args.mode,
    dataSafetyMode: args.mode === "apply" ? "controlled apply" : "read-only",
    args: {
      certifyChannelHub: args.certifyChannelHub,
      dryRunApplyPlan: args.dryRunApplyPlan,
      cleanupPlanOnly: args.cleanupPlanOnly,
      skipCleanup: args.skipCleanup,
      acceptInvite: args.acceptInvite,
      targetExisting: args.targetExisting,
      verseId: args.verseId,
      secondVerseId: args.secondVerseId,
      ownerUserId: args.ownerUserId,
      memberUserId: args.memberUserId,
    },
    target: null,
    secondTarget: null,
    applyPlan: null,
    createdRows: [],
    updatedRows: [],
    cleanupPlan: null,
    identityInvariant: null,
    contracts: {},
    proofCases: {},
    canonicalRef: null,
    inviteJoinProof: null,
    // Phase 7B — invite accept / join closure proof blocks. Populated only in
    // apply mode when --accept-invite and --member-user-id are supplied.
    controlledMember: null,
    inviteAcceptProof: null,
    joinProof: null,
    membershipProof: null,
    subaccountProof: null,
    memberCanonicalRef: null,
    joinedListProof: null,
    eventInboxProof: null,
    lookIntoCapabilityProof: null,
    analyticsSupportProof: null,
    priorContracts: null,
    messageSendProof: null,
    messageStampingProof: null,
    messageReadProof: null,
    twoInstanceTrafficSeparation: null,
    analyticsProof: null,
    ownerOverviewProof: null,
    moderationTargetProof: null,
    readMarkerProof: null,
    frontendSmokeProof: null,
    routeSafetyProof: null,
    failures: [],
    deferred: [],
    warnings: [...args.warnings],
  };

  const [
    { supabase },
    refModule,
    analyticsModule,
    moderationModule,
    controlModule,
    verseService,
    verseModel,
    verseHubModule,
    selfVerseIdentityModule,
    lookIntoCtxModule,
  ] = await Promise.all([
    import("../../backend-logic/shared/db.js"),
    import("../../backend-logic/verseArch/shared/verseInstanceRef.js"),
    import("../../backend-logic/verseArch/services/verseAnalyticsService.js"),
    import("../../backend-logic/verseArch/services/verseModerationService.js"),
    import("../../backend-logic/verseArch/controlPlane/controlOverviewService.js"),
    import("../../backend-logic/verseArch/verseService.js"),
    import("../../backend-logic/verseArch/verseModel.js"),
    import("../../backend-logic/roraArch/services/verseHubService.js"),
    import("../../backend-logic/verseArch/selfVerse/selfVerseIdentity.js"),
    import("../../backend-logic/roraArch/services/lookIntoInstanceContext.js"),
  ]);

  const {
    buildVerseInstanceRefFromVerseRow,
    buildVerseInstanceRefFromMembership,
    buildVerseRouteTarget,
    assertSelfVerseHasInstanceIdentity,
    isSelfVerseRef,
  } = refModule;
  const { getVerseAnalyticsSummary, getChannelAnalyticsSummary } = analyticsModule;
  const { getModerationSummary, ensureTargetBelongsToVerse } = moderationModule;
  const { buildOwnerControlOverview } = controlModule;
  const { getJoinedVerses } = verseHubModule;
  const { verifyMemberInVerse } = selfVerseIdentityModule;
  const { resolveSelfVerseSubaccountSelection, selfVerseCapabilityScopeKey } = lookIntoCtxModule;
  const {
    sendChatMessage,
    getChatMessages,
    createVerseInvite,
    resolveVerseInvite,
    acceptVerseInvite,
    markVerseChannelReadHandler,
  } = verseService;

  out.identityInvariant = await buildIdentityInvariant(supabase);
  addProof(
    out,
    "Identity invariant recheck",
    out.identityInvariant.ok ? "PASS" : "FAIL",
    `checkedActiveMemberships=${out.identityInvariant.checkedActiveMemberships}; mismatchCount=${out.identityInvariant.mismatchCount}`,
    out.identityInvariant.ok ? {} : { blockerOrFailure: JSON.stringify(out.identityInvariant.mismatchCounts), deferredPhase: "Phase 0B regression" },
  );

  const recipeInstances = await selectAll(
    supabase,
    "verse_recipe_instances",
    "*",
    (q) => q.eq("recipe_key", CHANNEL_HUB_RECIPE).eq("status", "active").order("verse_id", { ascending: true })
  );
  const verseIds = recipeInstances.map((row) => toNumber(row.verse_id)).filter((id) => id != null);
  const verses = await selectByIds(supabase, "verses", "*", verseIds, "verse_id");
  const verseById = new Map(verses.map((row) => [toNumber(row.verse_id), row]));
  const instanceByVerseId = new Map(recipeInstances.map((row) => [toNumber(row.verse_id), row]));

  const targetVerseId =
    args.verseId
    || (verseIds.includes(DEFAULT_TARGET_VERSE_ID) ? DEFAULT_TARGET_VERSE_ID : verseIds[0]);
  const secondVerseId =
    args.secondVerseId
    || (verseIds.includes(DEFAULT_SECOND_VERSE_ID) && DEFAULT_SECOND_VERSE_ID !== targetVerseId
      ? DEFAULT_SECOND_VERSE_ID
      : verseIds.find((id) => id !== targetVerseId));

  const targetVerse = verseById.get(targetVerseId) || null;
  const targetInstance = instanceByVerseId.get(targetVerseId) || null;
  const secondVerse = verseById.get(secondVerseId) || null;
  const secondInstance = instanceByVerseId.get(secondVerseId) || null;
  if (!targetVerse || !targetInstance) throw new Error(`Channel Hub target ${targetVerseId || "(none)"} could not be resolved`);

  const targetRef = buildVerseInstanceRefFromVerseRow(targetVerse, { recipeInstance: targetInstance });
  const targetRoute = buildVerseRouteTarget(targetRef);
  const targetIdentity = assertSelfVerseHasInstanceIdentity(targetRef);
  const ownerUserId = args.ownerUserId || toNumber(targetVerse.owner_user_id);

  const ownerMembership = await maybeSingle(
    supabase,
    "verse_memberships",
    "*",
    (q) => q.eq("verse_id", targetVerseId).eq("user_id", ownerUserId).eq("status", "active")
  );
  const ownerSubaccount = ownerMembership?.subaccount_id != null
    ? await maybeSingle(supabase, "verse_sub_accounts", "*", (q) => q.eq("id", ownerMembership.subaccount_id))
    : null;
  const ownerRef = ownerMembership && ownerSubaccount
    ? buildVerseInstanceRefFromMembership({
        membership: ownerMembership,
        subaccount: ownerSubaccount,
        verse: targetVerse,
        recipeInstance: targetInstance,
      })
    : null;

  const targetRooms = await selectAll(
    supabase,
    "verse_chat_rooms",
    "*",
    (q) => q.eq("verse_id", targetVerseId).order("id", { ascending: true })
  );
  const targetChannels = await selectAll(
    supabase,
    "verse_chat_channels",
    "*",
    (q) => q.eq("verse_id", targetVerseId).order("room_id", { ascending: true }).order("sort_index", { ascending: true })
  );
  const activeTargetRooms = targetRooms.filter((row) => isActiveStatus(row.status));
  const activeTargetChannels = targetChannels.filter((row) => isActiveStatus(row.status));
  const targetRoomIds = activeTargetRooms.map((row) => toNumber(row.id)).filter((id) => id != null);
  const targetChannelIds = activeTargetChannels.map((row) => toNumber(row.id)).filter((id) => id != null);
  const defaultChannel = activeTargetChannels.find((row) => row.write_policy !== "owner" && row.posting_mode !== "announcements")
    || activeTargetChannels[0]
    || null;

  out.applyPlan = buildApplyPlan({
    enabled: args.mode === "apply" && args.certifyChannelHub,
    dryRun,
    targetVerseId,
    ownerUserId,
    memberUserId: args.memberUserId,
    defaultChannel,
    contentMarker,
  });

  const targetMessageCountBefore = targetRoomIds.length
    ? await countRows(supabase, "verse_chat_messages", (q) => q.in("room_id", targetRoomIds))
    : { available: true, count: 0, error: null };
  const targetChannelScopedCountBefore = targetChannelIds.length
    ? await countRows(supabase, "verse_chat_messages", (q) => q.in("channel_id", targetChannelIds))
    : { available: true, count: 0, error: null };
  const targetRecipeStampedCountBefore = targetInstance?.id
    ? await countRows(supabase, "verse_chat_messages", (q) => q.eq("recipe_instance_id", targetInstance.id))
    : { available: true, count: 0, error: null };

  out.target = {
    verse: compactVerse(targetVerse),
    recipeInstance: compactInstance(targetInstance),
    canonicalRef: targetRef,
    route: targetRoute,
    identityAssertion: targetIdentity,
    owner: {
      userId: ownerUserId,
      membership: compactMembership(ownerMembership),
      subaccount: compactSubaccount(ownerSubaccount),
      canonicalRef: ownerRef,
    },
    resources: {
      rooms: {
        total: targetRooms.length,
        active: activeTargetRooms.length,
        recipeStamped: targetRooms.filter((row) => row.recipe_instance_id === targetInstance.id).length,
      },
      channels: {
        total: targetChannels.length,
        active: activeTargetChannels.length,
        recipeStamped: targetChannels.filter((row) => row.recipe_instance_id === targetInstance.id).length,
        defaultChannel: compactChannel(defaultChannel),
      },
      messagesBefore: {
        targetMessageCount: targetMessageCountBefore,
        targetChannelScopedCount: targetChannelScopedCountBefore,
        targetRecipeStampedCount: targetRecipeStampedCountBefore,
      },
    },
  };

  const canonicalOk =
    isSelfVerseRef(targetRef)
    && targetRef.verseId === targetVerseId
    && targetRef.slug
    && targetRef.templateKey === SELF_VERSE_TEMPLATE
    && targetRef.recipeKey === CHANNEL_HUB_RECIPE
    && !!targetRef.recipeInstanceId
    && targetRef.isPredefined === false
    && targetRoute.safe === true
    && targetRoute.pathname !== "/verse/aesthetic_club"
    && ownerRef?.viewer?.subaccountId != null
    && !((ownerRef?.warnings || []).some((w) => String(w.code || "").startsWith("MEMBERSHIP_SUBACCOUNT_")));

  out.canonicalRef = addProof(
    out,
    "Canonical identity and owner ref",
    canonicalOk ? "PASS" : "FAIL",
    `target=${targetVerseId}/${targetRef.slug}; recipeInstance=${targetRef.recipeInstanceId}; route=${targetRoute.pathname}; ownerMembership=${ownerMembership?.id || "missing"}; ownerSubaccount=${ownerSubaccount?.id || "missing"}`,
    canonicalOk ? { targetRef, ownerRef, route: targetRoute } : { blockerOrFailure: "Canonical target or owner viewer ref did not resolve cleanly", targetRef, ownerRef, route: targetRoute },
  );

  const roomChannelOk =
    !!targetInstance?.id
    && activeTargetRooms.length > 0
    && activeTargetChannels.length > 0
    && activeTargetChannels.every((row) => toNumber(row.verse_id) === targetVerseId)
    && activeTargetChannels.every((row) => targetRoomIds.includes(toNumber(row.room_id)))
    && activeTargetChannels.every((row) => row.recipe_instance_id === targetInstance.id);
  addProof(
    out,
    "Room/channel structural contract",
    roomChannelOk ? "PASS" : "FAIL",
    `rooms=${activeTargetRooms.length}; channels=${activeTargetChannels.length}; channelRecipeStamps=${out.target.resources.channels.recipeStamped}; defaultChannel=${defaultChannel?.id || "none"}`,
    roomChannelOk ? {} : { blockerOrFailure: "Missing or incorrectly scoped rooms/channels" },
  );

  let secondRoomIds = [];
  let secondChannelIds = [];
  let secondMessageCountBefore = { available: false, count: 0, error: null };
  if (secondVerse && secondInstance) {
    const secondRef = buildVerseInstanceRefFromVerseRow(secondVerse, { recipeInstance: secondInstance });
    const secondRoute = buildVerseRouteTarget(secondRef);
    const secondRooms = await selectAll(
      supabase,
      "verse_chat_rooms",
      "*",
      (q) => q.eq("verse_id", secondVerseId).order("id", { ascending: true })
    );
    const secondChannels = await selectAll(
      supabase,
      "verse_chat_channels",
      "*",
      (q) => q.eq("verse_id", secondVerseId).order("room_id", { ascending: true }).order("sort_index", { ascending: true })
    );
    secondRoomIds = secondRooms.filter((row) => isActiveStatus(row.status)).map((row) => toNumber(row.id)).filter((id) => id != null);
    secondChannelIds = secondChannels.filter((row) => isActiveStatus(row.status)).map((row) => toNumber(row.id)).filter((id) => id != null);
    secondMessageCountBefore = secondRoomIds.length
      ? await countRows(supabase, "verse_chat_messages", (q) => q.in("room_id", secondRoomIds))
      : { available: true, count: 0, error: null };
    const overlapRooms = targetRoomIds.filter((id) => secondRoomIds.includes(id));
    const overlapChannels = targetChannelIds.filter((id) => secondChannelIds.includes(id));
    const structuralSeparationOk =
      targetVerseId !== secondVerseId
      && targetRef.slug !== secondRef.slug
      && targetRef.recipeInstanceId !== secondRef.recipeInstanceId
      && targetRoute.pathname !== secondRoute.pathname
      && overlapRooms.length === 0
      && overlapChannels.length === 0;

    out.secondTarget = {
      verse: compactVerse(secondVerse),
      recipeInstance: compactInstance(secondInstance),
      canonicalRef: secondRef,
      route: secondRoute,
      resources: {
        rooms: { active: secondRoomIds.length, overlapWithTarget: overlapRooms },
        channels: { active: secondChannelIds.length, overlapWithTarget: overlapChannels },
        messagesBefore: { secondMessageCount: secondMessageCountBefore },
      },
    };
    out.twoInstanceTrafficSeparation = addProof(
      out,
      "Two-instance structural separation",
      structuralSeparationOk ? "PASS" : "FAIL",
      `target=${targetVerseId}/${targetRef.slug}/${targetRef.recipeInstanceId}; second=${secondVerseId}/${secondRef.slug}/${secondRef.recipeInstanceId}; roomOverlap=${overlapRooms.length}; channelOverlap=${overlapChannels.length}; messagesBefore=${targetMessageCountBefore.count}/${secondMessageCountBefore.count}`,
      structuralSeparationOk ? {} : { blockerOrFailure: "Instance ids/routes/resources overlap or second target failed to resolve" },
    );
  } else {
    out.twoInstanceTrafficSeparation = addProof(
      out,
      "Two-instance structural separation",
      "BLOCKED",
      "Only one active Channel Hub instance could be resolved",
      { blockerOrFailure: "Second active Channel Hub instance missing", deferredPhase: "Phase 7" },
    );
  }

  const routeSafetyOk = [targetRoute?.pathname, out.secondTarget?.route?.pathname]
    .filter(Boolean)
    .every((pathname) => !String(pathname).includes("/verse/aesthetic_club"));
  out.routeSafetyProof = addProof(
    out,
    "Route safety",
    routeSafetyOk ? "PASS" : "FAIL",
    `targetRoute=${targetRoute?.pathname}; secondRoute=${out.secondTarget?.route?.pathname || "(none)"}; targetRouteSafe=${targetRoute?.safe === true}`,
    routeSafetyOk ? { targetRoute, secondRoute: out.secondTarget?.route || null } : { blockerOrFailure: "A route collapsed to the base template key" },
  );

  const inviteRowsBefore = await trySelectAll(
    supabase,
    "verse_invites",
    "*",
    (q) => q.eq("verse_id", targetVerseId).order("created_at", { ascending: false }).limit(20)
  );

  const supportTables = {
    reads: await countRows(supabase, "verse_chat_channel_reads", (q) => q.eq("verse_id", targetVerseId)),
    setup: await countRows(supabase, "verse_setup_tasks", (q) => q.eq("verse_id", targetVerseId)),
    pins: await countRows(supabase, "verse_channel_pins", (q) => q.eq("verse_id", targetVerseId)),
    accessRequests: await countRows(supabase, "verse_channel_access_requests", (q) => q.eq("verse_id", targetVerseId)),
    verseAudit: await countRows(supabase, "verse_audit_events", (q) => q.eq("verse_id", targetVerseId)),
    ownerAudit: await countRows(supabase, "verse_owner_audit_events", (q) => q.eq("verse_id", targetVerseId)),
    moderationReports: await countRows(supabase, "verse_moderation_reports", (q) => q.eq("verse_id", targetVerseId)),
    moderationActions: await countRows(supabase, "verse_moderation_actions", (q) => q.eq("verse_id", targetVerseId)),
  };
  out.target.supportTables = supportTables;
  out.target.invitesBefore = {
    available: inviteRowsBefore.available,
    count: inviteRowsBefore.rows.length,
    activeCount: inviteRowsBefore.rows.filter((row) => !row.revoked_at && (!row.expires_at || new Date(row.expires_at) > new Date())).length,
    directedCount: inviteRowsBefore.rows.filter((row) => row.recipient_user_id != null || row.recipientUserId != null).length,
    sample: inviteRowsBefore.rows.slice(0, 5).map((row) => ({
      id: row.id,
      verse_id: toNumber(row.verse_id),
      tokenPresent: !!row.token,
      recipient_user_id: toNumber(row.recipient_user_id),
      expires_at: row.expires_at || null,
      revoked_at: row.revoked_at || null,
      use_count: toNumber(row.use_count),
      max_uses: toNumber(row.max_uses),
    })),
    error: inviteRowsBefore.error,
  };

  const legacyMessageVerseIdProbe = await trySelectAll(
    supabase,
    "verse_chat_messages",
    "id, verse_id",
    (q) => q.limit(1)
  );
  out.target.storageShape = {
    verseChatMessagesHasVerseId: legacyMessageVerseIdProbe.available,
    expectedNoVerseIdColumn: true,
    legacyProbeError: legacyMessageVerseIdProbe.error,
  };

  let sentMessageRow = null;
  let fetchedMessages = [];
  let createdInviteRow = null;
  let invitePreview = null;
  let inviteAccept = null;
  let readMarkerRow = null;
  let previousReadMarker = null;

  if (args.mode === "apply" && dryRun) {
    out.warnings.push("Apply mode was requested with dry-run/cleanup-plan-only; no live writes were executed.");
  }

  if (args.mode === "apply" && args.certifyChannelHub && !dryRun) {
    if (!ownerMembership || !ownerSubaccount) {
      throw new Error("Cannot apply Channel Hub certification without clean owner membership/subaccount");
    }
    if (!defaultChannel?.id || !defaultChannel?.room_id) {
      throw new Error("Cannot apply Channel Hub certification without a default channel");
    }

    const ownerUser = createServiceUser(ownerUserId);

    const inviteRes = await invokeHandler(createVerseInvite, {
      user: ownerUser,
      params: { id: String(targetVerseId) },
      body: { expires_in_days: 1, max_uses: 1 },
      headers: { "x-request-id": `phase7-invite-${Date.now()}` },
    });
    if (inviteRes.statusCode === 201 && inviteRes.body?.token) {
      createdInviteRow = await maybeSingle(
        supabase,
        "verse_invites",
        "*",
        (q) => q.eq("token", inviteRes.body.token)
      );
      if (createdInviteRow?.id != null) {
        out.createdRows.push({
          table: "verse_invites",
          id: createdInviteRow.id,
          verse_id: toNumber(createdInviteRow.verse_id),
          tokenPresent: true,
          tokenLast8: String(createdInviteRow.token || "").slice(-8),
          expires_at: createdInviteRow.expires_at || null,
          max_uses: toNumber(createdInviteRow.max_uses),
        });
      }
      const resolveRes = await invokeHandler(resolveVerseInvite, {
        params: { token: inviteRes.body.token },
        headers: { "x-request-id": `phase7-resolve-invite-${Date.now()}` },
      });
      invitePreview = {
        statusCode: resolveRes.statusCode,
        verse: resolveRes.body?.verse ? {
          verse_id: toNumber(resolveRes.body.verse.verse_id),
          slug: resolveRes.body.verse.slug || null,
          template_key: resolveRes.body.verse.template_key || null,
          member_count: toNumber(resolveRes.body.verse.member_count),
        } : null,
        invite: resolveRes.body?.invite || null,
      };

      if (args.acceptInvite && args.memberUserId && args.memberUserId !== ownerUserId) {
        const memberUser = await loadRealServiceUser(supabase, args.memberUserId);
        out.controlledMember = {
          userId: toNumber(args.memberUserId),
          username: memberUser?.username || null,
          name: memberUser?.name || null,
          isOwner: false,
        };
        const existingMember = await maybeSingle(
          supabase,
          "verse_memberships",
          "*",
          (q) => q.eq("verse_id", targetVerseId).eq("user_id", args.memberUserId).eq("status", "active")
        );
        const existingSubBefore = await maybeSingle(
          supabase,
          "verse_sub_accounts",
          "*",
          (q) => q.eq("user_id", args.memberUserId).eq("verse_id", targetVerseId)
        );
        const freshJoin = !existingMember;
        out.controlledMember.fixtureStatus = freshJoin ? "fresh" : "existing-member";
        // Accept is idempotent: for an existing member acceptVerseInvite returns
        // the existing membership/subaccount without incrementing the invite. We
        // run it (and the connected-regression proofs) for both fresh and
        // existing fixtures so the closure can be re-verified on re-run.
        {
          const acceptRes = await invokeHandler(acceptVerseInvite, {
            user: memberUser,
            params: { token: inviteRes.body.token },
            headers: { "x-request-id": `phase7b-accept-invite-${Date.now()}` },
          });
          const acceptOk = acceptRes.statusCode >= 200 && acceptRes.statusCode < 300;
          inviteAccept = {
            result: acceptOk ? "PASS" : "FAIL",
            fixtureStatus: freshJoin ? "fresh" : "existing-member",
            statusCode: acceptRes.statusCode,
            verse: acceptRes.body?.verse ? {
              verse_id: toNumber(acceptRes.body.verse.verse_id),
              slug: acceptRes.body.verse.slug || null,
              template_key: acceptRes.body.verse.template_key || null,
              defaultSurface: acceptRes.body.verse.defaultSurface || null,
            } : null,
            membership: acceptRes.body?.membership || null,
            subAcc: compactSubaccount(acceptRes.body?.subAcc),
          };

          // Phase 7B — capture the rows the accept path created and prove the
          // new member's instance-native identity (verse_id = 151).
          const newMembership = await maybeSingle(
            supabase,
            "verse_memberships",
            "*",
            (q) => q.eq("verse_id", targetVerseId).eq("user_id", args.memberUserId)
          );
          const newSubaccount = await maybeSingle(
            supabase,
            "verse_sub_accounts",
            "*",
            (q) => q.eq("user_id", args.memberUserId).eq("verse_id", targetVerseId)
          );
          if (newMembership?.id != null && !existingMember) {
            out.createdRows.push({
              table: "verse_memberships",
              id: toNumber(newMembership.id),
              verse_id: toNumber(newMembership.verse_id),
              user_id: toNumber(newMembership.user_id),
              role: newMembership.role || null,
              status: newMembership.status || null,
              subaccount_id: toNumber(newMembership.subaccount_id),
              marker: args.contentMarker || PHASE_TAG,
            });
          }
          if (newSubaccount?.id != null && !existingSubBefore) {
            out.createdRows.push({
              table: "verse_sub_accounts",
              id: toNumber(newSubaccount.id),
              verse_id: toNumber(newSubaccount.verse_id),
              user_id: toNumber(newSubaccount.user_id),
              versetype: newSubaccount.versetype || null,
              marker: args.contentMarker || PHASE_TAG,
            });
          }

          const memberRef = newMembership && newSubaccount
            ? buildVerseInstanceRefFromMembership({
                membership: newMembership,
                subaccount: newSubaccount,
                verse: targetVerse,
                recipeInstance: targetInstance,
              })
            : null;
          const memberRoute = memberRef ? buildVerseRouteTarget(memberRef) : null;

          // Re-resolve the single-use invite. On a fresh join it was consumed
          // and must now be exhausted (410). For an existing member the accept
          // path returns early without incrementing, so the invite stays valid.
          const reResolveRes = await invokeHandler(resolveVerseInvite, {
            params: { token: inviteRes.body.token },
            headers: { "x-request-id": `phase7b-reresolve-invite-${Date.now()}` },
          });
          const inviteAfter = await maybeSingle(
            supabase,
            "verse_invites",
            "*",
            (q) => q.eq("id", createdInviteRow.id)
          );
          const exhausted = toNumber(inviteAfter?.use_count) >= toNumber(inviteAfter?.max_uses);
          const reResolveRejected = reResolveRes.statusCode === 410;
          // Invite accounting is correct when: fresh join consumed exactly one
          // use and the invite is now exhausted/rejected; OR existing-member
          // accept consumed nothing (idempotent).
          const useAccountingOk = freshJoin
            ? (exhausted && reResolveRejected)
            : (toNumber(inviteAfter?.use_count) === 0);
          const inviteAcceptOk = acceptOk && useAccountingOk;

          // inviteAcceptProof
          out.inviteAcceptProof = addProof(
            out,
            "Invite accept (controlled non-owner member)",
            inviteAcceptOk ? "PASS" : "FAIL",
            `member=${args.memberUserId}; fixture=${freshJoin ? "fresh" : "existing"}; status=${acceptRes.statusCode}; verse=${acceptRes.body?.verse?.verse_id || "none"}/${acceptRes.body?.verse?.slug || "none"}; useCountAfter=${toNumber(inviteAfter?.use_count)}/${toNumber(inviteAfter?.max_uses)}; reResolveStatus=${reResolveRes.statusCode}; reResolveCode=${reResolveRes.body?.code || "none"}`,
            {
              fixtureStatus: freshJoin ? "fresh" : "existing-member",
              acceptStatus: acceptRes.statusCode,
              acceptVerse: inviteAccept.verse,
              inviteUseAccounting: {
                use_count: toNumber(inviteAfter?.use_count),
                max_uses: toNumber(inviteAfter?.max_uses),
                exhausted,
                reResolveStatus: reResolveRes.statusCode,
                reResolveCode: reResolveRes.body?.code || null,
                reResolveRejected,
                expectation: freshJoin ? "consumed-and-exhausted" : "idempotent-not-consumed",
              },
              blockerOrFailure: inviteAcceptOk ? "None" : (acceptOk ? "Invite use accounting unexpected" : `Accept returned ${acceptRes.statusCode}`),
              deferredPhase: "None",
            },
          );

          // joinProof — membership + subaccount + linkage, instance-native.
          const linkageOk = !!(newMembership && newSubaccount
            && toNumber(newMembership.verse_id) === targetVerseId
            && toNumber(newSubaccount.verse_id) === targetVerseId
            && toNumber(newMembership.user_id) === toNumber(args.memberUserId)
            && toNumber(newSubaccount.user_id) === toNumber(args.memberUserId)
            && toNumber(newMembership.subaccount_id) === toNumber(newSubaccount.id)
            && String(newMembership.status || "").toLowerCase() === "active"
            && newSubaccount.deactivated_at == null && newSubaccount.purged_at == null);
          out.joinProof = addProof(
            out,
            "Join creates instance-native membership + subaccount",
            linkageOk ? "PASS" : "FAIL",
            `membership=${newMembership?.id || "none"}(verse=${toNumber(newMembership?.verse_id)},sub=${toNumber(newMembership?.subaccount_id)},role=${newMembership?.role}); subaccount=${newSubaccount?.id || "none"}(verse=${toNumber(newSubaccount?.verse_id)},type=${newSubaccount?.versetype})`,
            {
              membership: compactMembership(newMembership),
              subaccount: compactSubaccount(newSubaccount),
              blockerOrFailure: linkageOk ? "None" : "Membership/subaccount missing, cross-verse, or unlinked",
              deferredPhase: "None",
            },
          );

          // membershipProof
          const membershipOk = !!(newMembership
            && toNumber(newMembership.verse_id) === targetVerseId
            && toNumber(newMembership.user_id) === toNumber(args.memberUserId)
            && String(newMembership.status || "").toLowerCase() === "active"
            && String(newMembership.role || "").toLowerCase() !== "owner");
          out.membershipProof = addProof(
            out,
            "New member membership shape",
            membershipOk ? "PASS" : "FAIL",
            `id=${newMembership?.id || "none"}; verse_id=${toNumber(newMembership?.verse_id)}; user_id=${toNumber(newMembership?.user_id)}; role=${newMembership?.role}; status=${newMembership?.status}`,
            {
              membership: compactMembership(newMembership),
              blockerOrFailure: membershipOk ? "None" : "Membership not active/non-owner for (user, verse 151)",
              deferredPhase: "None",
            },
          );

          // subaccountProof
          const subaccountOk = !!(newSubaccount
            && toNumber(newSubaccount.verse_id) === targetVerseId
            && toNumber(newSubaccount.user_id) === toNumber(args.memberUserId)
            && newSubaccount.deactivated_at == null && newSubaccount.purged_at == null);
          out.subaccountProof = addProof(
            out,
            "New member subaccount shape",
            subaccountOk ? "PASS" : "FAIL",
            `id=${newSubaccount?.id || "none"}; verse_id=${toNumber(newSubaccount?.verse_id)}; user_id=${toNumber(newSubaccount?.user_id)}; versetype=${newSubaccount?.versetype}; active=${newSubaccount?.deactivated_at == null && newSubaccount?.purged_at == null}`,
            {
              subaccount: compactSubaccount(newSubaccount),
              blockerOrFailure: subaccountOk ? "None" : "Subaccount missing or not bound to verse 151",
              deferredPhase: "None",
            },
          );

          // memberCanonicalRef
          const memberRefOk = !!(memberRef
            && memberRef.verseId === targetVerseId
            && memberRef.slug
            && memberRef.templateKey === SELF_VERSE_TEMPLATE
            && memberRef.recipeKey === CHANNEL_HUB_RECIPE
            && memberRef.viewer?.subaccountId === toNumber(newSubaccount?.id)
            && memberRef.viewer?.membershipId === toNumber(newMembership?.id)
            && memberRoute?.safe === true
            && memberRoute?.pathname !== "/verse/aesthetic_club"
            && !((memberRef.warnings || []).some((w) => String(w.code || "").startsWith("MEMBERSHIP_SUBACCOUNT_"))));
          out.memberCanonicalRef = addProof(
            out,
            "Canonical member ref after join",
            memberRefOk ? "PASS" : "FAIL",
            `verseId=${memberRef?.verseId}; slug=${memberRef?.slug}; recipeKey=${memberRef?.recipeKey}; viewer.subaccountId=${memberRef?.viewer?.subaccountId}; viewer.membershipId=${memberRef?.viewer?.membershipId}; route=${memberRoute?.pathname}`,
            {
              memberRef,
              route: memberRoute,
              blockerOrFailure: memberRefOk ? "None" : "Member canonical ref did not resolve cleanly",
              deferredPhase: "None",
            },
          );

          // joinedListProof — member's joined-verse list shows verse 151 as a
          // distinct self-verse instance routing to /verse/chatc/messages.
          try {
            const joinedRes = await invokeHandler(getJoinedVerses, {
              user: memberUser,
              headers: { "x-request-id": `phase7b-joined-list-${Date.now()}` },
            });
            const subaccounts = Array.isArray(joinedRes.body?.subaccounts) ? joinedRes.body.subaccounts : [];
            const targetEntry = subaccounts.find((row) => toNumber(row.verse_id) === targetVerseId) || null;
            const secondEntry = subaccounts.find((row) => toNumber(row.verse_id) === secondVerseId) || null;
            const joinedOk = !!(targetEntry
              && targetEntry.slug === targetRef.slug
              && targetEntry.is_predefined === false
              && memberRoute?.pathname === `/verse/${targetRef.slug}/messages`
              && !secondEntry);
            out.joinedListProof = addProof(
              out,
              "Joined-list / Main regression after join",
              joinedOk ? "PASS" : "PARTIAL",
              `joinedCount=${subaccounts.length}; targetEntry=${targetEntry ? `${targetEntry.verse_id}/${targetEntry.slug}` : "missing"}; secondEntryPresent=${!!secondEntry}; memberRoute=${memberRoute?.pathname}`,
              {
                targetEntry,
                secondEntryPresent: !!secondEntry,
                instanceKey: targetEntry ? `self:${targetVerseId}` : null,
                blockerOrFailure: joinedOk ? "None" : "Target instance not cleanly present in member joined-list",
                deferredPhase: joinedOk ? "None" : "Phase 7B joined-list",
              },
            );
          } catch (joinedErr) {
            out.joinedListProof = addProof(
              out,
              "Joined-list / Main regression after join",
              "PARTIAL",
              `joined-list read failed: ${compactError(joinedErr)?.message || "unknown"}`,
              { blockerOrFailure: "joined-list service threw", deferredPhase: "Phase 7B joined-list" },
            );
          }

          // lookIntoCapabilityProof — member subaccount resolves by
          // userId+verseId; missing verseId fails closed; scope is v:151.
          const memberSubs = await selectAll(
            supabase,
            "verse_sub_accounts",
            "*",
            (q) => q.eq("user_id", args.memberUserId)
          );
          const activeMemberSubs = memberSubs.filter((r) => r.deactivated_at == null && r.purged_at == null);
          const withVerseId = resolveSelfVerseSubaccountSelection({
            requestedVerseId: targetVerseId,
            verseKey: SELF_VERSE_TEMPLATE,
            isPredefined: false,
            candidates: activeMemberSubs,
          });
          const withoutVerseId = resolveSelfVerseSubaccountSelection({
            requestedVerseId: null,
            verseKey: SELF_VERSE_TEMPLATE,
            isPredefined: false,
            candidates: activeMemberSubs,
          });
          const scopeKey = memberRef ? selfVerseCapabilityScopeKey(memberRef) : null;
          const verifyMember = await verifyMemberInVerse({ userId: args.memberUserId, verseId: targetVerseId });
          const lookIntoOk = !!(withVerseId.ok === true
            && toNumber(withVerseId.subaccount?.verse_id) === targetVerseId
            && withoutVerseId.ok === false
            && String(scopeKey || "").includes(String(targetVerseId))
            && verifyMember.ok === true);
          out.lookIntoCapabilityProof = addProof(
            out,
            "Look Into / capability regression after join",
            lookIntoOk ? "PASS" : "PARTIAL",
            `withVerseId=${withVerseId.ok}(verse=${toNumber(withVerseId.subaccount?.verse_id)}); withoutVerseId=${withoutVerseId.ok}(reason=${withoutVerseId.reason}); scopeKey=${scopeKey}; verifyMember.ok=${verifyMember.ok}`,
            {
              withVerseId: { ok: withVerseId.ok, reason: withVerseId.reason, subaccountId: toNumber(withVerseId.subaccount?.id) },
              withoutVerseId: { ok: withoutVerseId.ok, reason: withoutVerseId.reason },
              scopeKey,
              verifyMember,
              blockerOrFailure: lookIntoOk ? "None" : "Capability resolution did not behave instance-natively",
              deferredPhase: lookIntoOk ? "None" : "Phase 7B capability",
            },
          );

          out.memberJoinContext = {
            memberUserId: toNumber(args.memberUserId),
            membershipId: toNumber(newMembership?.id),
            subaccountId: toNumber(newSubaccount?.id),
            memberRoute: memberRoute?.pathname || null,
          };
        }
      }
    } else {
      out.warnings.push(`Invite creation did not return 201/token; status=${inviteRes.statusCode}`);
      invitePreview = { statusCode: inviteRes.statusCode, body: inviteRes.body };
    }

    const sendRes = await invokeHandler(sendChatMessage, {
      user: ownerUser,
      verseCtx: {
        userId: ownerUserId,
        verseId: targetVerseId,
        verseType: SELF_VERSE_TEMPLATE,
        mode: "self-verse",
      },
      body: {
        verseType: SELF_VERSE_TEMPLATE,
        verseId: targetVerseId,
        room_id: defaultChannel.room_id,
        channel_id: defaultChannel.id,
        channelKey: defaultChannel.slug || "general",
        content: contentMarker,
      },
      headers: { "x-request-id": `phase7-send-${Date.now()}` },
      files: [],
    });
    const sentMessageId = sendRes.body?.message?.id != null ? String(sendRes.body.message.id) : null;
    if (sendRes.statusCode >= 200 && sendRes.statusCode < 300 && sentMessageId) {
      sentMessageRow = await maybeSingle(
        supabase,
        "verse_chat_messages",
        "id, room_id, channel_id, recipe_instance_id, sender_subaccount_id, content, created_at",
        (q) => q.eq("id", sentMessageId)
      );
      if (sentMessageRow?.id != null) {
        out.createdRows.push({
          table: "verse_chat_messages",
          id: String(sentMessageRow.id),
          room_id: toNumber(sentMessageRow.room_id),
          channel_id: toNumber(sentMessageRow.channel_id),
          recipe_instance_id: sentMessageRow.recipe_instance_id || null,
          marker: PHASE_TAG,
        });
      }
      const fetchRes = await invokeHandler(getChatMessages, {
        user: ownerUser,
        verseCtx: {
          userId: ownerUserId,
          verseId: targetVerseId,
          verseType: SELF_VERSE_TEMPLATE,
          mode: "self-verse",
        },
        query: {
          verseType: SELF_VERSE_TEMPLATE,
          verseId: String(targetVerseId),
          room_id: String(defaultChannel.room_id),
          channel_id: String(defaultChannel.id),
          channelKey: defaultChannel.slug || "general",
          limit: "50",
        },
        headers: { "x-request-id": `phase7-fetch-${Date.now()}` },
      });
      fetchedMessages = Array.isArray(fetchRes.body?.messages) ? fetchRes.body.messages : [];
    } else {
      sentMessageRow = {
        sendFailed: true,
        statusCode: sendRes.statusCode,
        body: sendRes.body,
      };
    }

    previousReadMarker = await maybeSingle(
      supabase,
      "verse_chat_channel_reads",
      "*",
      (q) => q.eq("channel_id", defaultChannel.id).eq("user_id", ownerUserId)
    );
    const readRes = await invokeHandler(markVerseChannelReadHandler, {
      user: ownerUser,
      params: { id: String(targetVerseId), channelId: String(defaultChannel.id) },
      body: { last_read_at: new Date().toISOString() },
      headers: { "x-request-id": `phase7-read-${Date.now()}` },
    });
    if (readRes.statusCode >= 200 && readRes.statusCode < 300 && readRes.body?.read) {
      readMarkerRow = readRes.body.read;
      const record = {
        table: "verse_chat_channel_reads",
        compositeKey: {
          channel_id: toNumber(readMarkerRow.channel_id),
          user_id: toNumber(readMarkerRow.user_id),
        },
        verse_id: toNumber(readMarkerRow.verse_id),
        previous: previousReadMarker ? {
          last_read_at: previousReadMarker.last_read_at || null,
          muted: previousReadMarker.muted ?? null,
        } : null,
        current: {
          last_read_at: readMarkerRow.last_read_at || null,
          muted: readMarkerRow.muted ?? null,
        },
      };
      if (previousReadMarker) out.updatedRows.push(record);
      else out.createdRows.push(record);
    } else {
      readMarkerRow = {
        writeFailed: true,
        statusCode: readRes.statusCode,
        body: readRes.body,
      };
    }
  }

  const targetMessagesAfter = await fetchRecentMessagesForRooms(supabase, targetRoomIds, 150);
  const secondMessagesAfter = await fetchRecentMessagesForRooms(supabase, secondRoomIds, 150);
  const markerInTarget = targetMessagesAfter.filter((row) => String(row.content || "").includes(contentMarker));
  const markerInSecond = secondMessagesAfter.filter((row) => String(row.content || "").includes(contentMarker));

  const targetMessageCountAfter = targetRoomIds.length
    ? await countRows(supabase, "verse_chat_messages", (q) => q.in("room_id", targetRoomIds))
    : { available: true, count: 0, error: null };
  const targetChannelScopedCountAfter = targetChannelIds.length
    ? await countRows(supabase, "verse_chat_messages", (q) => q.in("channel_id", targetChannelIds))
    : { available: true, count: 0, error: null };
  const targetRecipeStampedCountAfter = targetInstance?.id
    ? await countRows(supabase, "verse_chat_messages", (q) => q.eq("recipe_instance_id", targetInstance.id))
    : { available: true, count: 0, error: null };
  const secondMessageCountAfter = secondRoomIds.length
    ? await countRows(supabase, "verse_chat_messages", (q) => q.in("room_id", secondRoomIds))
    : { available: true, count: 0, error: null };

  out.target.resources.messagesAfter = {
    targetMessageCount: targetMessageCountAfter,
    targetChannelScopedCount: targetChannelScopedCountAfter,
    targetRecipeStampedCount: targetRecipeStampedCountAfter,
    sampleRows: targetMessagesAfter.slice(0, 10).map(compactMessage),
  };
  if (out.secondTarget) {
    out.secondTarget.resources.messagesAfter = { secondMessageCount: secondMessageCountAfter };
  }

  const inviteCreated = !!createdInviteRow?.id;
  const invitePreviewOk = invitePreview?.statusCode === 200 && invitePreview?.verse?.verse_id === targetVerseId;
  const acceptProofOk = inviteAccept?.result === "PASS";
  const inviteJoinStatus = args.mode === "apply"
    ? (inviteCreated && invitePreviewOk && (acceptProofOk || !args.memberUserId) ? (args.memberUserId ? "PASS" : "PARTIAL") : "FAIL")
    : "PARTIAL";
  out.inviteJoinProof = addProof(
    out,
    "Invite create/resolve/accept/join",
    inviteJoinStatus,
    args.mode === "apply"
      ? `createdInvite=${createdInviteRow?.id || "none"}; resolveStatus=${invitePreview?.statusCode || "n/a"}; accept=${inviteAccept?.result || "not-run"}; memberUserId=${args.memberUserId || "not-supplied"}`
      : `read-only; existing invite sample count=${inviteRowsBefore.rows.length}; create/resolve/accept not executed`,
    {
      createdInvite: createdInviteRow ? {
        id: createdInviteRow.id,
        verse_id: toNumber(createdInviteRow.verse_id),
        created_by: toNumber(createdInviteRow.created_by),
        tokenPresent: true,
        tokenLast8: String(createdInviteRow.token || "").slice(-8),
        expires_at: createdInviteRow.expires_at || null,
        max_uses: toNumber(createdInviteRow.max_uses),
        use_count: toNumber(createdInviteRow.use_count),
      } : null,
      invitePreview,
      inviteAccept: inviteAccept || {
        result: "BLOCKED",
        reason: args.memberUserId
          ? "accept invite not executed without --accept-invite"
          : "no controlled member user supplied; membership/subaccount join write not executed",
      },
      blockerOrFailure: inviteJoinStatus === "PASS"
        ? "None"
        : (args.mode === "apply"
            ? "Invite creation/resolve ran, but accept/join was not executed without a controlled member fixture"
            : "Read-only mode cannot create/accept invites"),
      deferredPhase: inviteJoinStatus === "PASS" ? "None" : "Phase 7 controlled member fixture",
    },
  );

  const sendOk =
    !!sentMessageRow
    && !sentMessageRow.sendFailed
    && String(sentMessageRow.content || "").includes(contentMarker)
    && toNumber(sentMessageRow.room_id) === toNumber(defaultChannel?.room_id)
    && toNumber(sentMessageRow.channel_id) === toNumber(defaultChannel?.id);
  out.messageSendProof = addProof(
    out,
    "Real service message send",
    args.mode === "apply" ? (sendOk ? "PASS" : "FAIL") : "BLOCKED",
    args.mode === "apply"
      ? `message=${sentMessageRow?.id || "none"}; room=${sentMessageRow?.room_id || "none"}; channel=${sentMessageRow?.channel_id || "none"}; markerInTarget=${markerInTarget.length}; path=verseService.sendChatMessage`
      : `read-only; defaultChannel=${defaultChannel?.id || "none"}; ownerSubaccount=${ownerSubaccount?.id || "none"}; path=verseService.sendChatMessage`,
    {
      message: compactMessage(sentMessageRow),
      blockerOrFailure: sendOk ? "None" : (args.mode === "apply" ? "Controlled service send failed or did not persist expected channel content" : "Live message write not executed in read-only mode"),
      deferredPhase: sendOk ? "None" : "Phase 7 apply",
    },
  );

  const stampOk =
    sendOk
    && String(sentMessageRow.recipe_instance_id || "") === String(targetInstance.id)
    && toNumber(sentMessageRow.channel_id) === toNumber(defaultChannel.id);
  out.messageStampingProof = addProof(
    out,
    "Message channel/recipe stamping",
    args.mode === "apply" ? (stampOk ? "PASS" : "FAIL") : (targetRecipeStampedCountBefore.count > 0 ? "PASS" : "BLOCKED"),
    args.mode === "apply"
      ? `message=${sentMessageRow?.id || "none"}; channel_id=${sentMessageRow?.channel_id || "none"}; recipe_instance_id=${sentMessageRow?.recipe_instance_id || "none"}`
      : `existing target messages=${targetMessageCountBefore.count}; channelScoped=${targetChannelScopedCountBefore.count}; recipeStamped=${targetRecipeStampedCountBefore.count}`,
    {
      message: compactMessage(sentMessageRow),
      blockerOrFailure: stampOk || targetRecipeStampedCountBefore.count > 0 ? "None" : "No message proves both channel_id and recipe_instance_id",
      deferredPhase: stampOk || targetRecipeStampedCountBefore.count > 0 ? "None" : "Phase 7 apply",
    },
  );

  const fetchedSentMessage = sentMessageRow?.id != null
    ? fetchedMessages.some((row) => String(row.id) === String(sentMessageRow.id))
    : false;
  out.messageReadProof = addProof(
    out,
    "Message read/fetch",
    args.mode === "apply" ? (fetchedSentMessage ? "PASS" : "FAIL") : "BLOCKED",
    args.mode === "apply"
      ? `fetchedMessages=${fetchedMessages.length}; sentMessageFetched=${fetchedSentMessage}; channel_id=${defaultChannel?.id || "none"}`
      : "read-only; message fetch path not executed because no controlled message was sent",
    {
      fetchedCount: fetchedMessages.length,
      blockerOrFailure: fetchedSentMessage ? "None" : (args.mode === "apply" ? "Sent message not returned by getChatMessages" : "Read-only mode did not execute send/fetch round trip"),
      deferredPhase: fetchedSentMessage ? "None" : "Phase 7 apply",
    },
  );

  const trafficOk = args.mode === "apply"
    ? markerInTarget.length > 0 && markerInSecond.length === 0
    : targetMessageCountBefore.count > 0 || secondMessageCountBefore.count > 0;
  out.twoInstanceTrafficSeparation = addProof(
    out,
    "Two-instance traffic separation",
    args.mode === "apply" ? (trafficOk ? "PASS" : "FAIL") : (trafficOk ? "PASS" : "PARTIAL"),
    args.mode === "apply"
      ? `markerInTarget=${markerInTarget.length}; markerInSecond=${markerInSecond.length}; targetMessages=${targetMessageCountAfter.count}; secondMessages=${secondMessageCountAfter.count}`
      : `read-only structural separation only; targetMessages=${targetMessageCountBefore.count}; secondMessages=${secondMessageCountBefore.count}`,
    {
      markerInTarget: markerInTarget.map(compactMessage),
      markerInSecond: markerInSecond.map(compactMessage),
      blockerOrFailure: trafficOk ? "None" : "No live traffic proof in read-only mode or marker appeared outside target instance",
      deferredPhase: trafficOk ? "None" : "Phase 7 apply",
    },
  );

  let verseAnalytics = null;
  let channelAnalytics = null;
  let analyticsError = null;
  try {
    verseAnalytics = await getVerseAnalyticsSummary({ verseId: targetVerseId, window: "all" });
    if (defaultChannel?.id) {
      channelAnalytics = await getChannelAnalyticsSummary({
        verseId: targetVerseId,
        channelId: defaultChannel.id,
        window: "all",
      });
    }
  } catch (error) {
    analyticsError = compactError(error);
  }
  const analyticsMessages = Number(verseAnalytics?.metrics?.messages?.value || 0);
  const analyticsRecipeMessages = Number(verseAnalytics?.metrics?.recipe_messages?.value || 0);
  const analyticsChannelMessages = Number(channelAnalytics?.metrics?.messages?.value || 0);
  const analyticsOk = !analyticsError
    && verseAnalytics?.available !== false
    && channelAnalytics?.available !== false
    && (args.mode === "apply"
      ? analyticsMessages >= 1 && analyticsRecipeMessages >= 1 && analyticsChannelMessages >= 1
      : true);
  out.analyticsProof = addProof(
    out,
    "Analytics non-zero and storage-shape proof",
    analyticsOk ? (args.mode === "apply" ? "PASS" : "PARTIAL") : "FAIL",
    `available=${verseAnalytics?.available !== false}; messages=${analyticsMessages}; recipeMessages=${analyticsRecipeMessages}; channelMessages=${analyticsChannelMessages}; legacyVerseIdColumnAvailable=${legacyMessageVerseIdProbe.available}`,
    {
      verseAnalytics,
      channelAnalytics,
      analyticsError,
      storageShape: out.target.storageShape,
      blockerOrFailure: analyticsOk
        ? (args.mode === "apply" ? "None" : "Read-only analytics is available but non-zero message proof requires controlled send")
        : "Analytics summary did not return expected post-send counts",
      deferredPhase: analyticsOk && args.mode === "apply" ? "None" : "Phase 7 apply",
    },
  );

  let ownerOverview = null;
  let ownerOverviewError = null;
  try {
    ownerOverview = await buildOwnerControlOverview({ verseId: targetVerseId, userId: ownerUserId });
  } catch (error) {
    ownerOverviewError = compactError(error);
  }
  const ownerMessageCount = Number(ownerOverview?.instanceTelemetry?.messageCount?.value || 0);
  const ownerRecipeMessageCount = Number(ownerOverview?.instanceTelemetry?.recipeMessageCount?.value || 0);
  const ownerOverviewOk = !!ownerOverview
    && ownerOverview.instanceTelemetry?.messageCount?.available === true
    && (args.mode === "apply" ? ownerMessageCount >= 1 : true);
  out.ownerOverviewProof = addProof(
    out,
    "Owner overview non-zero proof",
    ownerOverviewOk ? (args.mode === "apply" ? "PASS" : "PARTIAL") : "FAIL",
    ownerOverview
      ? `loaded=true; messageCount=${ownerMessageCount}; recipeMessageCount=${ownerRecipeMessageCount}; supportAttached=${ownerOverview.supportAttachment?.counts?.attached ?? "unknown"}; controls=${Array.isArray(ownerOverview.controls) ? ownerOverview.controls.length : "unknown"}`
      : `owner overview failed: ${JSON.stringify(ownerOverviewError)}`,
    {
      ownerControl: ownerOverview ? {
        loaded: true,
        supportAttached: ownerOverview.supportAttachment?.counts?.attached ?? null,
        supportTotal: ownerOverview.supportAttachment?.counts?.total ?? null,
        instanceTelemetry: ownerOverview.instanceTelemetry || null,
        controls: Array.isArray(ownerOverview.controls) ? ownerOverview.controls.length : null,
      } : { loaded: false, error: ownerOverviewError },
      blockerOrFailure: ownerOverviewOk
        ? (args.mode === "apply" ? "None" : "Read-only owner overview loads but non-zero message proof requires controlled send")
        : "Owner overview did not expose expected instanceTelemetry message count",
      deferredPhase: ownerOverviewOk && args.mode === "apply" ? "None" : "Phase 7 apply",
    },
  );

  const moderationSummary = await getModerationSummary({ verseId: targetVerseId });
  const channelTargetCheck = defaultChannel?.id
    ? await ensureTargetBelongsToVerse({
        verseId: targetVerseId,
        targetType: "channel",
        channelId: defaultChannel.id,
        roomId: defaultChannel.room_id,
      })
    : null;
  const messageTargetCheck = sentMessageRow?.id && !sentMessageRow.sendFailed
    ? await ensureTargetBelongsToVerse({
        verseId: targetVerseId,
        targetType: "message",
        messageId: String(sentMessageRow.id),
        channelId: defaultChannel.id,
        roomId: defaultChannel.room_id,
      })
    : null;
  const moderationOk = moderationSummary?.available !== false
    && channelTargetCheck?.ok === true
    && (args.mode === "apply" ? messageTargetCheck?.ok === true : true);
  out.moderationTargetProof = addProof(
    out,
    "Moderation target proof",
    moderationOk ? (args.mode === "apply" ? "PASS" : "PARTIAL") : "FAIL",
    `summaryAvailable=${moderationSummary?.available !== false}; channelTargetOk=${channelTargetCheck?.ok === true}; messageTargetOk=${messageTargetCheck?.ok === true}; reports=${supportTables.moderationReports.count}; actions=${supportTables.moderationActions.count}`,
    {
      moderationSummary,
      channelTargetCheck,
      messageTargetCheck,
      storageShape: out.target.storageShape,
      blockerOrFailure: moderationOk
        ? (args.mode === "apply" ? "None" : "Read-only channel target proof exists; message target proof requires controlled send")
        : "Moderation target validation failed",
      deferredPhase: moderationOk && args.mode === "apply" ? "None" : "Phase 7 apply",
    },
  );

  const readMarkerOk = readMarkerRow
    && !readMarkerRow.writeFailed
    && toNumber(readMarkerRow.channel_id) === toNumber(defaultChannel?.id)
    && toNumber(readMarkerRow.user_id) === ownerUserId
    && toNumber(readMarkerRow.verse_id) === targetVerseId;
  out.readMarkerProof = addProof(
    out,
    "Read marker proof",
    args.mode === "apply" ? (readMarkerOk ? "PASS" : "FAIL") : (supportTables.reads.count > 0 ? "PARTIAL" : "BLOCKED"),
    args.mode === "apply"
      ? `readMarker=${readMarkerOk ? "ok" : "failed"}; channel=${readMarkerRow?.channel_id || "none"}; user=${readMarkerRow?.user_id || "none"}; previous=${previousReadMarker ? "yes" : "no"}`
      : `read-only; existing read rows for verse=${supportTables.reads.count}; write not executed`,
    {
      previousReadMarker: previousReadMarker ? {
        channel_id: toNumber(previousReadMarker.channel_id),
        user_id: toNumber(previousReadMarker.user_id),
        verse_id: toNumber(previousReadMarker.verse_id),
        last_read_at: previousReadMarker.last_read_at || null,
        muted: previousReadMarker.muted ?? null,
      } : null,
      readMarker: readMarkerRow,
      blockerOrFailure: readMarkerOk || supportTables.reads.count > 0 ? "None" : "Read marker write/fetch was not proven",
      deferredPhase: readMarkerOk ? "None" : "Phase 7 apply",
    },
  );

  out.frontendSmokeProof = addProof(
    out,
    "Frontend desktop/tablet/mobile proof",
    "NOT_AVAILABLE",
    "Harness is backend/live-data only. Run `cd rora-frontend && npx playwright test tests/visual/channel-hub.spec.ts --grep \"desktop default|tablet default|mobile default|phase7|invite|message|owner|non-owner\"` and the phone Phase 7 spec separately.",
    {
      specs: [
        "rora-frontend/tests/visual/channel-hub.spec.ts",
        "rora-frontend/tests/visual/mobile-channel-hub-phase7.spec.ts",
      ],
      blockerOrFailure: "Frontend Playwright is a separate command, not embedded in the live DB probe",
      deferredPhase: "Phase 7 command verification",
    },
  );

  // ── Phase 7B connected-regression proofs (only meaningful after a join) ──
  const memberJoined = out.joinProof?.result === "PASS";
  const closureMemberUserId = toNumber(args.memberUserId);

  if (memberJoined && closureMemberUserId) {
    // Event / inbox: the accept path fires an owner-audit MEMBER_JOINED event.
    // No member-directed inbox event is emitted unless the invite carried a
    // recipient_user_id (it did not), so inbox is classified NOT_AVAILABLE.
    const auditRows = await trySelectAll(
      supabase,
      "verse_owner_audit_events",
      "*",
      (q) => q
        .eq("verse_id", targetVerseId)
        .eq("action_type", "owner.member.joined")
        .eq("actor_user_id", closureMemberUserId)
        .order("created_at", { ascending: false })
        .limit(5),
    );
    const auditRow = auditRows.rows[0] || null;
    const auditOk = !!(auditRow
      && toNumber(auditRow.verse_id) === targetVerseId
      && String(auditRow.target_id || "") === String(closureMemberUserId));
    out.eventInboxProof = addProof(
      out,
      "Event / inbox regression after join",
      auditOk ? "PASS" : "PARTIAL",
      `ownerAuditMemberJoined=${auditRow ? auditRow.id : "not-yet-visible"}; verse_id=${toNumber(auditRow?.verse_id)}; target_id=${auditRow?.target_id || "none"}; memberDirectedInbox=NOT_AVAILABLE(no recipient_user_id on invite)`,
      {
        ownerAuditEvent: auditRow ? {
          id: auditRow.id,
          verse_id: toNumber(auditRow.verse_id),
          action_type: auditRow.action_type,
          target_type: auditRow.target_type,
          target_id: auditRow.target_id,
          joinPath: auditRow.metadata?.joinPath || null,
        } : null,
        inboxEvent: "NOT_AVAILABLE",
        inboxReason: "Invite had no recipient_user_id, so no verse_invite_received inbox event is emitted on accept",
        blockerOrFailure: auditOk ? "None" : "Owner-audit MEMBER_JOINED row not visible yet (fire-and-forget write)",
        deferredPhase: auditOk ? "None" : "Phase 7B owner-audit visibility",
      },
    );

    // Analytics / support: owner overview reflects the new member, analytics
    // message counts remain >= 1, and the identity invariant stays clean after
    // the join (recomputed post-join to prove no mismatch was introduced).
    const identityAfterJoin = await buildIdentityInvariant(supabase);
    out.identityInvariantAfterJoin = identityAfterJoin;
    const overviewMembers = Number(ownerOverview?.metrics?.members?.value ?? 0);
    const analyticsSupportOk = !!(identityAfterJoin.ok === true
      && overviewMembers >= 2
      && analyticsMessages >= 1
      && !analyticsError);
    out.analyticsSupportProof = addProof(
      out,
      "Analytics / support regression after join",
      analyticsSupportOk ? "PASS" : "PARTIAL",
      `overviewMembers=${overviewMembers}; analyticsMessages=${analyticsMessages}; analyticsRecipeMessages=${analyticsRecipeMessages}; identityAfterJoin.ok=${identityAfterJoin.ok}; mismatch=${identityAfterJoin.mismatchCount}`,
      {
        overviewMembers,
        analyticsMessages,
        analyticsRecipeMessages,
        identityAfterJoin: {
          ok: identityAfterJoin.ok,
          checkedActiveMemberships: identityAfterJoin.checkedActiveMemberships,
          mismatchCount: identityAfterJoin.mismatchCount,
        },
        blockerOrFailure: analyticsSupportOk ? "None" : "Owner overview member count, analytics, or post-join identity invariant did not hold",
        deferredPhase: analyticsSupportOk ? "None" : "Phase 7B analytics/support",
      },
    );
  }

  out.priorContracts = {
    note: "Phase 1/3/4/5/6/7 contracts are validated by the standalone guard sweep documented in the Phase 7B report; this harness asserts identity + live invite/join.",
    scripts: [
      "scripts/audits/selfVerseInstanceRefContract.mjs",
      "scripts/audits/mainInstanceNativeContract.mjs",
      "scripts/audits/eventInstanceNativeContract.mjs",
      "scripts/audits/lookIntoInstanceNativeContract.mjs",
      "scripts/audits/telemetrySupportTruthContract.mjs",
      "scripts/audits/channelHubReferenceCertification.mjs",
      "scripts/audits/channelHubInviteJoinClosureContract.mjs",
    ],
  };

  out.cleanupPlan = buildCleanupPlan(out);
  out.createdTestData = out.createdRows;

  if (args.json) {
    writeOut(JSON.stringify(out, null, 2));
  } else {
    writeOut("Channel Hub Reference Certification Proof (Phase 7)");
    writeOut(`Checked at: ${out.checkedAt}`);
    writeOut(`Environment: ${out.environment}`);
    writeOut(`Mode: ${out.mode}`);
    writeOut(`Target: verse#${out.target?.verse?.verseId} slug=${out.target?.verse?.slug} recipeInstance=${out.target?.recipeInstance?.id}`);
    writeOut(`Second: verse#${out.secondTarget?.verse?.verseId || "(none)"} slug=${out.secondTarget?.verse?.slug || "(none)"}`);
    writeOut(`Created rows: ${out.createdRows.length}`);
    writeOut(`Updated rows: ${out.updatedRows.length}`);
    writeOut("");
    writeOut("Proof cases:");
    for (const [name, result] of Object.entries(out.proofCases)) {
      writeOut(`  - ${name}: ${result.result}`);
    }
    writeOut("");
    writeOut("JSON_SUMMARY_START");
    writeOut(JSON.stringify(out, null, 2));
    writeOut("JSON_SUMMARY_END");
  }
}

main().catch((error) => {
  writeErr(`channelHubE2EProof failed: ${error?.stack || error?.message || error}`);
  process.exit(1);
});
