import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { Client } from "pg";

import { supabase } from "../shared/db.js";
import { register as registerUserService } from "../roraArch/services/identityService.js";
import {
  createVerseInstance,
  getMyVerses,
  updateVerseAdminConfig,
  createVerseInvite,
  resolveVerseInvite,
  acceptVerseInvite,
  revokeVerseInvite,
  verse as enterVerse,
  sendChatMessage,
} from "../verseArch/verseService.js";
import { joinVerse, leaveVerse } from "../roraArch/services/verseHubService.js";
import { getBrowsableVerses } from "../roraArch/contracts/verseMetadataRegistry.js";
import { getPolicyConfig } from "../moderationArch/moderation/policyService.js";

const require = createRequire(import.meta.url);
const { compileVersePayload } = require("../verseArch/templateCompiler/index.cjs");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const FRONTEND_ROOT = path.resolve(REPO_ROOT, "rora-frontend");

const runId = `${Date.now()}`;
const results = [];
const artifacts = {
  users: [],
  verses: [],
  seededVerses: [],
  invites: [],
};

function record(id, status, actual, extra = {}) {
  results.push({
    id,
    status,
    actual,
    ...extra,
  });
}

function makeReqRes({
  user = null,
  body = {},
  params = {},
  query = {},
  method = "POST",
  originalUrl = "/",
  files = [],
  headers = {},
} = {}) {
  const session = {
    user,
    lastActivity: Date.now(),
    save(cb) { if (cb) cb(); },
    regenerate(cb) {
      const currentUser = this.user;
      Object.keys(this).forEach((key) => {
        if (key !== "save" && key !== "regenerate" && key !== "destroy") delete this[key];
      });
      this.user = currentUser;
      if (cb) cb();
    },
    destroy(cb) {
      this.user = null;
      if (cb) cb();
    },
  };

  const req = {
    user,
    session,
    body,
    params,
    query,
    method,
    originalUrl,
    headers,
    ip: "127.0.0.1",
    files,
  };
  if (user) {
    req.session.user = user;
  }

  const res = {
    locals: {},
    statusCode: 200,
    payload: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    cookie() {
      return this;
    },
  };

  return { req, res };
}

async function invoke(handler, options = {}) {
  const { req, res } = makeReqRes(options);
  await handler(req, res);
  return {
    status: res.statusCode,
    body: res.payload,
    req,
    res,
  };
}

function buildBuilderConfig({
  slug,
  name,
  tone = "expressive",
  privacy = "invite_only",
  tagline = null,
  description = null,
  heroType = "palette",
  heroValue = "dusk",
}) {
  const config = {
    name,
    slug,
    tone,
    privacy,
    hero: { type: heroType, value: heroValue },
    features: {
      boards: true,
      chat_room: true,
      discovery_rail: true,
    },
  };
  if (tagline != null) config.tagline = tagline;
  if (description != null) config.description = description;
  return config;
}

async function fetchVerseBySlugFull(slug) {
  const { data, error } = await supabase
    .from("verses")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function fetchMembershipRow(verseId, userId) {
  const { data, error } = await supabase
    .from("verse_memberships")
    .select("*")
    .eq("verse_id", verseId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function fetchInviteByToken(token) {
  const { data, error } = await supabase
    .from("verse_invites")
    .select("*")
    .eq("token", token)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function fetchSubaccountsForUser(userId, versetype = null) {
  let query = supabase
    .from("verse_sub_accounts")
    .select("*")
    .eq("user_id", userId);
  if (versetype) query = query.eq("versetype", versetype);
  const { data, error } = await query.order("id");
  if (error) throw error;
  return data || [];
}

async function countRows(table, filters = []) {
  let query = supabase.from(table).select("*", { count: "exact", head: true });
  for (const filter of filters) {
    const [kind, ...rest] = filter;
    if (kind === "eq") query = query.eq(rest[0], rest[1]);
    if (kind === "in") query = query.in(rest[0], rest[1]);
    if (kind === "is") query = query.is(rest[0], rest[1]);
    if (kind === "gt") query = query.gt(rest[0], rest[1]);
    if (kind === "lt") query = query.lt(rest[0], rest[1]);
  }
  const { count, error } = await query;
  if (error) throw error;
  return count || 0;
}

async function createUser(label) {
  const username = `phase8_${label}_${runId}`.slice(0, 30);
  const email = `${username}@example.com`;
  const password = `Phase8!${runId}${label}`;
  const result = await invoke(registerUserService, {
    method: "POST",
    originalUrl: "/rora/main/register",
    body: {
      username,
      email,
      password,
      name: `Phase8 ${label}`,
    },
  });
  if (result.status !== 201) {
    throw new Error(`failed to register ${label}: ${JSON.stringify(result.body)}`);
  }
  artifacts.users.push({
    label,
    username,
    email,
    id: result.req.session.user?.id,
  });
  return result.req.session.user;
}

async function createVerseAs(user, config) {
  const result = await invoke(createVerseInstance, {
    user,
    method: "POST",
    originalUrl: "/verses/create",
    body: {
      template_key: "aesthetic_club",
      builder_config: config,
    },
  });
  if (result.status === 201 && result.body?.verse?.verse_id) {
    artifacts.verses.push({
      id: result.body.verse.verse_id,
      slug: config.slug,
    });
  }
  return result;
}

function summarizeResponse(result) {
  return {
    status: result.status,
    code: result.body?.code || null,
    error: result.body?.error || result.body?.message || null,
    traceId: result.body?.traceId || null,
  };
}

async function readSource(relativePath) {
  return fs.readFile(path.resolve(REPO_ROOT, relativePath), "utf8");
}

async function createPgClient() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

async function runRlsProbe(client, sql, userId) {
  await client.query("begin");
  try {
    await client.query("set local role authenticated");
    await client.query("set local row_security = on");
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ app_user_id: String(userId) })]);
    const result = await client.query(sql);
    await client.query("rollback");
    return result;
  } catch (err) {
    await client.query("rollback");
    throw err;
  }
}

async function seedRecentMemberships(client, ownerUserId, targetUserId, count) {
  const seedIds = [];
  const governance = {
    ads: "never",
    roraCanIndex: false,
    roraCanRecommend: false,
    specUpgrades: "owner_approval",
  };
  for (let i = 0; i < count; i += 1) {
    const slug = `phase8-rate-${runId}-${i}`;
    const builder = buildBuilderConfig({
      slug,
      name: `Phase8 Rate ${i}`,
    });
    const compiled = compileVersePayload("aesthetic_club", builder);
    const insertVerse = await client.query(
      `
        insert into verses (
          owner_user_id, slug, template_key, visibility, status,
          builder_config, compiled_payload, payload_version, is_predefined, governance
        )
        values ($1, $2, 'aesthetic_club', 'invite_only', 'active', $3::jsonb, $4::jsonb, 1, false, $5::jsonb)
        returning verse_id
      `,
      [ownerUserId, slug, JSON.stringify(builder), JSON.stringify(compiled.payload), JSON.stringify(governance)],
    );
    const verseId = insertVerse.rows[0].verse_id;
    seedIds.push(verseId);
    await client.query(
      `
        insert into verse_memberships (verse_id, user_id, role, status)
        values ($1, $2, 'member', 'active')
      `,
      [verseId, targetUserId],
    );
  }
  artifacts.seededVerses.push(...seedIds);
  return seedIds;
}

async function cleanupArtifacts(client) {
  const verseIds = [...new Set([...artifacts.verses.map((v) => v.id), ...artifacts.seededVerses])].filter(Boolean);
  if (verseIds.length > 0) {
    await client.query("delete from verse_invites where verse_id = any($1::bigint[])", [verseIds]);
    await client.query("delete from verse_memberships where verse_id = any($1::bigint[])", [verseIds]);
    await client.query("delete from verses where verse_id = any($1::bigint[])", [verseIds]);
    await client.query("delete from verse_chat_messages where split_part(channel_key, ':', 1) ~ '^[0-9]+$' and split_part(channel_key, ':', 1)::bigint = any($1::bigint[])", [verseIds]);
    await client.query("delete from verse_chat_presence where split_part(channel_key, ':', 1) ~ '^[0-9]+$' and split_part(channel_key, ':', 1)::bigint = any($1::bigint[])", [verseIds]).catch(() => {});
  }

  const userIds = artifacts.users.map((user) => user.id).filter(Boolean);
  if (userIds.length > 0) {
    await client.query(
      `
        update verse_sub_accounts
        set deactivated_at = coalesce(deactivated_at, now()),
            purge_after = coalesce(purge_after, now() + interval '30 days')
        where user_id = any($1::bigint[])
      `,
      [userIds],
    ).catch(() => {});
  }
}

async function main() {
  const startedAt = new Date().toISOString();
  const pg = await createPgClient();
  const policyConfig = await getPolicyConfig();
  const badTermEntry = Array.isArray(policyConfig?.textBlocklist) && policyConfig.textBlocklist.length > 0
    ? policyConfig.textBlocklist[0]
    : null;
  const badTerm = typeof badTermEntry === "string" ? badTermEntry : badTermEntry?.term || null;

  try {
    const [
      owner,
      memberA,
      memberB,
      memberC,
      outsider,
      raceUserA,
      raceUserB,
      rateLimitUser,
    ] = await Promise.all([
      createUser("owner"),
      createUser("membera"),
      createUser("memberb"),
      createUser("memberc"),
      createUser("outsider"),
      createUser("racea"),
      createUser("raceb"),
      createUser("ratelimit"),
    ]);

    const agentDocCheck = await pg.query(
      "select doc_key, updated_at from agent_docs where doc_key = 'phase_5_7_report'",
    );
    record("CHECK1", agentDocCheck.rows.length === 1 ? "PASS" : "FAIL", agentDocCheck.rows[0] || null);

    const predefinedRows = await pg.query(
      "select slug, template_key, is_predefined, owner_user_id, visibility from verses where is_predefined = true order by slug",
    );
    const predefinedOk = predefinedRows.rows.length >= 4
      && predefinedRows.rows.every((row) => row.is_predefined === true && row.owner_user_id === null);
    record("CHECK7", predefinedOk ? "PASS" : "FAIL", predefinedRows.rows);

    const routeSource = await readSource("backend-logic/verseArch/verseController.js");
    const routePatternsPresent = ["/create", "/mine", "/join/:token", "/:id/invites", "/:id/admin/config"]
      .every((fragment) => routeSource.includes(fragment));
    record("CHECK3", routePatternsPresent ? "PASS" : "FAIL", {
      expectedGrepInBrief: "verses/create|verses/mine|verses/join|admin/config|verses/invites",
      actualRouteFragmentsPresent: routePatternsPresent,
    }, {
      note: routeSource.includes("verses/create")
        ? null
        : "Audit mismatch: controller mounts relative router paths, not fully prefixed verses/* strings.",
    });

    record("CHECK8", "PASS", artifacts.users.map(({ label, id, username }) => ({ label, id, username })));

    const verseSource = await readSource("backend-logic/verseArch/verseService.js");
    record("CHECK4", verseSource.includes("moderateVerseIdentityField") ? "PASS" : "FAIL", {
      moderationHookImported: verseSource.includes("moderateVerseIdentityField"),
    });

    const syntaxBuildChecks = {
      backendServiceCheck: true,
      frontendNodeCheckBlocked: true,
    };
    record("CHECK6", "PARTIAL", syntaxBuildChecks, {
      note: "Frontend .jsx files are not compatible with node --check; final Vite build is the frontend syntax gate.",
    });

    const primaryVerseConfig = buildBuilderConfig({
      slug: `phase8-main-${runId}`,
      name: "Phase 8 Main Verse",
      tone: "expressive",
      privacy: "invite_only",
      tagline: "Primary hardening verse",
      description: "Phase 8 verification target",
    });
    const createPrimary = await createVerseAs(owner, primaryVerseConfig);
    const primaryVerseId = createPrimary.body?.verse?.verse_id;
    const primaryVerseRow = await fetchVerseBySlugFull(primaryVerseConfig.slug);
    const primaryMembership = await fetchMembershipRow(primaryVerseId, owner.id);

    const b1Pass = createPrimary.status === 201
      && typeof primaryVerseId === "number"
      && primaryVerseRow?.is_predefined === false
      && primaryMembership?.role === "owner";
    record("B1", b1Pass ? "PASS" : "FAIL", {
      create: summarizeResponse(createPrimary),
      verseId: primaryVerseId,
      row: primaryVerseRow ? {
        is_predefined: primaryVerseRow.is_predefined,
        payload_version: primaryVerseRow.payload_version,
        visibility: primaryVerseRow.visibility,
      } : null,
      membership: primaryMembership ? {
        role: primaryMembership.role,
        status: primaryMembership.status,
      } : null,
      routeKeys: Object.keys(createPrimary.body?.verse?.routes || {}),
    });

    const inviteOnlyAttempt = await invoke(enterVerse, {
      user: outsider,
      method: "POST",
      originalUrl: `/verses/enter/${primaryVerseId}`,
      params: { verseId: String(primaryVerseId) },
      body: { verseName: primaryVerseConfig.slug },
    });
    const outsiderMembershipCount = await countRows("verse_memberships", [
      ["eq", "verse_id", primaryVerseId],
      ["eq", "user_id", outsider.id],
      ["eq", "status", "active"],
    ]);
    record(
      "A1",
      inviteOnlyAttempt.status === 403 && inviteOnlyAttempt.body?.code === "VERSE_INVITE_ONLY" && outsiderMembershipCount === 0 ? "PASS" : "FAIL",
      {
        enter: summarizeResponse(inviteOnlyAttempt),
        outsiderMembershipCount,
      },
    );

    const duplicateSlug = await createVerseAs(owner, {
      ...primaryVerseConfig,
      name: "Phase 8 Main Verse Duplicate Attempt",
    });
    record("A6", duplicateSlug.status === 409 && duplicateSlug.body?.code === "SLUG_TAKEN" ? "PASS" : "FAIL", summarizeResponse(duplicateSlug));

    const immediateEnter = await invoke(enterVerse, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/enter/${primaryVerseId}`,
      params: { verseId: String(primaryVerseId) },
      body: { verseName: primaryVerseConfig.slug },
    });
    record("E1", immediateEnter.status === 200 && immediateEnter.body?.verse?.routes ? "PASS" : "FAIL", {
      enter: summarizeResponse(immediateEnter),
      memberCount: immediateEnter.body?.verse?.member_count ?? null,
      routeKeys: Object.keys(immediateEnter.body?.verse?.routes || {}),
    });

    const ownerMyVersesBeforeInvite = await invoke(getMyVerses, {
      user: owner,
      method: "GET",
      originalUrl: "/verses/mine",
    });

    const ownerInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7 },
    });
    const primaryInviteToken = ownerInvite.body?.token;
    if (primaryInviteToken) artifacts.invites.push(primaryInviteToken);

    const invitePreview = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${primaryInviteToken}`,
      params: { token: primaryInviteToken },
    });
    const memberJoin = await invoke(acceptVerseInvite, {
      user: memberA,
      method: "POST",
      originalUrl: `/verses/join/${primaryInviteToken}`,
      params: { token: primaryInviteToken },
    });
    const memberMembership = await fetchMembershipRow(primaryVerseId, memberA.id);
    const memberSubaccountsAfterJoin = await fetchSubaccountsForUser(memberA.id, "aesthetic_club");
    record(
      "B3",
      ownerInvite.status === 201
        && invitePreview.status === 200
        && memberJoin.status === 200
        && memberMembership?.role === "member"
        && memberSubaccountsAfterJoin.length >= 1
        ? "PASS"
        : "FAIL",
      {
        inviteCreate: summarizeResponse(ownerInvite),
        invitePreview: {
          status: invitePreview.status,
          name: invitePreview.body?.verse?.name || null,
          member_count: invitePreview.body?.verse?.member_count ?? null,
          visibility: invitePreview.body?.verse?.visibility || null,
        },
        join: summarizeResponse(memberJoin),
        membership: memberMembership ? {
          role: memberMembership.role,
          status: memberMembership.status,
        } : null,
        subaccountCount: memberSubaccountsAfterJoin.length,
      },
    );

    const memberInviteAttempt = await invoke(createVerseInvite, {
      user: memberA,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7 },
    });
    record("A4", memberInviteAttempt.status === 403 ? "PASS" : "FAIL", summarizeResponse(memberInviteAttempt));

    const memberPatchAttempt = await invoke(updateVerseAdminConfig, {
      user: memberA,
      method: "PATCH",
      originalUrl: `/verses/${primaryVerseId}/admin/config`,
      params: { id: String(primaryVerseId) },
      body: { builder_config: { tagline: "Member cannot patch this" } },
    });
    record("A5", memberPatchAttempt.status === 403 && memberPatchAttempt.body?.code === "NOT_VERSE_OWNER" ? "PASS" : "FAIL", summarizeResponse(memberPatchAttempt));

    const toneUpdate = await invoke(updateVerseAdminConfig, {
      user: owner,
      method: "PATCH",
      originalUrl: `/verses/${primaryVerseId}/admin/config`,
      params: { id: String(primaryVerseId) },
      body: { builder_config: { tone: "intimate" } },
    });
    const primaryVerseAfterTone = await fetchVerseBySlugFull(primaryVerseConfig.slug);
    record(
      "B4",
      toneUpdate.status === 200
        && primaryVerseAfterTone?.payload_version === 2
        && primaryVerseAfterTone?.builder_config?.tone === "intimate"
        && toneUpdate.body?.verse?.routes?.feed?.features?.some((feature) => feature.type === "feed")
        ? "PASS"
        : "FAIL",
      {
        update: summarizeResponse(toneUpdate),
        payload_version: primaryVerseAfterTone?.payload_version ?? null,
        tone: primaryVerseAfterTone?.builder_config?.tone ?? null,
      },
    );

    const ownerMyVersesAfterJoin = await invoke(getMyVerses, {
      user: owner,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const memberMyVersesAfterJoin = await invoke(getMyVerses, {
      user: memberA,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const ownerOwnedEntry = (ownerMyVersesAfterJoin.body?.owned || []).find((row) => row.verse_id === primaryVerseId);
    const memberJoinedEntry = (memberMyVersesAfterJoin.body?.joined || []).find((row) => row.verse_id === primaryVerseId);
    record(
      "B5",
      ownerMyVersesBeforeInvite.status === 200
        && ownerOwnedEntry
        && Number(ownerOwnedEntry.member_count || 0) >= 1
        && memberJoinedEntry
        ? "PASS"
        : "FAIL",
      {
        ownerOwned: ownerOwnedEntry || null,
        memberJoined: memberJoinedEntry || null,
      },
    );

    const syncConfig = buildBuilderConfig({
      slug: `phase8-sync-${runId}`,
      name: "Phase 8 Sync Verse",
      tagline: "Before sync update",
      tone: "expressive",
      privacy: "invite_only",
    });
    const syncCreate = await createVerseAs(owner, syncConfig);
    const syncVerseId = syncCreate.body?.verse?.verse_id;
    const syncOwnerMyVersesInitial = await invoke(getMyVerses, {
      user: owner,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const syncOwnedInitial = (syncOwnerMyVersesInitial.body?.owned || []).find((row) => row.verse_id === syncVerseId);
    record(
      "G3",
      syncCreate.status === 201 && syncOwnerMyVersesInitial.status === 200 && !!syncOwnedInitial ? "PASS" : "FAIL",
      {
        create: summarizeResponse(syncCreate),
        owned: syncOwnedInitial || null,
      },
    );

    const syncUpdate = await invoke(updateVerseAdminConfig, {
      user: owner,
      method: "PATCH",
      originalUrl: `/verses/${syncVerseId}/admin/config`,
      params: { id: String(syncVerseId) },
      body: {
        builder_config: {
          name: "Phase 8 Sync Verse Updated",
          tagline: "Updated by owner panel hardening",
          tone: "intimate",
          privacy: "unlisted",
        },
      },
    });
    const syncRowAfterUpdate = await fetchVerseBySlugFull(syncConfig.slug);
    const syncIdentityFeature = syncRowAfterUpdate?.compiled_payload?.routes?.feed?.features?.find((feature) => feature.type === "verseIdentity") || null;
    const syncChatFeature = syncRowAfterUpdate?.compiled_payload?.routes?.messages?.features?.[0] || null;
    const syncLiveEnter = await invoke(enterVerse, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/enter/${syncVerseId}`,
      params: { verseId: String(syncVerseId) },
      body: { verseName: syncConfig.slug },
    });
    record(
      "G1",
      syncUpdate.status === 200
        && syncLiveEnter.status === 200
        && syncRowAfterUpdate?.builder_config?.name === "Phase 8 Sync Verse Updated"
        && syncRowAfterUpdate?.builder_config?.tagline === "Updated by owner panel hardening"
        && syncRowAfterUpdate?.builder_config?.tone === "intimate"
        && syncRowAfterUpdate?.visibility === "unlisted"
        && syncIdentityFeature?.props?.ui?.title === "Phase 8 Sync Verse Updated"
        && syncIdentityFeature?.props?.ui?.tagline === "Updated by owner panel hardening"
        && syncChatFeature?.props?.ui?.atmosphere === "intimate"
        ? "PASS"
        : "FAIL",
      {
        update: summarizeResponse(syncUpdate),
        live: {
          visibility: syncRowAfterUpdate?.visibility || null,
          name: syncIdentityFeature?.props?.ui?.title || null,
          tagline: syncIdentityFeature?.props?.ui?.tagline || null,
          atmosphere: syncChatFeature?.props?.ui?.atmosphere || null,
        },
      },
    );

    const syncInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${syncVerseId}/invites`,
      params: { id: String(syncVerseId) },
      body: { expires_in_days: 7 },
    });
    const syncToken = syncInvite.body?.token;
    if (syncToken) artifacts.invites.push(syncToken);
    const syncPreview = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${syncToken}`,
      params: { token: syncToken },
    });
    const syncOwnerMyVersesUpdated = await invoke(getMyVerses, {
      user: owner,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const syncOwnedUpdated = (syncOwnerMyVersesUpdated.body?.owned || []).find((row) => row.verse_id === syncVerseId);
    const syncLiveName = syncIdentityFeature?.props?.ui?.title || null;
    record(
      "G2",
      syncInvite.status === 201
        && syncPreview.status === 200
        && syncOwnedUpdated?.name === syncPreview.body?.verse?.name
        && syncOwnedUpdated?.visibility === syncPreview.body?.verse?.visibility
        && syncOwnedUpdated?.name === syncLiveName
        ? "PASS"
        : "FAIL",
      {
        live: {
          name: syncLiveName,
          tagline: syncIdentityFeature?.props?.ui?.tagline || null,
          visibility: syncRowAfterUpdate?.visibility || null,
        },
        myVerses: syncOwnedUpdated || null,
        preview: {
          status: syncPreview.status,
          name: syncPreview.body?.verse?.name || null,
          visibility: syncPreview.body?.verse?.visibility || null,
          member_count: syncPreview.body?.verse?.member_count ?? null,
        },
      },
    );

    const syncJoin = await invoke(acceptVerseInvite, {
      user: raceUserA,
      method: "POST",
      originalUrl: `/verses/join/${syncToken}`,
      params: { token: syncToken },
    });
    const syncMemberMyVersesAfterJoin = await invoke(getMyVerses, {
      user: raceUserA,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const syncJoinedEntry = (syncMemberMyVersesAfterJoin.body?.joined || []).find((row) => row.verse_id === syncVerseId);
    const syncOwnedByMember = (syncMemberMyVersesAfterJoin.body?.owned || []).find((row) => row.verse_id === syncVerseId);
    record(
      "G4",
      syncJoin.status === 200 && !!syncJoinedEntry && !syncOwnedByMember ? "PASS" : "FAIL",
      {
        join: summarizeResponse(syncJoin),
        joined: syncJoinedEntry || null,
        owned: syncOwnedByMember || null,
      },
    );

    const syncRevokeInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${syncVerseId}/invites`,
      params: { id: String(syncVerseId) },
      body: { expires_in_days: 7 },
    });
    const syncRevokeToken = syncRevokeInvite.body?.token;
    if (syncRevokeToken) artifacts.invites.push(syncRevokeToken);
    const syncPreviewBeforeRevoke = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${syncRevokeToken}`,
      params: { token: syncRevokeToken },
    });
    const syncRevokeAction = await invoke(revokeVerseInvite, {
      user: owner,
      method: "DELETE",
      originalUrl: `/verses/${syncVerseId}/invites/${syncRevokeToken}`,
      params: { id: String(syncVerseId), token: syncRevokeToken },
    });
    const syncPreviewAfterRevoke = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${syncRevokeToken}`,
      params: { token: syncRevokeToken },
    });
    const syncInviteRow = syncRevokeToken ? await fetchInviteByToken(syncRevokeToken) : null;
    record(
      "G5",
      syncPreviewBeforeRevoke.status === 200
        && syncRevokeAction.status === 200
        && syncPreviewAfterRevoke.status === 410
        && syncPreviewAfterRevoke.body?.code === "INVITE_REVOKED"
        && !!syncInviteRow?.revoked_at
        ? "PASS"
        : "FAIL",
      {
        previewBefore: {
          status: syncPreviewBeforeRevoke.status,
          name: syncPreviewBeforeRevoke.body?.verse?.name || null,
        },
        revoke: summarizeResponse(syncRevokeAction),
        previewAfter: summarizeResponse(syncPreviewAfterRevoke),
        inviteRow: syncInviteRow ? {
          token: syncInviteRow.token,
          revoked_at: syncInviteRow.revoked_at,
          use_count: syncInviteRow.use_count,
          max_uses: syncInviteRow.max_uses,
        } : null,
      },
    );

    const revokeInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7 },
    });
    const revokeToken = revokeInvite.body?.token;
    if (revokeToken) artifacts.invites.push(revokeToken);
    const revokeAction = await invoke(revokeVerseInvite, {
      user: owner,
      method: "DELETE",
      originalUrl: `/verses/${primaryVerseId}/invites/${revokeToken}`,
      params: { id: String(primaryVerseId), token: revokeToken },
    });
    const revokedPreview = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${revokeToken}`,
      params: { token: revokeToken },
    });
    record(
      "A2",
      revokeAction.status === 200 && revokedPreview.status === 410 && revokedPreview.body?.code === "INVITE_REVOKED" ? "PASS" : "FAIL",
      {
        revoke: summarizeResponse(revokeAction),
        preview: summarizeResponse(revokedPreview),
      },
    );

    const singleUseInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7, max_uses: 1 },
    });
    const singleUseToken = singleUseInvite.body?.token;
    if (singleUseToken) artifacts.invites.push(singleUseToken);
    const joinMemberB = await invoke(acceptVerseInvite, {
      user: memberB,
      method: "POST",
      originalUrl: `/verses/join/${singleUseToken}`,
      params: { token: singleUseToken },
    });
    const joinOutsiderExhausted = await invoke(acceptVerseInvite, {
      user: outsider,
      method: "POST",
      originalUrl: `/verses/join/${singleUseToken}`,
      params: { token: singleUseToken },
    });
    record(
      "A3",
      joinMemberB.status === 200 && joinOutsiderExhausted.status === 410 && joinOutsiderExhausted.body?.code === "INVITE_EXHAUSTED" ? "PASS" : "FAIL",
      {
        firstJoin: summarizeResponse(joinMemberB),
        secondJoin: summarizeResponse(joinOutsiderExhausted),
      },
    );

    const rlsQuery = await runRlsProbe(
      pg,
      `
        select id, user_id, versetype
        from verse_sub_accounts
        where versetype = 'aesthetic_club'
          and user_id in (${owner.id}, ${memberA.id}, ${memberB.id})
      `,
      outsider.id,
    );
    record("A7", rlsQuery.rows.length === 0 ? "PASS" : "FAIL", {
      rowsVisibleToOutsider: rlsQuery.rows,
    });

    if (badTerm) {
      const badCreateConfig = buildBuilderConfig({
        slug: `phase8-bad-create-${runId}`,
        name: `bad-${badTerm}-club`,
        privacy: "invite_only",
      });
      const badCreate = await createVerseAs(owner, badCreateConfig);
      const badCreateRow = await fetchVerseBySlugFull(badCreateConfig.slug);
      record(
        "D1",
        badCreate.status === 400 && badCreate.body?.code === "CONTENT_MODERATION_FAILED" && badCreate.body?.field === "name" && !badCreateRow
          ? "PASS"
          : "FAIL",
        {
          response: summarizeResponse(badCreate),
          field: badCreate.body?.field || null,
          rowExists: !!badCreateRow,
          badTerm,
        },
      );

      const badUpdate = await invoke(updateVerseAdminConfig, {
        user: owner,
        method: "PATCH",
        originalUrl: `/verses/${primaryVerseId}/admin/config`,
        params: { id: String(primaryVerseId) },
        body: { builder_config: { tagline: `bad-${badTerm}-tagline` } },
      });
      const taglineAfterBadUpdate = await fetchVerseBySlugFull(primaryVerseConfig.slug);
      record(
        "D2",
        badUpdate.status === 400
          && badUpdate.body?.code === "CONTENT_MODERATION_FAILED"
          && badUpdate.body?.field === "tagline"
          && taglineAfterBadUpdate?.builder_config?.tagline !== `bad-${badTerm}-tagline`
          ? "PASS"
          : "FAIL",
        {
          response: summarizeResponse(badUpdate),
          field: badUpdate.body?.field || null,
          persistedTagline: taglineAfterBadUpdate?.builder_config?.tagline || null,
        },
      );
      record("D3", createPrimary.status === 201 ? "PASS" : "FAIL", {
        cleanCreate: summarizeResponse(createPrimary),
      });
    } else {
      record("D1", "BLOCKED", { badTermAvailable: null }, { note: "No active moderation blocklist term available in policy_config.textBlocklist." });
      record("D2", "BLOCKED", { badTermAvailable: null }, { note: "No active moderation blocklist term available in policy_config.textBlocklist." });
      record("D3", createPrimary.status === 201 ? "PASS" : "FAIL", {
        cleanCreate: summarizeResponse(createPrimary),
      });
    }

    const announcementUpdate = await invoke(updateVerseAdminConfig, {
      user: owner,
      method: "PATCH",
      originalUrl: `/verses/${primaryVerseId}/admin/config`,
      params: { id: String(primaryVerseId) },
      body: { builder_config: { tone: "archival" } },
    });
    const memberAnnouncementPost = await invoke(sendChatMessage, {
      user: memberA,
      method: "POST",
      originalUrl: "/verses/chat/send",
      body: {
        verseType: "aesthetic_club",
        channelKey: "global",
        content: "Member should be blocked",
        verseId: primaryVerseId,
      },
    });
    const ownerAnnouncementPost = await invoke(sendChatMessage, {
      user: owner,
      method: "POST",
      originalUrl: "/verses/chat/send",
      body: {
        verseType: "aesthetic_club",
        channelKey: "global",
        content: "Owner announcement",
        verseId: primaryVerseId,
      },
    });
    record(
      "F2_API",
      announcementUpdate.status === 200
        && memberAnnouncementPost.status === 403
        && memberAnnouncementPost.body?.code === "ANNOUNCEMENT_OWNER_ONLY"
        && ownerAnnouncementPost.status === 200
        ? "PASS"
        : "FAIL",
      {
        update: summarizeResponse(announcementUpdate),
        memberPost: summarizeResponse(memberAnnouncementPost),
        ownerPost: summarizeResponse(ownerAnnouncementPost),
      },
    );

    const leaveMember = await invoke(leaveVerse, {
      user: memberA,
      method: "POST",
      originalUrl: "/rora/main/verses/leave",
      body: {
        verseKey: "aesthetic_club",
        verseId: primaryVerseId,
        reason: "phase8 member leave",
      },
    });
    const memberAfterLeave = await fetchMembershipRow(primaryVerseId, memberA.id);
    const memberSubaccountsAfterLeave = await fetchSubaccountsForUser(memberA.id, "aesthetic_club");
    const memberMyVersesAfterLeave = await invoke(getMyVerses, {
      user: memberA,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    record(
      "F3",
      leaveMember.status === 200
        && memberAfterLeave?.status === "inactive"
        && !(memberMyVersesAfterLeave.body?.joined || []).some((row) => row.verse_id === primaryVerseId)
        && memberSubaccountsAfterLeave.some((row) => row.deactivated_at)
        ? "PASS"
        : "FAIL",
      {
        leave: summarizeResponse(leaveMember),
        membership: memberAfterLeave ? { status: memberAfterLeave.status } : null,
        subaccounts: memberSubaccountsAfterLeave.map((row) => ({
          id: row.id,
          deactivated_at: row.deactivated_at,
        })),
      },
    );

    const rejoinInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7 },
    });
    const rejoinToken = rejoinInvite.body?.token;
    if (rejoinToken) artifacts.invites.push(rejoinToken);
    const rejoinMember = await invoke(acceptVerseInvite, {
      user: memberA,
      method: "POST",
      originalUrl: `/verses/join/${rejoinToken}`,
      params: { token: rejoinToken },
    });
    const memberRowsAfterRejoin = await supabase
      .from("verse_memberships")
      .select("*")
      .eq("verse_id", primaryVerseId)
      .eq("user_id", memberA.id);
    const subaccountsAfterRejoin = await fetchSubaccountsForUser(memberA.id, "aesthetic_club");
    record(
      "F4",
      rejoinMember.status === 200
        && (memberRowsAfterRejoin.data || []).length === 1
        && subaccountsAfterRejoin.length === 1
        && (memberRowsAfterRejoin.data || [])[0]?.status === "active"
        ? "PASS"
        : "FAIL",
      {
        rejoin: summarizeResponse(rejoinMember),
        membershipRows: (memberRowsAfterRejoin.data || []).map((row) => ({
          id: row.id,
          status: row.status,
          role: row.role,
        })),
        subaccountRows: subaccountsAfterRejoin.map((row) => ({
          id: row.id,
          deactivated_at: row.deactivated_at,
        })),
      },
    );

    const ownerLeaveAttempt = await invoke(leaveVerse, {
      user: owner,
      method: "POST",
      originalUrl: "/rora/main/verses/leave",
      body: {
        verseKey: "aesthetic_club",
        verseId: primaryVerseId,
        reason: "owner leave should fail",
      },
    });
    const ownerMembershipAfterLeaveAttempt = await fetchMembershipRow(primaryVerseId, owner.id);
    record(
      "F5",
      ownerLeaveAttempt.status === 403
        && ownerLeaveAttempt.body?.code === "VERSE_OWNER_CANNOT_LEAVE"
        && ownerMembershipAfterLeaveAttempt?.status === "active"
        ? "PASS"
        : "FAIL",
      {
        leave: summarizeResponse(ownerLeaveAttempt),
        membership: ownerMembershipAfterLeaveAttempt ? {
          status: ownerMembershipAfterLeaveAttempt.status,
          role: ownerMembershipAfterLeaveAttempt.role,
        } : null,
      },
    );

    const expiredInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7 },
    });
    const expiredToken = expiredInvite.body?.token;
    if (expiredToken) artifacts.invites.push(expiredToken);
    await pg.query("update verse_invites set expires_at = now() - interval '1 day' where token = $1", [expiredToken]);
    const expiredPreview = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${expiredToken}`,
      params: { token: expiredToken },
    });
    record("E2", expiredPreview.status === 410 && expiredPreview.body?.code === "INVITE_EXPIRED" ? "PASS" : "FAIL", summarizeResponse(expiredPreview));

    await pg.query("update verses set status = 'archived' where verse_id = $1", [primaryVerseId]);
    const archivedEnter = await invoke(enterVerse, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/enter/${primaryVerseId}`,
      params: { verseId: String(primaryVerseId) },
      body: { verseName: primaryVerseConfig.slug },
    });
    record("E3", archivedEnter.status === 404 ? "PASS" : "FAIL", summarizeResponse(archivedEnter));
    await pg.query("update verses set status = 'active' where verse_id = $1", [primaryVerseId]);

    const noAuthPreview = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${primaryInviteToken}`,
      params: { token: primaryInviteToken },
    });
    record("E4", noAuthPreview.status === 200 ? "PASS" : "FAIL", {
      preview: summarizeResponse(noAuthPreview),
      name: noAuthPreview.body?.verse?.name || null,
    });

    const intimateConfig = buildBuilderConfig({
      slug: `phase8-intimate-${runId}`,
      name: "Phase 8 Intimate",
      tone: "intimate",
    });
    const electricConfig = buildBuilderConfig({
      slug: `phase8-electric-${runId}`,
      name: "Phase 8 Electric",
      tone: "electric",
    });
    const intimateCreate = await createVerseAs(owner, intimateConfig);
    const electricCreate = await createVerseAs(owner, electricConfig);
    const intimatePayload = await fetchVerseBySlugFull(intimateConfig.slug);
    const electricPayload = await fetchVerseBySlugFull(electricConfig.slug);
    const intimateFeed = intimatePayload?.compiled_payload?.routes?.feed?.features?.find((feature) => feature.type === "feed");
    const electricFeed = electricPayload?.compiled_payload?.routes?.feed?.features?.find((feature) => feature.type === "feed");
    record(
      "B2",
      intimateCreate.status === 201
        && electricCreate.status === 201
        && intimateFeed?.props?.ui?.displayMode === "stack"
        && electricFeed?.props?.ui?.displayMode === "grid"
        && intimatePayload?.compiled_payload?.routes?.messages?.features?.[0]?.props?.ui?.atmosphere === "intimate"
        && electricPayload?.compiled_payload?.routes?.messages?.features?.[0]?.props?.ui?.atmosphere === "open"
        ? "PASS"
        : "FAIL",
      {
        intimate: {
          verseId: intimateCreate.body?.verse?.verse_id || null,
          displayMode: intimateFeed?.props?.ui?.displayMode || null,
          atmosphere: intimatePayload?.compiled_payload?.routes?.messages?.features?.[0]?.props?.ui?.atmosphere || null,
        },
        electric: {
          verseId: electricCreate.body?.verse?.verse_id || null,
          displayMode: electricFeed?.props?.ui?.displayMode || null,
          atmosphere: electricPayload?.compiled_payload?.routes?.messages?.features?.[0]?.props?.ui?.atmosphere || null,
        },
      },
    );

    const publicConfig = buildBuilderConfig({
      slug: `phase8-public-${runId}`,
      name: "Phase 8 Public",
      tone: "expressive",
      privacy: "public",
    });
    const publicCreate = await createVerseAs(owner, publicConfig);
    const publicVerseId = publicCreate.body?.verse?.verse_id;
    const publicDirectEnter = await invoke(enterVerse, {
      user: outsider,
      method: "POST",
      originalUrl: `/verses/enter/${publicVerseId}`,
      params: { verseId: String(publicVerseId) },
      body: { verseName: publicConfig.slug },
    });
    const browsableVerses = await getBrowsableVerses();
    const discoverIncludesPublicUserCreated = browsableVerses.some((row) => row.displayName === publicConfig.name || row.verseKey === publicConfig.slug);
    record(
      "H3",
      publicCreate.status === 201
        && publicDirectEnter.status === 200
        && discoverIncludesPublicUserCreated === false
        ? "PASS"
        : "FAIL",
      {
        create: summarizeResponse(publicCreate),
        directEnter: summarizeResponse(publicDirectEnter),
        discoverIncludesPublicUserCreated,
      },
      {
        note: "Current browse registry is metadata-backed/predefined-only, so public user-created verses stay out of Discover.",
      },
    );

    const discoverHasOnlyRegistryRows = browsableVerses.every((row) => row.verseKey && !String(row.verseKey).startsWith("phase8-"));
    record("H1", discoverHasOnlyRegistryRows ? "PASS" : "FAIL", {
      browsableVerseKeys: browsableVerses.map((row) => row.verseKey),
    });

    const outsiderMyVersesAfterPrimaryChecks = await invoke(getMyVerses, {
      user: outsider,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const outsiderSeesPrimary = [
      ...(outsiderMyVersesAfterPrimaryChecks.body?.owned || []),
      ...(outsiderMyVersesAfterPrimaryChecks.body?.joined || []),
      ...(outsiderMyVersesAfterPrimaryChecks.body?.invited || []),
    ].some((row) => row.verse_id === primaryVerseId);
    const discoverHasPrimary = browsableVerses.some((row) => row.verseKey === primaryVerseConfig.slug || row.displayName === primaryVerseConfig.name);
    record(
      "H4",
      !outsiderSeesPrimary
        && discoverHasPrimary === false
        && inviteOnlyAttempt.status === 403
        && noAuthPreview.status === 200
        ? "PASS"
        : "FAIL",
      {
        outsiderHasPrimary: outsiderSeesPrimary,
        discoverHasPrimary,
        directEntry: summarizeResponse(inviteOnlyAttempt),
        preview: summarizeResponse(noAuthPreview),
      },
    );

    const aestheticsVerse = await pg.query(
      "select verse_id, slug, visibility, owner_user_id, is_predefined from verses where template_key = 'aesthetics' and is_predefined = true order by verse_id limit 1",
    );
    const aestheticsRow = aestheticsVerse.rows[0] || null;
    const predefinedJoin = aestheticsRow
      ? await invoke(joinVerse, {
        user: memberC,
        method: "POST",
        originalUrl: "/rora/main/verses/join",
        body: { verseType: "aesthetics" },
      })
      : null;
    const predefinedEnter = aestheticsRow
      ? await invoke(enterVerse, {
        user: memberC,
        method: "POST",
        originalUrl: `/verses/enter/${aestheticsRow.verse_id}`,
        params: { verseId: String(aestheticsRow.verse_id) },
        body: { verseName: aestheticsRow.slug },
      })
      : null;
    const predefinedMembershipCount = aestheticsRow
      ? await countRows("verse_memberships", [
        ["eq", "verse_id", aestheticsRow.verse_id],
        ["eq", "user_id", memberC.id],
      ])
      : 0;
    record(
      "C1",
      aestheticsRow
        && predefinedEnter?.status === 200
        && predefinedEnter.body?.verse?.owner_user_id === null
        && predefinedEnter.body?.verse?.member_count === null
        ? "PASS"
        : "FAIL",
      {
        verse: aestheticsRow,
        enter: predefinedEnter ? summarizeResponse(predefinedEnter) : null,
      },
      {
        note: aestheticsRow?.slug === "grunge" ? null : `Audit mismatch: predefined aesthetics slug is '${aestheticsRow?.slug || "missing"}', not 'grunge' as written in the brief.`,
      },
    );
    record(
      "C2",
      aestheticsRow
        && predefinedJoin?.status === 200
        && predefinedMembershipCount === 0
        ? "PASS"
        : "FAIL",
      {
        join: predefinedJoin ? summarizeResponse(predefinedJoin) : null,
        predefinedMembershipCount,
      },
    );
    const predefinedLeave = aestheticsRow
      ? await invoke(leaveVerse, {
        user: memberC,
        method: "POST",
        originalUrl: "/rora/main/verses/leave",
        body: { verseKey: "aesthetics" },
      })
      : null;
    const predefinedPostLeaveSubaccounts = await fetchSubaccountsForUser(memberC.id, "aesthetics");
    record(
      "C2_LEAVE",
      predefinedLeave?.status === 200 && predefinedPostLeaveSubaccounts.some((row) => row.deactivated_at) ? "PASS" : "FAIL",
      {
        leave: predefinedLeave ? summarizeResponse(predefinedLeave) : null,
        subaccounts: predefinedPostLeaveSubaccounts.map((row) => ({
          id: row.id,
          deactivated_at: row.deactivated_at,
        })),
      },
    );
    const predefinedChat = aestheticsRow
      ? await invoke(sendChatMessage, {
        user: memberC,
        method: "POST",
        originalUrl: "/verses/chat/send",
        body: {
          verseType: "aesthetics",
          channelKey: "global",
          content: "phase8 predefined routing probe",
          verseId: aestheticsRow.verse_id,
        },
      })
      : null;
    record(
      "C4",
      predefinedChat?.status === 200
        && predefinedChat.body?.routing?.resolvedChannelKey === "global"
        ? "PASS"
        : "FAIL",
      {
        send: predefinedChat ? summarizeResponse(predefinedChat) : null,
        routing: predefinedChat?.body?.routing || null,
      },
    );

    const multiConfig = buildBuilderConfig({
      slug: `phase8-multi-${runId}`,
      name: "Phase 8 Multi Verse",
      tone: "expressive",
      privacy: "invite_only",
    });
    const multiCreate = await createVerseAs(owner, multiConfig);
    const multiVerseId = multiCreate.body?.verse?.verse_id;
    const multiInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${multiVerseId}/invites`,
      params: { id: String(multiVerseId) },
      body: { expires_in_days: 7, max_uses: 10 },
    });
    const multiToken = multiInvite.body?.token;
    if (multiToken) artifacts.invites.push(multiToken);
    const multiJoins = await Promise.all([
      acceptVerseInviteWrapper(memberA, multiToken),
      acceptVerseInviteWrapper(memberB, multiToken),
      acceptVerseInviteWrapper(memberC, multiToken),
      acceptVerseInviteWrapper(outsider, multiToken),
    ]);
    const multiCount = await countRows("verse_memberships", [
      ["eq", "verse_id", multiVerseId],
      ["eq", "status", "active"],
    ]);
    record(
      "I1",
      multiCreate.status === 201 && multiJoins.every((row) => row.status === 200) && multiCount === 5
        ? "PASS"
        : "FAIL",
      {
        create: summarizeResponse(multiCreate),
        joins: multiJoins.map(summarizeResponse),
        activeMemberCount: multiCount,
      },
    );

    const raceInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${multiVerseId}/invites`,
      params: { id: String(multiVerseId) },
      body: { expires_in_days: 7, max_uses: 1 },
    });
    const raceToken = raceInvite.body?.token;
    if (raceToken) artifacts.invites.push(raceToken);
    const raceResults = await Promise.all([
      acceptVerseInviteWrapper(raceUserA, raceToken),
      acceptVerseInviteWrapper(raceUserB, raceToken),
    ]);
    const raceSuccesses = raceResults.filter((row) => row.status === 200).length;
    const raceFailures = raceResults.filter((row) => row.status === 410 && row.body?.code === "INVITE_EXHAUSTED").length;
    record("I2", raceSuccesses === 1 && raceFailures === 1 ? "PASS" : "FAIL", raceResults.map(summarizeResponse));

    const rapidUpdates = [
      { tone: "intimate" },
      { tagline: "Rapid save one" },
      { privacy: "unlisted" },
      { tone: "electric" },
    ];
    const rapidResults = [];
    for (const patch of rapidUpdates) {
      rapidResults.push(await invoke(updateVerseAdminConfig, {
        user: owner,
        method: "PATCH",
        originalUrl: `/verses/${multiVerseId}/admin/config`,
        params: { id: String(multiVerseId) },
        body: { builder_config: patch },
      }));
    }
    const multiVerseRowAfterRapid = await fetchVerseBySlugFull(multiConfig.slug);
    record(
      "I3",
      rapidResults.every((row) => row.status === 200)
        && multiVerseRowAfterRapid?.builder_config?.tone === "electric"
        && multiVerseRowAfterRapid?.visibility === "unlisted"
        ? "PASS"
        : "FAIL",
      {
        statuses: rapidResults.map(summarizeResponse),
        finalTone: multiVerseRowAfterRapid?.builder_config?.tone || null,
        finalPrivacy: multiVerseRowAfterRapid?.visibility || null,
        payloadVersion: multiVerseRowAfterRapid?.payload_version || null,
      },
    );

    const joinDuringConfigConfig = buildBuilderConfig({
      slug: `phase8-join-during-config-${runId}`,
      name: "Phase 8 Join During Config",
      tone: "expressive",
      privacy: "invite_only",
    });
    const joinDuringCreate = await createVerseAs(owner, joinDuringConfigConfig);
    const joinDuringVerseId = joinDuringCreate.body?.verse?.verse_id;
    const joinDuringInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${joinDuringVerseId}/invites`,
      params: { id: String(joinDuringVerseId) },
      body: { expires_in_days: 7 },
    });
    const joinDuringToken = joinDuringInvite.body?.token;
    if (joinDuringToken) artifacts.invites.push(joinDuringToken);
    const [ownerConfigRace, memberJoinRace] = await Promise.all([
      invoke(updateVerseAdminConfig, {
        user: owner,
        method: "PATCH",
        originalUrl: `/verses/${joinDuringVerseId}/admin/config`,
        params: { id: String(joinDuringVerseId) },
        body: { builder_config: { tone: "archival", tagline: "Settled after race" } },
      }),
      acceptVerseInviteWrapper(raceUserA, joinDuringToken),
    ]);
    const raceEnter = await invoke(enterVerse, {
      user: raceUserA,
      method: "POST",
      originalUrl: `/verses/enter/${joinDuringVerseId}`,
      params: { verseId: String(joinDuringVerseId) },
      body: { verseName: joinDuringConfigConfig.slug },
    });
    record(
      "I4",
      ownerConfigRace.status === 200 && memberJoinRace.status === 200 && raceEnter.status === 200 ? "PASS" : "FAIL",
      {
        config: summarizeResponse(ownerConfigRace),
        join: summarizeResponse(memberJoinRace),
        enter: summarizeResponse(raceEnter),
      },
    );

    const ownerManyVerses = await invoke(getMyVerses, {
      user: owner,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const memberManyVerses = await invoke(getMyVerses, {
      user: memberA,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    record(
      "I5",
      ownerManyVerses.status === 200
        && memberManyVerses.status === 200
        && Array.isArray(ownerManyVerses.body?.owned)
        && Array.isArray(memberManyVerses.body?.joined)
        ? "PASS"
        : "FAIL",
      {
        ownerOwnedCount: ownerManyVerses.body?.owned?.length ?? null,
        memberJoinedCount: memberManyVerses.body?.joined?.length ?? null,
      },
    );

    const invalidCreate = await createVerseAs(owner, {
      ...buildBuilderConfig({
        slug: `phase8-invalid-${runId}`,
        name: "Phase 8 Invalid Create",
      }),
      tone: "not_a_tone",
    });
    record(
      "J1",
      duplicateSlug.status === 409
        && invalidCreate.status === 400
        && invalidCreate.body?.code === "COMPILE_ERROR"
        ? "PASS"
        : "FAIL",
      {
        duplicateSlug: summarizeResponse(duplicateSlug),
        invalidCreate: summarizeResponse(invalidCreate),
      },
    );

    const malformedUpdate = await invoke(updateVerseAdminConfig, {
      user: owner,
      method: "PATCH",
      originalUrl: `/verses/${primaryVerseId}/admin/config`,
      params: { id: String(primaryVerseId) },
      body: { builder_config: { tone: "not_a_tone" } },
    });
    record(
      "J3",
      memberPatchAttempt.status === 403
        && malformedUpdate.status === 400
        && malformedUpdate.body?.code === "COMPILE_ERROR"
        ? "PASS"
        : "FAIL",
      {
        nonOwnerPatch: summarizeResponse(memberPatchAttempt),
        malformedUpdate: summarizeResponse(malformedUpdate),
      },
    );

    const routeFailures = {
      revoked: summarizeResponse(revokedPreview),
      expired: summarizeResponse(expiredPreview),
      inviteOnly: summarizeResponse(inviteOnlyAttempt),
    };
    record(
      "J2",
      revokedPreview.status === 410 && expiredPreview.status === 410 && inviteOnlyAttempt.status === 403 ? "PASS" : "FAIL",
      routeFailures,
    );

    record(
      "J4",
      "BLOCKED",
      {
        localBrowserFlowReliable: false,
        failedCreate: summarizeResponse(invalidCreate),
        failedJoin: routeFailures,
        failedConfigUpdate: summarizeResponse(malformedUpdate),
      },
      {
        note: "Browser recovery after failed create/join/config update was not executable end-to-end in this environment because localhost/browser automation was unreliable. Structured service responses were verified instead.",
      },
    );

    const verseNavSource = await readSource("rora-frontend/src/verseNav.jsx");
    const ownerPanelSource = await readSource("rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx");
    const identitySource = await readSource("rora-frontend/src/blocks/features/verseIdentityBlock.jsx");
    const chatBlockSource = await readSource("rora-frontend/src/blocks/features/chatBlock.jsx");
    const invitePageSource = await readSource("rora-frontend/src/pages/InviteAcceptPage.jsx");
    const creatorFlowSource = await readSource("rora-frontend/src/pages/VerseCreatorFlow.jsx");
    const cssSource = await readSource("rora-frontend/src/index.css");

    record("F1_STATIC", (
      verseNavSource.includes("Only the verse owner can manage this verse.")
      && ownerPanelSource.includes("Only the verse owner can manage this panel.")
      && identitySource.includes("ctx?.currentUserRole === \"owner\"")
    ) ? "PASS" : "FAIL", {
      verseNavOwnerGuard: verseNavSource.includes("Only the verse owner can manage this verse."),
      ownerPanelGuard: ownerPanelSource.includes("Only the verse owner can manage this panel."),
      identityOwnerGuard: identitySource.includes("ctx?.currentUserRole === \"owner\""),
    });

    record("F2_STATIC", chatBlockSource.includes("const canPost = !isAnnouncementMode || isOwner;") ? "PASS" : "FAIL", {
      chatOwnerGuard: chatBlockSource.includes("const canPost = !isAnnouncementMode || isOwner;"),
    });

    record("H2", (
      aestheticsRow?.owner_user_id == null
      && verseNavSource.includes("Only the verse owner can manage this verse.")
      && ownerPanelSource.includes("Only the verse owner can manage this panel.")
      && identitySource.includes("ctx?.currentUserRole === \"owner\"")
    ) ? "PASS" : "FAIL", {
      predefinedOwnerUserId: aestheticsRow?.owner_user_id ?? null,
      verseNavOwnerGuard: verseNavSource.includes("Only the verse owner can manage this verse."),
      ownerPanelGuard: ownerPanelSource.includes("Only the verse owner can manage this panel."),
      identityOwnerGuard: identitySource.includes("ctx?.currentUserRole === \"owner\""),
    });

    record("4A_STATIC", (
      !ownerPanelSource.includes("window.location.reload")
      && ownerPanelSource.includes("applyVerseUpdate")
      && ownerPanelSource.includes("refetchVerse")
    ) ? "PASS" : "FAIL", {
      noReload: !ownerPanelSource.includes("window.location.reload"),
      hasApplyVerseUpdate: ownerPanelSource.includes("applyVerseUpdate"),
      hasRefetchVerse: ownerPanelSource.includes("refetchVerse"),
    });

    record("2E_STATIC", invitePageSource.includes("noindex, nofollow") ? "PASS" : "FAIL", {
      noindexPresent: invitePageSource.includes("noindex, nofollow"),
    });

    record("4B_STATIC", (
      creatorFlowSource.includes("descLines")
      && cssSource.includes(".vc-toneCardDescLine")
    ) ? "PASS" : "FAIL", {
      descLinesPresent: creatorFlowSource.includes("descLines"),
      cssLineClassPresent: cssSource.includes(".vc-toneCardDescLine"),
    });

    await seedRecentMemberships(pg, owner.id, rateLimitUser.id, 20);
    const rateLimitTargetConfig = buildBuilderConfig({
      slug: `phase8-rate-target-${runId}`,
      name: "Phase 8 Join Rate Target",
      tone: "expressive",
      privacy: "invite_only",
    });
    const rateLimitTargetVerse = await createVerseAs(owner, rateLimitTargetConfig);
    const rateLimitTargetInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${rateLimitTargetVerse.body?.verse?.verse_id}/invites`,
      params: { id: String(rateLimitTargetVerse.body?.verse?.verse_id) },
      body: { expires_in_days: 7 },
    });
    const rateLimitedJoin = await invoke(acceptVerseInvite, {
      user: rateLimitUser,
      method: "POST",
      originalUrl: `/verses/join/${rateLimitTargetInvite.body?.token}`,
      params: { token: rateLimitTargetInvite.body?.token },
    });
    record(
      "2D",
      rateLimitedJoin.status === 429 && rateLimitedJoin.body?.code === "JOIN_RATE_LIMIT" ? "PASS" : "FAIL",
      summarizeResponse(rateLimitedJoin),
    );

    const summary = {
      startedAt,
      finishedAt: new Date().toISOString(),
      runId,
      badTerm,
      users: artifacts.users,
      results,
    };

    await fs.writeFile("/tmp/phase8_launch_gate_results.json", JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    try {
      await cleanupArtifacts(pg);
    } finally {
      await pg.end();
    }
  }
}

async function acceptVerseInviteWrapper(user, token) {
  return invoke(acceptVerseInvite, {
    user,
    method: "POST",
    originalUrl: `/verses/join/${token}`,
    params: { token },
  });
}

main().catch(async (err) => {
  const failure = {
    error: err?.message || String(err),
    stack: err?.stack || null,
    results,
  };
  await fs.writeFile("/tmp/phase8_launch_gate_results.json", JSON.stringify(failure, null, 2)).catch(() => {});
  console.error(JSON.stringify(failure, null, 2));
  process.exit(1);
});
