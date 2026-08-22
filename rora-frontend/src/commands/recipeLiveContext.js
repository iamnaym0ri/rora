// Phase 2 — recipe-aware command context.
//
// The Command Panel is outside the Hybrid Club lounge block, so it cannot read
// hook-local state directly. This module reuses the same read-only endpoints the
// lounge already calls and reduces their payloads to small command/stats/support
// facts. It never writes, never reads manifest seeds as live state, and leaves
// unknown values unknown.

const SOFT_RECIPE_KEYS = new Set(["hearth", "open_hours"]);

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function asNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function knownBool(value) {
  if (typeof value === "boolean") return value;
  return null;
}

function endpointAvailability(endpointStatus, key, data) {
  if (Object.prototype.hasOwnProperty.call(endpointStatus || {}, key)) {
    return endpointStatus[key];
  }
  return data ? true : null;
}

function stateValue(entry) {
  if (!entry || typeof entry !== "object") return null;
  return lower(entry.state || entry.status || entry.mode || entry.deployed || "");
}

export function normalizeRecipeKey(recipeKey) {
  const key = lower(recipeKey);
  return key || null;
}

export function isSoftPresenceRecipe(recipeKey) {
  return SOFT_RECIPE_KEYS.has(normalizeRecipeKey(recipeKey));
}

export function resolveRecipeKeyFromRuntime({ manifest, rawPayload, payload } = {}) {
  return normalizeRecipeKey(
    payload?.recipe
      || manifest?.recipe?.key
      || rawPayload?.verse?.governance?.recipe
      || rawPayload?.verse?.recipeKey
      || manifest?.runtime?.commandPanel?.recipeKey
      || null,
  );
}

export function normalizeSupportStatus(entry, fallback = "unknown") {
  const state = stateValue(entry);
  if (!state) return fallback;
  if (["active", "enabled", "available", "ok", "healthy", "known", "sampled"].includes(state)) return "active";
  if (["callable", "ready"].includes(state)) return "callable";
  if (["deferred", "later", "not_active"].includes(state)) return "deferred";
  if (["degraded", "warning", "partial"].includes(state)) return "degraded";
  if (["unavailable", "missing", "absent", "down", "broken"].includes(state)) return "unavailable";
  if (["unknown", "unconfirmed"].includes(state)) return "unknown";
  return fallback;
}

function statusFromAvailability(available, { active = false, empty = "degraded" } = {}) {
  if (available === false) return "unavailable";
  if (active) return "active";
  if (available === true) return empty;
  return "unknown";
}

function yesNo(value) {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "unknown";
}

function displayValue(value) {
  if (value == null || value === "") return "unknown";
  if (typeof value === "boolean") return yesNo(value);
  return String(value);
}

function promptContext(promptData, available) {
  const livePrompt = promptData?.livePrompt || null;
  const analytics = promptData?.analytics || {};
  const exists = !!livePrompt;
  return {
    available,
    exists,
    live: exists ? lower(livePrompt.status) === "live" : false,
    id: livePrompt?.id || null,
    text: livePrompt?.text || null,
    responseCount: asNumber(promptData?.responseCount ?? analytics.promptResponseCount, 0),
    responderCount: asNumber(analytics.promptResponderCount, 0),
    recentCount: asNumber(analytics.recentPromptActivity, 0),
  };
}

function hearthContext(hearthData, prompt, available) {
  const analytics = hearthData?.analytics || {};
  const supportState = hearthData?.supportState || analytics.supportState || null;
  const ambient = hearthData?.ambient?.state || null;
  const traces = hearthData?.presence?.recentTraces || [];
  const drops = Array.isArray(hearthData?.drops) ? hearthData.drops : [];
  const pinned = hearthData?.pinnedDrop || {};
  const hostSteward = hearthData?.hostSteward || null;

  return {
    mood: {
      available: supportState?.ambient ? normalizeSupportStatus(supportState.ambient) !== "unavailable" : available,
      exists: !!ambient,
      label: ambient?.label || null,
      state: ambient?.kind || supportState?.ambient?.state || null,
    },
    traces: {
      available: supportState?.trace ? normalizeSupportStatus(supportState.trace) !== "unavailable" : available,
      count: asNumber(analytics.traceCount, traces.length),
      recentCount: traces.length,
      activeMemberCount: asNumber(hearthData?.presence?.activeMemberCount ?? analytics.activeMemberCount, 0),
    },
    drops: {
      available: supportState?.softComposer ? normalizeSupportStatus(supportState.softComposer) !== "unavailable" : available,
      count: asNumber(analytics.softDropCount, drops.length),
      hasRecent: drops.length > 0,
      hasPinnedDrop: !!pinned?.pin && pinned.hiddenTarget !== true,
      pinnedHidden: pinned.hiddenTarget === true,
    },
    hostSteward: {
      available: !!hostSteward?.available,
    },
    supportState,
    analytics,
    setupProgress: {
      ...(hearthData?.setup || {}),
      firstPromptComplete: hearthData?.setup?.firstPromptComplete ?? prompt?.exists ?? false,
    },
  };
}

function openHoursContext(openHoursData, prompt, available) {
  const supportState = openHoursData?.supportState || null;
  const cadence = openHoursData?.cadence || null;
  const liveRitual = openHoursData?.liveRitual || null;
  const analytics = openHoursData?.analytics || {};
  const archive = openHoursData?.archive || null;
  const streak = openHoursData?.streak || null;
  const featured = openHoursData?.featuredResponse || null;
  const sampling = openHoursData?.responseSampling || null;

  return {
    cadence: {
      available: supportState?.cadence ? normalizeSupportStatus(supportState.cadence) !== "unavailable" : available,
      exists: !!cadence,
      status: cadence?.status || null,
      nextRunAt: cadence?.nextRunAt || analytics.nextRitualAt || null,
    },
    liveRitual: {
      available,
      exists: !!liveRitual,
      promptId: liveRitual?.promptId || liveRitual?.id || prompt?.id || null,
      closesAt: liveRitual?.closesAt || openHoursData?.countdown?.closesAt || null,
    },
    thisWeek: {
      available: Array.isArray(openHoursData?.thisWeek),
      count: Array.isArray(openHoursData?.thisWeek) ? openHoursData.thisWeek.length : 0,
    },
    archive: {
      available: archive ? true : (supportState?.openHoursArchive ? normalizeSupportStatus(supportState.openHoursArchive) !== "unavailable" : available),
      count: asNumber(archive?.count, Array.isArray(archive?.items) ? archive.items.length : 0),
      hasItems: Array.isArray(archive?.items) ? archive.items.length > 0 : asNumber(archive?.count, 0) > 0,
    },
    streak: {
      available: supportState?.openHoursStreaks ? normalizeSupportStatus(supportState.openHoursStreaks) !== "unavailable" : available,
      exists: !!streak && lower(streak.state) !== "quiet",
      state: streak?.state || null,
      current: asNumber(streak?.currentStreak, 0),
    },
    featuredResponse: {
      available: supportState?.featuredResponse ? normalizeSupportStatus(supportState.featuredResponse) !== "unavailable" : available,
      exists: !!featured,
    },
    broadcast: {
      available: sampling ? true : (supportState?.broadcast ? normalizeSupportStatus(supportState.broadcast) !== "unavailable" : available),
      mode: sampling?.mode || "club",
      sampled: knownBool(sampling?.sampled),
      displayedCount: asNumber(sampling?.displayedCount, 0),
      totalCount: asNumber(sampling?.totalCount, 0),
    },
    scheduler: {
      status: normalizeSupportStatus(supportState?.scheduler, "unknown"),
      callable: normalizeSupportStatus(supportState?.scheduler, "unknown") === "callable",
      active: normalizeSupportStatus(supportState?.scheduler, "unknown") === "active",
    },
    reminders: {
      status: normalizeSupportStatus(supportState?.reminders, "unknown"),
    },
    supportState,
    analytics,
    analyticsAvailability: openHoursData?.gaAvailability || null,
    setupProgress: openHoursData?.setup || {},
  };
}

export function buildRecipeLiveContext({
  recipeKey,
  role = null,
  promptData = null,
  hearthData = null,
  openHoursData = null,
  endpointStatus = {},
} = {}) {
  const key = normalizeRecipeKey(recipeKey);
  if (!isSoftPresenceRecipe(key)) return null;

  const promptAvailable = endpointAvailability(endpointStatus, "prompt", promptData);
  const prompt = promptContext(promptData, promptAvailable);
  const recipeInstanceId =
    openHoursData?.recipeInstanceId
      || promptData?.recipeInstanceId
      || hearthData?.recipeInstanceId
      || null;
  const viewerRole =
    openHoursData?.viewer?.role
      || hearthData?.viewer?.role
      || promptData?.viewer?.role
      || role
      || null;

  const base = {
    recipeKey: key,
    recipeInstanceId,
    role: viewerRole,
    prompt,
    supportState: null,
    analyticsAvailability: {
      prompt: promptAvailable,
      hearth: null,
      openHours: null,
    },
    setupProgress: {},
    fetchedAt: new Date().toISOString(),
  };

  if (key === "hearth") {
    const hearthAvailable = endpointAvailability(endpointStatus, "hearth", hearthData);
    const hearth = hearthContext(hearthData, prompt, hearthAvailable);
    return {
      ...base,
      ...hearth,
      supportState: hearth.supportState,
      analyticsAvailability: {
        ...base.analyticsAvailability,
        hearth: hearthAvailable,
      },
    };
  }

  const openHoursAvailable = endpointAvailability(endpointStatus, "openHours", openHoursData);
  const openHours = openHoursContext(openHoursData, prompt, openHoursAvailable);
  return {
    ...base,
    ...openHours,
    supportState: openHours.supportState,
    analyticsAvailability: {
      ...base.analyticsAvailability,
      openHours: openHoursAvailable,
    },
  };
}

async function readEndpoint(axiosClient, url) {
  try {
    const res = await axiosClient.get(url);
    return { ok: true, data: res?.data || null };
  } catch (err) {
    return {
      ok: false,
      data: null,
      error: err?.response?.data?.code || err?.response?.data?.error || err?.message || "unavailable",
    };
  }
}

export async function fetchRecipeLiveContext({ axiosClient, verseId, recipeKey, role = null } = {}) {
  const key = normalizeRecipeKey(recipeKey);
  if (!axiosClient || verseId == null || !isSoftPresenceRecipe(key)) return null;

  const promptRead = await readEndpoint(axiosClient, `/verses/${verseId}/prompts/lounge`);
  if (key === "hearth") {
    const hearthRead = await readEndpoint(axiosClient, `/verses/${verseId}/hearth/lounge`);
    return buildRecipeLiveContext({
      recipeKey: key,
      role,
      promptData: promptRead.data,
      hearthData: hearthRead.data,
      endpointStatus: {
        prompt: promptRead.ok,
        hearth: hearthRead.ok,
      },
    });
  }

  const openHoursRead = await readEndpoint(axiosClient, `/verses/${verseId}/open-hours/today`);
  return buildRecipeLiveContext({
    recipeKey: key,
    role,
    promptData: promptRead.data,
    openHoursData: openHoursRead.data,
    endpointStatus: {
      prompt: promptRead.ok,
      openHours: openHoursRead.ok,
    },
  });
}

export function buildRecipeStatsRows(liveContext) {
  const key = normalizeRecipeKey(liveContext?.recipeKey);
  if (key === "hearth") {
    return [
      { key: "prompt.live", label: "Live prompt", value: yesNo(liveContext.prompt?.exists), available: liveContext.prompt?.available !== false },
      { key: "prompt.responses", label: "Prompt responses", value: asNumber(liveContext.prompt?.responseCount, 0), available: liveContext.prompt?.available !== false },
      { key: "prompt.responders", label: "Prompt responders", value: asNumber(liveContext.prompt?.responderCount, 0), available: liveContext.prompt?.available !== false },
      { key: "traces.count", label: "Trace count", value: asNumber(liveContext.traces?.count, 0), available: liveContext.traces?.available !== false },
      { key: "traces.recent", label: "Recent traces", value: asNumber(liveContext.traces?.recentCount, 0), available: liveContext.traces?.available !== false },
      { key: "drops.count", label: "Drop count", value: asNumber(liveContext.drops?.count, 0), available: liveContext.drops?.available !== false },
      { key: "drops.pinned", label: "Pinned drop", value: liveContext.drops?.hasPinnedDrop ? "present" : "none", available: liveContext.drops?.available !== false },
      { key: "mood.status", label: "Mood status", value: liveContext.mood?.exists ? (liveContext.mood?.label || "set") : "not set", available: liveContext.mood?.available !== false },
      { key: "support.health", label: "Support health", value: summarizeSupport(liveContext.supportState), available: !!liveContext.supportState },
      { key: "activity.recent", label: "Recent activity", value: asNumber(liveContext.prompt?.recentCount, 0), available: liveContext.prompt?.available !== false },
    ];
  }

  if (key === "open_hours") {
    return [
      { key: "cadence.status", label: "Cadence status", value: liveContext.cadence?.exists ? (liveContext.cadence?.status || "known") : "none", available: liveContext.cadence?.available !== false },
      { key: "ritual.live", label: "Live ritual", value: yesNo(liveContext.liveRitual?.exists), available: liveContext.liveRitual?.available !== false },
      { key: "ritual.responses", label: "Ritual responses", value: asNumber(liveContext.analytics?.ritualResponseCount ?? liveContext.prompt?.responseCount, 0), available: liveContext.prompt?.available !== false || liveContext.liveRitual?.available !== false },
      { key: "ritual.responders", label: "Ritual responders", value: asNumber(liveContext.analytics?.ritualResponderCount ?? liveContext.prompt?.responderCount, 0), available: liveContext.prompt?.available !== false || liveContext.liveRitual?.available !== false },
      { key: "ritual.closed", label: "Closed rituals", value: asNumber(liveContext.analytics?.closedRitualCount, 0), available: liveContext.analyticsAvailability?.default !== false && liveContext.analyticsAvailability?.openHours !== false },
      { key: "archive.count", label: "Archive count", value: asNumber(liveContext.archive?.count, 0), available: liveContext.archive?.available !== false },
      { key: "streak.state", label: "Streak/rhythm", value: liveContext.streak?.exists ? `${liveContext.streak.current || 0} · ${liveContext.streak.state || "active"}` : "no participation yet", available: liveContext.streak?.available !== false },
      { key: "featured.exists", label: "Featured response", value: liveContext.featuredResponse?.exists ? "present" : "none", available: liveContext.featuredResponse?.available !== false },
      { key: "broadcast.sampling", label: "Broadcast sampling", value: `${liveContext.broadcast?.mode || "club"} · ${liveContext.broadcast?.sampled ? "sampled" : "not sampled"}`, available: liveContext.broadcast?.available !== false },
      { key: "scheduler.truth", label: "Scheduler", value: liveContext.scheduler?.status || "unknown", available: true },
      { key: "reminders.truth", label: "Reminders", value: liveContext.reminders?.status || "unknown", available: true },
    ];
  }

  return [];
}

function summarizeSupport(supportState) {
  if (!supportState || typeof supportState !== "object") return "unknown";
  const statuses = Object.values(supportState).map((entry) => normalizeSupportStatus(entry, "unknown"));
  if (statuses.includes("unavailable")) return "unavailable";
  if (statuses.includes("degraded")) return "degraded";
  if (statuses.includes("deferred")) return "deferred";
  if (statuses.includes("unknown")) return "unknown";
  return "active";
}

function supportDetail(entry, fallback) {
  if (!entry || typeof entry !== "object") return fallback;
  const label = String(entry.label || "").trim();
  return label || fallback;
}

export function buildRecipeSupportRows(liveContext) {
  const key = normalizeRecipeKey(liveContext?.recipeKey);
  const support = liveContext?.supportState || {};

  const defaults = [
    { key: "moderation", label: "Moderation", status: normalizeSupportStatus(support.moderation, "unknown"), detail: supportDetail(support.moderation, "Report queue state is read from the hydrated support payload.") },
    { key: "safety_floor", label: "Safety floor", status: "unknown", detail: "Shared safety floor is outside this client payload." },
    { key: "telemetry", label: "Telemetry", status: "unknown", detail: "Client command telemetry is event-only in this phase." },
    { key: "analytics", label: "Analytics", status: liveContext?.analytics ? "active" : "unknown", detail: liveContext?.analytics ? "Recipe read model returned analytics fields." : "Analytics fields not present in the live payload." },
    { key: "content_delivery", label: "Content delivery", status: liveContext ? "active" : "unknown", detail: "Runtime content is loaded from verse-scoped read endpoints." },
    { key: "membership", label: "Invite / membership", status: normalizeSupportStatus(support.inviteJoin, "unknown"), detail: supportDetail(support.inviteJoin, "Invite and membership status are not deeply reported here.") },
    { key: "design_config", label: "Design / config", status: "active", detail: "Design controls remain manifest/config driven." },
    { key: "support_catalog", label: "Support catalog status", status: liveContext ? "active" : "unknown", detail: "Support catalog projection is summarized from known recipe support fields." },
  ];

  if (key === "hearth") {
    return [
      ...defaults,
      { key: "prompt_engine", label: "Prompt Engine", status: statusFromAvailability(liveContext.prompt?.available, { active: liveContext.prompt?.exists, empty: "degraded" }), detail: liveContext.prompt?.exists ? "Live prompt available." : "Prompt Engine available, no live prompt." },
      { key: "ambient_room_state", label: "Ambient Room State", status: statusFromAvailability(liveContext.mood?.available, { active: liveContext.mood?.exists, empty: "degraded" }), detail: liveContext.mood?.exists ? `Mood: ${liveContext.mood.label || "set"}.` : "Mood service available, no mood row." },
      { key: "presence_trace", label: "Presence Trace", status: statusFromAvailability(liveContext.traces?.available, { active: true }), detail: `${asNumber(liveContext.traces?.count, 0)} traces; ${asNumber(liveContext.traces?.recentCount, 0)} recent in payload.` },
      { key: "drops_pins", label: "Drops / Pins", status: statusFromAvailability(liveContext.drops?.available, { active: true }), detail: `${asNumber(liveContext.drops?.count, 0)} drops; pinned focus ${liveContext.drops?.hasPinnedDrop ? "present" : "none"}.` },
      { key: "host_steward", label: "Host Steward", status: liveContext.hostSteward?.available ? "active" : "unknown", detail: liveContext.hostSteward?.available ? "Host Steward payload is available." : "Host Steward state is not available to this viewer." },
    ];
  }

  if (key === "open_hours") {
    return [
      ...defaults,
      { key: "prompt_engine", label: "Prompt Engine", status: statusFromAvailability(liveContext.prompt?.available, { active: liveContext.prompt?.exists, empty: "degraded" }), detail: liveContext.prompt?.exists ? "Live ritual prompt available." : "Prompt Engine available, no live ritual prompt." },
      { key: "cadence", label: "Cadence", status: statusFromAvailability(liveContext.cadence?.available, { active: liveContext.cadence?.exists, empty: "degraded" }), detail: liveContext.cadence?.exists ? `Cadence ${liveContext.cadence.status || "known"}.` : "No cadence exists yet." },
      { key: "scheduler", label: "Scheduler", status: liveContext.scheduler?.status || "unknown", detail: liveContext.scheduler?.callable ? "Callable runner/lazy fallback is available; recurring automation unknown." : "Scheduler automation state is unknown." },
      { key: "this_week", label: "This Week", status: liveContext.thisWeek?.available ? "active" : "unknown", detail: `${asNumber(liveContext.thisWeek?.count, 0)} schedule entries in payload.` },
      { key: "archive", label: "Archive", status: statusFromAvailability(liveContext.archive?.available, { active: true }), detail: liveContext.archive?.hasItems ? `${liveContext.archive.count} archived rituals.` : "No closed rituals yet." },
      { key: "streaks", label: "Streaks", status: statusFromAvailability(liveContext.streak?.available, { active: liveContext.streak?.exists, empty: "degraded" }), detail: liveContext.streak?.exists ? `${liveContext.streak.current || 0} rituals in rhythm.` : "No participation rhythm yet." },
      { key: "featured_response", label: "Featured Responses", status: statusFromAvailability(liveContext.featuredResponse?.available, { active: liveContext.featuredResponse?.exists, empty: "degraded" }), detail: liveContext.featuredResponse?.exists ? "A response is featured." : "No response is featured yet." },
      { key: "broadcast_sampling", label: "Broadcast Sampling", status: liveContext.broadcast?.mode === "broadcast" ? statusFromAvailability(liveContext.broadcast?.available, { active: true }) : "unknown", detail: liveContext.broadcast?.mode === "broadcast" ? `${liveContext.broadcast.displayedCount}/${liveContext.broadcast.totalCount} responses shown.` : "Not in broadcast mode." },
      { key: "reminders", label: "Reminders", status: liveContext.reminders?.status || "unknown", detail: liveContext.reminders?.status === "deferred" ? "Reminder delivery is deferred." : "Reminder state is not confirmed." },
    ];
  }

  return defaults;
}

export function rowValue(row) {
  if (!row) return "unknown";
  return displayValue(row.value);
}
