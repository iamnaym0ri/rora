import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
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
  verse as enterVerse,
  sendChatMessage,
} from "../verseArch/verseService.js";
import { joinVerse, leaveVerse } from "../roraArch/services/verseHubService.js";
import {
  getPolicyConfig,
  invalidatePolicyCache,
} from "../moderationArch/moderation/policyService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

const runId = `${Date.now()}`;
const results = [];
const artifacts = {
  users: [],
  verses: [],
  invites: [],
  chatMessageIds: [],
};

function record(id, status, actual, extra = {}) {
  results.push({ id, status, actual, ...extra });
}

function makeReqRes({
  user = null,
  body = {},
  params = {},
  query = {},
  method = "POST",
  originalUrl = "/",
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
  };

  if (user) req.session.user = user;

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

function summarizeResponse(result) {
  return {
    status: result?.status ?? null,
    code: result?.body?.code || null,
    error: result?.body?.error || result?.body?.message || null,
    traceId: result?.body?.traceId || null,
  };
}

async function readSource(relativePath) {
  return fs.readFile(path.resolve(REPO_ROOT, relativePath), "utf8");
}

async function createUser(label) {
  const username = `phase85_${label}_${runId}`.slice(0, 30);
  const email = `${username}@example.com`;
  const password = `Phase85!${runId}${label}`;
  const result = await invoke(registerUserService, {
    method: "POST",
    originalUrl: "/rora/main/register",
    body: {
      username,
      email,
      password,
      name: `Phase85 ${label}`,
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

async function createPgClient() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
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

async function fetchInviteByToken(token) {
  const { data, error } = await supabase
    .from("verse_invites")
    .select("*")
    .eq("token", token)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function countRows(table, filters = []) {
  let query = supabase.from(table).select("*", { count: "exact", head: true });
  for (const filter of filters) {
    const [kind, ...rest] = filter;
    if (kind === "eq") query = query.eq(rest[0], rest[1]);
    if (kind === "gt") query = query.gt(rest[0], rest[1]);
  }
  const { count, error } = await query;
  if (error) throw error;
  return count || 0;
}

async function fetchModerationState(subjectType, subjectId) {
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("*")
    .eq("subject_type", subjectType)
    .eq("subject_id", String(subjectId))
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function pollForModerationState(subjectType, subjectId, timeoutMs = 4000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const row = await fetchModerationState(subjectType, subjectId);
    if (row) return row;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return null;
}

async function cleanupArtifacts(client) {
  const chatMessageIds = artifacts.chatMessageIds.filter(Boolean);
  if (chatMessageIds.length > 0) {
    await client.query(
      "delete from moderation_subject_state where subject_type = 'verse_chat_message' and subject_id = any($1::text[])",
      [chatMessageIds.map(String)],
    ).catch(() => {});
    await client.query(
      "delete from verse_chat_messages where id = any($1::bigint[])",
      [chatMessageIds],
    ).catch(() => {});
  }

  const verseIds = [...new Set(artifacts.verses.map((v) => v.id))].filter(Boolean);
  if (verseIds.length > 0) {
    await client.query("delete from verse_invites where verse_id = any($1::bigint[])", [verseIds]).catch(() => {});
    await client.query("delete from verse_memberships where verse_id = any($1::bigint[])", [verseIds]).catch(() => {});
    await client.query(
      "delete from verse_chat_presence where split_part(channel_key, ':', 1) ~ '^[0-9]+$' and split_part(channel_key, ':', 1)::bigint = any($1::bigint[])",
      [verseIds],
    ).catch(() => {});
    await client.query("delete from verses where verse_id = any($1::bigint[])", [verseIds]).catch(() => {});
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

async function withTemporaryModerationProbes(client, fn) {
  const { rows } = await client.query(
    "select id, policy_config from moderation_policy_versions where is_active = true limit 1",
  );
  if (!rows.length) {
    throw new Error("No active moderation policy found");
  }

  const activePolicy = rows[0];
  const originalPolicyConfig = activePolicy.policy_config || {};
  const tempTerm = `phase85_mod_probe_${runId}`;
  const floorPattern = `phase85_floor_probe_${runId}`;
  const nextBlocklist = Array.isArray(originalPolicyConfig.textBlocklist)
    ? originalPolicyConfig.textBlocklist.slice()
    : [];
  nextBlocklist.push({
    term: tempTerm,
    reason: "other",
    confidence: 0.95,
  });
  const nextAutoRemovePatterns = Array.isArray(originalPolicyConfig.autoRemovePatterns)
    ? originalPolicyConfig.autoRemovePatterns.slice()
    : [];
  nextAutoRemovePatterns.push(floorPattern);

  const patchedPolicyConfig = {
    ...originalPolicyConfig,
    textBlocklist: nextBlocklist,
    autoRemovePatterns: nextAutoRemovePatterns,
  };

  await client.query(
    "update moderation_policy_versions set policy_config = $2::jsonb where id = $1",
    [activePolicy.id, JSON.stringify(patchedPolicyConfig)],
  );
  invalidatePolicyCache();

  try {
    return await fn({ badTerm: tempTerm, floorPattern });
  } finally {
    await client.query(
      "update moderation_policy_versions set policy_config = $2::jsonb where id = $1",
      [activePolicy.id, JSON.stringify(originalPolicyConfig)],
    );
    invalidatePolicyCache();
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

async function main() {
  const startedAt = new Date().toISOString();
  const pg = await createPgClient();

  try {
    const [
      owner,
      memberA,
      memberB,
      memberC,
      outsider,
      raceUserA,
      raceUserB,
      singleUserA,
      singleUserB,
    ] = await Promise.all([
      createUser("owner"),
      createUser("membera"),
      createUser("memberb"),
      createUser("memberc"),
      createUser("outsider"),
      createUser("racea"),
      createUser("raceb"),
      createUser("singlea"),
      createUser("singleb"),
    ]);

    const initialPolicyConfig = await getPolicyConfig();

    const primaryVerseConfig = buildBuilderConfig({
      slug: `phase85-primary-${runId}`,
      name: "Phase 8.5 Primary Verse",
      privacy: "invite_only",
      tagline: "owner-governed by default",
    });
    const primaryCreate = await createVerseAs(owner, primaryVerseConfig);
    const primaryVerseId = primaryCreate.body?.verse?.verse_id;

    const primaryInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${primaryVerseId}/invites`,
      params: { id: String(primaryVerseId) },
      body: { expires_in_days: 7, max_uses: 20 },
    });
    const primaryToken = primaryInvite.body?.token;
    if (primaryToken) artifacts.invites.push(primaryToken);

    const primaryJoin = await acceptVerseInviteWrapper(memberA, primaryToken);

    const predefinedRows = await pg.query(
      "select verse_id, slug, template_key, owner_user_id, is_predefined from verses where template_key = 'aesthetics' and is_predefined = true order by verse_id asc limit 1",
    );
    const aestheticsRow = predefinedRows.rows[0] || null;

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
    const predefinedChat = aestheticsRow
      ? await invoke(sendChatMessage, {
        user: memberC,
        method: "POST",
        originalUrl: "/verses/chat/send",
        body: {
          verseType: "aesthetics",
          channelKey: "global",
          content: `phase85 predefined routing probe ${runId}`,
          verseId: aestheticsRow.verse_id,
        },
      })
      : null;
    const predefinedChatId = predefinedChat?.body?.message?.id || null;
    if (predefinedChatId) artifacts.chatMessageIds.push(predefinedChatId);
    const predefinedResolvedChannel = predefinedChat?.body?.routing?.resolvedChannelKey || null;
    record(
      "R2",
      predefinedChat?.status === 200
        && typeof predefinedResolvedChannel === "string"
        && !predefinedResolvedChannel.startsWith(`${aestheticsRow?.verse_id}:`)
        ? "PASS"
        : "FAIL",
      {
        send: predefinedChat ? summarizeResponse(predefinedChat) : null,
        resolvedChannelKey: predefinedResolvedChannel,
      },
      {
        note: predefinedResolvedChannel
          ? `Corrected truth: predefined aesthetics chat resolved to '${predefinedResolvedChannel}' during this run; the important invariant is that no user-created verse-id prefix leaked into the channel key.`
          : null,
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

    record(
      "R1",
      aestheticsRow
        && predefinedEnter?.status === 200
        && predefinedMembershipCount === 0
        && predefinedLeave?.status === 200
        ? "PASS"
        : "FAIL",
      {
        join: predefinedJoin ? summarizeResponse(predefinedJoin) : null,
        enter: predefinedEnter ? summarizeResponse(predefinedEnter) : null,
        predefinedMembershipCount,
        leave: predefinedLeave ? summarizeResponse(predefinedLeave) : null,
      },
    );

    const multiConfig = buildBuilderConfig({
      slug: `phase85-multi-${runId}`,
      name: "Phase 8.5 Multi Verse",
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

    const concurrentMultiJoins = await Promise.all([
      acceptVerseInviteWrapper(memberA, multiToken),
      acceptVerseInviteWrapper(memberB, multiToken),
      acceptVerseInviteWrapper(memberC, multiToken),
      acceptVerseInviteWrapper(outsider, multiToken),
    ]);
    const sequentialMultiJoins = [
      await acceptVerseInviteWrapper(raceUserA, multiToken),
      await acceptVerseInviteWrapper(raceUserB, multiToken),
    ];
    const multiInviteRow = await fetchInviteByToken(multiToken);
    const multiActiveMemberCount = await countRows("verse_memberships", [
      ["eq", "verse_id", multiVerseId],
      ["eq", "status", "active"],
    ]);

    record(
      "R3",
      multiCreate.status === 201
        && concurrentMultiJoins.every((row) => row.status === 200)
        && sequentialMultiJoins.every((row) => row.status === 200)
        && multiInviteRow?.use_count === 6
        && multiActiveMemberCount === 7
        ? "PASS"
        : "FAIL",
      {
        create: summarizeResponse(multiCreate),
        concurrentJoins: concurrentMultiJoins.map(summarizeResponse),
        sequentialJoins: sequentialMultiJoins.map(summarizeResponse),
        inviteUseCount: multiInviteRow?.use_count ?? null,
        activeMemberCount: multiActiveMemberCount,
      },
    );

    const singleUseInvite = await invoke(createVerseInvite, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/${multiVerseId}/invites`,
      params: { id: String(multiVerseId) },
      body: { expires_in_days: 7, max_uses: 1 },
    });
    const singleUseToken = singleUseInvite.body?.token;
    if (singleUseToken) artifacts.invites.push(singleUseToken);
    const singleUseRace = await Promise.all([
      acceptVerseInviteWrapper(singleUserA, singleUseToken),
      acceptVerseInviteWrapper(singleUserB, singleUseToken),
    ]);
    const singleUseSuccessCount = singleUseRace.filter((row) => row.status === 200).length;
    const singleUseFailureCount = singleUseRace.filter(
      (row) => row.status === 410 && row.body?.code === "INVITE_EXHAUSTED",
    ).length;
    const singleUseInviteRow = await fetchInviteByToken(singleUseToken);

    record(
      "R4",
      singleUseSuccessCount === 1
        && singleUseFailureCount === 1
        && singleUseInviteRow?.use_count === 1
        ? "PASS"
        : "FAIL",
      {
        invite: summarizeResponse(singleUseInvite),
        race: singleUseRace.map(summarizeResponse),
        inviteUseCount: singleUseInviteRow?.use_count ?? null,
      },
    );

    await withTemporaryModerationProbes(pg, async ({ badTerm, floorPattern }) => {
      const badCreateConfig = buildBuilderConfig({
        slug: `phase85-bad-create-${runId}`,
        name: `bad-${badTerm}-club`,
        privacy: "invite_only",
      });
      const badCreate = await createVerseAs(owner, badCreateConfig);
      const badCreateRow = await fetchVerseBySlugFull(badCreateConfig.slug);

      const badUpdate = await invoke(updateVerseAdminConfig, {
        user: owner,
        method: "PATCH",
        originalUrl: `/verses/${primaryVerseId}/admin/config`,
        params: { id: String(primaryVerseId) },
        body: { builder_config: { tagline: `bad-${badTerm}-tagline` } },
      });
      const taglineAfterBadUpdate = await fetchVerseBySlugFull(primaryVerseConfig.slug);

      record(
        "R5",
        badCreate.status === 400
          && badCreate.body?.code === "CONTENT_MODERATION_FAILED"
          && badCreate.body?.field === "name"
          && !badCreateRow
          && badUpdate.status === 400
          && badUpdate.body?.code === "CONTENT_MODERATION_FAILED"
          && badUpdate.body?.field === "tagline"
          && taglineAfterBadUpdate?.builder_config?.tagline !== `bad-${badTerm}-tagline`
          ? "PASS"
          : "FAIL",
        {
          badTerm,
          create: summarizeResponse(badCreate),
          createRowExists: !!badCreateRow,
          update: summarizeResponse(badUpdate),
          persistedTagline: taglineAfterBadUpdate?.builder_config?.tagline || null,
        },
      );

      const offAssistChat = await invoke(sendChatMessage, {
        user: owner,
        method: "POST",
        originalUrl: "/verses/chat/send",
        body: {
          verseType: "aesthetic_club",
          channelKey: "global",
          content: `ordinary ${badTerm} chat while assist off`,
          verseId: primaryVerseId,
        },
      });
      const offAssistChatId = offAssistChat.body?.message?.id || null;
      if (offAssistChatId) artifacts.chatMessageIds.push(offAssistChatId);
      const offAssistState = offAssistChatId
        ? await pollForModerationState("verse_chat_message", offAssistChatId, 1000)
        : null;
      const offAssistFloorChat = await invoke(sendChatMessage, {
        user: owner,
        method: "POST",
        originalUrl: "/verses/chat/send",
        body: {
          verseType: "aesthetic_club",
          channelKey: "global",
          content: `platform floor ${floorPattern} while assist off`,
          verseId: primaryVerseId,
        },
      });
      const offAssistFloorChatId = offAssistFloorChat.body?.message?.id || null;
      if (offAssistFloorChatId) artifacts.chatMessageIds.push(offAssistFloorChatId);
      const offAssistFloorState = offAssistFloorChatId
        ? await pollForModerationState("verse_chat_message", offAssistFloorChatId, 10000)
        : null;

      const enableAssist = await invoke(updateVerseAdminConfig, {
        user: owner,
        method: "PATCH",
        originalUrl: `/verses/${primaryVerseId}/admin/config`,
        params: { id: String(primaryVerseId) },
        body: {
          governance: {
            moderation: {
              roraAssist: "on",
            },
          },
        },
      });

      const onAssistChat = await invoke(sendChatMessage, {
        user: owner,
        method: "POST",
        originalUrl: "/verses/chat/send",
        body: {
          verseType: "aesthetic_club",
          channelKey: "global",
          content: `ordinary ${badTerm} chat while assist on`,
          verseId: primaryVerseId,
        },
      });
      const onAssistChatId = onAssistChat.body?.message?.id || null;
      if (onAssistChatId) artifacts.chatMessageIds.push(onAssistChatId);
      const onAssistState = onAssistChatId
        ? await pollForModerationState("verse_chat_message", onAssistChatId, 10000)
        : null;

      record(
        "R6",
        offAssistChat.status === 200
          && !offAssistState
          && offAssistFloorChat.status === 200
          && offAssistFloorState
          && offAssistFloorState.decision_state !== "clean"
          && enableAssist.status === 200
          && enableAssist.body?.verse?.governance?.moderation?.roraAssist === "on"
          && onAssistChat.status === 200
          && onAssistState
          && onAssistState.decision_state !== "clean"
          ? "PASS"
          : "FAIL",
        {
          assistOffMessage: summarizeResponse(offAssistChat),
          assistOffModerationState: offAssistState,
          assistOffPlatformFloorMessage: summarizeResponse(offAssistFloorChat),
          assistOffPlatformFloorState: offAssistFloorState,
          enableAssist: summarizeResponse(enableAssist),
          assistOnMessage: summarizeResponse(onAssistChat),
          assistOnModerationState: onAssistState,
        },
      );
    });

    const invalidCreate = await createVerseAs(owner, {
      ...buildBuilderConfig({
        slug: `phase85-invalid-${runId}`,
        name: "Phase 8.5 Invalid Create",
      }),
      tone: "not_a_tone",
    });
    const failedJoin = await acceptVerseInviteWrapper(singleUserB, singleUseToken);
    const malformedUpdate = await invoke(updateVerseAdminConfig, {
      user: owner,
      method: "PATCH",
      originalUrl: `/verses/${primaryVerseId}/admin/config`,
      params: { id: String(primaryVerseId) },
      body: { builder_config: { tone: "not_a_tone" } },
    });
    const creatorFlowSource = await readSource("rora-frontend/src/pages/VerseCreatorFlow.jsx");
    const invitePageSource = await readSource("rora-frontend/src/pages/InviteAcceptPage.jsx");
    const ownerPanelSource = await readSource("rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx");

    const creatorRetryable =
      creatorFlowSource.includes("setCreating(false);")
      && creatorFlowSource.includes("setError(")
      && creatorFlowSource.includes("vc-error");
    const joinRetryable =
      invitePageSource.includes("setAccepting(false);")
      && invitePageSource.includes("setErrorMsg(")
      && invitePageSource.includes("{accepting ? \"Entering…\" : \"Enter this Verse\"}");
    const ownerRetryable =
      ownerPanelSource.includes("setPanelError(")
      && ownerPanelSource.includes("setAtmoSaving(false);")
      && ownerPanelSource.includes("setSaving(false);");

    record(
      "R7",
      "PARTIAL",
      {
        failedCreate: summarizeResponse(invalidCreate),
        failedJoin: summarizeResponse(failedJoin),
        failedConfigUpdate: summarizeResponse(malformedUpdate),
        sourceChecks: {
          creatorRetryable,
          joinRetryable,
          ownerRetryable,
        },
      },
      {
        note: "Structured failure responses and retry-state source checks passed, but real browser automation was not run in this environment. Manual UI confirmation is still required for full signoff.",
      },
    );

    const previewAfterFixes = await invoke(resolveVerseInvite, {
      method: "GET",
      originalUrl: `/verses/join/${primaryToken}`,
      params: { token: primaryToken },
    });
    const ownerEnter = await invoke(enterVerse, {
      user: owner,
      method: "POST",
      originalUrl: `/verses/enter/${primaryVerseId}`,
      params: { verseId: String(primaryVerseId) },
      body: { verseName: primaryVerseConfig.slug },
    });
    const ownerMine = await invoke(getMyVerses, {
      user: owner,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const memberMine = await invoke(getMyVerses, {
      user: memberA,
      method: "GET",
      originalUrl: "/verses/mine",
    });
    const primaryActiveMemberCount = await countRows("verse_memberships", [
      ["eq", "verse_id", primaryVerseId],
      ["eq", "status", "active"],
    ]);
    const ownerOwned = Array.isArray(ownerMine.body?.owned) ? ownerMine.body.owned : [];
    const memberJoined = Array.isArray(memberMine.body?.joined) ? memberMine.body.joined : [];
    const ownerHasPrimary = ownerOwned.some((entry) => String(entry?.slug || "") === primaryVerseConfig.slug);
    const memberHasPrimary = memberJoined.some((entry) => String(entry?.slug || "") === primaryVerseConfig.slug);

    record(
      "R8",
      previewAfterFixes.status === 200
        && ownerEnter.status === 200
        && ownerEnter.body?.verse?.governance?.moderation?.roraAssist === "on"
        && previewAfterFixes.body?.verse?.member_count === primaryActiveMemberCount
        && ownerEnter.body?.verse?.member_count === primaryActiveMemberCount
        && ownerHasPrimary
        && memberHasPrimary
        && ownerPanelSource.includes("rawPayload?.verse?.governance")
        ? "PASS"
        : "FAIL",
      {
        preview: summarizeResponse(previewAfterFixes),
        enter: summarizeResponse(ownerEnter),
        ownerGovernance: ownerEnter.body?.verse?.governance || null,
        activeMemberCount: primaryActiveMemberCount,
        previewMemberCount: previewAfterFixes.body?.verse?.member_count ?? null,
        enterMemberCount: ownerEnter.body?.verse?.member_count ?? null,
        ownerHasPrimary,
        memberHasPrimary,
      },
    );

    const summary = {
      startedAt,
      finishedAt: new Date().toISOString(),
      runId,
      initialPolicyConfigSnapshot: {
        textBlocklistLength: Array.isArray(initialPolicyConfig?.textBlocklist)
          ? initialPolicyConfig.textBlocklist.length
          : 0,
        autoRemovePatternsLength: Array.isArray(initialPolicyConfig?.autoRemovePatterns)
          ? initialPolicyConfig.autoRemovePatterns.length
          : 0,
      },
      users: artifacts.users,
      results,
    };

    await fs.writeFile("/tmp/phase8_5_targeted_results.json", JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    try {
      await cleanupArtifacts(pg);
    } finally {
      await pg.end();
    }
  }
}

main().catch(async (err) => {
  const failure = {
    error: err?.message || String(err),
    stack: err?.stack || null,
    results,
  };
  await fs.writeFile("/tmp/phase8_5_targeted_results.json", JSON.stringify(failure, null, 2)).catch(() => {});
  console.error(JSON.stringify(failure, null, 2));
  process.exit(1);
});
